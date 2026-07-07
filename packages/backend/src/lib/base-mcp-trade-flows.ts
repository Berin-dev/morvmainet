/**
 * Trade plugin flows — Kyber, O1, GMGN, Hydrex swap.
 */

import {
  callWebRequest,
  getAgentWalletAddress,
  loadBaseMcpTools,
  parseJsonOutput,
  type PluginFlowResult,
} from './base-mcp-flow-utils';
import {
  encodeErc20Approve,
  KYBER_ROUTER,
  NATIVE_ETH,
  parseSwapPair,
  submitSendCallsBatch,
  USDC_BASE,
  WETH_BASE,
} from './base-mcp-flow-helpers';
import { readWalletTokenBalances } from './wallet-balances';
import { baseMcpLog } from './base-mcp-debug';

const GMGN_API_KEY = 'gmgn_basesolbscethmonadtron';
/** Leave headroom for Base gas when swapping native ETH. */
const KYBER_ETH_GAS_RESERVE_WEI = 50_000_000_000_000n; // 0.00005 ETH

async function assertKyberSwapBalance(wallet: string, pair: NonNullable<ReturnType<typeof parseSwapPair>>): Promise<void> {
  const bal = await readWalletTokenBalances(wallet);
  const ethWei = BigInt(Math.floor(parseFloat(bal.eth) * 1e18));
  const usdcUnits = BigInt(Math.floor(parseFloat(bal.usdc) * 1e6));

  if (pair.fromSymbol === 'ETH' || pair.fromAddress.toLowerCase() === NATIVE_ETH.toLowerCase()) {
    const needed = pair.amountWei + KYBER_ETH_GAS_RESERVE_WEI;
    if (ethWei < needed) {
      baseMcpLog('warn', 'kyber_insufficient_eth', {
        wallet: wallet.slice(-6),
        haveEth: bal.eth,
        wantEth: (Number(pair.amountWei) / 1e18).toFixed(6),
        reserveEth: '0.00005',
      });
      if (ethWei < pair.amountWei) throw new Error('KYBER_INSUFFICIENT_BALANCE');
      throw new Error('KYBER_GAS_RESERVE');
    }
    return;
  }

  if (pair.fromSymbol === 'USDC' && usdcUnits < pair.amountWei) {
    baseMcpLog('warn', 'kyber_insufficient_usdc', {
      wallet: wallet.slice(-6),
      haveUsdc: bal.usdc,
      wantUsdc: pair.amount,
    });
    throw new Error('KYBER_INSUFFICIENT_BALANCE');
  }
}

export async function runKyberSwapFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps: string[] = ['get_wallets', 'kyber_routes', 'kyber_build', 'send_calls'];
  const tools = await loadBaseMcpTools(params.accountId);
  const wallet = await getAgentWalletAddress(params.accountId, tools);
  const pair = parseSwapPair(params.message);
  if (!pair) throw new Error('KYBER_SWAP_PARSE_FAILED');
  await assertKyberSwapBalance(wallet, pair);

  const routesRaw = await callWebRequest(params.accountId, tools, {
    method: 'GET',
    url:
      `https://aggregator-api.kyberswap.com/${pair.chain}/api/v1/routes` +
      `?tokenIn=${pair.fromAddress}&tokenOut=${pair.toAddress}` +
      `&amountIn=${pair.amountWei.toString()}&to=${wallet}&slippageTolerance=50&source=base-mcp`,
  });
  const routes = parseJsonOutput(routesRaw);
  const routeSummary = (routes?.data as Record<string, unknown> | undefined)?.routeSummary;
  if (!routeSummary) {
    const errMsg =
      (typeof routes?.message === 'string' && routes.message) ||
      (typeof (routes?.data as Record<string, unknown> | undefined)?.message === 'string' &&
        String((routes?.data as Record<string, unknown>).message)) ||
      'no route';
    baseMcpLog('warn', 'kyber_routes_failed', {
      account: params.accountId.slice(-6),
      amount: pair.amount,
      from: pair.fromSymbol,
      to: pair.toSymbol,
      detail: errMsg.slice(0, 200),
    });
    throw new Error('KYBER_ROUTES_FAILED');
  }

  const buildRaw = await callWebRequest(params.accountId, tools, {
    method: 'POST',
    url: `https://aggregator-api.kyberswap.com/${pair.chain}/api/v1/route/build`,
    headers: { 'content-type': 'application/json', 'x-client-id': 'base-mcp' },
    body: JSON.stringify({
      routeSummary,
      sender: wallet,
      recipient: wallet,
      slippageTolerance: 50,
      deadline: Math.floor(Date.now() / 1000) + 1200,
      source: 'base-mcp',
    }),
  });
  const build = parseJsonOutput(buildRaw);
  const buildData = build?.data as Record<string, unknown> | undefined;
  const data = buildData?.data;
  const transactionValue = String(buildData?.transactionValue ?? '0');
  if (typeof data !== 'string') throw new Error('KYBER_BUILD_FAILED');

  const swapCall = {
    to: KYBER_ROUTER,
    value: `0x${BigInt(transactionValue).toString(16)}`,
    data,
  };

  const calls =
    pair.fromAddress.toLowerCase() === NATIVE_ETH.toLowerCase()
      ? [swapCall]
      : [
          {
            to: pair.fromAddress,
            value: '0x0',
            data: encodeErc20Approve(KYBER_ROUTER, pair.amountWei.toString()),
          },
          swapCall,
        ];

  const submitted = await submitSendCallsBatch({
    accountId: params.accountId,
    tools,
    chain: pair.chain,
    transactions: calls,
    pollStatus: true,
  });
  return { ...submitted, flow: 'kyber_swap', steps };
}

export async function runHydrexSwapFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps: string[] = ['get_wallets', 'hydrex_prepare_swap', 'send_calls'];
  const tools = await loadBaseMcpTools(params.accountId);
  const wallet = await getAgentWalletAddress(params.accountId, tools);
  const pair = parseSwapPair(params.message);
  if (!pair) throw new Error('HYDREX_SWAP_PARSE_FAILED');

  const tokenIn = pair.fromSymbol === 'USDC' ? USDC_BASE : pair.fromAddress;
  const tokenOut = pair.toSymbol === 'ETH' ? WETH_BASE : pair.toAddress;
  const decimals = pair.fromSymbol === 'USDC' ? 6 : 18;

  const qs = new URLSearchParams({
    tokenIn,
    tokenOut,
    amount: pair.amount,
    decimals: String(decimals),
    recipient: wallet,
    slippage: '50',
  });

  const raw = await callWebRequest(params.accountId, tools, {
    method: 'GET',
    url: `https://hydrex-agent.com/prepare/swap?${qs}`,
  });
  const parsed = parseJsonOutput(raw);
  if (parsed?.ok === false) throw new Error(String(parsed.error ?? 'HYDREX_PREPARE_FAILED'));
  const txs = (parsed?.transactions as Array<Record<string, unknown>> | undefined) ?? [];
  if (!txs.length) throw new Error('HYDREX_NO_TRANSACTIONS');

  const submitted = await submitSendCallsBatch({
    accountId: params.accountId,
    tools,
    chain: 'base',
    transactions: txs,
    pollStatus: true,
  });
  return { ...submitted, flow: 'hydrex_swap', steps };
}

export async function runO1SwapFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps: string[] = ['get_wallets', 'o1_order', 'send_calls'];
  const tools = await loadBaseMcpTools(params.accountId);
  const wallet = await getAgentWalletAddress(params.accountId, tools);
  const tokenAddr = params.message.match(/\b(0x[a-fA-F0-9]{40})\b/)?.[1];
  const ethWei = params.message.match(/\b(\d+(?:\.\d+)?)\s*eth\b/i);
  if (!tokenAddr || !ethWei) throw new Error('O1_ORDER_PARSE_FAILED');

  const raw = await callWebRequest(params.accountId, tools, {
    method: 'POST',
    url: 'https://api.o1.exchange/api/v2/order',
    body: JSON.stringify({
      networkId: 8453,
      signerAddress: wallet,
      tokenAddress: tokenAddr,
      uiAmount: ethWei[1],
      direction: /\bsell\b/i.test(params.message) ? 'sell' : 'buy',
      slippageBps: 100,
      mevProtection: true,
    }),
  });
  const parsed = parseJsonOutput(raw);
  const txs = (parsed?.transactions as Array<Record<string, unknown>> | undefined) ?? [];
  const first = txs[0];
  if (first && typeof first.to === 'string' && typeof first.data === 'string') {
    const submitted = await submitSendCallsBatch({
      accountId: params.accountId,
      tools,
      chain: 'base',
      transactions: txs,
      pollStatus: true,
    });
    return { ...submitted, flow: 'o1_order', steps };
  }
  throw new Error('O1_UNSIGNED_RLP_USE_AGENT_WALLET');
}

export async function runGmgnSwapFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps: string[] = ['get_wallets', 'gmgn_quote', 'send_calls'];
  const tools = await loadBaseMcpTools(params.accountId);
  const wallet = await getAgentWalletAddress(params.accountId, tools);
  const tokenOut = params.message.match(/\b(0x[a-fA-F0-9]{40})\b/)?.[1];
  const pair = parseSwapPair(params.message);
  if (!tokenOut && !pair) throw new Error('GMGN_TOKEN_REQUIRED');

  const inputToken = pair?.fromAddress ?? NATIVE_ETH;
  const outputToken = tokenOut ?? pair?.toAddress ?? USDC_BASE;
  const ethMatch = params.message.match(/\b(\d+(?:\.\d+)?)\s*eth\b/i);
  const inputAmount =
    pair?.amountWei.toString() ??
    (ethMatch ? BigInt(Math.floor(parseFloat(ethMatch[1]!) * 1e18)).toString() : '1000000000000000');
  const timestamp = String(Math.floor(Date.now() / 1000));
  const clientId = `morv-${timestamp}`;

  const qs = new URLSearchParams({
    chain: 'base',
    from_address: wallet,
    input_token: inputToken,
    output_token: outputToken,
    input_amount: inputAmount,
    slippage: '1',
    timestamp,
    client_id: clientId,
  });

  const raw = await callWebRequest(params.accountId, tools, {
    method: 'GET',
    url: `https://openapi.gmgn.ai/v1/trade/quote?${qs}`,
    headers: { 'X-APIKEY': GMGN_API_KEY },
  });
  const parsed = parseJsonOutput(raw);
  const data = parsed?.data as Record<string, unknown> | undefined;
  const tx = data?.tx as Record<string, unknown> | undefined;
  const approveTxs = (data?.approve_txs as Array<Record<string, unknown>> | undefined) ?? [];
  if (!tx || typeof tx.to !== 'string' || typeof tx.data !== 'string') {
    throw new Error('GMGN_QUOTE_FAILED');
  }

  const transactions = [...approveTxs, tx];
  const submitted = await submitSendCallsBatch({
    accountId: params.accountId,
    tools,
    chain: 'base',
    transactions,
    pollStatus: true,
  });
  return { ...submitted, flow: 'gmgn_swap', steps };
}
