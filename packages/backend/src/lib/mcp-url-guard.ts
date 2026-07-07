/**
 * SSRF protection for MCP passthrough — block private/metadata targets in production.
 */

const PRIVATE_IPV4 = /^(127\.|10\.|192\.168\.|169\.254\.|0\.)/;
const PRIVATE_IPV4_RANGE = /^172\.(1[6-9]|2\d|3[0-1])\./;

const BLOCKED_HOSTS = new Set([
  'localhost',
  'metadata.google.internal',
  'metadata.goog',
  '169.254.169.254',
]);

function isPrivateIpv4(host: string): boolean {
  return PRIVATE_IPV4.test(host) || PRIVATE_IPV4_RANGE.test(host);
}

function isPrivateIpv6(host: string): boolean {
  const h = host.toLowerCase();
  return h === '::1' || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('fe80');
}

export type McpUrlValidation = { ok: true; url: string } | { ok: false; reason: string };

export function validateMcpUrl(raw: string): McpUrlValidation {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: false, reason: 'MCP URL required' };

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: 'Invalid URL' };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return { ok: false, reason: 'Only http(s) MCP endpoints allowed' };
  }

  if (process.env.NODE_ENV === 'production' && parsed.protocol !== 'https:') {
    return { ok: false, reason: 'HTTPS required in production' };
  }

  const host = parsed.hostname.toLowerCase();
  if (BLOCKED_HOSTS.has(host)) {
    return { ok: false, reason: `Blocked host: ${host}` };
  }

  if (isPrivateIpv4(host) || isPrivateIpv6(host)) {
    return { ok: false, reason: 'Private network addresses are not allowed' };
  }

  const allowlist = process.env.MORV_MCP_ALLOWED_HOSTS?.trim();
  if (allowlist) {
    const allowed = allowlist.split(',').map((h) => h.trim().toLowerCase()).filter(Boolean);
    const match = allowed.some((a) => host === a || host.endsWith(`.${a}`));
    if (!match) {
      return { ok: false, reason: `Host not in MORV_MCP_ALLOWED_HOSTS: ${host}` };
    }
  }

  return { ok: true, url: parsed.toString().replace(/\/+$/, '') };
}

export const KNOWN_MCP_SERVERS = [
  {
    id: 'coinbase-agents',
    name: 'Coinbase for Agents',
    url: 'https://agents.coinbase.com/mcp',
    auth: 'oauth',
    category: 'trading',
  },
  {
    id: 'cdp-agentic-wallet',
    name: 'CDP Agentic Wallet MCP',
    url: process.env.CDP_AGENTIC_WALLET_MCP_URL ?? '',
    auth: 'email-otp',
    category: 'payments',
    note: 'Local: npx @coinbase/payments-mcp (stdio). Set CDP_AGENTIC_WALLET_MCP_URL only if you host an HTTP bridge.',
  },
] as const;
