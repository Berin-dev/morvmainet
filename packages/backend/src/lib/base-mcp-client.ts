/**
 * Authenticated Base MCP client (mcp.base.org) — per-user OAuth bearer token.
 */

import { McpHttpClient, McpProtocolError, type McpClientOptions, type McpToolDef } from './mcp-http-client';
import { BASE_MCP_MCP_ENDPOINT } from './base-mcp-config';
import {
  getBaseMcpConnection,
  upsertBaseMcpConnection,
  deleteBaseMcpConnection,
  updateBaseMcpWalletAddress,
  type BaseMcpConnectionRow,
} from './base-mcp-store';
import { refreshAccessToken } from './base-mcp-oauth';
import { getPluginById, type BaseMcpPluginDef, type BaseMcpPluginCategory } from './base-mcp-plugins';
import { looksLikeInfraToolError } from './agent-friendly';
import { findBaseMcpToolByRole } from './base-mcp-tool-resolver';
import { runBaseMcpPluginFlow } from './base-mcp-plugin-flows';
import { logMcpTool } from './base-mcp-debug';

export type BaseMcpCallResult = {
  toolName: string;
  output: unknown;
  approvalUrl?: string;
  rawText?: string;
};

const toolCache = new Map<string, { tools: McpToolDef[]; at: number }>();
const CACHE_TTL_MS = 5 * 60 * 1000;

export function clearBaseMcpToolCache(accountId?: string): void {
  if (accountId) toolCache.delete(accountId);
  else toolCache.clear();
}

function bearerFetch(accessToken: string): typeof fetch {
  return ((input: string | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    headers.set('Authorization', `Bearer ${accessToken}`);
    return fetch(input, { ...init, headers });
  }) as typeof fetch;
}

function extractApprovalUrl(output: unknown): string | undefined {
  if (!output) return undefined;
  const text = typeof output === 'string' ? output : JSON.stringify(output);
  const match = text.match(/https?:\/\/[^\s"'<>]+(?:approve|account|wallet)[^\s"'<>]*/i);
  if (match) return match[0];
  const generic = text.match(/https?:\/\/[^\s"'<>]{20,}/);
  return generic?.[0];
}

function outputToText(output: unknown): string {
  if (typeof output === 'string') return output;
  if (output && typeof output === 'object') {
    const o = output as Record<string, unknown>;
    if (typeof o.message === 'string') return o.message;
    if (typeof o.text === 'string') return o.text;
  }
  try {
    return JSON.stringify(output, null, 2);
  } catch {
    return String(output);
  }
}

export class AgentWalletReconnectRequiredError extends Error {
  constructor() {
    super('AGENT_WALLET_RECONNECT_REQUIRED');
    this.name = 'AgentWalletReconnectRequiredError';
  }
}

function isOAuthInvalidGrant(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return msg.includes('invalid_grant') || msg.includes('refresh_token invalid');
}

const refreshInFlight = new Map<string, Promise<string>>();

async function refreshTokenOnce(row: BaseMcpConnectionRow): Promise<string> {
  const latest = (await getBaseMcpConnection(row.account_id)) ?? row;
  const now = Date.now() / 1000;
  const stillFresh = latest.expires_at != null && latest.expires_at - now > 120;
  if (stillFresh) return latest.access_token;

  const refreshToken = latest.refresh_token;
  if (!refreshToken) throw new AgentWalletReconnectRequiredError();

  try {
    const tokens = await refreshAccessToken({
      refreshToken,
      clientId: latest.client_id,
    });

    const expiresAt = tokens.expires_in ? now + tokens.expires_in : null;
    await upsertBaseMcpConnection({
      account_id: latest.account_id,
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token ?? latest.refresh_token,
      expires_at: expiresAt,
      scopes: tokens.scope ?? latest.scopes,
      wallet_address: latest.wallet_address,
      client_id: latest.client_id,
    });

    return tokens.access_token;
  } catch (err) {
    const stillValid = latest.expires_at != null && latest.expires_at > now + 5;
    if (stillValid && !isOAuthInvalidGrant(err)) {
      console.warn('[Base MCP] refresh failed — using access token until expiry');
      return latest.access_token;
    }

    console.warn('[Base MCP] session expired — reconnect required:', err instanceof Error ? err.message : err);
    toolCache.delete(latest.account_id);
    if (isOAuthInvalidGrant(err)) {
      await deleteBaseMcpConnection(latest.account_id);
    }
    throw new AgentWalletReconnectRequiredError();
  }
}

async function ensureFreshToken(row: BaseMcpConnectionRow): Promise<string> {
  const now = Date.now() / 1000;
  const expired = row.expires_at != null && row.expires_at <= now;
  const expiresSoon = row.expires_at != null && row.expires_at - now < 120;
  const shouldRefresh = Boolean(row.refresh_token && (expired || expiresSoon));

  if (expired && !row.refresh_token) {
    throw new AgentWalletReconnectRequiredError();
  }

  if (!shouldRefresh) return row.access_token;

  const existing = refreshInFlight.get(row.account_id);
  if (existing) return existing;

  const job = refreshTokenOnce(row).finally(() => {
    refreshInFlight.delete(row.account_id);
  });
  refreshInFlight.set(row.account_id, job);
  return job;
}

export async function getBaseMcpAccessToken(accountId: string): Promise<string | null> {
  const row = await getBaseMcpConnection(accountId);
  if (!row) return null;
  try {
    return await ensureFreshToken(row);
  } catch (err) {
    if (err instanceof AgentWalletReconnectRequiredError) return null;
    throw err;
  }
}

export async function requireBaseMcpAccessToken(accountId: string): Promise<string> {
  const row = await getBaseMcpConnection(accountId);
  if (!row) throw new AgentWalletReconnectRequiredError();
  return ensureFreshToken(row);
}

const BASE_MCP_CLIENT_STRATEGIES: McpClientOptions[] = [
  { mode: 'stateless-latest', headerMode: 'minimal' },
  { mode: 'session-fallback', headerMode: 'minimal' },
];

async function withBaseMcpClient<T>(token: string, fn: (client: McpHttpClient) => Promise<T>): Promise<T> {
  let lastErr: unknown;
  for (const strategy of BASE_MCP_CLIENT_STRATEGIES) {
    try {
      const client = new McpHttpClient(BASE_MCP_MCP_ENDPOINT, bearerFetch(token), strategy);
      return await fn(client);
    } catch (err) {
      if (err instanceof AgentWalletReconnectRequiredError) throw err;
      lastErr = err;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

export async function listBaseMcpToolsForAccount(accountId: string): Promise<McpToolDef[]> {
  const cached = toolCache.get(accountId);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.tools;

  const token = await requireBaseMcpAccessToken(accountId);

  return withBaseMcpClient(token, async (client) => {
    const tools = await client.listTools();
    toolCache.set(accountId, { tools, at: Date.now() });
    return tools;
  });
}

const TEXT_ARG_KEYS = ['message', 'query', 'prompt', 'input', 'text', 'request', 'content'] as const;

/** Never stuff free-text into structured MCP fields (HTTP verb, chain, etc.). */
const STRUCTURED_ARG_DEFAULTS: Record<string, unknown> = {
  chain: 'base',
  network: 'base',
  chain_id: 'base',
  chainId: 8453,
  method: 'POST',
  http_method: 'POST',
  httpMethod: 'POST',
};

const NON_TEXT_ARG_KEYS = new Set([
  'method',
  'http_method',
  'httpMethod',
  'verb',
  'chain',
  'network',
  'chain_id',
  'chainId',
  'url',
  'uri',
  'endpoint',
  'href',
]);

/** Morv-invented tool names that do not exist on mcp.base.org */
export const FABRICATED_BASE_MCP_TOOLS = new Set([
  'invoke_plugin',
  'agent_wallet_query',
  'swap_tokens',
  'get_wallet_balance',
  'send_transaction',
]);

const WEB_REQUEST_ALLOWLIST_HOSTS = [
  'api.opensea.io',
  'mcp.flaunch.gg',
  'docs.base.org',
  'raw.githubusercontent.com',
  'aggregator-api.kyberswap.com',
  'token-api.kyberswap.com',
  'api.o1.exchange',
  'api-preview.printr.money',
  'api.bitrefill.com',
  'www.clawn.ch',
  'hydrex-agent.com',
  'openapi.gmgn.ai',
  'mcp.brickken.com',
  'api.venice.ai',
  'api-v3.balancer.fi',
];

export function isAllowlistedWebRequestUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return WEB_REQUEST_ALLOWLIST_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

function assertWebRequestUrlAllowed(url: string): void {
  if (!isAllowlistedWebRequestUrl(url)) throw new Error('BASE_MCP_WEB_HOST_BLOCKED');
}
function extractHttpUrlFromText(text: string): string | undefined {
  const m = text.match(/https?:\/\/[^\s"'<>]+/i);
  return m?.[0];
}

function extractHttpUrlFromArgs(raw: Record<string, unknown>): string | undefined {
  for (const key of ['url', 'message', 'prompt', 'query', 'text', 'input']) {
    const v = raw[key];
    if (typeof v === 'string') {
      const u = extractHttpUrlFromText(v);
      if (u) return u;
    }
  }
  return undefined;
}

export function detectToolOutputFailure(output: unknown): boolean {
  const text =
    typeof output === 'string' ? output : output == null ? '' : JSON.stringify(output);
  return looksLikeInfraToolError(text);
}

function isTextLikeSchemaKey(key: string, props: Record<string, unknown>): boolean {
  if (NON_TEXT_ARG_KEYS.has(key)) return false;
  if (TEXT_ARG_KEYS.includes(key as (typeof TEXT_ARG_KEYS)[number])) return true;
  const prop = props[key] as { type?: string; enum?: unknown[] } | undefined;
  if (prop?.enum?.length) return false;
  return prop?.type === 'string' && !(key in STRUCTURED_ARG_DEFAULTS);
}

/** Collapse Morv-internal args into schema-valid keys for Base MCP tools. */
export function filterArgsToSchema(
  tool: McpToolDef | undefined,
  raw: Record<string, unknown>
): Record<string, unknown> {
  const props = (tool?.inputSchema?.properties ?? {}) as Record<string, unknown>;
  const propKeys = Object.keys(props);
  if (!propKeys.length) {
    const text = pickIntentText(raw);
    return text ? { message: text } : {};
  }

  const out: Record<string, unknown> = {};
  for (const key of propKeys) {
    if (raw[key] === undefined || raw[key] === null) continue;
    if (NON_TEXT_ARG_KEYS.has(key) && key in STRUCTURED_ARG_DEFAULTS) {
      const v = String(raw[key]).toUpperCase();
      if (key === 'method' || key === 'http_method' || key === 'httpMethod') {
        out[key] = v === 'GET' || v === 'POST' ? v : STRUCTURED_ARG_DEFAULTS[key];
      } else {
        out[key] = STRUCTURED_ARG_DEFAULTS[key];
      }
      continue;
    }
    out[key] = raw[key];
  }

  const textKey =
    TEXT_ARG_KEYS.find((k) => propKeys.includes(k)) ??
    propKeys.find((k) => isTextLikeSchemaKey(k, props));
  const intentText = pickIntentText(raw);

  if (textKey && intentText && out[textKey] === undefined) {
    out[textKey] = intentText;
  }

  for (const key of tool?.inputSchema?.required ?? []) {
    if (out[key] !== undefined) continue;
    if (key in STRUCTURED_ARG_DEFAULTS) {
      out[key] = STRUCTURED_ARG_DEFAULTS[key];
      continue;
    }
    if ((key === 'url' || key === 'uri' || key === 'endpoint') && intentText) {
      const url = extractHttpUrlFromArgs(raw) ?? extractHttpUrlFromText(intentText);
      if (url) {
        out[key] = url;
        continue;
      }
    }
    if (textKey && intentText && isTextLikeSchemaKey(key, props)) {
      out[key] = intentText;
    }
  }

  if (out.chain !== undefined && propKeys.includes('network') && out.network === undefined) {
    out.network = STRUCTURED_ARG_DEFAULTS.network;
  }

  return out;
}

/** Shape args for live Base MCP `web_request` JSON schema (body object vs string, no extra keys). */
export function buildWebRequestArgs(
  tool: McpToolDef | undefined,
  params: {
    method: 'GET' | 'POST';
    url: string;
    body?: string;
    headers?: Record<string, string>;
  }
): Record<string, unknown> {
  const props = (tool?.inputSchema?.properties ?? {}) as Record<string, { type?: string }>;
  const raw: Record<string, unknown> = {
    method: params.method,
    url: params.url,
  };

  if (params.body) {
    const bodyProp = props.body;
    if (bodyProp?.type === 'object') {
      try {
        raw.body = JSON.parse(params.body) as unknown;
      } catch {
        raw.body = params.body;
      }
    } else if ('body' in props) {
      raw.body = params.body;
    } else if ('json' in props) {
      const jsonProp = props.json;
      raw.json =
        jsonProp?.type === 'object'
          ? (JSON.parse(params.body) as unknown)
          : params.body;
    } else if ('data' in props) {
      const dataProp = props.data;
      raw.data =
        dataProp?.type === 'object'
          ? (JSON.parse(params.body) as unknown)
          : params.body;
    } else if ('payload' in props) {
      const payloadProp = props.payload;
      raw.payload =
        payloadProp?.type === 'object'
          ? (JSON.parse(params.body) as unknown)
          : params.body;
    } else {
      raw.body = params.body;
    }
  }

  if (params.headers && 'headers' in props) {
    raw.headers = params.headers;
  }

  return filterArgsToSchema(tool, raw);
}

function pickIntentText(raw: Record<string, unknown>): string {
  for (const key of ['message', 'prompt', 'query', 'text', 'input']) {
    const v = raw[key];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  const handle = typeof raw.handle === 'string' ? raw.handle : '';
  const plugin = typeof raw.plugin === 'string' ? raw.plugin : '';
  const prompt = typeof raw.prompt === 'string' ? raw.prompt : '';
  if (handle && prompt) return `${handle} ${prompt}`.trim();
  if (plugin && prompt) return `@${plugin.replace(/^@/, '')} ${prompt}`.trim();
  return prompt.trim();
}

export async function callBaseMcpTool(params: {
  accountId: string;
  toolName: string;
  args?: Record<string, unknown>;
}): Promise<BaseMcpCallResult> {
  const started = Date.now();
  const token = await requireBaseMcpAccessToken(params.accountId);

  if (FABRICATED_BASE_MCP_TOOLS.has(params.toolName)) {
    logMcpTool({
      accountId: params.accountId,
      tool: params.toolName,
      ok: false,
      error: 'BASE_MCP_LEGACY_TOOL_REMOVED',
      ms: Date.now() - started,
    });
    throw new Error('BASE_MCP_LEGACY_TOOL_REMOVED');
  }

  const rawArgs = params.args ?? {};
  const toolName = params.toolName;

  let tools: McpToolDef[] = [];
  try {
    tools = await listBaseMcpToolsForAccount(params.accountId);
  } catch {
    /* schema filter optional */
  }

  if (tools.length && !tools.some((t) => t.name === toolName)) {
    const err = `BASE_MCP_UNKNOWN_TOOL:${toolName}`;
    logMcpTool({ accountId: params.accountId, tool: toolName, ok: false, error: err, ms: Date.now() - started });
    throw new Error(err);
  }

  const toolDef = tools.find((t) => t.name === toolName);
  const filteredArgs = filterArgsToSchema(toolDef, rawArgs);

  if (toolName === 'web_request' || /web_request/i.test(toolName)) {
    const url = String(filteredArgs.url ?? filteredArgs.uri ?? '');
    if (url) assertWebRequestUrlAllowed(url);
  }

  let output: unknown;
  try {
    output = await withBaseMcpClient(token, (client) => client.callTool(toolName, filteredArgs));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logMcpTool({
      accountId: params.accountId,
      tool: toolName,
      ok: false,
      error: msg,
      ms: Date.now() - started,
    });
    if (err instanceof McpProtocolError && /method must be (get|post)/i.test(err.message)) {
      throw new Error('BASE_MCP_TOOL_ARGS_INVALID');
    }
    throw err;
  }

  const rawText = outputToText(output);
  if (detectToolOutputFailure(output) || detectToolOutputFailure(rawText)) {
    logMcpTool({
      accountId: params.accountId,
      tool: toolName,
      ok: false,
      error: 'BASE_MCP_TOOL_ARGS_INVALID',
      ms: Date.now() - started,
    });
    throw new Error('BASE_MCP_TOOL_ARGS_INVALID');
  }

  const approvalUrl = extractApprovalUrl(output);
  logMcpTool({
    accountId: params.accountId,
    tool: toolName,
    ok: true,
    hasApproval: Boolean(approvalUrl),
    ms: Date.now() - started,
  });

  return {
    toolName,
    output,
    rawText,
    approvalUrl,
  };
}

function messageArgs(message: string, plugin?: BaseMcpPluginDef): Record<string, unknown> {
  const args: Record<string, unknown> = { message, prompt: message, chain: 'base' };
  if (plugin) {
    args.handle = plugin.handle;
    args.plugin = plugin.id;
  }
  return args;
}

function balanceToolArgs(message: string): Record<string, unknown> {
  return { chain: 'base', network: 'base', message, prompt: message };
}

/** Pick tool from live MCP list — returns null when no confident match. */
export function pickBaseMcpToolFromLiveList(
  tools: McpToolDef[],
  intent: string,
  message: string,
  plugin?: BaseMcpPluginDef
): { toolName: string; args: Record<string, unknown> } | null {
  if (!tools.length) return null;
  const lower = `${intent} ${message}`.toLowerCase();

  if (plugin || /\b(nft|mint|deploy|launch|fair)\b/i.test(lower)) {
    return null;
  }

  if (/\b(balance|portfolio|holdings)\b/.test(lower) && !/\b(send|swap|transfer)\b/.test(lower)) {
    const bal = findBaseMcpToolByRole(tools, 'balance') ?? findBaseMcpToolByRole(tools, 'wallets');
    if (bal) return { toolName: bal.name, args: balanceToolArgs(message) };
  }

  if (/\b(swap|trade)\b/.test(lower)) {
    const swap = findBaseMcpToolByRole(tools, 'swap');
    if (swap) return { toolName: swap.name, args: messageArgs(message, plugin) };
  }

  if (/\b(send|transfer)\b/.test(lower)) {
    const send = findBaseMcpToolByRole(tools, 'send');
    if (send) return { toolName: send.name, args: messageArgs(message, plugin) };
  }

  return null;
}

/** Deterministic pick using live tool catalog — plugins return null (use plugin flows). */
export function resolveBaseMcpToolDeterministic(
  tools: McpToolDef[],
  params: {
    message: string;
    pluginId?: string;
    category?: BaseMcpPluginCategory;
    intent?: string;
  }
): { toolName: string; args: Record<string, unknown> } | null {
  const plugin = params.pluginId ? getPluginById(params.pluginId) : undefined;
  const lower = `${params.intent ?? ''} ${params.message}`.toLowerCase();

  if (
    plugin ||
    params.category === 'nft' ||
    params.category === 'deploy' ||
    /\b(nft|mint|deploy|launch|fair)\b/i.test(lower)
  ) {
    return null;
  }

  if (params.category === 'trade' || /\b(swap|trade)\b/.test(lower)) {
    const swap = findBaseMcpToolByRole(tools, 'swap');
    if (swap) return { toolName: swap.name, args: messageArgs(params.message, plugin) };
  }

  if (/\b(send|transfer)\b/.test(lower)) {
    const send = findBaseMcpToolByRole(tools, 'send');
    if (send) return { toolName: send.name, args: messageArgs(params.message, plugin) };
  }

  if (params.category === 'defi' || /\b(yield|apy|lend|borrow|earn)\b/.test(lower)) {
    return null;
  }

  return null;
}

/** Resolve tool + args — prefers live MCP tool list when account is linked */
export async function resolveBaseMcpTool(params: {
  accountId?: string;
  intent: string;
  message: string;
  pluginId?: string;
  category?: BaseMcpPluginCategory;
}): Promise<{ toolName: string; args: Record<string, unknown> }> {
  const plugin = params.pluginId ? getPluginById(params.pluginId) : undefined;
  const enrichedMessage = plugin ? `${plugin.handle} ${params.message}` : params.message;

  if (params.accountId) {
    try {
      const tools = await listBaseMcpToolsForAccount(params.accountId);
      const deterministic = resolveBaseMcpToolDeterministic(tools, {
        message: enrichedMessage,
        pluginId: params.pluginId,
        category: params.category,
        intent: params.intent,
      });
      if (deterministic) return deterministic;

      const live = pickBaseMcpToolFromLiveList(tools, params.intent, enrichedMessage, plugin);
      if (live) return live;
    } catch {
      /* fall through */
    }
  }

  throw new Error('BASE_MCP_USE_PLUGIN_FLOW');
}

export function pickBaseMcpToolForIntent(
  intent: string,
  message: string,
  plugin?: BaseMcpPluginDef
): { toolName: string; args: Record<string, unknown> } {
  void intent;
  void message;
  void plugin;
  throw new Error('BASE_MCP_USE_PLUGIN_FLOW');
}

export async function callBaseMcpPlugin(params: {
  accountId: string;
  pluginId: string;
  prompt: string;
  mediaUrl?: string;
  dropSlug?: string;
}): Promise<BaseMcpCallResult> {
  const plugin = getPluginById(params.pluginId);
  if (!plugin) throw new Error(`Unknown plugin: ${params.pluginId}`);

  const flow = await runBaseMcpPluginFlow({
    accountId: params.accountId,
    pluginId: params.pluginId,
    message: params.prompt,
    mediaUrl: params.mediaUrl,
    dropSlug: params.dropSlug,
  });
  return flow;
}

export async function tryListBaseMcpToolsPublic(): Promise<McpToolDef[]> {
  try {
    const client = new McpHttpClient(BASE_MCP_MCP_ENDPOINT, fetch, { mode: 'stateless-latest' });
    return await client.listTools();
  } catch {
    return [];
  }
}

const ADDR_RE = /0x[a-fA-F0-9]{40}/;

export function extractWalletAddressFromMcpOutput(output: unknown): string | null {
  if (output && typeof output === 'object') {
    const walk = (obj: unknown): string | null => {
      if (!obj || typeof obj !== 'object') return null;
      for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
        if (typeof v === 'string' && ADDR_RE.test(v)) return v.match(ADDR_RE)![0]!;
        if (/address/i.test(k) && typeof v === 'string' && v.startsWith('0x')) {
          const m = v.match(ADDR_RE);
          if (m) return m[0];
        }
        if (typeof v === 'object') {
          const nested = walk(v);
          if (nested) return nested;
        }
      }
      return null;
    };
    const fromObj = walk(output);
    if (fromObj) return fromObj.toLowerCase();
  }
  const text = typeof output === 'string' ? output : JSON.stringify(output ?? '');
  const m = text.match(ADDR_RE);
  return m ? m[0].toLowerCase() : null;
}

/** Fetch Agent Wallet address from Base MCP after OAuth (stored on connect). */
export async function ensureAgentWalletAddress(accountId: string): Promise<string | null> {
  const row = await getBaseMcpConnection(accountId);
  if (!row) return null;
  if (row.wallet_address) return row.wallet_address;

  let tools: McpToolDef[] = [];
  try {
    tools = await listBaseMcpToolsForAccount(accountId);
  } catch {
    return null;
  }

  const toolName =
    tools.find((t) => t.name === 'get_wallets')?.name ??
    tools.find((t) => t.name === 'get_wallet_balance')?.name ??
    tools.find((t) => /wallet/i.test(t.name) && /get|list|query/i.test(t.name))?.name;

  if (!toolName) return null;

  try {
    const result = await callBaseMcpTool({
      accountId,
      toolName,
      args: { chain: 'base', network: 'base' },
    });
    const addr = extractWalletAddressFromMcpOutput(result.output ?? result.rawText);
    if (!addr) return null;
    await updateBaseMcpWalletAddress(accountId, addr);
    return addr;
  } catch (err) {
    console.warn('[Base MCP] ensureAgentWalletAddress:', err instanceof Error ? err.message : err);
    return null;
  }
}
