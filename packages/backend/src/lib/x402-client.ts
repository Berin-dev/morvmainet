import { createWalletClient, http, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { base } from 'viem/chains';
import { DEFAULT_BASE_RPC } from '../chain/constants';
import { executeRemoteAgentService } from './agent-remote-executor';
import { createX402PaidFetch, getX402PrivateKey } from './x402-paid-fetch';

export type X402FetchResult = {
  status: number;
  body: unknown;
  paid: boolean;
  costUsd: number;
  contentType: string;
  mode?: 'mcp' | 'http';
  mcpTool?: string;
  toolsListed?: string[];
  endpoint?: string;
};

function parseBody(text: string, contentType: string): unknown {
  if (contentType.includes('application/json')) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  return text;
}

function estimateCostFrom402(res: Response): number {
  const amount = parseFloat(
    res.headers.get('x-payment-amount') ?? res.headers.get('X-Payment-Amount') ?? '0'
  );
  if (amount > 0) return amount;
  return 0;
}

/** @deprecated use executeRemoteAgentService for agent flows */
export async function fetchX402Resource(
  url: string,
  init: RequestInit = {},
  listedPriceUsd?: number
): Promise<X402FetchResult> {
  const priceUsd = listedPriceUsd ?? 0.01;
  const prompt =
    typeof init.body === 'string'
      ? init.body
      : `Fetch and summarize: ${url}`;

  try {
    const exec = await executeRemoteAgentService({
      resourceUrl: url,
      prompt,
      listedPriceUsd: priceUsd,
    });
    return {
      status: exec.httpStatus,
      body: exec.result,
      paid: exec.paid,
      costUsd: exec.paid ? priceUsd : 0,
      contentType: 'application/json',
      mode: exec.mode,
      mcpTool: exec.mcpTool,
      toolsListed: exec.toolsListed,
      endpoint: exec.endpoint,
    };
  } catch {
    /* fall through to plain fetch */
  }

  const privateKey = getX402PrivateKey();
  const rpcUrl = process.env.BASE_RPC_URL?.trim() || DEFAULT_BASE_RPC;
  const maxMicro = BigInt(Math.ceil(priceUsd * 1_000_000) + 100_000);

  if (privateKey) {
    try {
      const { wrapFetchWithPayment } = await import('x402-fetch');
      const account = privateKeyToAccount(privateKey as Hex);
      const wallet = createWalletClient({
        account,
        chain: base,
        transport: http(rpcUrl),
      });
      const paidFetch = wrapFetchWithPayment(fetch, wallet, maxMicro);
      const res = await paidFetch(url, {
        ...init,
        signal: AbortSignal.timeout(45_000),
      });
      const ct = res.headers.get('content-type') ?? 'text/plain';
      const text = await res.text();
      const paid = res.status < 400 && Boolean(res.headers.get('x-payment-response'));

      return {
        status: res.status,
        body: parseBody(text, ct),
        paid,
        costUsd: paid ? priceUsd : 0,
        contentType: ct,
        mode: 'http',
      };
    } catch (err) {
      console.warn('[x402-client] x402-fetch failed:', err);
    }
  }

  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
  const ct = res.headers.get('content-type') ?? 'text/plain';
  const text = await res.text();

  if (res.status === 402) {
    const costUsd = estimateCostFrom402(res) || priceUsd;
    throw new Error(
      privateKey
        ? `x402 payment required ($${costUsd.toFixed(4)}) but settlement failed — check server wallet USDC on Base`
        : `x402 payment required ($${costUsd.toFixed(4)}) — set MORV_X402_PRIVATE_KEY on morv-api with USDC on Base`
    );
  }

  return {
    status: res.status,
    body: parseBody(text, ct),
    paid: false,
    costUsd: 0,
    contentType: ct,
    mode: 'http',
  };
}

export function pickServiceForPrompt(
  services: Array<{ rank: number; resource: string; priceUsd: string | null; type: string }>,
  prompt: string
) {
  if (!services.length) return null;

  const words = prompt
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length > 2);

  let best = services[0];
  let bestScore = -1;

  for (const s of services) {
    const hay = s.resource.toLowerCase();
    let score = words.filter((w) => hay.includes(w)).length;
    const price = parseFloat(s.priceUsd ?? '999');
    if (price <= 0.02) score += 1;
    if (s.type.toLowerCase().includes('mcp')) score += 2;
    if (score > bestScore) {
      bestScore = score;
      best = s;
    }
  }

  if (bestScore <= 0) {
    return [...services].sort(
      (a, b) => parseFloat(a.priceUsd ?? '999') - parseFloat(b.priceUsd ?? '999')
    )[0];
  }
  return best;
}

export { executeRemoteAgentService };
