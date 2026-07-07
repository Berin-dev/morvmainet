import { getXUserByTwitterId } from '../x-user-store';
import { createJob, getJob, reopenUnlinkedSkippedJob, updateJob } from './job-store';
import { enrichMentionMedia } from './mention-media';
import { executeMentionForAccount } from './executor';
import { formatTweetReply } from './reply-formatter';
import { mentionSkipReason, type MentionSkipReason } from './mention-filter';
import { sanitizeUserFacingError } from '../agent-friendly';
import { postReply, uploadMedia, type XMention } from './x-client';

const inFlightMentions = new Set<string>();

async function prepareMentionJob(mention: XMention): Promise<'new' | 'retry' | 'skip'> {
  const job = await getJob(mention.id);
  if (!job) return 'new';
  if (job.reply_tweet_id || job.status === 'done' || job.status === 'processing') return 'skip';
  if (job.status === 'skipped' && job.error_text === 'unlinked') {
    const xUser = await getXUserByTwitterId(mention.authorId);
    if (xUser && (await reopenUnlinkedSkippedJob(mention.id))) {
      console.log(`[Morv BotX] retry unlinked mention ${mention.id} — user now linked`);
      return 'retry';
    }
    return 'skip';
  }
  if (job.status === 'skipped' || job.status === 'failed') return 'skip';
  return 'skip';
}

export const UNLINKED_ONBOARDING_TWEET =
  'Link X at morv.run/profile → Connect Base Account → retry your @morvlabs command (e.g. swap 0.01 eth).';

async function replyUnlinkedOnboarding(mention: XMention): Promise<void> {
  const created = await createJob({ tweetId: mention.id, authorId: mention.authorId });
  if (!created) return;
  try {
    const replyId = await postReply({
      inReplyToTweetId: mention.id,
      text: UNLINKED_ONBOARDING_TWEET.slice(0, 280),
    });
    await updateJob(mention.id, {
      status: 'done',
      reply_tweet_id: replyId,
      error_text: 'unlinked_onboarding',
    });
    console.log(`[Morv BotX] unlinked onboarding reply — ${mention.id}`);
  } catch (err) {
    await updateJob(mention.id, {
      status: 'skipped',
      error_text: 'unlinked',
    });
    console.error(`[Morv BotX] unlinked reply failed ${mention.id}:`, err);
  }
}

async function skipMention(mention: XMention, reason: MentionSkipReason): Promise<void> {
  const created = await createJob({ tweetId: mention.id, authorId: mention.authorId });
  if (!created) return;
  await updateJob(mention.id, { status: 'skipped', error_text: reason });
  console.log(`[Morv BotX] skipped (${reason}) ${mention.id} from ${mention.authorId}`);
}

export async function processMention(mention: XMention): Promise<void> {
  if (inFlightMentions.has(mention.id)) {
    console.log(`[Morv BotX] skip in-flight ${mention.id}`);
    return;
  }

  const prep = await prepareMentionJob(mention);
  if (prep === 'skip') {
    console.log(`[Morv BotX] skip already handled ${mention.id}`);
    return;
  }

  inFlightMentions.add(mention.id);
  try {
    const xUser = await getXUserByTwitterId(mention.authorId);
    const skip = mentionSkipReason(mention, xUser);
    if (skip === 'unlinked') {
      await replyUnlinkedOnboarding(mention);
      return;
    }
    if (skip) {
      await skipMention(mention, skip);
      return;
    }

    console.log(`[Morv BotX] mention ${mention.id} from ${mention.authorId}: ${mention.text.slice(0, 80)}`);

    if (prep === 'new') {
      const created = await createJob({
        tweetId: mention.id,
        authorId: mention.authorId,
        accountId: xUser!.account_id,
      });
      if (!created) {
        console.log(`[Morv BotX] skip duplicate ${mention.id}`);
        return;
      }
    }

    await updateJob(mention.id, { status: 'processing', account_id: xUser!.account_id });

    try {
      const enriched = await enrichMentionMedia(mention);
      const mediaUrl = enriched.mediaUrls[0];
      const { reply, outcome, pluginId } = await executeMentionForAccount({
        accountId: xUser!.account_id,
        text: enriched.text,
        mediaUrl,
      });

      const job = await getJob(mention.id);
      if (job?.reply_tweet_id) {
        console.log(`[Morv BotX] skip post — ${mention.id} already has reply`);
        return;
      }

      const tweetText = formatTweetReply({
        reply,
        outcome,
        mentionText: enriched.text,
        pluginId,
      });
      const mediaIds: string[] = [];
      const img = outcome?.imageUrl ?? mediaUrl;
      if (img) {
        const mid = await uploadMedia(img);
        if (mid) mediaIds.push(mid);
      }

      const replyId = await postReply({
        inReplyToTweetId: mention.id,
        text: tweetText,
        mediaIds: mediaIds.length ? mediaIds : undefined,
      });

      await updateJob(mention.id, {
        status: 'done',
        reply_tweet_id: replyId,
        outcome_json: outcome ? JSON.stringify(outcome) : undefined,
      });
      console.log(`[Morv BotX] replied — tweet ${replyId}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[Morv BotX] mention ${mention.id} failed:`, msg);
      const job = await getJob(mention.id);
      if (job?.reply_tweet_id) return;
      try {
        const replyId = await postReply({
          inReplyToTweetId: mention.id,
          text: sanitizeUserFacingError(err).slice(0, 280),
        });
        await updateJob(mention.id, {
          status: 'failed',
          reply_tweet_id: replyId,
          error_text: msg.slice(0, 500),
        });
      } catch {
        await updateJob(mention.id, { status: 'failed', error_text: msg.slice(0, 500) });
      }
    }
  } finally {
    inFlightMentions.delete(mention.id);
  }
}

export async function processMentions(mentions: XMention[]): Promise<number> {
  let n = 0;
  for (const m of mentions) {
    const before = await getJob(m.id);
    await processMention(m);
    const after = await getJob(m.id);
    if (after?.reply_tweet_id && !before?.reply_tweet_id) n++;
  }
  return n;
}
