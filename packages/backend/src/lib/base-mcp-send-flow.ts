/**
 * Base MCP send / transfer flow.
 */

import { callBaseMcpTool } from './base-mcp-client';
import { requireBaseMcpToolByRole } from './base-mcp-tool-resolver';
import {
  getAgentWalletAddress,
  loadBaseMcpTools,
  type PluginFlowResult,
} from './base-mcp-flow-utils';
import { extractRequestId, pollRequestStatus } from './base-mcp-request-status';
import { parseEthAmountWei, parseUsdcAmountUnits, USDC_BASE } from './base-mcp-flow-helpers';

function parseSendIntent(message: string): Record<string, unknown> | null {
  const toMatch = message.match(/\b(?:to|send\s+to)\s+(0x[a-fA-F0-9]{40})\b/i);
  const to = toMatch?.[1];
  if (!to) return null;

  const ethWei = parseEthAmountWei(message);
  if (ethWei != null) {
    return { chain: 'base', to, value: `0x${ethWei.toString(16)}`, asset: 'ETH', amount: ethWei.toString() };
  }

  const usdc = parseUsdcAmountUnits(message);
  if (usdc != null) {
    return {
      chain: 'base',
      to,
      token: USDC_BASE,
      amount: usdc.toString(),
      asset: 'USDC',
    };
  }

  return { chain: 'base', to, message, prompt: message };
}

export async function runBaseMcpSendFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps = ['get_wallets', 'send'];
  const tools = await loadBaseMcpTools(params.accountId);
  await getAgentWalletAddress(params.accountId, tools);
  const sendTool = requireBaseMcpToolByRole(tools, 'send');
  const args = parseSendIntent(params.message) ?? {
    chain: 'base',
    message: params.message,
    prompt: params.message,
  };

  const result = await callBaseMcpTool({
    accountId: params.accountId,
    toolName: sendTool.name,
    args,
  });

  const requestId = extractRequestId(result.output);
  let requestStatus: unknown;
  if (requestId) {
    steps.push('get_request_status');
    requestStatus = await pollRequestStatus(params.accountId, tools, requestId, { maxAttempts: 6 });
  }

  return {
    ...result,
    flow: 'base_send',
    steps,
    output: { ...((result.output as object) ?? {}), requestStatus },
  };
}
