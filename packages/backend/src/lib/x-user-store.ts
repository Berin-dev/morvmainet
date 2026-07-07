import { one, run } from '../db';

export type XUserRow = {
  twitter_id: string;
  twitter_username: string | null;
  account_id: string;
  linked_at: number;
};

/** Privy may return `twitter|123` — X API uses plain numeric author_id. */
export function normalizeTwitterId(raw: string): string {
  const s = raw.trim();
  const pipe = s.lastIndexOf('|');
  if (pipe !== -1) return s.slice(pipe + 1);
  return s.replace(/^twitter:/i, '');
}

export async function upsertXUser(params: {
  twitterId: string;
  twitterUsername: string | null;
  accountId: string;
}): Promise<void> {
  const twitterId = normalizeTwitterId(params.twitterId);
  const now = Date.now() / 1000;
  await run(
    `INSERT INTO x_users (twitter_id, twitter_username, account_id, linked_at)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (twitter_id) DO UPDATE SET
       twitter_username = EXCLUDED.twitter_username,
       account_id = EXCLUDED.account_id,
       linked_at = EXCLUDED.linked_at`,
    [twitterId, params.twitterUsername, params.accountId, now]
  );
}

export async function getXUserByTwitterId(twitterId: string): Promise<XUserRow | null> {
  return one<XUserRow>('SELECT * FROM x_users WHERE twitter_id = $1', [normalizeTwitterId(twitterId)]);
}

export async function getXUserByAccountId(accountId: string): Promise<XUserRow | null> {
  return one<XUserRow>('SELECT * FROM x_users WHERE account_id = $1 ORDER BY linked_at DESC LIMIT 1', [
    accountId,
  ]);
}
