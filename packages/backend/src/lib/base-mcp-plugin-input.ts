/**
 * Detect missing required inputs before running a Base MCP plugin flow.
 * Returns a clear question for the user (clarify intent) instead of vague errors.
 */

import { extractOpenSeaDropSlug } from './base-mcp-flow-utils';

const IMAGE_URL_RE = /https?:\/\/[^\s"'<>]+\.(?:png|jpe?g|gif|webp|bmp)/i;

function hasExplicitSwapAmount(message: string): boolean {
  const lower = message.toLowerCase();
  if (/\bswap\s+\d/i.test(message)) return true;
  if (/\b\d+(?:\.\d+)?\s*(?:eth|usdc)\b/i.test(message)) return true;
  if (/\b(sedikit|sebagian|dong|little|a bit|some|secuil)\b/i.test(lower)) return true;
  return false;
}

function hasLaunchImage(message: string, mediaUrl?: string): boolean {
  if (mediaUrl) return true;
  if (IMAGE_URL_RE.test(message)) return true;
  return /\bimage\s*url\s*:/i.test(message);
}

import { detectPluginMisroute } from './base-mcp-plugin-catalog';

/** Short copy for X replies (280 char limit). */
export function compactPluginGapForTweet(message: string, pluginId: string): string | null {
  const lower = message.toLowerCase();
  if (
    pluginId === 'opensea' &&
    /\b(create|buat)\b/i.test(lower) &&
    /\b(nft|pfp|collectible)\b/i.test(lower)
  ) {
    return (
      'OpenSea on Base = browse, buy, or mint a listed drop — not upload-image NFTs.\n' +
      'Try: mint drop SLUG on opensea — or fair launch token + image on flaunch at morv.run'
    );
  }
  return null;
}

/** User-facing question when required input is missing — null if ready to run. */
export function detectPluginInputGap(
  message: string,
  pluginId: string,
  mediaUrl?: string
): string | null {
  const trimmed = message.trim();
  const lower = trimmed.toLowerCase();

  const misroute = detectPluginMisroute(trimmed, pluginId);
  if (misroute) return misroute;

  if (
    (pluginId === 'flaunch' || pluginId === 'printr') &&
    /\b(launch|fair|deploy|token|flaunch|memecoin|biral)\b/i.test(lower) &&
    !hasLaunchImage(trimmed, mediaUrl)
  ) {
    return (
      '**Flaunch** needs a **token image** before launch.\n\n' +
      '• Attach a **photo** in chat, or paste an **image URL** (PNG/JPG)\n' +
      '• Then say: **fair launch my token on flaunch**\n\n' +
      'Example: upload your logo + "fair launch $PEPE on flaunch"'
    );
  }

  if (
    (pluginId === 'kyber' || pluginId === 'o1' || pluginId === 'hydrex' || pluginId === 'gmgn') &&
    /\b(swap|trade|buy|sell)\b/i.test(lower) &&
    !hasExplicitSwapAmount(trimmed)
  ) {
    return (
      'I need a **swap amount** to continue.\n\n' +
      'Examples:\n' +
      '• **swap 0.01 ETH to USDC** on my Agent Wallet\n' +
      '• **swap 10 USDC to ETH** via Kyber\n' +
      '• **swap dong 0.001 eth ke usdc** (Indonesian OK)'
    );
  }

  if (pluginId === 'opensea') {
    const slug = extractOpenSeaDropSlug(trimmed);
    const wantsBrowse =
      /\b(termurah|cheapest|murah|paling\s+murah|browse)\b/i.test(lower) ||
      (/\b(check|cek|lihat|cari)\b/i.test(lower) && /\b(nft|ntf|opensea)\b/i.test(lower));
    const wantsFloor =
      /\b(floor|stats)\b/i.test(lower) && /\b(collection|price)\b/i.test(lower);
    const wantsBuyCheapest =
      /\b(buy|purchase)\b/i.test(lower) && /\b(cheapest|nft|this|it)\b/i.test(lower);

    if (/\b(create|buat)\b/i.test(lower) && /\b(nft|pfp|collectible)\b/i.test(lower)) {
      return (
        'On Base, **NFTs on OpenSea** = browse, buy, or **mint a drop** — not upload-an-image mint.\n\n' +
        'Try:\n' +
        '• **check nft termurah di opensea** — cheapest floors\n' +
        '• **mint drop `<slug>` on opensea** — mint a listed drop\n' +
        '• **buy cheapest NFT in collection `<slug>`**\n\n' +
        'Want a **memecoin/token** fair launch with a logo? Say **fair launch my token on flaunch** + attach image.'
      );
    }

    if ((wantsFloor || wantsBuyCheapest) && !slug) {
      return (
        'Which **OpenSea collection**? Give the collection **slug**.\n\n' +
        'Examples:\n' +
        '• **floor price for cool-cats-base**\n' +
        '• **buy cheapest NFT in collection azuki**\n\n' +
        'No slug? Try: **check nft termurah di opensea** (cheapest floors on Base).'
      );
    }

    if (
      /\b(mint|drop)\b/i.test(lower) &&
      /\bdrop\s+[a-z0-9-]{3,}/i.test(trimmed) &&
      !slug &&
      !/\b(upcoming|list|drops)\b/i.test(lower)
    ) {
      return (
        'Which **drop slug** should I mint?\n\n' +
        'Example: **mint drop cool-cats-base on opensea**\n\n' +
        'Or say **mint on opensea** to list upcoming drops first.'
      );
    }

    if (wantsBrowse) return null;
  }

  if (
    /\b(send|transfer)\b/i.test(lower) &&
    /\b(usdc|eth|to)\b/i.test(lower) &&
    !/0x[a-fA-F0-9]{40}/.test(trimmed)
  ) {
    return (
      'Send needs a **recipient address** and **amount**.\n\n' +
      'Example: **send 5 USDC to 0x1234...abcd** on my Agent Wallet'
    );
  }

  if (pluginId === 'bitrefill' && /\b(buy|purchase|gift)\b/i.test(lower) && trimmed.length < 20) {
    return (
      'What **gift card or top-up** do you want?\n\n' +
      'Example: **buy Amazon gift card with USDC on bitrefill**'
    );
  }

  return null;
}
