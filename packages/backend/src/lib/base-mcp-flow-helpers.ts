/**
 * Token constants, swap parsing, send_calls batch helpers.
 */

import type { McpToolDef } from './mcp-http-client';
import {
  extractOpenSeaDropSlug,
  submitSendCalls,
  type PluginFlowResult,
} from './base-mcp-flow-utils';
import { extractRequestId, pollRequestStatus } from './base-mcp-request-status';

export const NATIVE_ETH = '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE';
export const NATIVE_ZERO = '0x0000000000000000000000000000000000000000';
export const USDC_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
export const WETH_BASE = '0x4200000000000000000000000000000000000006';
export const KYBER_ROUTER = '0x6131B5fae19EA4f9D964eAc0408E4408b66337b5';
export const SEAPORT = '0x0000000000000068f116a894984e2db1123eb395';

export function decimalWeiToHex(value: string | number | bigint): string {
  const wei = typeof value === 'bigint' ? value : BigInt(value);
  return `0x${wei.toString(16)}`;
}

export function txValueHex(tx: Record<string, unknown>): string {
  if (typeof tx.value_hex === 'string' && tx.value_hex.startsWith('0x')) return tx.value_hex;
  if (typeof tx.value === 'string') {
    if (tx.value.startsWith('0x')) return tx.value;
    if (/^\d+$/.test(tx.value)) return decimalWeiToHex(tx.value);
  }
  return '0x0';
}

export function encodeErc20Approve(spender: string, amount: string | bigint): string {
  const spenderClean = spender.replace(/^0x/i, '').toLowerCase().padStart(40, '0');
  const amt = typeof amount === 'bigint' ? amount : BigInt(amount);
  return `0x095ea7b3${'0'.repeat(24)}${spenderClean}${amt.toString(16).padStart(64, '0')}`;
}

export function parseEthAmountWei(message: string): bigint | null {
  const eth = message.match(/\b(\d+(?:\.\d+)?)\s*eth\b/i);
  if (!eth) return null;
  return BigInt(Math.floor(parseFloat(eth[1]!) * 1e18));
}

export function parseUsdcAmountUnits(message: string): bigint | null {
  const usdc = message.match(/\b(\d+(?:\.\d+)?)\s*usdc\b/i);
  if (!usdc) return null;
  return BigInt(Math.floor(parseFloat(usdc[1]!) * 1e6));
}

export type SwapPair = {
  fromSymbol: string;
  toSymbol: string;
  amount: string;
  amountWei: bigint;
  fromAddress: string;
  toAddress: string;
  chain: string;
};

export function resolveTokenAddress(symbol: string, chain = 'base'): string {
  const s = symbol.toUpperCase();
  if (s === 'ETH' || s === 'NATIVE') return NATIVE_ETH;
  if (chain === 'base' && s === 'USDC') return USDC_BASE;
  if (chain === 'base' && (s === 'WETH' || s === 'ETH')) return WETH_BASE;
  return NATIVE_ETH;
}

export function parseSwapPair(message: string, chain = 'base'): SwapPair | null {
  const lower = message.toLowerCase();

  const usdcToEth = lower.match(/\bswap\s+(\d+(?:\.\d+)?)\s*usdc\s+(?:to|for|→|->|ke)\s+eth\b/i);
  if (usdcToEth) {
    const wei = BigInt(Math.floor(parseFloat(usdcToEth[1]!) * 1e6));
    return {
      fromSymbol: 'USDC',
      toSymbol: 'ETH',
      amount: usdcToEth[1]!,
      amountWei: wei,
      fromAddress: USDC_BASE,
      toAddress: NATIVE_ETH,
      chain,
    };
  }

  const ethToUsdc = lower.match(/\bswap\s+(\d+(?:\.\d+)?)\s*eth\s+(?:to|for|→|->|ke)\s+usdc\b/i);
  if (ethToUsdc) {
    const wei = BigInt(Math.floor(parseFloat(ethToUsdc[1]!) * 1e18));
    return {
      fromSymbol: 'ETH',
      toSymbol: 'USDC',
      amount: ethToUsdc[1]!,
      amountWei: wei,
      fromAddress: NATIVE_ETH,
      toAddress: USDC_BASE,
      chain,
    };
  }

  const genericEth = message.match(/\b(\d+(?:\.\d+)?)\s*eth\b/i);
  if (genericEth && /\b(swap|trade|tukar)\b/i.test(message)) {
    const wei = BigInt(Math.floor(parseFloat(genericEth[1]!) * 1e18));
    const toUsdc = /\busdc\b/i.test(message);
    return {
      fromSymbol: 'ETH',
      toSymbol: toUsdc ? 'USDC' : 'USDC',
      amount: genericEth[1]!,
      amountWei: wei,
      fromAddress: NATIVE_ETH,
      toAddress: USDC_BASE,
      chain,
    };
  }

  const genericUsdc = message.match(/\b(\d+(?:\.\d+)?)\s*usdc\b/i);
  if (genericUsdc && /\b(swap|trade|tukar)\b/i.test(message) && /\beth\b/i.test(message)) {
    const wei = BigInt(Math.floor(parseFloat(genericUsdc[1]!) * 1e6));
    return {
      fromSymbol: 'USDC',
      toSymbol: 'ETH',
      amount: genericUsdc[1]!,
      amountWei: wei,
      fromAddress: USDC_BASE,
      toAddress: NATIVE_ETH,
      chain,
    };
  }

  if (!/\b(swap|trade|tukar)\b/i.test(message)) return null;

  const small =
    /\b(sedikit|sebagian|little|bit|some|partial|a bit|secuil)\b/i.test(message) ||
    /\bdong\b/i.test(message);

  const defaultEth = small ? '0.001' : '0.01';
  const defaultUsdc = small ? '1' : '10';

  const ethIdx = lower.search(/\beth\b|\bether\b/);
  const usdcIdx = lower.search(/\busdc\b/);
  if (ethIdx >= 0 && usdcIdx >= 0) {
    if (ethIdx < usdcIdx) {
      const wei = BigInt(Math.floor(parseFloat(defaultEth) * 1e18));
      return {
        fromSymbol: 'ETH',
        toSymbol: 'USDC',
        amount: defaultEth,
        amountWei: wei,
        fromAddress: NATIVE_ETH,
        toAddress: USDC_BASE,
        chain,
      };
    }
    const wei = BigInt(Math.floor(parseFloat(defaultUsdc) * 1e6));
    return {
      fromSymbol: 'USDC',
      toSymbol: 'ETH',
      amount: defaultUsdc,
      amountWei: wei,
      fromAddress: USDC_BASE,
      toAddress: NATIVE_ETH,
      chain,
    };
  }

  return null;
}

export function transactionsToSendCallsInput(
  chain: string,
  transactions: Array<Record<string, unknown>>
): { chain: string; calls: Array<{ to: string; value: string; data: string }> } {
  const calls = transactions.map((tx) => {
    const to = tx.to;
    const data = tx.data;
    if (typeof to !== 'string' || typeof data !== 'string') {
      throw new Error('INVALID_TRANSACTION_BATCH');
    }
    return { to, value: txValueHex(tx), data };
  });
  return { chain, calls };
}

export async function submitSendCallsBatch(params: {
  accountId: string;
  tools: McpToolDef[];
  chain: string;
  transactions: Array<Record<string, unknown>>;
  pollStatus?: boolean;
}): Promise<PluginFlowResult & { requestStatus?: unknown }> {
  const steps = ['send_calls'];
  const input = transactionsToSendCallsInput(params.chain, params.transactions);
  const submitted = await submitSendCalls(params.accountId, params.tools, input);
  const requestId = extractRequestId(submitted.output);
  let requestStatus: unknown;
  if (params.pollStatus && requestId && !submitted.approvalUrl) {
    steps.push('get_request_status');
    requestStatus = await pollRequestStatus(params.accountId, params.tools, requestId, {
      maxAttempts: 8,
      intervalMs: 2000,
    });
  }
  return {
    toolName: submitted.toolName,
    output: { submit: submitted.output, requestStatus },
    rawText: submitted.rawText,
    approvalUrl: submitted.approvalUrl,
    flow: 'send_calls_batch',
    steps,
    requestStatus,
  };
}

export async function submitSequentialSendCalls(params: {
  accountId: string;
  tools: McpToolDef[];
  batches: Array<{ chain: string; transactions: Array<Record<string, unknown>> }>;
  pollLast?: boolean;
}): Promise<PluginFlowResult> {
  const steps: string[] = [];
  let last: Awaited<ReturnType<typeof submitSendCalls>> | null = null;
  for (const batch of params.batches) {
    steps.push('send_calls');
    const input = transactionsToSendCallsInput(batch.chain, batch.transactions);
    last = await submitSendCalls(params.accountId, params.tools, input);
    if (last.approvalUrl) break;
  }
  if (!last) throw new Error('SEND_CALLS_FAILED');
  let requestStatus: unknown;
  if (params.pollLast) {
    const requestId = extractRequestId(last.output);
    if (requestId) {
      steps.push('get_request_status');
      requestStatus = await pollRequestStatus(params.accountId, params.tools, requestId);
    }
  }
  return {
    toolName: last.toolName,
    output: { submit: last.output, requestStatus },
    rawText: last.rawText,
    approvalUrl: last.approvalUrl,
    flow: 'send_calls_sequential',
    steps,
  };
}

export function stripCaipAddress(addr: string): string {
  const m = addr.match(/0x[a-fA-F0-9]{40}/);
  return m?.[0] ?? addr;
}

export function base64CalldataToHex(b64: string): string {
  const hex = Buffer.from(b64, 'base64').toString('hex');
  return `0x${hex}`;
}

export async function imageUrlToRawBase64(imageUrl: string): Promise<string> {
  const res = await fetch(imageUrl, {
    signal: AbortSignal.timeout(45_000),
    headers: { Accept: 'image/*', 'User-Agent': 'Morv-Agent/1.0' },
  });
  if (!res.ok) throw new Error('IMAGE_FETCH_FAILED');
  return Buffer.from(await res.arrayBuffer()).toString('base64');
}

export function extractCollectionSlug(message: string): string | null {
  const patterns = [
    /\bcollection[:\s]+([a-z0-9][a-z0-9-]{2,64})\b/i,
    /\bfloor\s+(?:price\s+)?(?:for\s+)?([a-z0-9][a-z0-9-]{2,64})\b/i,
    /\bbuy\s+(?:nft\s+)?(?:from\s+)?([a-z0-9][a-z0-9-]{2,64})\b/i,
  ];
  const stop = /^(nft|mint|create|base|drop|this|image|please|on|opensea|floor|buy)$/i;
  for (const re of patterns) {
    const m = message.match(re);
    if (m?.[1] && !stop.test(m[1])) return m[1].toLowerCase();
  }
  return extractOpenSeaDropSlug(message);
}

export function extractTokenAddress(message: string): string | null {
  const m = message.match(/\b(0x[a-fA-F0-9]{40})\b/);
  return m?.[1] ?? null;
}
