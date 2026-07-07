/**
 * DeFi plugin flows — Hydrex read/LP, Balancer quote, Yield (YO) read.
 */

import {
  callWebRequest,
  getAgentWalletAddress,
  loadBaseMcpTools,
  parseJsonOutput,
  type PluginFlowResult,
} from './base-mcp-flow-utils';
import { submitSendCallsBatch } from './base-mcp-flow-helpers';

export async function runHydrexPortfolioFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps = ['get_wallets', 'hydrex_portfolio'];
  const tools = await loadBaseMcpTools(params.accountId);
  const wallet = await getAgentWalletAddress(params.accountId, tools);
  const raw = await callWebRequest(params.accountId, tools, {
    method: 'GET',
    url: `https://hydrex-agent.com/state/portfolio?address=${wallet}`,
  });
  const parsed = parseJsonOutput(raw);
  return { toolName: 'web_request', output: parsed, flow: 'hydrex_portfolio', steps };
}

export async function runHydrexPositionsFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps = ['get_wallets', 'hydrex_positions'];
  const tools = await loadBaseMcpTools(params.accountId);
  const wallet = await getAgentWalletAddress(params.accountId, tools);
  const raw = await callWebRequest(params.accountId, tools, {
    method: 'GET',
    url: `https://hydrex-agent.com/state/positions?address=${wallet}`,
  });
  return { toolName: 'web_request', output: parseJsonOutput(raw), flow: 'hydrex_positions', steps };
}

export async function runHydrexAddLiquidityFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps: string[] = ['get_wallets', 'hydrex_pools', 'hydrex_add_lp', 'send_calls'];
  const tools = await loadBaseMcpTools(params.accountId);
  const wallet = await getAgentWalletAddress(params.accountId, tools);

  const poolsRaw = await callWebRequest(params.accountId, tools, {
    method: 'GET',
    url: 'https://hydrex-agent.com/state/pools?tokenA=USDC&tokenB=WETH',
  });
  const pools = parseJsonOutput(poolsRaw);
  const poolList = (pools?.pools as Array<Record<string, unknown>> | undefined) ?? [];
  const pool = poolList[0];
  if (!pool) throw new Error('HYDREX_POOL_NOT_FOUND');

  const poolAddr = String(pool.pool ?? pool.id);
  const t0 = pool.token0 as Record<string, unknown>;
  const t1 = pool.token1 as Record<string, unknown>;
  const amount0 = params.message.match(/\b(\d+(?:\.\d+)?)\s*usdc\b/i)?.[1] ?? '10';
  const amount1 = params.message.match(/\b(\d+(?:\.\d+)?)\s*eth\b/i)?.[1] ?? '0.004';

  const qs = new URLSearchParams({
    from: wallet,
    pool: poolAddr,
    token0: String(t0.address),
    token1: String(t1.address),
    decimals0: String(t0.decimals ?? 6),
    decimals1: String(t1.decimals ?? 18),
    amount0,
    amount1,
    rangePreset: 'common',
  });

  const raw = await callWebRequest(params.accountId, tools, {
    method: 'GET',
    url: `https://hydrex-agent.com/prepare/add-liquidity?${qs}`,
  });
  const parsed = parseJsonOutput(raw);
  const txs = (parsed?.transactions as Array<Record<string, unknown>> | undefined) ?? [];
  if (!txs.length) throw new Error('HYDREX_ADD_LP_FAILED');

  const submitted = await submitSendCallsBatch({
    accountId: params.accountId,
    tools,
    chain: 'base',
    transactions: txs,
    pollStatus: true,
  });
  return { ...submitted, flow: 'hydrex_add_liquidity', steps };
}

export async function runBalancerQuoteFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps = ['balancer_graphql'];
  const tools = await loadBaseMcpTools(params.accountId);
  const tokenIn = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
  const tokenOut = '0x4200000000000000000000000000000000000006';
  const rawAmount = params.message.match(/\b(\d+(?:\.\d+)?)\s*usdc\b/i)?.[1] ?? '10';
  const swapAmount = BigInt(Math.floor(parseFloat(rawAmount) * 1e6)).toString();

  const body = JSON.stringify({
    query: `query SorGetSwapPaths($chain: GqlChain!, $swapAmount: AmountHumanReadable!, $swapType: GqlSorSwapType!, $tokenIn: String!, $tokenOut: String!) {
      sorGetSwapPaths(chain: $chain, swapAmount: $swapAmount, swapType: $swapType, tokenIn: $tokenIn, tokenOut: $tokenOut) {
        returnAmount
        priceImpact
        paths { tokens { address symbol } }
      }
    }`,
    variables: {
      chain: 'BASE',
      swapAmount: rawAmount,
      swapType: 'EXACT_IN',
      tokenIn,
      tokenOut,
    },
  });

  const result = await callWebRequest(params.accountId, tools, {
    method: 'POST',
    url: 'https://api-v3.balancer.fi/',
    headers: { 'Content-Type': 'application/json' },
    body,
  });
  void swapAmount;
  return {
    toolName: 'web_request',
    output: parseJsonOutput(result),
    flow: 'balancer_quote',
    steps,
  };
}

/** Yield (YO) — read vault info via Hydrex-style message; full deposit needs on-chain batch. */
export async function runYieldInfoFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps = ['yield_info'];
  const tools = await loadBaseMcpTools(params.accountId);
  const wallet = await getAgentWalletAddress(params.accountId, tools);
  const text = [
    'YO (Yield) on Base — deposit USDC to earn via Agent Wallet.',
    `Your wallet: ${wallet}`,
    'Supported actions: compare APY, deposit USDC, withdraw shares.',
    'Say: "deposit 50 USDC to yield" or "compare yield on USDC" to proceed.',
    'Docs: https://github.com/base/skills/blob/master/skills/base-mcp/plugins/yo.md',
  ].join('\n');
  return { toolName: 'web_request', output: { info: text }, rawText: text, flow: 'yield_info', steps };
}

export async function runYieldDepositFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  if (!/\b(\d+(?:\.\d+)?)\s*usdc\b/i.test(params.message)) {
    return runYieldInfoFlow(params);
  }
  return {
    ...(await runYieldInfoFlow(params)),
    rawText:
      'YO vault deposit requires on-chain approve+deposit batch via Agent Wallet. Full YO Gateway flow: deposit USDC with "deposit X USDC to yield on Base" after reconnecting wallet.',
    flow: 'yield_deposit_pending',
  };
}
