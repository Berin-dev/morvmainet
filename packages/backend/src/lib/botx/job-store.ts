import { one, run } from '../../db';

export type XBotJobStatus = 'pending' | 'processing' | 'done' | 'failed' | 'skipped';

export type XBotJobRow = {
  tweet_id: string;
  account_id: string | null;
  author_id: string | null;
  status: XBotJobStatus;
  intent_json: string | null;
  reply_tweet_id: string | null;
  outcome_json: string | null;
  error_text: string | null;
  created_at: number;
  updated_at: number;
};

export async function getJob(tweetId: string): Promise<XBotJobRow | null> {
  return one<XBotJobRow>('SELECT * FROM x_bot_jobs WHERE tweet_id = $1', [tweetId]);
}

/** Returns true only when this caller owns a new job row (dedupes webhook + poll races). */
export async function createJob(params: {
  tweetId: string;
  authorId: string;
  accountId?: string | null;
}): Promise<boolean> {
  const existing = await getJob(params.tweetId);
  if (existing) return false;

  const now = Date.now() / 1000;
  const inserted = await one<{ tweet_id: string }>(
    `INSERT INTO x_bot_jobs (tweet_id, account_id, author_id, status, created_at, updated_at)
     VALUES ($1, $2, $3, 'pending', $4, $4)
     ON CONFLICT (tweet_id) DO NOTHING
     RETURNING tweet_id`,
    [params.tweetId, params.accountId ?? null, params.authorId, now]
  );
  return inserted !== null;
}

/** User linked X after an earlier unlinked skip — allow one retry on next poll. */
export async function reopenUnlinkedSkippedJob(tweetId: string): Promise<boolean> {
  const now = Date.now() / 1000;
  const row = await one<{ tweet_id: string }>(
    `UPDATE x_bot_jobs
     SET status = 'pending', error_text = NULL, updated_at = $2
     WHERE tweet_id = $1 AND status = 'skipped' AND error_text = 'unlinked'
     RETURNING tweet_id`,
    [tweetId, now]
  );
  return row !== null;
}

export async function updateJob(
  tweetId: string,
  patch: Partial<{
    status: XBotJobStatus;
    account_id: string | null;
    intent_json: string;
    reply_tweet_id: string;
    outcome_json: string;
    error_text: string;
  }>
): Promise<void> {
  const now = Date.now() / 1000;
  const fields: string[] = ['updated_at = $2'];
  const values: unknown[] = [tweetId, now];
  let i = 3;
  for (const [key, val] of Object.entries(patch)) {
    if (val !== undefined) {
      fields.push(`${key} = $${i}`);
      values.push(val);
      i++;
    }
  }
  await run(`UPDATE x_bot_jobs SET ${fields.join(', ')} WHERE tweet_id = $1`, values);
}
