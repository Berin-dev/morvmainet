/**
 * Generic MCP passthrough — connect, list tools, call tool with optional x402 pay.
 */

import { createX402PaidFetchLegacy } from './x402-paid-fetch';
import {
  connectMcpServer,
  mcpEndpointCandidates,
  McpHttpClient,
  type McpToolDef,
} from './mcp-http-client';
import { validateMcpUrl } from './mcp-url-guard';
import { pickMcpToolHeuristic, pickMcpToolWithLlm } from './mcp-tool-picker';

export type McpPassthroughParams = {
  endpoint: string;
  toolName?: string;
  args?: Record<string, unknown>;
  prompt?: string;
  priceUsd?: number;
};

export type McpPassthroughResult = {
  endpoint: string;
  toolName: string;
  strategy?: string;
  toolsAvailable: number;
  output: unknown;
};

async function connectWithCandidates(
  endpoint: string,
  priceUsd?: number
): Promise<{ client: McpHttpClient; tools: McpToolDef[]; strategy: string; usedEndpoint: string }> {
  const paidFetch =
    priceUsd && priceUsd > 0 ? await createX402PaidFetchLegacy(priceUsd) : fetch;
  const candidates = mcpEndpointCandidates(endpoint);

  let lastError: string | undefined;
  for (const candidate of candidates) {
    const result = await connectMcpServer(candidate, paidFetch);
    if (result.connected) {
      return {
        client: result.client,
        tools: result.tools,
        strategy: result.strategy,
        usedEndpoint: candidate,
      };
    }
    lastError = result.lastError;
  }

  throw new Error(lastError ?? `Could not connect to MCP at ${endpoint}`);
}

export async function listMcpTools(endpoint: string, priceUsd?: number): Promise<{
  endpoint: string;
  tools: McpToolDef[];
  strategy: string;
}> {
  const validation = validateMcpUrl(endpoint);
  if (!validation.ok) throw new Error(validation.reason);

  const { tools, strategy, usedEndpoint } = await connectWithCandidates(validation.url, priceUsd);
  return { endpoint: usedEndpoint, tools, strategy };
}

export async function executeMcpPassthrough(params: McpPassthroughParams): Promise<McpPassthroughResult> {
  const validation = validateMcpUrl(params.endpoint);
  if (!validation.ok) throw new Error(validation.reason);

  const { client, tools, strategy, usedEndpoint } = await connectWithCandidates(
    validation.url,
    params.priceUsd
  );

  let toolName = params.toolName?.trim();
  let args = params.args ?? {};

  if (!toolName && params.prompt) {
    try {
      const pick = await pickMcpToolWithLlm(tools, params.prompt);
      toolName = pick.toolName;
      args = { ...pick.args, ...args };
    } catch {
      const pick = pickMcpToolHeuristic(tools, params.prompt);
      toolName = pick.toolName;
      args = { ...pick.args, ...args };
    }
  }

  if (!toolName) {
    if (tools.length === 1) {
      toolName = tools[0].name;
    } else {
      throw new Error(
        `toolName required — server has ${tools.length} tools: ${tools
          .slice(0, 8)
          .map((t) => t.name)
          .join(', ')}`
      );
    }
  }

  const output = await client.callTool(toolName, args);
  return {
    endpoint: usedEndpoint,
    toolName,
    strategy,
    toolsAvailable: tools.length,
    output,
  };
}
