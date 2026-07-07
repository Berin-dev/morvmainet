/**
 * Deploy plugin flows — Printr, Clawnch.
 */

import {
  callWebRequest,
  deriveTokenName,
  deriveTokenSymbol,
  getAgentWalletAddress,
  loadBaseMcpTools,
  parseJsonOutput,
  submitSendCalls,
  type PluginFlowResult,
} from './base-mcp-flow-utils';
import {
  base64CalldataToHex,
  decimalWeiToHex,
  imageUrlToRawBase64,
  stripCaipAddress,
} from './base-mcp-flow-helpers';
import { extractRequestId, pollRequestStatus } from './base-mcp-request-status';
import { callBaseMcpTool } from './base-mcp-client';
import { requireBaseMcpToolByRole } from './base-mcp-tool-resolver';

const PRINTR_API = 'https://api-preview.printr.money/v0';

export async function runPrintrLaunchFlow(params: {
  accountId: string;
  message: string;
  mediaUrl?: string;
}): Promise<PluginFlowResult> {
  const steps: string[] = ['get_wallets', 'printr_print', 'send_calls'];
  const tools = await loadBaseMcpTools(params.accountId);
  const wallet = await getAgentWalletAddress(params.accountId, tools);
  const symbol = deriveTokenSymbol(params.message);
  const name = deriveTokenName(params.message, symbol);
  const imageUrl = params.mediaUrl ?? params.message.match(/https?:\/\/\S+/i)?.[0];
  if (!imageUrl) throw new Error('PRINTR_IMAGE_REQUIRED');

  const image = await imageUrlToRawBase64(imageUrl);
  const spendUsd = params.message.match(/\$(\d+(?:\.\d+)?)/)?.[1] ?? '10';

  const raw = await callWebRequest(params.accountId, tools, {
    method: 'POST',
    url: `${PRINTR_API}/print`,
    body: JSON.stringify({
      creator_accounts: [`eip155:8453:${wallet}`],
      name,
      symbol,
      description: params.message.slice(0, 280),
      image,
      chains: ['eip155:8453'],
      initial_buy: { spend_usd: Number(spendUsd) },
      graduation_threshold_per_chain_usd: 15000,
    }),
  });
  const parsed = parseJsonOutput(raw);
  const payload = parsed?.payload as Record<string, unknown> | undefined;
  if (!payload) throw new Error('PRINTR_PRINT_FAILED');

  const to = stripCaipAddress(String(payload.to ?? ''));
  const calldataB64 = typeof payload.calldata === 'string' ? payload.calldata : '';
  const valueDec = String(payload.value ?? '0');
  const data = base64CalldataToHex(calldataB64);

  const submitted = await submitSendCalls(params.accountId, tools, {
    chain: 'base',
    calls: [{ to, value: decimalWeiToHex(valueDec), data }],
  });
  steps.push('get_request_status');
  const requestId = extractRequestId(submitted.output);
  const requestStatus = requestId
    ? await pollRequestStatus(params.accountId, tools, requestId)
    : undefined;

  return {
    toolName: submitted.toolName,
    output: { token_id: parsed?.token_id, tradeUrl: `https://app.printr.money/trade/${parsed?.token_id}`, requestStatus },
    rawText: submitted.rawText,
    approvalUrl: submitted.approvalUrl,
    flow: 'printr_launch',
    steps,
  };
}

export async function runPrintrQuoteFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps = ['printr_quote'];
  const tools = await loadBaseMcpTools(params.accountId);
  const spendUsd = params.message.match(/\$(\d+(?:\.\d+)?)/)?.[1] ?? '10';
  const raw = await callWebRequest(params.accountId, tools, {
    method: 'POST',
    url: `${PRINTR_API}/print/quote`,
    body: JSON.stringify({
      chains: ['eip155:8453'],
      initial_buy: { spend_usd: Number(spendUsd) },
      graduation_threshold_per_chain_usd: 15000,
    }),
  });
  const quote = parseJsonOutput(raw);
  return {
    toolName: 'web_request',
    output: quote,
    rawText: JSON.stringify(quote, null, 2),
    flow: 'printr_quote',
    steps,
  };
}

export async function runClawnchListFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps = ['clawnch_launches'];
  const tools = await loadBaseMcpTools(params.accountId);
  const sortVolume = /\b(volume|trending|top)\b/i.test(params.message);
  const url = sortVolume
    ? 'https://www.clawn.ch/api/tokens?sort=volume&prices=1&limit=10'
    : 'https://www.clawn.ch/api/launches?limit=10';
  const raw = await callWebRequest(params.accountId, tools, { method: 'GET', url });
  const parsed = parseJsonOutput(raw);
  return {
    toolName: 'web_request',
    output: parsed,
    rawText: JSON.stringify(parsed, null, 2),
    flow: sortVolume ? 'clawnch_tokens' : 'clawnch_launches',
    steps,
  };
}

export async function runClawnchDeployFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps: string[] = ['get_wallets', 'clawnch_prepare', 'send_calls'];
  const tools = await loadBaseMcpTools(params.accountId);
  const wallet = await getAgentWalletAddress(params.accountId, tools);
  const symbol = deriveTokenSymbol(params.message);
  const name = deriveTokenName(params.message, symbol);

  const qs = new URLSearchParams({
    from: wallet,
    name,
    symbol,
    description: params.message.slice(0, 200),
  });
  const raw = await callWebRequest(params.accountId, tools, {
    method: 'GET',
    url: `https://www.clawn.ch/api/prepare/deploy?${qs}`,
  });
  const parsed = parseJsonOutput(raw);
  const data = parsed?.data as Record<string, unknown> | undefined;
  if (!data || typeof data.to !== 'string' || typeof data.data !== 'string') {
    throw new Error('CLAWNCH_PREPARE_FAILED');
  }
  const submitted = await submitSendCalls(params.accountId, tools, {
    chain: 'base',
    calls: [{ to: data.to, value: String(data.value ?? '0x0'), data: data.data }],
  });
  return {
    toolName: submitted.toolName,
    output: parsed,
    rawText: submitted.rawText,
    approvalUrl: submitted.approvalUrl,
    flow: 'clawnch_deploy',
    steps,
  };
}

export async function runClawnchBuyFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps: string[] = ['clawnch_resolve', 'swap'];
  const tools = await loadBaseMcpTools(params.accountId);
  const tokenAddr =
    params.message.match(/\b(0x[a-fA-F0-9]{40})\b/i)?.[1] ??
    (await (async () => {
      const raw = await callWebRequest(params.accountId, tools, {
        method: 'GET',
        url: `https://www.clawn.ch/api/launches?limit=1`,
      });
      const parsed = parseJsonOutput(raw);
      const launches = parsed?.launches as Array<Record<string, unknown>> | undefined;
      const addr = launches?.[0]?.contractAddress;
      return typeof addr === 'string' ? addr : null;
    })());
  if (!tokenAddr) throw new Error('CLAWNCH_TOKEN_REQUIRED');

  const swapTool = requireBaseMcpToolByRole(tools, 'swap');
  const ethMatch = params.message.match(/\b(\d+(?:\.\d+)?)\s*eth\b/i);
  const result = await callBaseMcpTool({
    accountId: params.accountId,
    toolName: swapTool.name,
    args: {
      chain: 'base',
      fromAsset: 'ETH',
      toAsset: tokenAddr,
      amount: ethMatch?.[1] ?? '0.001',
      message: params.message,
    },
  });
  return { ...result, flow: 'clawnch_buy', steps };
}
