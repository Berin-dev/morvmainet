import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { one, query, run } from '../db';
import { getAccountIdFromApiKey } from '../lib/accounts';

const router = Router();
const PLATFORM_FEE_RATE = 0.05;

async function getAccountId(req: Request): Promise<string | null> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) return null;
  return getAccountIdFromApiKey(auth.slice(7));
}

router.post('/register', async (req: Request, res: Response) => {
  const { email } = req.body as { email?: string };
  const id = uuidv4();
  const apiKey = `mv_${uuidv4().replace(/-/g, '')}`;
  const signupCredits = parseFloat(process.env.MORV_SIGNUP_CREDITS_USD ?? '1');
  await run(
    'INSERT INTO accounts (id, email, api_key, credit_balance_usd, created_at) VALUES ($1, $2, $3, $4, $5)',
    [id, email ?? null, apiKey, signupCredits, Date.now() / 1000]
  );
  res.status(201).json({ accountId: id, apiKey, creditsUsd: signupCredits });
});

router.get('/usage', async (req: Request, res: Response) => {
  const accountId = await getAccountId(req);
  if (!accountId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const since = Date.now() / 1000 - 30 * 24 * 3600;
  const rows = await query<{
    agent_id: string;
    tool_id: string;
    call_count: string;
    total_cost_usd: string;
  }>(
    `SELECT agent_id, tool_id, COUNT(*)::text AS call_count, SUM(amount_usd)::text AS total_cost_usd
     FROM usage_records WHERE account_id = $1 AND timestamp >= $2
     GROUP BY agent_id, tool_id`,
    [accountId, since]
  );

  res.json({
    records: rows.map((r) => ({
      agentId: r.agent_id,
      toolId: r.tool_id,
      callCount: parseInt(r.call_count, 10),
      totalCostUsd: parseFloat(r.total_cost_usd),
      periodStart: since,
      periodEnd: Date.now() / 1000,
    })),
  });
});

router.get('/statement', async (req: Request, res: Response) => {
  const accountId = await getAccountId(req);
  if (!accountId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const periodStart = Date.now() / 1000 - 30 * 24 * 3600;
  const periodEnd = Date.now() / 1000;

  const totalRow = await one<{ total: string }>(
    'SELECT COALESCE(SUM(amount_usd), 0)::text AS total FROM usage_records WHERE account_id = $1 AND timestamp >= $2',
    [accountId, periodStart]
  );

  const totalCostUsd = parseFloat(totalRow?.total ?? '0');
  const platformFeeUsd = totalCostUsd * PLATFORM_FEE_RATE;

  res.json({
    accountId,
    periodStart,
    periodEnd,
    totalCostUsd,
    platformFeeUsd,
    invoiceId: `inv_${uuidv4().slice(0, 8)}`,
    breakdown: [],
  });
});

router.post('/usage', async (req: Request, res: Response) => {
  const accountId = await getAccountId(req);
  if (!accountId) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const { agentId, toolId, amountUsd, category } = req.body as {
    agentId: string;
    toolId?: string;
    amountUsd: number;
    category?: string;
  };

  await run(
    'INSERT INTO usage_records (account_id, agent_id, tool_id, amount_usd, category, timestamp) VALUES ($1, $2, $3, $4, $5, $6)',
    [accountId, agentId, toolId ?? null, amountUsd, category ?? 'general', Date.now() / 1000]
  );

  res.status(201).json({ ok: true });
});

export default router;
