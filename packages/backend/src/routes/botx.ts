import { Router, Request, Response } from 'express';
import { buildCrcResponse } from '../lib/botx/crc';
import { getBotPollStatus, pollMentionsOnce } from '../lib/botx/poll-scheduler';
import {
  getBotConfig,
  isBotConfigured,
  isBotxEnabled,
  isMentionPollingConfigured,
  isWebhookConfigured,
} from '../lib/botx/config';
import { llmEnvSummary } from '../lib/web-llm';
import { subscribeBotToWebhook, getWebhookIdFromEnv } from '../lib/botx/x-subscribe';

const E2E_MATRIX = [
  { id: 'yield-mcp-hub', channel: 'MCP Hub', action: 'Run Yield on USDC compare', expects: 'result or approval URL' },
  { id: 'balancer-agent', channel: 'Agent chat', action: 'Balancer pool query', expects: 'result or approval URL' },
  { id: 'b20-deploy', channel: 'Agent + @morvlabs', action: 'deploy B20 $TEST', expects: 'Sepolia basescan + token' },
  { id: 'opensea-nft', channel: '@morvlabs', action: 'mint pfp NFT with image on tweet or parent reply', expects: 'approve URL + OpenSea link' },
  { id: 'unlinked-x', channel: '@morvlabs', action: 'mention from unlinked X', expects: 'no reply (skipped)' },
  { id: 'no-tag-x', channel: '@morvlabs', action: 'thread reply without @morvlabs', expects: 'no reply (skipped)' },
  { id: 'spam-x', channel: '@morvlabs', action: 'group tag / spam mention', expects: 'no reply (skipped)' },
];

const router = Router();

router.get('/health', (_req: Request, res: Response) => {
  const llm = llmEnvSummary();
  res.json({
    webhook: isWebhookConfigured(),
    mentionPoll: isMentionPollingConfigured(),
    autoPoll: getBotPollStatus(),
    botConfigured: isBotConfigured(),
    enabled: isBotxEnabled(),
    linkedOnly: true,
    botUserId: getBotConfig().botUserId || null,
    webhookId: getWebhookIdFromEnv(),
    llm,
    llmReady: Boolean(llm.groq || llm.xai || llm.bai),
  });
});

router.get('/crc', (req: Request, res: Response) => {
  const crcToken = typeof req.query.crc_token === 'string' ? req.query.crc_token : '';
  if (!crcToken) {
    res.status(400).json({ error: 'crc_token required' });
    return;
  }
  try {
    res.json({ response_token: buildCrcResponse(crcToken) });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

router.get('/e2e', (_req: Request, res: Response) => {
  res.json({ matrix: E2E_MATRIX });
});

router.post('/subscribe', async (_req: Request, res: Response) => {
  const webhookId = getWebhookIdFromEnv();
  if (!webhookId) {
    res.status(400).json({ error: 'Set X_WEBHOOK_ID on morv-api (from X console Webhooks tab)' });
    return;
  }
  try {
    const result = await subscribeBotToWebhook(webhookId);
    res.json({ webhookId, ...result });
  } catch (err) {
    res.status(502).json({ error: err instanceof Error ? err.message : String(err) });
  }
});

router.post('/poll', async (_req: Request, res: Response) => {
  const result = await pollMentionsOnce();
  res.json(result);
});

export default router;
