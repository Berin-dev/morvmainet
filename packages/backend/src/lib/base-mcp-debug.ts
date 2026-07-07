/**
 * Structured Base MCP debug logs for Railway — set MORV_BASE_MCP_DEBUG=0 to silence debug lines.
 */

function enabled(): boolean {
  const v = process.env.MORV_BASE_MCP_DEBUG?.trim().toLowerCase();
  if (v === '0' || v === 'false' || v === 'off') return false;
  return true;
}

function shortAccount(accountId: string): string {
  if (accountId.length <= 8) return accountId;
  return `…${accountId.slice(-6)}`;
}

export type BaseMcpLogLevel = 'debug' | 'info' | 'warn' | 'error';

export function baseMcpLog(
  level: BaseMcpLogLevel,
  event: string,
  fields: Record<string, unknown> = {}
): void {
  if (!enabled() && level === 'debug') return;

  const line = JSON.stringify({
    ts: new Date().toISOString(),
    scope: 'BaseMCP',
    event,
    ...fields,
  });

  if (level === 'error') console.error(line);
  else if (level === 'warn') console.warn(line);
  else console.log(line);
}

export function logPluginFlowStart(params: {
  accountId: string;
  pluginId: string;
  flow?: string;
  messagePreview: string;
}): void {
  baseMcpLog('info', 'plugin_flow_start', {
    account: shortAccount(params.accountId),
    pluginId: params.pluginId,
    flow: params.flow,
    message: params.messagePreview.slice(0, 120),
  });
}

export function logPluginFlowEnd(params: {
  accountId: string;
  pluginId: string;
  flow: string;
  ok: boolean;
  approvalUrl?: boolean;
  ms: number;
}): void {
  baseMcpLog(params.ok ? 'info' : 'error', 'plugin_flow_end', {
    account: shortAccount(params.accountId),
    pluginId: params.pluginId,
    flow: params.flow,
    ok: params.ok,
    hasApproval: Boolean(params.approvalUrl),
    ms: params.ms,
  });
}

export function logPluginFlowError(params: {
  accountId: string;
  pluginId: string;
  step: string;
  err: unknown;
}): void {
  const msg = params.err instanceof Error ? params.err.message : String(params.err);
  baseMcpLog('error', 'plugin_flow_error', {
    account: shortAccount(params.accountId),
    pluginId: params.pluginId,
    step: params.step,
    error: msg.slice(0, 500),
  });
}

export function logWebRequest(params: {
  accountId: string;
  via: 'mcp' | 'direct' | 'mcp_then_direct';
  method: string;
  url: string;
  ok: boolean;
  status?: number;
  error?: string;
  ms?: number;
}): void {
  baseMcpLog(params.ok ? 'debug' : 'warn', 'web_request', {
    account: shortAccount(params.accountId),
    via: params.via,
    method: params.method,
    host: safeHost(params.url),
    path: safePath(params.url),
    ok: params.ok,
    status: params.status,
    error: params.error?.slice(0, 200),
    ms: params.ms,
  });
}

export function logMcpTool(params: {
  accountId: string;
  tool: string;
  ok: boolean;
  error?: string;
  hasApproval?: boolean;
  ms?: number;
}): void {
  baseMcpLog(params.ok ? 'debug' : 'warn', 'mcp_tool', {
    account: shortAccount(params.accountId),
    tool: params.tool,
    ok: params.ok,
    hasApproval: params.hasApproval,
    error: params.error?.slice(0, 200),
    ms: params.ms,
  });
}

function safeHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return 'invalid';
  }
}

function safePath(url: string): string {
  try {
    return new URL(url).pathname.slice(0, 80);
  } catch {
    return '';
  }
}
