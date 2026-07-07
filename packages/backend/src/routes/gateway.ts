import { Router, Request, Response } from 'express';
import { one, rowToManifest, run, type DbMcpTool } from '../db';
import { getAccountId } from '../lib/accounts';
import { assertAgentGuardForAccount } from '../lib/agent-guard-spend';
import { verifyUsdcPayment } from '../chain/verify-payment';
import { executeMarketplaceTool } from '../lib/execute-tool';

/** SDK/CLI credits path — onchain user actions go through /agent/chat + Base MCP OAuth. */

const PLATFORM_FEE_RATE = parseFloat(process.env.MORV_PLATFORM_FEE_RATE ?? '0.1');
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

function getTreasury(): string {
  const treasury = process.env.MORV_TREASURY;
  if (!treasury && IS_PRODUCTION) {
    throw new Error('MORV_TREASURY env var required in production');
  }
  return treasury ?? '0x0000000000000000000000000000000000000000';
}

const router = Router();

router.post('/execute', async (req: Request, res: Response) => {
  let treasury: string;
  try {
    treasury = getTreasury();
  } catch (err) {
    res.status(500).json({ error: String(err) });
    return;
  }

  const { toolId, input, agentId, requestId, paymentTxHash } = req.body as {
    toolId: string;
    input: Record<string, unknown>;
    agentId: string;
    requestId: string;
    paymentTxHash?: string;
  };

  if (!toolId || !agentId || !requestId) {
    res.status(400).json({ error: 'toolId, agentId, and requestId required' });
    return;
  }

  const row = await one<DbMcpTool>('SELECT * FROM marketplace_tools WHERE id = $1', [toolId]);
  if (!row) {
    res.status(404).json({ error: `Tool '${toolId}' not found` });
    return;
  }

  const tool = rowToManifest(row);
  const startTime = Date.now();
  const accountId = await getAccountId(req);

  const isPaid =
    tool.pricing.type === 'per_request' && (tool.pricing.pricePerRequestUsd ?? 0) > 0;
  const priceUsd = tool.pricing.pricePerRequestUsd ?? 0;
  const platformFeeUsd = isPaid ? priceUsd * PLATFORM_FEE_RATE : 0;
  const providerAmountUsd = isPaid ? priceUsd - platformFeeUsd : 0;

  if (isPaid && !accountId) {
    res.status(401).json({ error: 'API key required for paid MCP tools' });
    return;
  }

  if (isPaid && !paymentTxHash) {
    if (accountId) {
      let agentGuard;
      try {
        agentGuard = await assertAgentGuardForAccount(accountId, [priceUsd]);
      } catch (err) {
        res.status(403).json({ error: String(err), status: 'agent_guard_blocked' });
        return;
      }

      const accountRow = await one<{ credit_balance_usd: number }>(
        'SELECT credit_balance_usd FROM accounts WHERE id = $1',
        [accountId]
      );
      if (!accountRow || accountRow.credit_balance_usd < priceUsd) {
        res.status(402).json({
          error: 'Insufficient credits',
          balance: accountRow?.credit_balance_usd ?? 0,
          required: priceUsd,
          status: 'insufficient_credits',
        });
        return;
      }

      const newBalance = accountRow.credit_balance_usd - priceUsd;
      await run('UPDATE accounts SET credit_balance_usd = $1 WHERE id = $2', [newBalance, accountId]);
      await run(
        `INSERT INTO credit_transactions (account_id, agent_id, amount_usd, type, memo, category, timestamp)
         VALUES ($1, $2, $3, 'deduct', $4, 'mcp', $5)`,
        [accountId, agentId, priceUsd, `MCP: ${toolId}`, Date.now() / 1000]
      );

      try {
        const output = await executeMarketplaceTool(tool.id, input ?? {});
        const durationMs = Date.now() - startTime;

        await run(
          `INSERT INTO usage_records (account_id, agent_id, tool_id, amount_usd, category, timestamp)
           VALUES ($1, $2, $3, $4, 'mcp', $5)`,
          [accountId, agentId, toolId, priceUsd, Date.now() / 1000]
        );

        res.json({
          status: 'success',
          requestId,
          toolId,
          output,
          costUsd: priceUsd,
          platformFeeUsd,
          durationMs,
          network: 'base',
          paidVia: 'credits',
          agentGuard,
        });
      } catch (err) {
        res.status(500).json({ error: String(err) });
      }
      return;
    }

    res.status(402).json({
      status: 'payment_required',
      requestId,
      toolId,
      amountUsd: priceUsd,
      platformFeeUsd,
      providerAmountUsd,
      currency: 'USDC',
      recipient: treasury,
      network: 'base',
      chainId: 8453,
      memo: `Morv MCP: ${toolId} | agent: ${agentId} | req: ${requestId}`,
    });
    return;
  }

  if (isPaid && paymentTxHash) {
    if (accountId) {
      try {
        await assertAgentGuardForAccount(accountId, [priceUsd]);
      } catch (err) {
        res.status(403).json({ error: String(err), status: 'agent_guard_blocked' });
        return;
      }
    }

    const existing = await one<{ request_id: string }>(
      'SELECT request_id FROM gateway_payments WHERE tx_hash = $1',
      [paymentTxHash]
    );

    if (existing && existing.request_id !== requestId) {
      res.status(400).json({ error: 'Transaction hash already used for another request' });
      return;
    }

    const idempotent = await one<{ request_id: string }>(
      'SELECT request_id FROM gateway_payments WHERE request_id = $1',
      [requestId]
    );

    if (!idempotent) {
      const verification = await verifyUsdcPayment({
        txHash: paymentTxHash,
        expectedRecipient: treasury,
        expectedAmountUsd: priceUsd,
      });

      if (!verification.valid) {
        res.status(402).json({
          error: 'Payment verification failed',
          reason: verification.reason,
          status: 'payment_invalid',
        });
        return;
      }
    }
  }

  try {
    const output = await executeMarketplaceTool(tool.id, input ?? {});
    const durationMs = Date.now() - startTime;

    if (isPaid && paymentTxHash) {
      await run(
        `INSERT INTO usage_records (account_id, agent_id, tool_id, amount_usd, category, timestamp)
         VALUES ($1, $2, $3, $4, 'mcp', $5)`,
        [accountId ?? 'unknown', agentId, toolId, priceUsd, Date.now() / 1000]
      );

      await run(
        `INSERT INTO gateway_payments (request_id, tool_id, agent_id, tx_hash, amount_usd, platform_fee_usd, timestamp)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (request_id) DO NOTHING`,
        [requestId, toolId, agentId, paymentTxHash, priceUsd, platformFeeUsd, Date.now() / 1000]
      );
    }

    res.json({
      status: 'success',
      requestId,
      toolId,
      output,
      costUsd: priceUsd,
      platformFeeUsd,
      durationMs,
      network: 'base',
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'morv-gateway',
    network: 'base',
    chainId: 8453,
    platformFeeRate: PLATFORM_FEE_RATE,
    production: IS_PRODUCTION,
  });
});

export default router;
