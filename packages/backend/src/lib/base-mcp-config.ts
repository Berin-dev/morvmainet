/** Base MCP — official remote server at mcp.base.org */

import { resolveSelfUrl } from './env';

export {
  BASE_MCP_PLUGINS,
  BASE_MCP_PLUGIN_CATEGORIES,
  getPluginsByCategory,
  getPluginById,
  detectPluginCategory,
  detectPluginId,
  type BaseMcpPluginDef,
  type BaseMcpPluginCategory,
} from './base-mcp-plugins';

export const BASE_MCP_SERVER_URL = process.env.BASE_MCP_SERVER_URL?.trim() || 'https://mcp.base.org';
export const BASE_MCP_MCP_ENDPOINT = `${BASE_MCP_SERVER_URL.replace(/\/$/, '')}/mcp`;

export const BASE_MCP_OAUTH_METADATA_URL = `${BASE_MCP_SERVER_URL}/.well-known/oauth-authorization-server`;
export const BASE_MCP_OAUTH_REGISTER_URL = `${BASE_MCP_SERVER_URL}/register`;

export const BASE_MCP_SCOPES = ['agent_wallet:transact', 'agent_wallet:escalate'] as const;

export function baseMcpOAuthRedirectUri(): string {
  const explicit = process.env.BASE_MCP_OAUTH_REDIRECT_URI?.trim();
  if (explicit) return explicit;
  return `${resolveSelfUrl()}/base-mcp/callback`;
}

export function legacyCoinbaseToolsEnabled(): boolean {
  return process.env.MORV_LEGACY_COINBASE_TOOLS === 'true';
}
