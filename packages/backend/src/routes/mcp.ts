import { Router, Request, Response } from 'express';
import { getAccountId } from '../lib/accounts';
import { assertAgentGuardForAccount } from '../lib/agent-guard-spend';
import { executeMcpPassthrough, listMcpTools } from '../lib/mcp-passthrough';
import { KNOWN_MCP_SERVERS } from '../lib/mcp-url-guard';
import { deductCredits, getCreditBalance } from '../lib/account-credits';
import { one, run } from '../db';

const PASSTHROUGH_PRICE_USD = parseFloat(process.env.MORV_MCP_PASSTHROUGH_PRICE_USD ?? '0.02');

const router = Router();

router.get('/servers', (_req: Request, res: Response) => {
  const servers = KNOWN_MCP_SERVERS.filter((s) => s.url?.trim());
  res.json({ servers });
});

router.post('/list-tools', async (req: Request, res: Response) => {
  const accountId = await getAccountId(req);
  if (!accountId) {
    res.status(401).json({ error: 'API key required' });
    return;
  }

  const { endpoint, priceUsd } = req.body as { endpoint?: string; priceUsd?: number };
  if (!endpoint?.trim()) {
    res.status(400).json({ error: 'endpoint required' });
    return;
  }

  const cost = priceUsd ?? PASSTHROUGH_PRICE_USD;
  try {
    await assertAgentGuardForAccount(accountId, [cost]);
    const balance = await getCreditBalance(accountId);
    if (balance < cost) {
      res.status(402).json({ error: 'Insufficient credits', balanceUsd: balance, costUsd: cost });
      return;
    }

    const result = await listMcpTools(endpoint, cost > 0 ? cost : undefined);
    await deductCredits({
      accountId,
      amountUsd: cost,
      agentId: 'web-agent',
      memo: `mcp-list: ${endpoint.slice(0, 60)}`,
    });
    await run(
      `INSERT INTO usage_records (account_id, agent_id, tool_id, amount_usd, category, timestamp)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [accountId, 'web-agent', 'mcp-passthrough', cost, 'mcp', Date.now() / 1000]
    );

    res.json({ ...result, costUsd: cost, balanceUsd: balance - cost });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('AgentGuard blocked')) {
      res.status(403).json({ error: msg, status: 'agent_guard_blocked' });
      return;
    }
    res.status(502).json({ error: msg });
  }
});

router.post('/passthrough', async (req: Request, res: Response) => {
  const accountId = await getAccountId(req);
  if (!accountId) {
    res.status(401).json({ error: 'API key required' });
    return;
  }

  const { endpoint, toolName, args, prompt, priceUsd, agentId } = req.body as {
    endpoint?: string;
    toolName?: string;
    args?: Record<string, unknown>;
    prompt?: string;
    priceUsd?: number;
    agentId?: string;
  };

  if (!endpoint?.trim()) {
    res.status(400).json({ error: 'endpoint required' });
    return;
  }
  if (!toolName?.trim() && !prompt?.trim()) {
    res.status(400).json({ error: 'toolName or prompt required' });
    return;
  }

  const cost = priceUsd ?? PASSTHROUGH_PRICE_USD;
  const start = Date.now();

  try {
    await assertAgentGuardForAccount(accountId, [cost]);
    const balance = await getCreditBalance(accountId);
    if (balance < cost) {
      res.status(402).json({ error: 'Insufficient credits', balanceUsd: balance, costUsd: cost });
      return;
    }

    const result = await executeMcpPassthrough({
      endpoint,
      toolName,
      args,
      prompt,
      priceUsd: cost > 0 ? cost : undefined,
    });

    await deductCredits({
      accountId,
      amountUsd: cost,
      agentId: agentId ?? 'web-agent',
      memo: `mcp-call: ${result.toolName} @ ${result.endpoint.slice(0, 50)}`,
    });
    await run(
      `INSERT INTO usage_records (account_id, agent_id, tool_id, amount_usd, category, timestamp)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [accountId, agentId ?? 'web-agent', 'mcp-passthrough', cost, 'mcp', Date.now() / 1000]
    );

    const accountRow = await one<{ credit_balance_usd: number }>(
      'SELECT credit_balance_usd FROM accounts WHERE id = $1',
      [accountId]
    );

    res.json({
      status: 'success',
      output: result.output,
      endpoint: result.endpoint,
      toolName: result.toolName,
      strategy: result.strategy,
      toolsAvailable: result.toolsAvailable,
      costUsd: cost,
      durationMs: Date.now() - start,
      balanceUsd: accountRow?.credit_balance_usd ?? balance - cost,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('AgentGuard blocked')) {
      res.status(403).json({ error: msg, status: 'agent_guard_blocked' });
      return;
    }
    res.status(502).json({ error: msg });
  }
});

export default router;
