/**
 * Base MCP native swap tool flow.
 */

import { callBaseMcpTool } from './base-mcp-client';
import { requireBaseMcpToolByRole } from './base-mcp-tool-resolver';
import { loadBaseMcpTools, type PluginFlowResult } from './base-mcp-flow-utils';

function parseSwapArgs(message: string): Record<string, unknown> {
  const lower = message.toLowerCase();
  const args: Record<string, unknown> = { chain: 'base', message, prompt: message };

  const ethMatch = message.match(/\b(\d+(?:\.\d+)?)\s*eth\b/i);
  const usdcMatch = message.match(/\b(\d+(?:\.\d+)?)\s*usdc\b/i);

  if (/\b(usdc.*eth|eth.*usdc)\b/i.test(lower)) {
    if (/\bswap\s+(\d+(?:\.\d+)?)\s*usdc\s+(?:to|for)\s+eth\b/i.test(lower) && usdcMatch) {
      args.fromAsset = 'USDC';
      args.toAsset = 'ETH';
      args.amount = usdcMatch[1];
    } else if (ethMatch) {
      args.fromAsset = 'ETH';
      args.toAsset = 'USDC';
      args.amount = ethMatch[1];
    }
  } else if (ethMatch) {
    args.fromAsset = 'ETH';
    args.amount = ethMatch[1];
  } else if (usdcMatch) {
    args.fromAsset = 'USDC';
    args.amount = usdcMatch[1];
  }

  return args;
}

export async function runBaseMcpSwapFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps = ['resolve_swap', 'swap'];
  const tools = await loadBaseMcpTools(params.accountId);
  const swapTool = requireBaseMcpToolByRole(tools, 'swap');
  const args = parseSwapArgs(params.message);

  const result = await callBaseMcpTool({
    accountId: params.accountId,
    toolName: swapTool.name,
    args,
  });

  return {
    ...result,
    flow: 'base_swap',
    steps,
  };
}
