import {
  executeGateway,
  fetchCredits,
  type GatewayPaymentRequired,
  type GatewaySuccess,
  MorvApiError,
} from '@/lib/morv-api';
import { BASE_CHAIN_ID, USDC_BASE, usdcTransferData } from '@/lib/usdc';

type SendTx = (
  input: { to: `0x${string}`; data: `0x${string}`; chainId: number },
  opts: { address: string }
) => Promise<{ hash: string }>;

export type PaidMcpResult = {
  answer: string;
  toolId: string;
  costUsd: number;
  txHash?: string;
  output: unknown;
  paidVia: 'credits' | 'onchain';
  balanceUsd?: number;
};

function formatScrapeAnswer(output: {
  title?: string;
  url?: string;
  content?: string;
  summary?: string;
  summaryLlm?: boolean;
}): string {
  if (output.summary?.trim()) {
    return output.summary.trim();
  }
  const snippet = output.content?.slice(0, 200).trim() ?? '';
  return output.title
    ? `${output.title}${snippet ? ` — ${snippet}…` : ''}`
    : snippet || 'Page fetched.';
}

function formatCreditsAnswer(
  toolId: string,
  success: GatewaySuccess,
  output: { title?: string; url?: string; content?: string; summary?: string; summaryLlm?: boolean },
  balanceUsd: number
): string {
  const body = formatScrapeAnswer(output);
  return `${body}

Charged $${success.costUsd.toFixed(3)} from credits · balance $${balanceUsd.toFixed(2)}.`;
}

function formatOnchainAnswer(
  toolId: string,
  payment: GatewayPaymentRequired,
  success: GatewaySuccess,
  txHash: string,
  output: { title?: string; url?: string; content?: string; summary?: string }
): string {
  const body = formatScrapeAnswer(output);
  return `${body}

Paid $${payment.amountUsd} USDC on Base (tx ${txHash.slice(0, 10)}…). Settled in ${success.durationMs}ms.`;
}

export async function runPaidMcpToolFlow(params: {
  apiKey: string;
  toolId: string;
  input: Record<string, unknown>;
  walletAddress?: string;
  sendTransaction?: SendTx;
  onStatus?: (msg: string) => void;
}): Promise<PaidMcpResult> {
  const { apiKey, toolId, input, walletAddress, sendTransaction, onStatus } = params;
  const requestId = crypto.randomUUID();
  const agentId = 'web-paid-mcp';

  onStatus?.('Calling paid tool…');
  const first = await executeGateway(apiKey, { toolId, input, agentId, requestId });

  if (first.status === 'success') {
    const success = first as GatewaySuccess;
    const scrape = success.output as { title?: string; url?: string; content?: string };
    const credits = await fetchCredits(apiKey);
    onStatus?.(`Paid $${success.costUsd.toFixed(3)} from credits`);

    return {
      answer: formatCreditsAnswer(toolId, success, scrape, credits.balanceUsd),
      toolId,
      costUsd: success.costUsd,
      output: success.output,
      paidVia: 'credits',
      balanceUsd: credits.balanceUsd,
    };
  }

  if (first.status !== 'payment_required') {
    throw new MorvApiError('Unexpected gateway response', 400, first);
  }

  if (!walletAddress || !sendTransaction) {
    throw new MorvApiError(
      'Insufficient balance for this paid tool. Try a free agent first, or sign in with a new account for starter credit.',
      402,
      first
    );
  }

  const payment = first;
  onStatus?.(`Pay $${payment.amountUsd} USDC on Base…`);

  const { hash } = await sendTransaction(
    {
      to: USDC_BASE,
      data: usdcTransferData(payment.recipient as `0x${string}`, payment.amountUsd),
      chainId: BASE_CHAIN_ID,
    },
    { address: walletAddress }
  );

  onStatus?.('Verifying onchain payment...');
  const second = await executeGateway(apiKey, {
    toolId,
    input,
    agentId,
    requestId,
    paymentTxHash: hash,
  });

  if (second.status !== 'success') {
    throw new MorvApiError('Gateway did not return success after payment', 402, second);
  }

  const success = second as GatewaySuccess;
  const scrape = success.output as { title?: string; url?: string; content?: string };

  return {
    answer: formatOnchainAnswer(toolId, payment, success, hash, scrape),
    toolId,
    costUsd: payment.amountUsd,
    txHash: hash,
    output: success.output,
    paidVia: 'onchain',
  };
}
