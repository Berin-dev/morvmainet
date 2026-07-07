import { Request, Response } from 'express';
import { buildCrcResponse, verifyWebhookSignature } from '../lib/botx/crc';
import { getBotConfig } from '../lib/botx/config';
import { enrichMentionMedia, legacyMediaFromEvent } from '../lib/botx/mention-media';
import { tweetDirectlyTagsBot } from '../lib/botx/mention-filter';
import { processMention } from '../lib/botx/processor';
import type { XMention } from '../lib/botx/x-client';

/** X Account Activity CRC — GET on the same webhook URL with ?crc_token= */
export function handleBotxWebhookCrc(req: Request, res: Response): void {
  const crcToken = typeof req.query.crc_token === 'string' ? req.query.crc_token : '';
  if (!crcToken) {
    res.status(400).json({ error: 'crc_token required' });
    return;
  }
  try {
    res.status(200).json({ response_token: buildCrcResponse(crcToken) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
}

type LegacyTweetEvent = {
  id_str?: string;
  id?: string;
  user?: { id_str?: string };
  text?: string;
  in_reply_to_status_id_str?: string;
  in_reply_to_status_id?: number;
  entities?: {
    user_mentions?: Array<{ id_str?: string; screen_name?: string }>;
    media?: Array<{ media_url_https?: string; url?: string }>;
  };
  extended_entities?: {
    media?: Array<{ media_url_https?: string; url?: string }>;
  };
};

function legacyEventToMention(ev: LegacyTweetEvent): XMention | null {
  const id = ev.id_str ?? (ev.id != null ? String(ev.id) : undefined);
  const authorId = ev.user?.id_str;
  const text = ev.text ?? '';
  if (!id || !authorId || !text) return null;

  const parentId = ev.in_reply_to_status_id_str ?? (ev.in_reply_to_status_id != null ? String(ev.in_reply_to_status_id) : undefined);
  const userMentions = ev.entities?.user_mentions ?? [];
  const mention: XMention = {
    id,
    authorId,
    text,
    mediaUrls: legacyMediaFromEvent(ev),
    inReplyToTweetId: parentId,
    mentionUserIds: userMentions.map((m) => m.id_str).filter((x): x is string => Boolean(x)),
    mentionHandles: userMentions.map((m) => m.screen_name).filter((x): x is string => Boolean(x)),
  };
  return tweetDirectlyTagsBot(mention) ? mention : null;
}

function mentionsFromWebhookPayload(payload: Record<string, unknown>): XMention[] {
  const out: XMention[] = [];
  const { botUserId } = getBotConfig();

  const legacy = payload.tweet_create_events as LegacyTweetEvent[] | undefined;
  for (const ev of legacy ?? []) {
    const m = legacyEventToMention(ev);
    if (m && m.authorId !== botUserId) out.push(m);
  }

  const tweets = payload.tweets as
    | Array<{
        id?: string;
        author_id?: string;
        text?: string;
        entities?: { mentions?: Array<{ id: string; username: string }> };
        referenced_tweets?: Array<{ type: string; id: string }>;
      }>
    | undefined;
  for (const t of tweets ?? []) {
    if (!t.id || !t.author_id || !t.text) continue;
    const parent = t.referenced_tweets?.find((r) => r.type === 'replied_to');
    const mention: XMention = {
      id: t.id,
      authorId: t.author_id,
      text: t.text,
      mediaUrls: [],
      inReplyToTweetId: parent?.id,
      mentionUserIds: t.entities?.mentions?.map((m) => m.id),
      mentionHandles: t.entities?.mentions?.map((m) => m.username),
    };
    if (t.author_id !== botUserId && tweetDirectlyTagsBot(mention)) out.push(mention);
  }

  return out;
}

export async function handleBotxWebhook(req: Request, res: Response): Promise<void> {
  const rawBody = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
  const sig = req.headers['x-twitter-webhooks-signature'] as string | undefined;
  if (!verifyWebhookSignature(rawBody, sig ?? null)) {
    console.warn('[Morv BotX] webhook rejected — bad signature');
    res.status(401).json({ error: 'invalid signature' });
    return;
  }

  res.status(200).send('ok');

  try {
    const payload = JSON.parse(rawBody) as Record<string, unknown>;
    const mentions = mentionsFromWebhookPayload(payload);
    if (!mentions.length) {
      console.log('[Morv BotX] webhook ok — no direct @mention events');
      return;
    }
    console.log(`[Morv BotX] webhook — ${mentions.length} direct mention(s)`);
    for (const m of mentions) {
      void enrichMentionMedia(m).then((enriched) => processMention(enriched));
    }
  } catch (err) {
    console.error('[Morv BotX] webhook parse error:', err);
  }
}
