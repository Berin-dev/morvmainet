/**
 * Base MCP get_request_status — poll after send_calls / swap approval.
 */

import { callBaseMcpTool } from './base-mcp-client';
import { findBaseMcpToolByRole } from './base-mcp-tool-resolver';
import { parseJsonOutput } from './base-mcp-flow-utils';
import type { McpToolDef } from './mcp-http-client';

export type RequestStatusResult = {
  requestId: string;
  status: string;
  output: unknown;
  rawText?: string;
};

export function extractRequestId(output: unknown): string | null {
  const parsed = parseJsonOutput(output);
  if (!parsed) {
    if (typeof output === 'string') {
      const m = output.match(/request[_-]?id["\s:]+["']?([a-zA-Z0-9_-]{8,})/i);
      if (m?.[1]) return m[1];
    }
    return null;
  }
  for (const key of ['requestId', 'request_id', 'id']) {
    const v = parsed[key];
    if (typeof v === 'string' && v.length >= 4) return v;
  }
  return null;
}

/** Dig request id from nested send_calls plugin output. */
export function extractRequestIdFromToolOutput(output: unknown): string | null {
  const direct = extractRequestId(output);
  if (direct) return direct;
  if (!output || typeof output !== 'object') return null;
  const o = output as Record<string, unknown>;
  if (o.submit) {
    const nested = extractRequestId(o.submit);
    if (nested) return nested;
  }
  if (o.requestStatus && typeof o.requestStatus === 'object') {
    const rs = o.requestStatus as Record<string, unknown>;
    if (typeof rs.requestId === 'string') return rs.requestId;
  }
  return null;
}

export function mapRequestStatusToApproval(status: string): 'pending' | 'submitted' | 'confirmed' | 'failed' {
  const s = status.toLowerCase();
  if (s === 'success' || s === 'completed' || s === 'confirmed') return 'confirmed';
  if (s === 'failed' || s === 'error' || s === 'rejected') return 'failed';
  if (s === 'submitted' || s === 'signed') return 'submitted';
  return 'pending';
}

export async function getRequestStatus(
  accountId: string,
  tools: McpToolDef[],
  requestId: string
): Promise<RequestStatusResult> {
  const statusTool = findBaseMcpToolByRole(tools, 'request_status');
  if (!statusTool) {
    return { requestId, status: 'unknown', output: null, rawText: 'REQUEST_STATUS_TOOL_UNAVAILABLE' };
  }
  const result = await callBaseMcpTool({
    accountId,
    toolName: statusTool.name,
    args: { requestId, request_id: requestId },
  });
  const parsed = parseJsonOutput(result.output ?? result.rawText);
  const status =
    (typeof parsed?.status === 'string' && parsed.status) ||
    (typeof parsed?.state === 'string' && parsed.state) ||
    'pending';
  return {
    requestId,
    status,
    output: result.output,
    rawText: result.rawText,
  };
}

export async function pollRequestStatus(
  accountId: string,
  tools: McpToolDef[],
  requestId: string,
  opts?: { maxAttempts?: number; intervalMs?: number }
): Promise<RequestStatusResult> {
  const maxAttempts = opts?.maxAttempts ?? 12;
  const intervalMs = opts?.intervalMs ?? 2500;
  let last: RequestStatusResult = { requestId, status: 'pending', output: null };
  for (let i = 0; i < maxAttempts; i++) {
    last = await getRequestStatus(accountId, tools, requestId);
    const s = last.status.toLowerCase();
    if (s === 'success' || s === 'completed' || s === 'confirmed' || s === 'failed' || s === 'error') {
      return last;
    }
    if (i < maxAttempts - 1) await new Promise((r) => setTimeout(r, intervalMs));
  }
  return last;
}
