import './load-env';
import express from 'express';
import cors from 'cors';
import marketplaceRoutes from './routes/marketplace';
import billingRoutes from './routes/billing';
import agentsRoutes from './routes/agents';
import toolsRoutes from './routes/tools';
import gatewayRoutes from './routes/gateway';
import creditsRoutes from './routes/credits';
import baseMcpRoutes from './routes/base-mcp';
import agentRunRoutes from './routes/agent-run';
import b20Routes from './routes/b20';
import morvAgentsRoutes from './routes/morv-agents';
import authRoutes from './routes/auth';
import mcpRoutes from './routes/mcp';
import botxRoutes from './routes/botx';
import { handleBotxWebhook, handleBotxWebhookCrc } from './routes/botx-webhook';
import { getBotxPollMs, isBotxEnabled } from './lib/botx/config';
import { startBotMentionPollScheduler } from './lib/botx/poll-scheduler';
import { subscribeBotToWebhook, getWebhookIdFromEnv } from './lib/botx/x-subscribe';
import { initDb, pingDb } from './db';
import { getDbError, isDbReady, setDbReady } from './db/state';
import {
  getCorsOrigins,
  getProductionWarnings,
  logEnvStatus,
  resolveSelfUrl,
  validateProductionEnv,
} from './lib/env';
import { llmEnvSummary } from './lib/web-llm';
import { isAcpConfigured } from './lib/acp-config';
import { BASE_MCP_SERVER_URL } from './lib/base-mcp-config';
import { isBankrConfigured } from './lib/bankr-client';
import { isCoinbaseConfigured } from './lib/coinbase-config';
import { x402WalletStatus } from './lib/x402-paid-fetch';
import { startVirtualsAcpRunner, stopVirtualsAcpRunner } from './lib/virtuals-acp-runner';

function isClientAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const e = err as { type?: string; code?: string; message?: string };
  return (
    e.type === 'request.aborted' ||
    e.code === 'ECONNABORTED' ||
    (typeof e.message === 'string' && e.message.toLowerCase().includes('request aborted'))
  );
}

const app = express();
const PORT = parseInt(process.env.PORT ?? '3001', 10);
const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const corsOrigins = getCorsOrigins();
app.use(
  cors({
    origin: corsOrigins === true ? true : corsOrigins,
    credentials: true,
  })
);
app.get('/botx/webhook', handleBotxWebhookCrc);
app.post('/botx/webhook', express.raw({ type: 'application/json' }), (req, res) => {
  void handleBotxWebhook(req, res);
});
app.use(express.json());

logEnvStatus();

const envMissing = validateProductionEnv();
const envWarnings = getProductionWarnings();

if (envMissing.length > 0) {
  console.error(`[Morv Backend] Missing env (fix in Railway Variables): ${envMissing.join(', ')}`);
}

for (const warning of envWarnings) {
  console.warn(`[Morv Backend] ${warning}`);
}

app.get('/health', (_req, res) => {
  res.json({
    status: 'ok',
    service: 'morv-backend',
    version: '0.1.0',
    production: IS_PRODUCTION,
    dbReady: isDbReady(),
    selfUrl: resolveSelfUrl(),
  });
});

app.get('/ready', async (_req, res) => {
  const missing = validateProductionEnv();
  const dbOk = isDbReady() || (await pingDb());

  if (missing.length > 0 || !dbOk) {
    res.status(503).json({
      ready: false,
      missing,
      database: dbOk,
      dbError: getDbError(),
    });
    return;
  }

  const x402 = x402WalletStatus();
  res.json({
    ready: true,
    treasury: Boolean(process.env.MORV_TREASURY),
    privy: Boolean(process.env.PRIVY_APP_SECRET),
    database: true,
    selfUrl: resolveSelfUrl(),
    llm: llmEnvSummary(),
    x402Wallet: x402.provider !== 'plain',
    x402Provider: x402.provider,
    bankr: isBankrConfigured(),
    coinbase: isCoinbaseConfigured(),
    mcpPassthrough: true,
    agentGuard: {
      dailyLimitUsd: parseFloat(process.env.MORV_AGENTGUARD_DAILY_USD ?? '50'),
      perTxLimitUsd: parseFloat(process.env.MORV_AGENTGUARD_PER_TX_USD ?? '10'),
    },
    acp: isAcpConfigured(),
    baseMcp: { server: BASE_MCP_SERVER_URL, legacyCoinbaseTools: process.env.MORV_LEGACY_COINBASE_TOOLS === 'true' },
  });
});

app.get('/status', async (_req, res) => {
  const x402 = x402WalletStatus();
  const dbOk = isDbReady() || (await pingDb());
  res.json({
    ok: dbOk && validateProductionEnv().length === 0,
    service: 'morv-backend',
    database: dbOk,
    llm: llmEnvSummary(),
    x402: x402.provider !== 'plain',
    x402Provider: x402.provider,
    bankr: isBankrConfigured(),
    botx: isBotxEnabled(),
    baseMcp: BASE_MCP_SERVER_URL,
    selfUrl: resolveSelfUrl(),
  });
});

app.use('/marketplace', marketplaceRoutes);
app.use('/gateway', gatewayRoutes);
app.use('/credits', creditsRoutes);
app.use('/auth', authRoutes);
app.use('/base-mcp', baseMcpRoutes);
app.use('/agent', agentRunRoutes);
app.use('/b20', b20Routes);
app.use('/morv-agents', morvAgentsRoutes);
app.use('/billing', billingRoutes);
app.use('/agents', agentsRoutes);
app.use('/tools', toolsRoutes);
app.use('/mcp', mcpRoutes);
app.use('/botx', botxRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (isClientAbortError(err)) {
    if (!res.headersSent) res.status(499).end();
    return;
  }
  console.error('[Morv Backend] unhandled error:', err);
  if (!res.headersSent) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function connectDatabase(): Promise<void> {
  const maxAttempts = 15;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await initDb();
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[Morv DB] attempt ${attempt}/${maxAttempts} failed: ${msg}`);
      if (attempt === maxAttempts) {
        setDbReady(false, msg);
        return;
      }
      await sleep(2000);
    }
  }
}

async function start() {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Morv Backend] Listening on 0.0.0.0:${PORT}`);
    console.log(`[Morv Backend] Public URL: ${resolveSelfUrl()}`);
  });

  void connectDatabase();
  void startVirtualsAcpRunner();
  if (isBotxEnabled()) {
    startBotMentionPollScheduler(getBotxPollMs());
    console.log(`[Morv BotX] Mention poll every ${getBotxPollMs()}ms`);
    const webhookId = getWebhookIdFromEnv();
    if (webhookId) {
      void subscribeBotToWebhook(webhookId).then((r) => {
        console.log(`[Morv BotX] Webhook subscription: ${r.detail}`);
      });
    } else {
      console.warn('[Morv BotX] X_WEBHOOK_ID not set — subscribe @morvlabs in X console or POST /botx/subscribe');
    }
  }
}

process.on('SIGTERM', () => {
  void stopVirtualsAcpRunner();
});

process.on('SIGINT', () => {
  void stopVirtualsAcpRunner();
});

void start();

process.on('unhandledRejection', (reason) => {
  console.error('[Morv Backend] unhandledRejection:', reason);
});

export default app;
