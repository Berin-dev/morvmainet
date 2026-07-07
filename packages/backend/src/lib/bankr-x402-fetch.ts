import { bankrTransfer, getBankrConfig } from './bankr-client';

function paymentHeaders(res: Response): { amount: number; recipient: string; currency: string } | null {
  const amount = parseFloat(
    res.headers.get('x-payment-amount') ?? res.headers.get('X-Payment-Amount') ?? '0'
  );
  const recipient =
    res.headers.get('x-payment-recipient') ?? res.headers.get('X-Payment-Recipient') ?? '';
  const currency =
    res.headers.get('x-payment-currency') ?? res.headers.get('X-Payment-Currency') ?? 'USDC';
  if (!recipient || amount <= 0) return null;
  return { amount, recipient, currency };
}

/** x402 fetch that settles 402 responses via Bankr transfer API. */
export function createBankrX402Fetch(maxUsd: number): typeof fetch {
  const bankrFetch: typeof fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const headers = new Headers(init?.headers);
    let lastTx: string | undefined;

    for (let attempt = 0; attempt <= 1; attempt++) {
      const res = await fetch(input, { ...init, headers });
      if (res.status !== 402) return res;

      const payment = paymentHeaders(res);
      if (!payment) {
        throw new Error('x402 402 response missing payment headers');
      }
      if (payment.amount > maxUsd) {
        throw new Error(
          `x402 payment $${payment.amount.toFixed(4)} exceeds max $${maxUsd.toFixed(4)} (Bankr policy)`
        );
      }

      const cfg = getBankrConfig();
      if (!cfg) throw new Error('Bankr x402: BANKR_API_KEY + BANKR_AGENT_ADDRESS required');

      lastTx = await bankrTransfer({
        to: payment.recipient,
        amountUsd: payment.amount,
        currency: payment.currency,
        memo: `Morv x402 · Bankr · ${url.slice(0, 80)}`,
      });

      headers.set('X-Payment-TxHash', lastTx ?? '');
      headers.set('X-Payment-Amount', String(payment.amount));
      headers.set('X-Payment-Currency', payment.currency);
    }

    throw new Error('Bankr x402: max payment retries reached');
  };

  return bankrFetch;
}
