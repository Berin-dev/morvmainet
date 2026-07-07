import { oauth1Fetch } from './x-subscribe';
import type { XMention } from './x-client';
import { isNftMintIntent } from '../agent-intent-router';

export { isNftMintIntent };

type MediaRow = { media_key: string; url?: string; preview_image_url?: string };

type TweetRow = {
  id: string;
  attachments?: { media_keys?: string[] };
  referenced_tweets?: Array<{ type: string; id: string }>;
};

type TweetLookupPayload = {
  data?: TweetRow;
  includes?: {
    media?: MediaRow[];
    tweets?: TweetRow[];
  };
};

function mediaByKey(rows: MediaRow[] | undefined): Map<string, string> {
  return new Map(
    (rows ?? [])
      .map((m) => [m.media_key, m.url ?? m.preview_image_url ?? ''] as const)
      .filter(([, u]) => Boolean(u))
  );
}

function urlsForTweet(tweet: TweetRow | undefined, map: Map<string, string>): string[] {
  if (!tweet?.attachments?.media_keys?.length) return [];
  return tweet.attachments.media_keys.map((k) => map.get(k)).filter((u): u is string => Boolean(u));
}

/** Parse media on legacy Account Activity tweet events. */
export function legacyMediaFromEvent(ev: {
  extended_entities?: { media?: Array<{ media_url_https?: string; url?: string }> };
  entities?: { media?: Array<{ media_url_https?: string; url?: string }> };
}): string[] {
  const rows = ev.extended_entities?.media ?? ev.entities?.media ?? [];
  return rows.map((m) => m.media_url_https ?? m.url).filter((u): u is string => Boolean(u));
}

/** Resolve image URLs from a tweet and its replied-to parent (X API v2). */
export async function fetchTweetMediaUrls(tweetId: string): Promise<string[]> {
  const params = new URLSearchParams({
    'tweet.fields': 'attachments,referenced_tweets',
    expansions: 'attachments.media_keys,referenced_tweets.id,referenced_tweets.id.attachments.media_keys',
    'media.fields': 'url,preview_image_url,type',
  });
  const url = `https://api.twitter.com/2/tweets/${tweetId}?${params}`;
  const res = await oauth1Fetch(url);
  if (!res.ok) return [];

  const payload = (await res.json()) as TweetLookupPayload;
  const map = mediaByKey(payload.includes?.media);

  const self = urlsForTweet(payload.data, map);
  if (self.length) return self;

  const refs = payload.data?.referenced_tweets ?? [];
  const replied = refs.find((r) => r.type === 'replied_to') ?? refs[0];
  if (!replied) return [];

  const parentTweet = payload.includes?.tweets?.find((t) => t.id === replied.id);
  const fromInclude = urlsForTweet(parentTweet, map);
  if (fromInclude.length) return fromInclude;

  return fetchTweetMediaUrls(replied.id);
}

/**
 * Use image on the mention tweet, else the parent tweet when user replies
 * e.g. "@morvlabs create nft" under someone else's picture.
 */
export async function enrichMentionMedia(mention: XMention): Promise<XMention> {
  if (mention.mediaUrls.length > 0) return mention;

  const fromApi = await fetchTweetMediaUrls(mention.id);
  if (fromApi.length) {
    console.log(`[Morv BotX] media resolved for ${mention.id} — ${fromApi.length} file(s)`);
    return { ...mention, mediaUrls: fromApi };
  }

  if (!isNftMintIntent(mention.text) && !mention.inReplyToTweetId) return mention;

  if (mention.inReplyToTweetId) {
    const fromParent = await fetchTweetMediaUrls(mention.inReplyToTweetId);
    if (fromParent.length) {
      console.log(`[Morv BotX] media from parent ${mention.inReplyToTweetId}`);
      return { ...mention, mediaUrls: fromParent };
    }
  }

  return mention;
}
