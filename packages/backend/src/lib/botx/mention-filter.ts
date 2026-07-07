import type { XUserRow } from '../x-user-store';
import { getBotConfig } from './config';
import type { XMention } from './x-client';

export type MentionSkipReason = 'unlinked' | 'spam' | 'no_direct_tag' | 'self' | 'retweet';

/** Tweet must explicitly @mention the bot in entities — not just text like "RT @morvlabs". */
export function tweetDirectlyTagsBot(mention: XMention): boolean {
  const { botUserId, botHandle } = getBotConfig();
  const text = mention.text.trim();

  if (/^RT\s+@/i.test(text)) return false;

  if (mention.mentionUserIds?.length && botUserId) {
    if (mention.mentionUserIds.includes(botUserId)) return true;
  }
  if (mention.mentionHandles?.length) {
    const handles = mention.mentionHandles.map((h) => h.toLowerCase());
    if (handles.includes(botHandle)) return true;
  }

  if (!mention.mentionUserIds?.length && !mention.mentionHandles?.length) {
    return new RegExp(`@${botHandle}\\b`, 'i').test(text);
  }
  return false;
}

export function isBotSelfMention(mention: XMention): boolean {
  const { botUserId } = getBotConfig();
  return Boolean(botUserId && mention.authorId === botUserId);
}

/** Only reply to X accounts linked via morv.run/login (Privy X) + Profile → Link X. */
export function mentionSkipReason(
  mention: XMention,
  linked: XUserRow | null
): MentionSkipReason | null {
  if (isBotSelfMention(mention)) return 'self';
  if (!tweetDirectlyTagsBot(mention)) return 'no_direct_tag';
  if (!linked) return 'unlinked';
  if (isLikelySpamMention(mention.text)) return 'spam';
  return null;
}
/** Heuristic spam / tag-farm filter — no API calls, saves credits. */
export function isLikelySpamMention(text: string): boolean {
  const t = text.trim();
  if (!t) return true;

  const mentions = t.match(/@[A-Za-z0-9_]+/g) ?? [];
  // Group tag threads (@user1 @user2 @user3 @morvlabs …)
  if (mentions.length >= 4) return true;

  const withoutMentions = t.replace(/@[A-Za-z0-9_]+/g, '').replace(/\s+/g, ' ').trim();
  if (withoutMentions.length < 2) return true;

  const lower = t.toLowerCase();
  const spamPatterns = [
    /\bgiveaway\b/,
    /\bairdrop\b/,
    /\bfree\s+(crypto|eth|btc|usdc|sol|money|nft)\b/,
    /\bdm\s+me\b/,
    /\bclaim\s+(now|your|free)\b/,
    /\bsend\s+\d+\s*(eth|btc|usdc)\b/,
    /\bdouble\s+your\b/,
    /\bguaranteed\s+(profit|returns?)\b/,
    /\bwhatsapp\b/,
    /\btelegram\s+(group|link|channel)\b/,
    /t\.me\//,
    /\bclick\s+(here|link|below)\b/,
    /\b100x\b/,
    /\bpump\b.*\bgroup\b/,
  ];
  if (spamPatterns.some((p) => p.test(lower))) return true;

  const hashtags = t.match(/#\w+/g) ?? [];
  if (hashtags.length >= 6) return true;

  if (/(.)\1{8,}/.test(t)) return true;

  const links = t.match(/https?:\/\//gi) ?? [];
  if (links.length >= 3) return true;

  return false;
}
