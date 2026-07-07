import { Router, Request, Response } from 'express';
import { one, run } from '../db';
import { getAccountId } from '../lib/accounts';
import { verifyUsdcPayment } from '../chain/verify-payment';

const router = Router();

const DEFAULT_SIGNUP_CREDITS = parseFloat(process.env.MORV_SIGNUP_CREDITS_USD ?? '1');

router.get('/balance', async (req: Request, res: Response) => {
  const accountId = await getAccountId(req);
  if (!accountId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const row = await one<{ id: string; credit_balance_usd: number }>(
    'SELECT id, credit_balance_usd FROM accounts WHERE id = $1',
    [accountId]
  );
  if (!row) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }

  res.json({
    accountId: row.id,
    balanceUsd: row.credit_balance_usd,
    currency: 'USD',
  });
});

router.post('/deduct', async (req: Request, res: Response) => {
  const accountId = await getAccountId(req);
  if (!accountId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const { amountUsd, agentId, memo, category } = req.body as {
    amountUsd: number;
    agentId: string;
    memo?: string;
    category?: string;
  };

  if (!amountUsd || amountUsd <= 0) {
    res.status(400).json({ error: 'amountUsd must be positive' });
    return;
  }

  const row = await one<{ credit_balance_usd: number }>(
    'SELECT credit_balance_usd FROM accounts WHERE id = $1',
    [accountId]
  );
  if (!row) {
    res.status(404).json({ error: 'Account not found' });
    return;
  }

  if (row.credit_balance_usd < amountUsd) {
    res.status(402).json({
      error: 'Insufficient credits',
      balance: row.credit_balance_usd,
      required: amountUsd,
    });
    return;
  }

  const newBalance = row.credit_balance_usd - amountUsd;
  await run('UPDATE accounts SET credit_balance_usd = $1 WHERE id = $2', [newBalance, accountId]);
  await run(
    `INSERT INTO credit_transactions (account_id, agent_id, amount_usd, type, memo, category, timestamp)
     VALUES ($1, $2, $3, 'deduct', $4, $5, $6)`,
    [accountId, agentId ?? null, amountUsd, memo ?? '', category ?? 'general', Date.now() / 1000]
  );

  res.json({ accountId, balanceUsd: newBalance, currency: 'USD', deducted: amountUsd });
});

router.post('/topup', async (req: Request, res: Response) => {
  if (process.env.NODE_ENV === 'production' && process.env.MORV_ALLOW_DEV_TOPUP !== 'true') {
    res.status(403).json({
      error: 'Dev topup disabled in production. Send USDC to treasury and POST /credits/purchase with txHash.',
    });
    return;
  }
  const accountId = await getAccountId(req);
  if (!accountId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const { amountUsd } = req.body as { amountUsd: number };
  if (!amountUsd || amountUsd <= 0) {
    res.status(400).json({ error: 'amountUsd must be positive' });
    return;
  }

  await run('UPDATE accounts SET credit_balance_usd = credit_balance_usd + $1 WHERE id = $2', [
    amountUsd,
    accountId,
  ]);
  await run(
    `INSERT INTO credit_transactions (account_id, amount_usd, type, timestamp) VALUES ($1, $2, 'topup', $3)`,
    [accountId, amountUsd, Date.now() / 1000]
  );

  const row = await one<{ credit_balance_usd: number }>(
    'SELECT credit_balance_usd FROM accounts WHERE id = $1',
    [accountId]
  );

  res.json({
    accountId,
    balanceUsd: row?.credit_balance_usd ?? 0,
    currency: 'USD',
    added: amountUsd,
  });
});

router.post('/purchase', async (req: Request, res: Response) => {
  const accountId = await getAccountId(req);
  if (!accountId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const { txHash, amountUsd } = req.body as { txHash?: string; amountUsd?: number };
  if (!txHash || !amountUsd || amountUsd <= 0) {
    res.status(400).json({ error: 'txHash and amountUsd required' });
    return;
  }

  const treasury = process.env.MORV_TREASURY;
  if (!treasury) {
    res.status(503).json({ error: 'MORV_TREASURY not configured' });
    return;
  }

  const verification = await verifyUsdcPayment({
    txHash,
    expectedRecipient: treasury,
    expectedAmountUsd: amountUsd,
  });

  if (!verification.valid) {
    res.status(400).json({ error: verification.reason ?? 'Payment verification failed' });
    return;
  }

  await run('UPDATE accounts SET credit_balance_usd = credit_balance_usd + $1 WHERE id = $2', [
    amountUsd,
    accountId,
  ]);
  await run(
    `INSERT INTO credit_transactions (account_id, amount_usd, type, memo, category, timestamp)
     VALUES ($1, $2, 'topup', $3, 'privy_usdc', $4)`,
    [accountId, amountUsd, txHash, Date.now() / 1000]
  );

  const row = await one<{ credit_balance_usd: number }>(
    'SELECT credit_balance_usd FROM accounts WHERE id = $1',
    [accountId]
  );

  res.json({
    accountId,
    balanceUsd: row?.credit_balance_usd ?? 0,
    added: amountUsd,
    txHash,
    verified: true,
  });
});

export { DEFAULT_SIGNUP_CREDITS };
export default router;
