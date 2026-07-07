import { Router, Request, Response } from 'express';
import { query, one, run } from '../db';

const router = Router();

router.get('/', async (_req: Request, res: Response) => {
  const agents = await query(
    'SELECT id, name, is_paused, policy_json, created_at FROM agents'
  );
  res.json({ agents });
});

router.post('/', async (req: Request, res: Response) => {
  const { id, name, policy, accountId = 'default' } = req.body as {
    id: string;
    name?: string;
    policy: Record<string, unknown>;
    accountId?: string;
  };

  if (!id || !policy) {
    res.status(400).json({ error: 'id and policy required' });
    return;
  }

  await run(
    `INSERT INTO agents (id, account_id, name, policy_json, is_paused, created_at)
     VALUES ($1, $2, $3, $4, 0, $5)
     ON CONFLICT (id) DO UPDATE SET
       account_id = EXCLUDED.account_id,
       name = EXCLUDED.name,
       policy_json = EXCLUDED.policy_json`,
    [id, accountId, name ?? id, JSON.stringify(policy), Date.now() / 1000]
  );

  res.status(201).json({ id, name: name ?? id, policy });
});

router.get('/:id', async (req: Request, res: Response) => {
  const row = await one<{
    id: string;
    name: string;
    policy_json: string;
    is_paused: number;
  }>('SELECT * FROM agents WHERE id = $1', [req.params.id]);

  if (!row) {
    res.status(404).json({ error: 'Agent not found' });
    return;
  }

  res.json({
    id: row.id,
    name: row.name,
    policy: JSON.parse(row.policy_json),
    isPaused: Boolean(row.is_paused),
  });
});

router.post('/:id/pause', async (req: Request, res: Response) => {
  const { reason } = req.body as { reason?: string };
  await run('UPDATE agents SET is_paused = 1 WHERE id = $1', [req.params.id]);
  res.json({ id: req.params.id, isPaused: true, reason: reason ?? 'Manual pause' });
});

router.post('/:id/resume', async (req: Request, res: Response) => {
  await run('UPDATE agents SET is_paused = 0 WHERE id = $1', [req.params.id]);
  res.json({ id: req.params.id, isPaused: false });
});

export default router;
