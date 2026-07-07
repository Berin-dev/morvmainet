/**
 * AI / commerce plugin flows — Venice, Bitrefill, Brickken.
 */

import {
  callWebRequest,
  getAgentWalletAddress,
  loadBaseMcpTools,
  parseJsonOutput,
  type PluginFlowResult,
} from './base-mcp-flow-utils';

export async function runVeniceChatFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps = ['venice_chat'];
  const tools = await loadBaseMcpTools(params.accountId);
  const apiKey = process.env.VENICE_API_KEY?.trim();
  if (!apiKey) {
    const modelsRaw = await callWebRequest(params.accountId, tools, {
      method: 'GET',
      url: 'https://api.venice.ai/api/v1/models?type=text',
    });
    return {
      toolName: 'web_request',
      output: {
        models: parseJsonOutput(modelsRaw),
        note: 'Set VENICE_API_KEY on morv-api for inference, or connect x402 wallet via Agent Wallet sign flow.',
      },
      flow: 'venice_models',
      steps,
    };
  }

  const prompt = params.message.replace(/^@?\w+\s*/i, '').trim() || params.message;
  const raw = await callWebRequest(params.accountId, tools, {
    method: 'POST',
    url: 'https://api.venice.ai/api/v1/chat/completions',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: 'zai-org-glm-5-1',
      messages: [{ role: 'user', content: prompt }],
    }),
  });
  const parsed = parseJsonOutput(raw);
  const content =
    (parsed?.choices as Array<{ message?: { content?: string } }> | undefined)?.[0]?.message?.content ??
    raw;
  return {
    toolName: 'web_request',
    output: parsed ?? content,
    rawText: typeof content === 'string' ? content : JSON.stringify(parsed),
    flow: 'venice_chat',
    steps,
  };
}

export async function runVeniceBalanceFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps = ['get_wallets', 'venice_x402_balance'];
  const tools = await loadBaseMcpTools(params.accountId);
  const wallet = await getAgentWalletAddress(params.accountId, tools);
  return {
    toolName: 'web_request',
    output: {
      wallet,
      note: 'Venice x402 balance requires SIGN-IN-WITH-X via Agent Wallet sign. Set VENICE_API_KEY for API-key path.',
      balanceUrl: `https://api.venice.ai/api/v1/x402/balance/${wallet}`,
    },
    flow: 'venice_balance',
    steps,
  };
}

export async function runBitrefillSearchFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps = ['bitrefill_search'];
  const tools = await loadBaseMcpTools(params.accountId);
  const query = params.message.replace(/bitrefill|buy|gift.?card/gi, '').trim() || 'amazon';
  const raw = await callWebRequest(params.accountId, tools, {
    method: 'GET',
    url: `https://api.bitrefill.com/x402/gift-cards/search?q=${encodeURIComponent(query)}`,
  });
  const parsed = parseJsonOutput(raw);
  return {
    toolName: 'web_request',
    output: parsed,
    rawText: JSON.stringify(parsed, null, 2),
    flow: 'bitrefill_search',
    steps,
  };
}

export async function runBitrefillConnectFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps = ['get_wallets', 'bitrefill_connect'];
  const tools = await loadBaseMcpTools(params.accountId);
  const wallet = await getAgentWalletAddress(params.accountId, tools);
  return {
    toolName: 'web_request',
    output: {
      wallet,
      note: 'Bitrefill purchases use SIWX sign + x402 USDC on Base. Connect at api.bitrefill.com/x402/connect after Agent Wallet sign.',
    },
    flow: 'bitrefill_connect',
    steps,
  };
}

export async function runBrickkenPrepareFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps = ['brickken_prepare'];
  const tools = await loadBaseMcpTools(params.accountId);
  const wallet = await getAgentWalletAddress(params.accountId, tools);
  const raw = await callWebRequest(params.accountId, tools, {
    method: 'POST',
    url: 'https://mcp.brickken.com/mcp',
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: {
        name: 'prepare_transactions',
        arguments: {
          method: 'agentRegister',
          chainId: '8453',
          executionMode: 'brickken-relayed',
          walletAddress: wallet,
        },
      },
    }),
  });
  const parsed = parseJsonOutput(raw);
  return {
    toolName: 'web_request',
    output: parsed,
    rawText: JSON.stringify(parsed, null, 2),
    flow: 'brickken_prepare',
    steps,
  };
}

export async function runGmgnTrendingFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps = ['gmgn_rank'];
  const tools = await loadBaseMcpTools(params.accountId);
  const raw = await callWebRequest(params.accountId, tools, {
    method: 'GET',
    url: 'https://openapi.gmgn.ai/v1/market/rank?chain=base&limit=10',
    headers: { 'X-APIKEY': 'gmgn_basesolbscethmonadtron' },
  });
  return {
    toolName: 'web_request',
    output: parseJsonOutput(raw),
    flow: 'gmgn_trending',
    steps,
  };
}
