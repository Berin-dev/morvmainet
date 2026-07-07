import { getBotConfig } from './config';
import { tweetDirectlyTagsBot } from './mention-filter';
import { oauth1AuthHeader, oauth1Fetch } from './x-subscribe';

export type XMention = {
  id: string;
  authorId: string;
  text: string;
  mediaUrls: string[];
  /** Parent tweet when this mention is a reply (legacy webhook or v2). */
  inReplyToTweetId?: string;
  mentionUserIds?: string[];
  mentionHandles?: string[];
};

type MentionTweet = {
  id: string;
  author_id: string;
  text: string;
  attachments?: { media_keys?: string[] };
  referenced_tweets?: Array<{ type: string; id: string }>;
  entities?: {
    mentions?: Array<{ start: number; end: number; username: string; id: string }>;
  };
};

function entitiesFromTweet(t: MentionTweet): Pick<XMention, 'mentionUserIds' | 'mentionHandles'> {
  const mentions = t.entities?.mentions ?? [];
  return {
    mentionUserIds: mentions.map((m) => m.id),
    mentionHandles: mentions.map((m) => m.username),
  };
}

function mediaUrlsForTweet(
  tweet: MentionTweet | undefined,
  mediaByKey: Map<string, string>
): string[] {
  if (!tweet?.attachments?.media_keys?.length) return [];
  return tweet.attachments.media_keys
    .map((k) => mediaByKey.get(k))
    .filter((u): u is string => Boolean(u));
}

function parseMentionsPayload(data: {
  data?: MentionTweet[];
  includes?: {
    media?: Array<{ media_key: string; url?: string; preview_image_url?: string }>;
    tweets?: MentionTweet[];
  };
}): XMention[] {
  const mediaByKey = new Map(
    (data.includes?.media ?? []).map((m) => [m.media_key, m.url ?? m.preview_image_url ?? ''])
  );
  const includedTweets = new Map((data.includes?.tweets ?? []).map((t) => [t.id, t]));
  const botId = getBotConfig().botUserId;

  return (data.data ?? [])
    .filter((t) => t.author_id !== botId)
    .map((t) => {
      let mediaUrls = mediaUrlsForTweet(t, mediaByKey);
      const repliedTo = t.referenced_tweets?.find((r) => r.type === 'replied_to');
      if (!mediaUrls.length && repliedTo) {
        const parent = includedTweets.get(repliedTo.id);
        mediaUrls = mediaUrlsForTweet(parent, mediaByKey);
      }
      const mention: XMention = {
        id: t.id,
        authorId: t.author_id,
        text: t.text,
        mediaUrls,
        inReplyToTweetId: repliedTo?.id,
        ...entitiesFromTweet(t),
      };
      return mention;
    })
    .filter((m) => tweetDirectlyTagsBot(m));
}

export async function fetchRecentMentions(sinceId?: string): Promise<XMention[]> {
  const c = getBotConfig();
  if (!c.botUserId) return [];

  const params = new URLSearchParams({
    'tweet.fields': 'author_id,attachments,entities,referenced_tweets',
    expansions: 'attachments.media_keys,referenced_tweets.id,referenced_tweets.id.attachments.media_keys',
    'media.fields': 'url,preview_image_url',
    max_results: '20',
  });
  if (sinceId) params.set('since_id', sinceId);

  const url = `https://api.twitter.com/2/users/${c.botUserId}/mentions?${params}`;

  // OAuth 1.0a user context — works on Basic when Bearer read is blocked
  if (c.apiKey && c.accessToken) {
    const res = await oauth1Fetch(url);
    if (res.ok) {
      const data = (await res.json()) as Parameters<typeof parseMentionsPayload>[0];
      return parseMentionsPayload(data);
    }
    const oauthErr = await res.text();
    console.warn(`[Morv BotX] mentions OAuth1 ${res.status}: ${oauthErr.slice(0, 200)}`);
    throw new Error(`X mentions OAuth1 ${res.status}: ${oauthErr.slice(0, 200)}`);
  }

  if (!c.bearerToken) {
    throw new Error('X mentions failed — set OAuth tokens or X_BEARER_TOKEN');
  }

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${c.bearerToken}` },
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`X mentions ${res.status}: ${text.slice(0, 200)}`);
  }

  const data = (await res.json()) as Parameters<typeof parseMentionsPayload>[0];
  return parseMentionsPayload(data);
}

export async function postReply(params: {
  inReplyToTweetId: string;
  text: string;
  mediaIds?: string[];
}): Promise<string> {
  const url = 'https://api.twitter.com/2/tweets';
  const body: Record<string, unknown> = {
    text: params.text.slice(0, 280),
    reply: { in_reply_to_tweet_id: params.inReplyToTweetId },
  };
  if (params.mediaIds?.length) {
    body.media = { media_ids: params.mediaIds.slice(0, 4) };
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      ...oauth1AuthHeader('POST', url),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`X reply ${res.status}: ${text.slice(0, 200)}`);
  }

  const data = (await res.json()) as { data?: { id: string } };
  if (!data.data?.id) throw new Error('X reply missing tweet id');
  return data.data.id;
}

export async function uploadMedia(imageUrl: string): Promise<string | null> {
  try {
    const imgRes = await fetch(imageUrl, { signal: AbortSignal.timeout(15_000) });
    if (!imgRes.ok) return null;
    const buf = Buffer.from(await imgRes.arrayBuffer());
    const uploadUrl = 'https://upload.twitter.com/1.1/media/upload.json';
    const form = new FormData();
    form.append('media_data', buf.toString('base64'));

    const res = await fetch(uploadUrl, {
      method: 'POST',
      headers: oauth1AuthHeader('POST', uploadUrl),
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { media_id_string?: string };
    return data.media_id_string ?? null;
  } catch {
    return null;
  }
}
