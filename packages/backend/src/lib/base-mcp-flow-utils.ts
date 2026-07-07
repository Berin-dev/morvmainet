/**
 * Shared helpers for Base MCP plugin flows (Flaunch, OpenSea, swap).
 */

import {
  callBaseMcpTool,
  buildWebRequestArgs,
  detectToolOutputFailure,
  extractWalletAddressFromMcpOutput,
  isAllowlistedWebRequestUrl,
  listBaseMcpToolsForAccount,
} from './base-mcp-client';
import { logWebRequest } from './base-mcp-debug';
import { findBaseMcpToolByRole, requireBaseMcpToolByRole } from './base-mcp-tool-resolver';
import type { McpToolDef } from './mcp-http-client';

import type { BaseMcpCallResult } from './base-mcp-client';

export type PluginFlowResult = BaseMcpCallResult & {
  flow: string;
  steps: string[];
};

export function parseJsonOutput(output: unknown): Record<string, unknown> | null {
  if (output && typeof output === 'object' && !Array.isArray(output)) {
    return output as Record<string, unknown>;
  }
  if (typeof output === 'string') {
    try {
      return JSON.parse(output) as Record<string, unknown>;
    } catch {
      const inner = output.match(/\{[\s\S]*\}/);
      if (inner) {
        try {
          return JSON.parse(inner[0]) as Record<string, unknown>;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

/** Base MCP `web_request` returns HTTP as { statusCode, headers, body } — unwrap to API JSON. */
export function unwrapMcpWebResponse(output: unknown): unknown {
  const parsed = parseJsonOutput(output);
  if (!parsed) return output;

  const statusRaw = parsed.statusCode ?? parsed.status;
  const status = typeof statusRaw === 'number' ? statusRaw : typeof statusRaw === 'string' ? parseInt(statusRaw, 10) : null;

  const hasWrapper =
    'body' in parsed &&
    (typeof parsed.statusCode === 'number' ||
      typeof parsed.status === 'number' ||
      typeof parsed.status === 'string' ||
      parsed.headers != null);

  if (hasWrapper) {
    if (status != null && status >= 400) {
      const bodyText =
        typeof parsed.body === 'string'
          ? parsed.body
          : parsed.body != null
            ? JSON.stringify(parsed.body)
            : '';
      throw new Error(`WEB_REQUEST_HTTP_${status}:${bodyText.slice(0, 200)}`);
    }
    const body = parsed.body;
    if (typeof body === 'string') {
      try {
        return JSON.parse(body) as unknown;
      } catch {
        return body;
      }
    }
    if (body != null) return body;
  }

  return parsed;
}

export async function imageUrlToDataUrl(imageUrl: string): Promise<string> {
  const res = await fetch(imageUrl, {
    signal: AbortSignal.timeout(45_000),
    headers: { Accept: 'image/*', 'User-Agent': 'Morv-Agent/1.0' },
  });
  if (!res.ok) throw new Error('IMAGE_FETCH_FAILED');
  const buf = Buffer.from(await res.arrayBuffer());
  const ct = (res.headers.get('content-type') ?? 'image/png').split(';')[0]!.trim();
  return `data:${ct};base64,${buf.toString('base64')}`;
}

export async function getAgentWalletAddress(accountId: string, tools: McpToolDef[]): Promise<string> {
  const walletsTool = requireBaseMcpToolByRole(tools, 'wallets');
  const walletResult = await callBaseMcpTool({
    accountId,
    toolName: walletsTool.name,
    args: { chain: 'base' },
  });
  const addr = extractWalletAddressFromMcpOutput(walletResult.output ?? walletResult.rawText);
  if (!addr) throw new Error('AGENT_WALLET_ADDRESS_MISSING');
  return addr;
}

async function directAllowlistedWebRequest(params: {
  accountId: string;
  method: 'GET' | 'POST';
  url: string;
  body?: string;
  headers?: Record<string, string>;
}): Promise<unknown> {
  const started = Date.now();
  if (!isAllowlistedWebRequestUrl(params.url)) {
    throw new Error('BASE_MCP_WEB_HOST_BLOCKED');
  }
  try {
    const res = await fetch(params.url, {
      method: params.method,
      headers: params.headers,
      body: params.body,
      signal: AbortSignal.timeout(60_000),
    });
    const text = await res.text();
    if (!res.ok) {
      logWebRequest({
        accountId: params.accountId,
        via: 'direct',
        method: params.method,
        url: params.url,
        ok: false,
        status: res.status,
        error: text.slice(0, 200),
        ms: Date.now() - started,
      });
      throw new Error(`WEB_REQUEST_HTTP_${res.status}`);
    }
    logWebRequest({
      accountId: params.accountId,
      via: 'direct',
      method: params.method,
      url: params.url,
      ok: true,
      status: res.status,
      ms: Date.now() - started,
    });
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return text;
    }
  } catch (err) {
    if (!(err instanceof Error) || !err.message.startsWith('WEB_REQUEST_HTTP_')) {
      logWebRequest({
        accountId: params.accountId,
        via: 'direct',
        method: params.method,
        url: params.url,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        ms: Date.now() - started,
      });
    }
    throw err;
  }
}

export async function callWebRequest(
  accountId: string,
  tools: McpToolDef[],
  params: {
    method: 'GET' | 'POST';
    url: string;
    body?: string;
    headers?: Record<string, string>;
  }
): Promise<unknown> {
  const started = Date.now();
  const headers: Record<string, string> = { ...(params.headers ?? {}) };
  if (params.body && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  const requestHeaders = Object.keys(headers).length ? headers : undefined;

  if (
    params.method === 'POST' &&
    params.body &&
    isAllowlistedWebRequestUrl(params.url)
  ) {
    try {
      const out = await directAllowlistedWebRequest({
        accountId,
        ...params,
        headers: requestHeaders,
      });
      logWebRequest({
        accountId,
        via: 'direct',
        method: params.method,
        url: params.url,
        ok: true,
        ms: Date.now() - started,
      });
      return out;
    } catch {
      /* fall through to MCP */
    }
  }

  try {
    const web = requireBaseMcpToolByRole(tools, 'web_request');
    const result = await callBaseMcpTool({
      accountId,
      toolName: web.name,
      args: buildWebRequestArgs(web, {
        method: params.method,
        url: params.url,
        body: params.body,
        headers: requestHeaders,
      }),
    });
    const out = unwrapMcpWebResponse(result.output ?? result.rawText);
    if (detectToolOutputFailure(out)) {
      throw new Error('BASE_MCP_WEB_REQUEST_FAILED');
    }
    logWebRequest({
      accountId,
      via: 'mcp',
      method: params.method,
      url: params.url,
      ok: true,
      ms: Date.now() - started,
    });
    return out;
  } catch (mcpErr) {
    const mcpMsg = mcpErr instanceof Error ? mcpErr.message : String(mcpErr);
    logWebRequest({
      accountId,
      via: 'mcp_then_direct',
      method: params.method,
      url: params.url,
      ok: false,
      error: mcpMsg.slice(0, 200),
      ms: Date.now() - started,
    });
    try {
      return await directAllowlistedWebRequest({
        accountId,
        ...params,
        headers: requestHeaders,
      });
    } catch (directErr) {
      const directMsg = directErr instanceof Error ? directErr.message : String(directErr);
      throw new Error(
        directMsg.startsWith('WEB_REQUEST_HTTP_') ? directMsg : `BASE_MCP_WEB_REQUEST_FAILED:${directMsg}`
      );
    }
  }
}

export async function submitSendCalls(
  accountId: string,
  tools: McpToolDef[],
  input: Record<string, unknown>
): Promise<{ output: unknown; rawText?: string; approvalUrl?: string; toolName: string }> {
  const sendCalls = requireBaseMcpToolByRole(tools, 'send_calls');
  const result = await callBaseMcpTool({
    accountId,
    toolName: sendCalls.name,
    args: input,
  });
  return {
    output: result.output,
    rawText: result.rawText,
    approvalUrl: result.approvalUrl,
    toolName: sendCalls.name,
  };
}

export async function loadBaseMcpTools(accountId: string): Promise<McpToolDef[]> {
  return listBaseMcpToolsForAccount(accountId);
}

export function deriveTokenSymbol(message: string): string {
  const words = message.replace(/https?:\/\/\S+/g, '').match(/\b[a-zA-Z]{2,8}\b/g);
  const candidate = words?.find((w) => !/^(nft|mint|create|this|image|please|base|morv|opensea)$/i.test(w));
  const sym = (candidate ?? 'MORV').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  return sym.length >= 2 ? sym : 'MNFT';
}

export function deriveTokenName(message: string, symbol: string): string {
  const cleaned = message.replace(/https?:\/\/\S+/g, '').replace(/@\w+/g, '').trim();
  if (cleaned.length >= 3 && cleaned.length <= 48) return cleaned.slice(0, 48);
  return `${symbol} on Base`;
}

/** Extract OpenSea drop collection slug from user text. */
export function extractOpenSeaDropSlug(message: string): string | null {
  const trimmed = message.trim();
  const patterns = [
    /\bdrop[:\s]+([a-z0-9][a-z0-9-]{2,64})\b/i,
    /\bmint\s+drop\s+([a-z0-9][a-z0-9-]{2,64})\b/i,
    /opensea\.io\/(?:drops|collection)\/([a-z0-9][a-z0-9-]{2,64})/i,
    /slug[:\s]+([a-z0-9][a-z0-9-]{2,64})\b/i,
  ];
  const stop = /^(nft|mint|create|base|drop|this|image|please|upcoming|drops|on|opensea)$/i;
  for (const re of patterns) {
    const m = trimmed.match(re);
    if (m?.[1] && !stop.test(m[1])) {
      return m[1].toLowerCase();
    }
  }
  return null;
}

export type PluginFlowKind =
  | 'flaunch_image_launch'
  | 'opensea_drop_mint'
  | 'opensea_list_drops'
  | 'opensea_swap'
  | 'base_swap'
  | 'unsupported';

export function resolvePluginFlowKind(params: {
  message: string;
  pluginId: string;
  mediaUrl?: string;
}): PluginFlowKind {
  const { message, pluginId, mediaUrl } = params;
  const lower = message.toLowerCase();
  const imageUrl = mediaUrl ?? message.match(/https?:\/\/\S+/i)?.[0];
  const slug = extractOpenSeaDropSlug(message);
  const wantsOpensea = pluginId === 'opensea' || /\b(opensea|@opensea)\b/i.test(message);
  const wantsSwap = /\b(swap|trade)\b/i.test(lower) && !/\b(nft|mint|drop)\b/i.test(lower);
  const wantsMint =
    /\b(mint|drop)\b/i.test(lower) ||
    (/\b(create|buat)\b/i.test(lower) && /\bnft\b/i.test(lower));
  const wantsFlaunchImage =
    Boolean(imageUrl) &&
    (pluginId === 'flaunch' || /\b(flaunch|fair\s*launch|memecoin|token\s+biral)\b/i.test(lower)) &&
    !/\b(nft|collectible|pfp)\b/i.test(lower);

  if (wantsSwap && wantsOpensea) return 'opensea_swap';
  if (wantsSwap && (pluginId === 'kyber' || pluginId === 'o1' || pluginId === 'trade')) return 'base_swap';

  if (wantsOpensea && slug && wantsMint) return 'opensea_drop_mint';
  if (wantsOpensea && wantsMint) {
    return slug ? 'opensea_drop_mint' : 'opensea_list_drops';
  }

  if (wantsFlaunchImage) return 'flaunch_image_launch';
  if (pluginId === 'flaunch' || /\b(flaunch|fair\s*launch|memecoin)\b/i.test(lower)) {
    if (imageUrl && !/\bnft\b/i.test(lower)) return 'flaunch_image_launch';
  }

  if (wantsSwap) return 'base_swap';

  return 'unsupported';
}
