/**
 * MCP Streamable HTTP client — latest 2026-07-28 (stateless) + fallback 2025-11-25 (session).
 */

import { MCP_PROTOCOL_FALLBACK, MCP_PROTOCOL_LATEST, mcpRequestMeta } from './mcp-protocol';

export type McpToolDef = {
  name: string;
  description?: string;
  inputSchema?: {
    type?: string;
    properties?: Record<string, { type?: string; description?: string }>;
    required?: string[];
  };
};

type JsonRpcResponse = {
  jsonrpc: string;
  id?: number | string;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
};

export type McpClientMode = 'stateless-latest' | 'session-fallback';

export type McpClientOptions = {
  protocolVersion?: string;
  headerMode?: 'strict' | 'minimal';
  mode?: McpClientMode;
  skipInitialize?: boolean;
};

export class McpProtocolError extends Error {
  constructor(
    message: string,
    public readonly status?: number
  ) {
    super(message);
    this.name = 'McpProtocolError';
  }
}

function extractTextFromContent(content: unknown): string {
  if (!Array.isArray(content)) return '';
  return content
    .map((c) => {
      if (c && typeof c === 'object' && 'text' in c && typeof (c as { text: string }).text === 'string') {
        return (c as { text: string }).text;
      }
      return '';
    })
    .filter(Boolean)
    .join('\n');
}

function parseSseJsonRpc(text: string): unknown {
  let lastResult: unknown;
  for (const line of text.split('\n')) {
    if (!line.startsWith('data:')) continue;
    const payload = line.slice(5).trim();
    if (!payload || payload === '[DONE]') continue;
    try {
      const msg = JSON.parse(payload) as JsonRpcResponse;
      if (msg.result !== undefined) lastResult = msg.result;
      if (msg.error) throw new McpProtocolError(msg.error.message);
    } catch (err) {
      if (err instanceof McpProtocolError) throw err;
    }
  }
  if (lastResult !== undefined) return lastResult;
  throw new McpProtocolError('No JSON-RPC result in SSE stream');
}

export function normalizeDiscoveryUrl(url: string): string {
  return url
    .replace(/\/:endpoint\b/gi, '')
    .replace(/\/\{[^}]+\}\/?/g, '')
    .replace(/\/+$/, '');
}

export function mcpEndpointCandidates(resourceUrl: string): string[] {
  const base = normalizeDiscoveryUrl(resourceUrl);
  const out: string[] = [];
  const add = (u: string) => {
    if (u && !out.includes(u)) out.push(u);
  };

  add(base);
  if (!base.endsWith('/mcp')) add(`${base}/mcp`);
  if (!base.endsWith('/v1/mcp')) add(`${base}/v1/mcp`);

  try {
    const u = new URL(base);
    if (!base.endsWith('/mcp')) add(`${u.origin}/mcp`);
  } catch {
    /* ignore */
  }

  return out;
}

export class McpHttpClient {
  private sessionId?: string;
  private messageId = 1;
  private initialized = false;
  private readonly protocolVersion: string;
  private readonly headerMode: 'strict' | 'minimal';
  private readonly mode: McpClientMode;

  constructor(
    readonly endpoint: string,
    private fetchFn: typeof fetch = fetch,
    options: McpClientOptions = {}
  ) {
    this.mode = options.mode ?? 'stateless-latest';
    this.protocolVersion =
      options.protocolVersion ??
      (this.mode === 'stateless-latest' ? MCP_PROTOCOL_LATEST : MCP_PROTOCOL_FALLBACK);
    this.headerMode = options.headerMode ?? 'strict';
  }

  get strategyLabel(): string {
    return `${this.mode}/${this.protocolVersion}/${this.headerMode}`;
  }

  private buildHeaders(method: string, params?: unknown): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      'MCP-Protocol-Version': this.protocolVersion,
    };

    if (this.headerMode === 'strict') {
      headers['Mcp-Method'] = method;
      if (method === 'tools/call' && params && typeof params === 'object' && 'name' in params) {
        headers['Mcp-Name'] = String((params as { name: string }).name);
      }
    }

    if (this.sessionId) headers['Mcp-Session-Id'] = this.sessionId;
    return headers;
  }

  private wrapParams(method: string, params?: Record<string, unknown>): Record<string, unknown> {
    const base = { ...(params ?? {}) };
    if (this.mode === 'stateless-latest') {
      const meta = mcpRequestMeta(this.protocolVersion);
      if (method === 'tools/call' || method === 'tools/list') {
        return { ...base, ...meta };
      }
      if (method === 'initialize') {
        return {
          protocolVersion: this.protocolVersion,
          capabilities: { tools: {} },
          clientInfo: { name: 'morv-agent', version: '1.0.0' },
          ...meta,
        };
      }
    }
    return base;
  }

  async rawRequest(method: string, params?: Record<string, unknown>): Promise<unknown> {
    const id = this.messageId++;
    const wrapped = this.wrapParams(method, params);
    const body = { jsonrpc: '2.0', id, method, params: wrapped };

    const res = await this.fetchFn(this.endpoint, {
      method: 'POST',
      headers: this.buildHeaders(method, wrapped),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(55_000),
    });

    const sessionHeader = res.headers.get('mcp-session-id') ?? res.headers.get('Mcp-Session-Id');
    if (sessionHeader) this.sessionId = sessionHeader;

    if (res.status === 402) throw new McpProtocolError('x402 payment required', 402);

    const ct = res.headers.get('content-type') ?? '';

    if (ct.includes('text/event-stream')) {
      const text = await res.text();
      if (!res.ok && res.status !== 200) {
        throw new McpProtocolError(`MCP SSE error ${res.status}: ${text.slice(0, 200)}`, res.status);
      }
      return parseSseJsonRpc(text);
    }

    const text = await res.text();
    if (!text.trim()) {
      if (res.ok || res.status === 202) return {};
      throw new McpProtocolError(`MCP empty response ${res.status}`, res.status);
    }

    let data: JsonRpcResponse;
    try {
      data = JSON.parse(text) as JsonRpcResponse;
    } catch {
      throw new McpProtocolError(`Non-JSON MCP response (${res.status}): ${text.slice(0, 180)}`, res.status);
    }

    if (data.error) throw new McpProtocolError(data.error.message, res.status);
    if (!res.ok && res.status !== 202) throw new McpProtocolError(`MCP HTTP ${res.status}`, res.status);
    return data.result;
  }

  async connect(): Promise<void> {
    if (this.initialized) return;

    if (this.mode === 'stateless-latest') {
      this.initialized = true;
      return;
    }

    await this.rawRequest('initialize', {
      protocolVersion: this.protocolVersion,
      capabilities: { tools: {} },
      clientInfo: { name: 'morv-agent', version: '1.0.0' },
    });

    try {
      await this.rawRequest('notifications/initialized', {});
    } catch {
      /* optional */
    }

    this.initialized = true;
  }

  async listTools(): Promise<McpToolDef[]> {
    await this.connect();
    const result = (await this.rawRequest('tools/list', {})) as { tools?: McpToolDef[] };
    return result?.tools ?? [];
  }

  async callTool(name: string, args: Record<string, unknown>): Promise<unknown> {
    await this.connect();
    const result = (await this.rawRequest('tools/call', { name, arguments: args })) as {
      content?: unknown;
      structuredContent?: unknown;
      isError?: boolean;
    };

    if (result?.isError) {
      throw new McpProtocolError(extractTextFromContent(result.content) || `Tool ${name} returned error`);
    }

    if (result?.structuredContent !== undefined) return result.structuredContent;
    const text = extractTextFromContent(result?.content);
    if (text) {
      try {
        return JSON.parse(text);
      } catch {
        return text;
      }
    }
    return result;
  }
}

const CONNECT_STRATEGIES: McpClientOptions[] = [
  { mode: 'stateless-latest', protocolVersion: MCP_PROTOCOL_LATEST, headerMode: 'strict' },
  { mode: 'session-fallback', protocolVersion: MCP_PROTOCOL_FALLBACK, headerMode: 'minimal' },
];

export type McpConnectResult =
  | { connected: true; client: McpHttpClient; tools: McpToolDef[]; strategy: string }
  | { connected: false; lastError?: string; lastStatus?: number };

export async function connectMcpServer(
  endpoint: string,
  fetchFn: typeof fetch
): Promise<McpConnectResult> {
  let lastError: string | undefined;
  let lastStatus: number | undefined;

  for (const strategy of CONNECT_STRATEGIES) {
    try {
      const client = new McpHttpClient(endpoint, fetchFn, strategy);
      const tools = await client.listTools();
      if (tools.length > 0) {
        return { connected: true, client, tools, strategy: client.strategyLabel };
      }
      lastError = 'empty tools list';
    } catch (err) {
      if (err instanceof McpProtocolError) {
        lastError = err.message;
        lastStatus = err.status;
      } else if (err instanceof Error) {
        lastError = err.message;
      } else {
        lastError = String(err);
      }
    }
  }
  return { connected: false, lastError, lastStatus };
}
