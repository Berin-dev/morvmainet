/**
 * Bankr platform API — transfer & balance on Base.
 * https://api.bankr.bot
 */

export type BankrConfig = {
  apiKey: string;
  agentAddress: string;
  chain: string;
};

export function getBankrConfig(): BankrConfig | null {
  const apiKey = process.env.BANKR_API_KEY?.trim();
  const agentAddress = process.env.BANKR_AGENT_ADDRESS?.trim();
  if (!apiKey || !agentAddress) return null;
  return {
    apiKey,
    agentAddress,
    chain: process.env.BANKR_CHAIN?.trim() || 'base',
  };
}

export function isBankrConfigured(): boolean {
  return getBankrConfig() !== null;
}

export async function bankrTransfer(params: {
  to: string;
  amountUsd: number;
  currency?: string;
  memo?: string;
}): Promise<string | undefined> {
  const cfg = getBankrConfig();
  if (!cfg) throw new Error('Bankr not configured — set BANKR_API_KEY + BANKR_AGENT_ADDRESS');

  const res = await fetch('https://api.bankr.bot/v1/transfer', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify({
      from: cfg.agentAddress,
      to: params.to,
      amount: String(params.amountUsd),
      currency: params.currency ?? 'USDC',
      chain: cfg.chain,
      memo: params.memo,
    }),
    signal: AbortSignal.timeout(45_000),
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Bankr transfer failed (${res.status}): ${err.slice(0, 240)}`);
  }

  const data = (await res.json()) as { tx_hash?: string; txHash?: string };
  return data.tx_hash ?? data.txHash;
}

export async function bankrUsdcBalance(): Promise<number> {
  const cfg = getBankrConfig();
  if (!cfg) return 0;

  const res = await fetch(
    `https://api.bankr.bot/v1/balance?address=${encodeURIComponent(cfg.agentAddress)}&currency=USDC&chain=${cfg.chain}`,
    { headers: { Authorization: `Bearer ${cfg.apiKey}` }, signal: AbortSignal.timeout(15_000) }
  );
  if (!res.ok) return 0;
  const data = (await res.json()) as { balance?: string };
  return parseFloat(data.balance ?? '0');
}
