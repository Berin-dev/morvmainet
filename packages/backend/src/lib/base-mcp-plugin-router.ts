/**
 * Deterministic Base MCP plugin selection — one plugin per user message.
 */

import {
  detectPluginCategory,
  detectPluginId,
  getPluginById,
  type BaseMcpPluginCategory,
} from './base-mcp-plugins';
import { extractOpenSeaDropSlug } from './base-mcp-flow-utils';
import {
  detectPluginMisroute,
  formatPluginRoutingHintsForLlm,
  refineCategoryPlugin,
} from './base-mcp-plugin-catalog';

const IMAGE_URL_RE = /https?:\/\/[^\s"'<>]+\.(?:png|jpe?g|gif|webp|bmp)/i;

function extractImageUrl(message: string): string | undefined {
  return message.match(IMAGE_URL_RE)?.[0];
}

export type PluginRoute = {
  pluginId: string;
  category: BaseMcpPluginCategory;
  reason: string;
  confidence: 'high' | 'medium';
  mediaUrl?: string;
};

function defaultPluginForCategory(category: BaseMcpPluginCategory): string | undefined {
  switch (category) {
    case 'nft':
      return 'opensea';
    case 'trade':
      return 'kyber';
    case 'deploy':
      return 'flaunch';
    case 'defi':
      return 'yield';
    case 'buy':
      return 'bitrefill';
    case 'ai':
      return 'askvenice';
    default:
      return undefined;
  }
}

/** Routing cheat sheet injected into LLM classifier. */
export function baseMcpPluginRoutingHints(): string {
  return formatPluginRoutingHintsForLlm();
}

/**
 * Pick exactly one Base MCP plugin for a user message.
 * Returns null when the message is not a plugin action.
 */
export function resolveBaseMcpPlugin(message: string, mediaUrl?: string): PluginRoute | null {
  const trimmed = message.trim();
  const lower = trimmed.toLowerCase();
  const media = mediaUrl ?? extractImageUrl(trimmed);
  const named = detectPluginId(trimmed);

  if (/\b(agent|morv|bot)\s*wallet\b/i.test(trimmed) && /\b(swap|trade)\b/i.test(lower)) {
    return { pluginId: 'kyber', category: 'trade', reason: 'agent_wallet_swap', confidence: 'high' };
  }

  if (/\b(swap|trade)\b/i.test(trimmed) && !/\b(price|news|what is)\b/i.test(lower)) {
    if (/\bopensea\b/i.test(lower)) {
      return { pluginId: 'opensea', category: 'trade', reason: 'opensea_swap', confidence: 'high' };
    }
    const tradePlugin = named && getPluginById(named)?.category === 'trade' ? named : 'kyber';
    return { pluginId: tradePlugin, category: 'trade', reason: 'swap_trade', confidence: 'high' };
  }

  if (
    /\b(opensea|@opensea)\b/i.test(trimmed) &&
    /\b(termurah|cheapest|murah|paling\s+murah|floor|lowest|ntf|nft)\b/i.test(lower) &&
    /\b(check|cek|lihat|browse|search|find|show)\b/i.test(lower) &&
    !/\b(mint|drop|buy|purchase|launch)\b/i.test(lower)
  ) {
    return { pluginId: 'opensea', category: 'nft', reason: 'opensea_browse', confidence: 'high' };
  }

  if (
    /\b(opensea|@opensea)\b/i.test(trimmed) &&
    /\b(mint|drop)\b/i.test(trimmed) &&
    !media
  ) {
    return { pluginId: 'opensea', category: 'nft', reason: 'opensea_mint', confidence: 'high' };
  }

  if (/\b(gift\s*card|bitrefill|top.?up|mobile\s+recharge)\b/i.test(lower)) {
    return { pluginId: 'bitrefill', category: 'buy', reason: 'bitrefill', confidence: 'high' };
  }

  if (/\b(venice|askvenice)\b/i.test(lower) || (/\b(model|models)\b/i.test(lower) && /\b(venice|list|show)\b/i.test(lower))) {
    return { pluginId: 'askvenice', category: 'ai', reason: 'askvenice', confidence: 'high' };
  }

  if (/\b(hydrex)\b/i.test(lower) || (/\b(borrow|lend|liquidity|lp)\b/i.test(lower) && /\b(hydrex|pool)\b/i.test(lower))) {
    return { pluginId: 'hydrex', category: 'defi', reason: 'hydrex', confidence: 'high' };
  }

  if (/\b(balancer)\b/i.test(lower)) {
    return { pluginId: 'balancer', category: 'defi', reason: 'balancer', confidence: 'high' };
  }

  if (/\b(gmgn|memecoin|snipe)\b/i.test(lower) && !/\b(launch|deploy)\b/i.test(lower)) {
    return { pluginId: 'gmgn', category: 'buy', reason: 'gmgn', confidence: 'high' };
  }

  if (/\b(printr)\b/i.test(lower)) {
    return { pluginId: 'printr', category: 'deploy', reason: 'printr', confidence: 'high', mediaUrl: media };
  }

  if (/\b(clawnch)\b/i.test(lower)) {
    return { pluginId: 'clawnch', category: 'deploy', reason: 'clawnch', confidence: 'high' };
  }

  if (/\b(brickken|rwa)\b/i.test(lower)) {
    return { pluginId: 'brickken', category: 'deploy', reason: 'brickken', confidence: 'high' };
  }

  // NFT browse / buy / mint → OpenSea only (Flaunch is token fair-launch, not NFT)
  if (
    /\b(nft|collectible|pfp|ntf)\b/i.test(lower) &&
    /\b(create|buat|mint|buy|purchase|termurah|murah|cheapest|floor|browse|cari|lihat|cek)\b/i.test(lower)
  ) {
    return { pluginId: 'opensea', category: 'nft', reason: 'nft_opensea', confidence: 'high', mediaUrl: media };
  }

  if (/\bbuy\b/i.test(lower) && /\b(nft|ntf|this)\b/i.test(lower) && !/\b(gift|card|bitrefill|top.?up)\b/i.test(lower)) {
    return { pluginId: 'opensea', category: 'nft', reason: 'nft_buy', confidence: 'high' };
  }

  if (/\b(cari|find|search)\b/i.test(lower) && /\b(nft|ntf)\b/i.test(lower) && /\b(murah|cheap|termurah|cheapest)\b/i.test(lower)) {
    return { pluginId: 'opensea', category: 'nft', reason: 'opensea_browse', confidence: 'high' };
  }

  if (media && /\b(flaunch|fair\s*launch|memecoin|token\s+biral)\b/i.test(lower) && !/\b(nft|collectible|pfp)\b/i.test(lower)) {
    return { pluginId: 'flaunch', category: 'deploy', reason: 'flaunch_image', confidence: 'high', mediaUrl: media };
  }

  if (
    media &&
    /\b(token|launch|deploy)\b/i.test(lower) &&
    !/\b(nft|collectible|pfp)\b/i.test(lower) &&
    !/\b(opensea|floor|termurah|cheapest|murah)\b/i.test(lower)
  ) {
    return { pluginId: 'flaunch', category: 'deploy', reason: 'flaunch_image', confidence: 'high', mediaUrl: media };
  }

  if (/\b(flaunch|fair\s*launch|token\s+biral)\b/i.test(lower) && !/\b(nft|collectible|pfp)\b/i.test(lower)) {
    return { pluginId: 'flaunch', category: 'deploy', reason: 'flaunch', confidence: 'high', mediaUrl: media };
  }

  if (named) {
    const plugin = getPluginById(named);
    if (plugin) {
      return {
        pluginId: named,
        category: plugin.category,
        reason: 'named_plugin',
        confidence: 'high',
        mediaUrl: media,
      };
    }
  }

  if (
    /\b(opensea|nft|floor|collection)\b/i.test(lower) &&
    !/\b(mint|drop|launch|deploy|fair|flaunch|swap|trade)\b/i.test(lower)
  ) {
    return { pluginId: 'opensea', category: 'nft', reason: 'opensea_read', confidence: 'medium' };
  }

  if (/\b(yield|apy|earn)\b/i.test(lower) && !/\b(swap|trade|nft)\b/i.test(lower)) {
    return { pluginId: 'yield', category: 'defi', reason: 'yield', confidence: 'medium' };
  }

  const category = detectPluginCategory(trimmed);
  if (category && category !== 'wallet') {
    const defaultId = defaultPluginForCategory(category);
    const pluginId = defaultId ? refineCategoryPlugin(trimmed, category, defaultId) : undefined;
    if (pluginId) {
      return {
        pluginId,
        category,
        reason: `category_${category}`,
        confidence: 'medium',
        mediaUrl: media,
      };
    }
  }

  if (extractOpenSeaDropSlug(trimmed)) {
    return { pluginId: 'opensea', category: 'nft', reason: 'opensea_slug', confidence: 'medium' };
  }

  return null;
}

/** Run after rule-based route — block known wrong plugin/message pairs. */
export function clarifyPluginMisroute(message: string, pluginId: string): string | null {
  return detectPluginMisroute(message, pluginId);
}
