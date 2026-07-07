/** Kyber Aggregator on Base — quote + calldata for Privy wallet signing. */

import { parseUnits } from 'viem';
import { USDC_BASE } from '@/lib/usdc';
import type { WalletToken } from '@/lib/wallet-tokens';

const KYBER_BASE = 'https://aggregator-api.kyberswap.com/base/api/v1';
const NATIVE = '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE';

export type SwapTokenRef = WalletToken | `0x${string}` | 'ETH';

/** @deprecated use tokenIn/tokenOut */
export type SwapLeg = 'ETH_USDC' | 'USDC_ETH';

export type KyberSwapTx = {
  to: `0x${string}`;
  data: `0x${string}`;
  value: bigint;
};

function tokenAddress(token: WalletToken): string {
  return token === 'ETH' ? NATIVE : USDC_BASE;
}

function tokenDecimals(token: WalletToken): number {
  return token === 'ETH' ? 18 : 6;
}

function resolveSwapToken(token: SwapTokenRef, decimalsOverride?: number): { address: string; decimals: number } {
  if (token === 'ETH') return { address: NATIVE, decimals: 18 };
  if (token === 'USDC') return { address: USDC_BASE, decimals: 6 };
  return { address: token, decimals: decimalsOverride ?? 18 };
}

function legToPair(leg: SwapLeg): { tokenIn: WalletToken; tokenOut: WalletToken } {
  return leg === 'ETH_USDC'
    ? { tokenIn: 'ETH', tokenOut: 'USDC' }
    : { tokenIn: 'USDC', tokenOut: 'ETH' };
}

export async function buildKyberSwapTx(params: {
  leg?: SwapLeg;
  tokenIn?: SwapTokenRef;
  tokenOut?: SwapTokenRef;
  amountHuman: string;
  walletAddress: string;
  slippageBps?: number;
  decimalsIn?: number;
  decimalsOut?: number;
}): Promise<KyberSwapTx> {
  const pair =
    params.tokenIn && params.tokenOut
      ? { tokenIn: params.tokenIn, tokenOut: params.tokenOut }
      : legToPair(params.leg ?? 'ETH_USDC');

  if (pair.tokenIn === pair.tokenOut) {
    throw new Error('Pick two different tokens to swap');
  }

  const inMeta = resolveSwapToken(pair.tokenIn, params.decimalsIn);
  const outMeta = resolveSwapToken(pair.tokenOut, params.decimalsOut);
  const tokenIn = inMeta.address;
  const tokenOut = outMeta.address;
  const amountIn = parseUnits(params.amountHuman, inMeta.decimals).toString();
  const slippage = params.slippageBps ?? 100;

  const routesRes = await fetch(`${KYBER_BASE}/routes`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tokenIn,
      tokenOut,
      amountIn,
      saveGas: false,
      gasInclude: true,
    }),
  });
  if (!routesRes.ok) {
    throw new Error(`Swap quote failed (${routesRes.status})`);
  }
  const routesJson = (await routesRes.json()) as {
    data?: { routeSummary?: unknown };
    message?: string;
  };
  const routeSummary = routesJson.data?.routeSummary;
  if (!routeSummary) {
    throw new Error(routesJson.message ?? 'No swap route found');
  }

  const buildRes = await fetch(`${KYBER_BASE}/route/build`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      routeSummary,
      sender: params.walletAddress,
      recipient: params.walletAddress,
      slippageTolerance: slippage,
    }),
  });
  if (!buildRes.ok) {
    throw new Error(`Swap build failed (${buildRes.status})`);
  }
  const buildJson = (await buildRes.json()) as {
    data?: { routerAddress?: string; data?: string; amountIn?: string };
    message?: string;
  };
  const router = buildJson.data?.routerAddress;
  const data = buildJson.data?.data;
  if (!router || !data) {
    throw new Error(buildJson.message ?? 'Could not build swap transaction');
  }

  const value = inMeta.address === NATIVE ? BigInt(buildJson.data?.amountIn ?? amountIn) : BigInt(0);

  return {
    to: router as `0x${string}`,
    data: data as `0x${string}`,
    value,
  };
}
