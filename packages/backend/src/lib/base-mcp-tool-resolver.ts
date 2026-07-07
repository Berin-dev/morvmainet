/**
 * Map user goals → real Base MCP tool names (from live tools/list or official docs).
 * Plugins are NOT MCP tools — they orchestrate web_request + send_calls/swap.
 */

import type { McpToolDef } from './mcp-http-client';

export type BaseMcpToolRole =
  | 'wallets'
  | 'balance'
  | 'send_calls'
  | 'swap'
  | 'send'
  | 'web_request'
  | 'request_status'
  | 'sign'
  | 'chain_rpc';

const ROLE_CANDIDATES: Record<BaseMcpToolRole, string[]> = {
  wallets: ['get_wallets', 'list_wallets', 'get_wallet'],
  balance: ['get_wallet_balance', 'get_balance', 'wallet_balance'],
  send_calls: ['send_calls', 'send_calls_batch', 'batch_calls'],
  swap: ['swap', 'swap_tokens', 'token_swap'],
  send: ['send', 'send_transaction', 'transfer'],
  web_request: ['web_request', 'http_request', 'fetch'],
  request_status: ['get_request_status', 'request_status', 'poll_request_status'],
  sign: ['sign', 'personal_sign', 'eth_sign'],
  chain_rpc: ['chain_rpc_request', 'eth_call', 'rpc_call'],
};

export function findBaseMcpToolByRole(
  tools: McpToolDef[],
  role: BaseMcpToolRole
): McpToolDef | undefined {
  const candidates = ROLE_CANDIDATES[role];
  for (const name of candidates) {
    const exact = tools.find((t) => t.name === name);
    if (exact) return exact;
  }
  for (const needle of candidates) {
    const fuzzy = tools.find((t) => t.name.toLowerCase().includes(needle.replace(/_/g, '')));
    if (fuzzy) return fuzzy;
  }
  return undefined;
}

export function requireBaseMcpToolByRole(tools: McpToolDef[], role: BaseMcpToolRole): McpToolDef {
  const tool = findBaseMcpToolByRole(tools, role);
  if (!tool) {
    throw new Error(`BASE_MCP_TOOL_MISSING:${role}`);
  }
  return tool;
}
