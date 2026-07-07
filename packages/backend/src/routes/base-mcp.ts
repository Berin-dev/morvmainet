import { Router, Request, Response } from 'express';
import { getAccountIdFromApiKey } from '../lib/accounts';
import {
  BASE_MCP_PLUGINS,
  BASE_MCP_PLUGIN_CATEGORIES,
  BASE_MCP_SERVER_URL,
} from '../lib/base-mcp-config';
import {
  buildAuthorizeUrl,
  exchangeAuthorizationCode,
  generatePkce,
  registerOAuthClient,
} from '../lib/base-mcp-oauth';
import {
  callBaseMcpPlugin,
  callBaseMcpTool,
  clearBaseMcpToolCache,
  ensureAgentWalletAddress,
  getBaseMcpAccessToken,
  listBaseMcpToolsForAccount,
  tryListBaseMcpToolsPublic,
} from '../lib/base-mcp-client';
import { synthesizeToolOutputForUser } from '../lib/web-llm';
import { parseActionOutcome } from '../lib/action-outcome';
import { sanitizeUserFacingError, finalizeOnchainChatReply } from '../lib/agent-friendly';
import {
  consumeOAuthPending,
  deleteBaseMcpConnection,
  ensureBaseMcpTables,
  getBaseMcpConnection,
  newOAuthState,
  purgeStaleOAuthPending,
  saveOAuthPending,
  upsertBaseMcpConnection,
} from '../lib/base-mcp-store';
import { baseMcpOAuthRedirectUri } from '../lib/base-mcp-config';
import { listMorvBaseMcpCatalogTools } from '../lib/base-mcp-catalog-bridge';
import { fetchOpenSeaDropsPreview } from '../lib/base-mcp-opensea-flow';

const router = Router();

void ensureBaseMcpTables().catch((err) => {
  console.warn('[Base MCP] table init deferred:', err instanceof Error ? err.message : err);
});

router.get('/tools', async (_req: Request, res: Response) => {
  const tools = listMorvBaseMcpCatalogTools();
  res.json({
    source: 'Base MCP + Morv catalog',
    server: BASE_MCP_SERVER_URL,
    docs: 'https://docs.base.org/ai-agents/quickstart',
    plugins: BASE_MCP_PLUGINS,
    tools,
    total: tools.length,
  });
});

router.get('/tools/:id', (req: Request, res: Response) => {
  const tool = listMorvBaseMcpCatalogTools().find((t) => t.id === req.params.id);
  if (!tool) {
    res.status(404).json({ error: 'Tool not found' });
    return;
  }
  res.json(tool);
});

router.get('/plugins', (_req: Request, res: Response) => {
  res.json({
    plugins: getPluginWithCapabilityHints(),
    categories: BASE_MCP_PLUGIN_CATEGORIES,
    total: BASE_MCP_PLUGINS.length,
  });
});

router.get('/opensea/drops', async (_req: Request, res: Response) => {
  try {
    const preview = await fetchOpenSeaDropsPreview();
    res.json(preview);
  } catch (err) {
    res.status(502).json({ error: sanitizeUserFacingError(err) });
  }
});

/** Public tool names (unauthenticated probe — may be empty) */
router.get('/tool-names', async (_req: Request, res: Response) => {
  const tools = await tryListBaseMcpToolsPublic();
  res.json({
    connected: false,
    tools: tools.map((t) => ({ name: t.name, description: t.description?.slice(0, 120) })),
  });
});

router.get('/status', async (req: Request, res: Response) => {
  const apiKey = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!apiKey) {
    res.json({ configured: true, connected: false, server: BASE_MCP_SERVER_URL });
    return;
  }

  try {
    const accountId = await getAccountIdFromApiKey(apiKey);
    if (!accountId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const row = await getBaseMcpConnection(accountId);
    const token = row ? await getBaseMcpAccessToken(accountId) : null;
    const walletAddress =
      row && token
        ? (row.wallet_address ?? (await ensureAgentWalletAddress(accountId)))
        : row?.wallet_address ?? null;
    res.json({
      configured: true,
      connected: Boolean(token),
      reconnectRequired: Boolean(row) && !token,
      server: BASE_MCP_SERVER_URL,
      walletAddress,
      scopes: row?.scopes ?? null,
      connectedAt: row?.connected_at ?? null,
    });
  } catch {
    res.status(401).json({ error: 'Unauthorized' });
  }
});

router.post('/connect', async (req: Request, res: Response) => {
  const apiKey = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!apiKey) {
    res.status(401).json({ error: 'API key required' });
    return;
  }

  try {
    const accountId = await getAccountIdFromApiKey(apiKey);
    if (!accountId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    await purgeStaleOAuthPending();

    const redirectUri = baseMcpOAuthRedirectUri();
    const clientId = await registerOAuthClient(redirectUri);
    const { codeVerifier, codeChallenge } = generatePkce();
    const state = newOAuthState();

    await saveOAuthPending({
      state,
      account_id: accountId,
      code_verifier: codeVerifier,
      client_id: clientId,
      created_at: Date.now() / 1000,
    });

    const authUrl = await buildAuthorizeUrl({ clientId, state, codeChallenge });

    res.json({
      authUrl,
      state,
      redirectUri,
      message: 'Open the link, sign in with Base Account, and approve access.',
    });
  } catch (err) {
    res.status(500).json({ error: sanitizeUserFacingError(err) });
  }
});

router.get('/callback', async (req: Request, res: Response) => {
  const code = typeof req.query.code === 'string' ? req.query.code : '';
  const state = typeof req.query.state === 'string' ? req.query.state : '';
  const dashboardUrl = process.env.MORV_DASHBOARD_URL?.trim() || 'https://morv.run';

  if (!code || !state) {
    res.redirect(`${dashboardUrl}/mcp?base_mcp=error&reason=missing_code`);
    return;
  }

  try {
    const pending = await consumeOAuthPending(state);
    if (!pending) {
      res.redirect(`${dashboardUrl}/mcp?base_mcp=error&reason=invalid_state`);
      return;
    }

    const tokens = await exchangeAuthorizationCode({
      code,
      codeVerifier: pending.code_verifier,
      clientId: pending.client_id,
    });

    const now = Date.now() / 1000;
    await upsertBaseMcpConnection({
      account_id: pending.account_id,
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token ?? null,
      expires_at: tokens.expires_in ? now + tokens.expires_in : null,
      scopes: tokens.scope ?? null,
      wallet_address: null,
      client_id: pending.client_id,
    });

    await ensureAgentWalletAddress(pending.account_id);

    res.redirect(`${dashboardUrl}/mcp?base_mcp=connected`);
  } catch {
    res.redirect(`${dashboardUrl}/mcp?base_mcp=error&reason=oauth_failed`);
  }
});

router.post('/disconnect', async (req: Request, res: Response) => {
  const apiKey = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!apiKey) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  try {
    const accountId = await getAccountIdFromApiKey(apiKey);
    if (!accountId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    await deleteBaseMcpConnection(accountId);
    clearBaseMcpToolCache(accountId);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: sanitizeUserFacingError(err) });
  }
});

router.get('/linked-tools', async (req: Request, res: Response) => {
  const apiKey = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!apiKey) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  try {
    const accountId = await getAccountIdFromApiKey(apiKey);
    if (!accountId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const token = await getBaseMcpAccessToken(accountId);
    if (!token) {
      res.status(403).json({
        error: sanitizeUserFacingError(new Error('AGENT_WALLET_RECONNECT_REQUIRED')),
        connected: false,
        needsReconnect: true,
      });
      return;
    }
    const tools = await listBaseMcpToolsForAccount(accountId);
    res.json({ connected: true, tools });
  } catch (err) {
    res.status(422).json({ error: sanitizeUserFacingError(err) });
  }
});

router.post('/call', async (req: Request, res: Response) => {
  const apiKey = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!apiKey) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const { toolName, args } = req.body as { toolName?: string; args?: Record<string, unknown> };
  if (!toolName?.trim()) {
    res.status(400).json({ error: 'toolName required' });
    return;
  }

  try {
    const accountId = await getAccountIdFromApiKey(apiKey);
    if (!accountId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const result = await callBaseMcpTool({ accountId, toolName: toolName.trim(), args });
    res.json({ ok: true, ...result });
  } catch (err) {
    res.status(422).json({ ok: false, error: sanitizeUserFacingError(err) });
  }
});

router.post('/plugin/:pluginId/call', async (req: Request, res: Response) => {
  const apiKey = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!apiKey) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const { prompt, mediaUrl, dropSlug } = req.body as {
    prompt?: string;
    mediaUrl?: string;
    dropSlug?: string;
  };
  if (!prompt?.trim()) {
    res.status(400).json({ error: 'prompt required' });
    return;
  }

  try {
    const accountId = await getAccountIdFromApiKey(apiKey);
    if (!accountId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const linked = await getBaseMcpConnection(accountId);
    if (!linked) {
      res.status(403).json({
        ok: false,
        needsAgentWallet: true,
        error: 'Create your Agent Wallet first — tap Allow on the MCP Hub banner or in Agent chat.',
      });
      return;
    }

    const result = await callBaseMcpPlugin({
      accountId,
      pluginId: req.params.pluginId,
      prompt: prompt.trim(),
      mediaUrl: typeof mediaUrl === 'string' ? mediaUrl : undefined,
      dropSlug: typeof dropSlug === 'string' ? dropSlug : undefined,
    });

    const syn = await synthesizeToolOutputForUser({
      userMessage: prompt.trim(),
      scenario: `base_mcp_plugin:${req.params.pluginId}`,
      toolOutput: result.output ?? result.rawText,
      approvalUrl: result.approvalUrl,
    });

    const outcome = parseActionOutcome({
      toolOutput: result.output ?? result.rawText,
      approvalUrl: result.approvalUrl,
      pluginId: req.params.pluginId,
    });

    res.json({
      ok: true,
      ...result,
      friendlyMessage: finalizeOnchainChatReply(syn.answer, outcome),
      llmUsed: syn.llmUsed,
      outcome,
    });
  } catch (err) {
    res.status(422).json({ ok: false, error: sanitizeUserFacingError(err) });
  }
});

router.post('/request-status', async (req: Request, res: Response) => {
  const apiKey = req.headers.authorization?.replace(/^Bearer\s+/i, '') ?? '';
  const { requestId } = req.body as { requestId?: string };
  if (!requestId?.trim()) {
    res.status(400).json({ error: 'requestId required' });
    return;
  }

  try {
    const accountId = await getAccountIdFromApiKey(apiKey);
    if (!accountId) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    const { getRequestStatus, mapRequestStatusToApproval } = await import('../lib/base-mcp-request-status');
    const tools = await listBaseMcpToolsForAccount(accountId);
    const status = await getRequestStatus(accountId, tools, requestId.trim());
    const approvalStatus = mapRequestStatusToApproval(status.status);

    let message = 'Waiting for your signature in Base Account.';
    if (approvalStatus === 'submitted') message = 'Signed — confirming on Base…';
    if (approvalStatus === 'confirmed') message = 'Transaction confirmed on Base.';
    if (approvalStatus === 'failed') message = 'Transaction failed or was rejected. Check Base Account or try again.';

    res.json({
      ok: true,
      requestId: status.requestId,
      status: status.status,
      approvalStatus,
      message,
      output: status.output,
      rawText: status.rawText,
    });
  } catch (err) {
    res.status(422).json({ ok: false, error: sanitizeUserFacingError(err) });
  }
});

export default router;
