/**
 * Disambiguate Agent Wallet vs Privy (personal) vs B20 when the user says "wallet" without context.
 */

import { isB20Topic } from './b20-intent';

export const WALLET_LANE_CLARIFY_MARKER = 'Reply with **agent**, **privy**, or **b20**';

export type WalletLane = 'agent' | 'privy' | 'b20';

export function buildWalletLaneClarifyQuestion(): string {
  return (
    'Which wallet do you mean?\n\n' +
    '• **agent** — Morv **Agent Wallet** (Base MCP: swap, NFT, plugins, onchain actions)\n' +
    '• **privy** — **Personal** login wallet (Privy: deposit QR, withdraw, swap)\n' +
    '• **b20** — **B20/Beryl** tokens (deploy, mint, transfer, inspect)\n\n' +
    WALLET_LANE_CLARIFY_MARKER + '.'
  );
}

/** Explicit Agent Wallet read — not generic "my wallet balance". */
export function isExplicitAgentWalletIntent(message: string): boolean {
  const m = message.trim();
  if (/^(yes\s+)?(base|ethereum|eth|polygon|arbitrum|optimism|bsc|avalanche)(\s+sepolia)?$/i.test(m)) {
    return false;
  }
  if (/\b(swap|trade)\b/i.test(m)) return false;

  if (/\b(agent|bot|smart|morv)\s*wallet\b/i.test(m)) return true;
  if (/\b(agent|bot|morv|smart)\b/i.test(m) && /\bwallet\b/i.test(m)) return true;

  if (/\b(check|cek|lihat|show|what)\b.*\b(token|tokens)\b/i.test(m)) return true;
  if (/\b(token|tokens|balance|saldo|holdings)\b.*\bon\s+base\b/i.test(m)) return true;
  if (/\b(check|cek)\b.*\bon\s+base\b/i.test(m)) return true;

  if (/\b(check|what is|show|give|lihat|cek)\b.*\b(agent|bot|morv|smart)\s*(wallet|address)\b/i.test(m)) {
    return true;
  }

  return false;
}

export function isPersonalWalletIntent(message: string): boolean {
  return (
    /\b(privy|personal|login|main)\s*wallet\b/i.test(message) ||
    (/\bwallet\b/i.test(message) && /\b(privy|personal|login|qr|deposit)\b/i.test(message))
  );
}

export function isAmbiguousWalletIntent(message: string): boolean {
  const m = message.trim();
  const lower = m.toLowerCase();

  if (isExplicitAgentWalletIntent(m)) return false;
  if (isPersonalWalletIntent(m)) return false;
  if (isB20Topic(m)) return false;
  if (/\b(swap|trade|nft|mint|deploy|launch|gift\s*card|bitrefill|opensea|kyber)\b/i.test(lower)) {
    return false;
  }

  if (/^(wallet|balance|saldo|address|alamat)\??$/i.test(m)) return true;
  if (/\bmy\s+wallet\b/i.test(m)) return true;

  if (/\bwallet\b/i.test(m)) {
    if (/\b(balance|saldo|address|alamat|fund|where|deposit|withdraw|send)\b/i.test(lower)) return true;
    if (/^(what|show|check|cek|lihat|give|tell)\b/i.test(lower)) return true;
  }

  if (!/\bwallet\b/i.test(m) && /\b(balance|saldo)\b/i.test(lower) && !/\bon\s+base\b/i.test(lower)) {
    return true;
  }

  return false;
}

export function parseWalletLaneChoice(message: string): WalletLane | null {
  const m = message.trim().toLowerCase();
  if (!m || m.length > 80) return null;

  if (
    /^(agent|agent\s+wallet|smart\s+wallet|morv\s+wallet|bot\s+wallet|base\s+mcp\s+wallet)$/.test(m) ||
    /\b(agent|morv|smart)\s+wallet\b/.test(m)
  ) {
    return 'agent';
  }
  if (/^(privy|personal|login|main|privy\s+wallet|personal\s+wallet|login\s+wallet)$/.test(m)) {
    return 'privy';
  }
  if (/^(b20|beryl|b20\s+wallet|beryl\s+wallet)$/.test(m) || /\bb20\b/.test(m)) {
    return 'b20';
  }
  return null;
}

export function wasWalletLaneClarifyAsked(
  history: Array<{ role: 'user' | 'assistant'; content: string }>
): boolean {
  for (let i = history.length - 1; i >= 0; i--) {
    const h = history[i]!;
    if (h.role === 'assistant' && h.content.includes(WALLET_LANE_CLARIFY_MARKER)) return true;
    if (h.role === 'user') break;
  }
  return false;
}

function priorUserMessageBeforeWalletClarify(
  history: Array<{ role: 'user' | 'assistant'; content: string }>
): string | undefined {
  let seenClarify = false;
  for (let i = history.length - 1; i >= 0; i--) {
    const h = history[i]!;
    if (h.role === 'assistant' && h.content.includes(WALLET_LANE_CLARIFY_MARKER)) {
      seenClarify = true;
      continue;
    }
    if (seenClarify && h.role === 'user') return h.content.trim();
  }
  return undefined;
}

function inferPrivyAction(message: string): 'deposit' | 'withdraw' | 'swap' | 'balance' {
  const lower = message.toLowerCase();
  if (/\bdeposit|fund|top.?up|qr\b/i.test(lower)) return 'deposit';
  if (/\bwithdraw|send\s+out\b/i.test(lower)) return 'withdraw';
  if (/\bswap\b/i.test(lower)) return 'swap';
  return 'balance';
}

export type WalletLaneFollowUp = {
  lane: WalletLane;
  prompt: string;
  privyAction?: 'deposit' | 'withdraw' | 'swap' | 'balance';
};

export function resolveWalletLaneFollowUp(
  message: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>
): WalletLaneFollowUp | null {
  if (!wasWalletLaneClarifyAsked(history)) return null;

  const lane = parseWalletLaneChoice(message);
  if (!lane) return null;

  const prior = priorUserMessageBeforeWalletClarify(history) ?? message.trim();
  return {
    lane,
    prompt: prior,
    privyAction: lane === 'privy' ? inferPrivyAction(prior) : undefined,
  };
}
