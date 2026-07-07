import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { PrivyClient, type User } from '@privy-io/server-auth';
import { one, run } from '../db';
import { getAccountId } from '../lib/accounts';
import { getXUserByAccountId, upsertXUser, normalizeTwitterId } from '../lib/x-user-store';
import { getAccountPersonalWalletAddress } from '../lib/user-wallet-read';
import { getBaseMcpConnection } from '../lib/base-mcp-store';
import { ensureAgentWalletAddress, getBaseMcpAccessToken } from '../lib/base-mcp-client';
import { readWalletTokenBalances } from '../lib/wallet-balances';
import { DEFAULT_SIGNUP_CREDITS } from './credits';

const router = Router();

type AccountRow = {
  id: string;
  api_key: string;
  credit_balance_usd: number;
  wallet_address: string | null;
};

function getPrivy(): PrivyClient | null {
  const appId = process.env.PRIVY_APP_ID ?? process.env.NEXT_PUBLIC_PRIVY_APP_ID;
  const appSecret = process.env.PRIVY_APP_SECRET;
  if (!appId || !appSecret) return null;
  return new PrivyClient(appId, appSecret);
}

function isUniqueViolation(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === '23505';
}

async function findAccountByPrivyId(privyUserId: string): Promise<AccountRow | null> {
  return one<AccountRow>(
    'SELECT id, api_key, credit_balance_usd, wallet_address FROM accounts WHERE privy_user_id = $1',
    [privyUserId]
  );
}

async function upsertPrivyAccount(
  privyUserId: string,
  walletAddress: string | null
): Promise<AccountRow> {
  const id = uuidv4();
  const apiKey = `mv_${uuidv4().replace(/-/g, '')}`;
  const row = await one<AccountRow>(
    `INSERT INTO accounts (id, email, api_key, credit_balance_usd, created_at, privy_user_id, wallet_address, auth_provider)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (privy_user_id) DO UPDATE SET
       wallet_address = COALESCE(EXCLUDED.wallet_address, accounts.wallet_address)
     RETURNING id, api_key, credit_balance_usd, wallet_address`,
    [
      id,
      null,
      apiKey,
      DEFAULT_SIGNUP_CREDITS,
      Date.now() / 1000,
      privyUserId,
      walletAddress,
      'privy',
    ]
  );
  if (!row) throw new Error('Failed to upsert Privy account');
  return row;
}

router.post('/privy', async (req: Request, res: Response) => {
  try {
    const auth = req.headers.authorization;
    if (!auth?.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Privy access token required' });
      return;
    }

    const { walletAddress: clientWallet } = req.body as { walletAddress?: string };
    const privyToken = auth.slice(7);
    const privy = getPrivy();
    if (!privy) {
      res.status(503).json({ error: 'Privy not configured on server' });
      return;
    }

    let privyUserId: string;
    let walletAddress: string | null = clientWallet?.toLowerCase() ?? null;

    try {
      const claims = await privy.verifyAuthToken(privyToken);
      privyUserId = claims.userId;

      if (!walletAddress) {
        try {
          const user = await privy.getUser(privyUserId);
          const w = user.wallet?.address;
          if (w) walletAddress = w.toLowerCase();
        } catch {
          // wallet optional at signup
        }
      }
    } catch (verifyErr) {
      console.error('[auth/privy] verifyAuthToken failed:', verifyErr);
      res.status(401).json({
        error:
          'Invalid or expired Privy token. Ensure morv-api PRIVY_APP_ID + PRIVY_APP_SECRET match morv-web NEXT_PUBLIC_PRIVY_APP_ID.',
      });
      return;
    }

    let row = await findAccountByPrivyId(privyUserId);

    if (!row && walletAddress) {
      const linked = await one<AccountRow>(
        'SELECT id, api_key, credit_balance_usd, wallet_address FROM accounts WHERE wallet_address = $1',
        [walletAddress]
      );
      if (linked) {
        try {
          await run('UPDATE accounts SET privy_user_id = $1 WHERE id = $2', [privyUserId, linked.id]);
          row = await findAccountByPrivyId(privyUserId);
        } catch (err) {
          if (!isUniqueViolation(err)) throw err;
          row = await findAccountByPrivyId(privyUserId);
        }
      }
    }

    if (!row) {
      row = await upsertPrivyAccount(privyUserId, walletAddress);
    } else if (walletAddress && row.wallet_address !== walletAddress) {
      await run('UPDATE accounts SET wallet_address = $1 WHERE id = $2', [walletAddress, row.id]);
      row = { ...row, wallet_address: walletAddress };
    }

    const xLink = await syncXUserFromPrivy(privy, privyUserId, row.id);

    let agentWallet: { connected: boolean; walletAddress: string | null; reconnectRequired: boolean } = {
      connected: false,
      walletAddress: null,
      reconnectRequired: false,
    };
    try {
      const mcpRow = await getBaseMcpConnection(row.id);
      if (mcpRow) {
        const token = await getBaseMcpAccessToken(row.id);
        if (token) {
          const walletAddress = mcpRow.wallet_address ?? (await ensureAgentWalletAddress(row.id));
          agentWallet = { connected: true, walletAddress, reconnectRequired: false };
        } else {
          agentWallet = {
            connected: false,
            walletAddress: mcpRow.wallet_address,
            reconnectRequired: true,
          };
        }
      }
    } catch (err) {
      console.warn('[auth/privy] agent wallet warm-up:', err instanceof Error ? err.message : err);
    }

    res.json({
      accountId: row.id,
      apiKey: row.api_key,
      creditsUsd: row.credit_balance_usd,
      walletAddress: walletAddress ?? row.wallet_address,
      privyUserId,
      auth: 'privy',
      xLinked: xLink.linked,
      xUsername: xLink.username,
      twitterId: xLink.twitterId,
      agentWallet,
    });
  } catch (err) {
    console.error('[auth/privy]', err);
    res.status(500).json({ error: 'Account sync failed' });
  }
});

function extractTwitterFromPrivyUser(user: User): { subject: string; username: string | null } | null {
  const direct = (user as { twitter?: { subject?: string; username?: string | null } }).twitter;
  if (direct?.subject) {
    return { subject: direct.subject, username: direct.username ?? null };
  }
  const linked = (
    user as { linkedAccounts?: Array<{ type: string; subject?: string; username?: string | null }> }
  ).linkedAccounts;
  const tw = linked?.find((a) => a.type === 'twitter_oauth' || a.type === 'twitter');
  if (tw?.subject) return { subject: tw.subject, username: tw.username ?? null };
  return null;
}

/** Privy may return `twitter|123` or plain numeric id — bot matches X API author_id. */
async function syncXUserFromPrivy(
  privy: PrivyClient,
  privyUserId: string,
  accountId: string
): Promise<{ linked: boolean; username: string | null; twitterId: string | null }> {
  try {
    const user = await privy.getUser(privyUserId);
    const twitter = extractTwitterFromPrivyUser(user);
    if (!twitter) return { linked: false, username: null, twitterId: null };
    const twitterId = normalizeTwitterId(twitter.subject);
    await upsertXUser({
      twitterId,
      twitterUsername: twitter.username,
      accountId,
    });
    return { linked: true, username: twitter.username, twitterId };
  } catch (err) {
    console.warn('[auth] X auto-link skipped:', err instanceof Error ? err.message : err);
    return { linked: false, username: null, twitterId: null };
  }
}

router.get('/wallets/balances', async (req: Request, res: Response) => {
  try {
    const accountId = await getAccountId(req);
    if (!accountId) {
      res.status(401).json({ error: 'API key required' });
      return;
    }

    const [personalAddress, agentRow] = await Promise.all([
      getAccountPersonalWalletAddress(accountId),
      getBaseMcpConnection(accountId),
    ]);

    const agentAddress = agentRow
      ? (agentRow.wallet_address ?? (await ensureAgentWalletAddress(accountId)))
      : null;

    const [personal, agent] = await Promise.all([
      personalAddress ? readWalletTokenBalances(personalAddress) : null,
      agentAddress ? readWalletTokenBalances(agentAddress) : null,
    ]);

    res.json({
      personal,
      agent,
      personalAddress,
      agentAddress,
    });
  } catch (err) {
    console.error('[auth/wallets/balances]', err);
    res.status(500).json({ error: 'Failed to read wallet balances' });
  }
});

router.get('/x-link', async (req: Request, res: Response) => {
  try {
    const accountId = await getAccountId(req);
    if (!accountId) {
      res.status(401).json({ error: 'API key required' });
      return;
    }
    const row = await getXUserByAccountId(accountId);
    res.json({
      linked: Boolean(row),
      username: row?.twitter_username ?? null,
      twitterId: row?.twitter_id ?? null,
    });
  } catch (err) {
    console.error('[auth/x-link GET]', err);
    res.status(500).json({ error: 'Failed to read X link status' });
  }
});

router.post('/x-link', async (req: Request, res: Response) => {
  try {
    const accountId = await getAccountId(req);
    if (!accountId) {
      res.status(401).json({ error: 'API key required' });
      return;
    }

    const { privyAccessToken } = req.body as { privyAccessToken?: string };
    if (!privyAccessToken?.trim()) {
      res.status(400).json({ error: 'privyAccessToken required' });
      return;
    }

    const privy = getPrivy();
    if (!privy) {
      res.status(503).json({ error: 'Privy not configured on server' });
      return;
    }

    let privyUserId: string;
    try {
      const claims = await privy.verifyAuthToken(privyAccessToken.trim());
      privyUserId = claims.userId;
    } catch {
      res.status(401).json({ error: 'Invalid or expired Privy token' });
      return;
    }

    const account = await one<{ privy_user_id: string | null }>(
      'SELECT privy_user_id FROM accounts WHERE id = $1',
      [accountId]
    );
    if (!account?.privy_user_id || account.privy_user_id !== privyUserId) {
      res.status(403).json({ error: 'Privy account does not match Morv account' });
      return;
    }

    const user = await privy.getUser(privyUserId);
    const twitter = extractTwitterFromPrivyUser(user);
    if (!twitter) {
      res.status(400).json({
        error: 'No X account on Privy profile. Sign in with X on morv.run/login first.',
      });
      return;
    }

    const twitterId = normalizeTwitterId(twitter.subject);
    await upsertXUser({
      twitterId,
      twitterUsername: twitter.username,
      accountId,
    });

    res.json({ ok: true, twitterId, username: twitter.username });
  } catch (err) {
    console.error('[auth/x-link POST]', err);
    res.status(500).json({ error: 'Failed to link X account' });
  }
});

export default router;
