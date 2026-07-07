import { Router, Request, Response } from 'express';
import { getAccountId } from '../lib/accounts';
import { challengeAgentClaim } from '../lib/adversarial-agent';
import {
  formatIntegrityFriendly,
  formatMemoryFriendly,
  integrityAgentSteps,
  memoryAgentSteps,
} from '../lib/agent-friendly';
import { queryMemory, storeMemory } from '../lib/agent-memory';
import { MORV_AGENT_PERSONAS } from '../lib/virtuals-acp-map';
import { getAcpRunnerStatus } from '../lib/virtuals-acp-runner';

const router = Router();

router.get('/acp/status', (_req: Request, res: Response) => {
  res.json(getAcpRunnerStatus());
});

router.get('/catalog', (_req: Request, res: Response) => {
  res.json({
    personas: MORV_AGENT_PERSONAS.map((p) => ({
      id: p.id,
      slug: p.slug,
      name: p.id === 'adversarial' ? 'Integrity Guard' : 'Collective Memory',
      tagline: p.tagline,
      capabilities: p.morvToday,
    })),
    registry: { label: 'Agent registry', chains: ['base', 'baseSepolia'] },
  });
});

router.post('/adversarial/challenge', async (req: Request, res: Response) => {
  const accountId = await getAccountId(req);
  if (!accountId) {
    res.status(401).json({ error: 'Sign in required' });
    return;
  }

  const { claim, context, sourceUrl } = req.body as {
    claim?: string;
    context?: string;
    sourceUrl?: string;
  };

  if (!claim?.trim()) {
    res.status(400).json({ error: 'claim required' });
    return;
  }

  const result = await challengeAgentClaim({
    claim: claim.trim(),
    context: context?.trim(),
    sourceUrl: sourceUrl?.trim(),
  });

  res.json({
    persona: 'morv-agent',
    capability: 'integrity',
    friendlyMessage: formatIntegrityFriendly(result.verdict),
    ...result,
    agentSteps: integrityAgentSteps(result.verdict),
  });
});

router.post('/memory/store', async (req: Request, res: Response) => {
  const accountId = await getAccountId(req);
  if (!accountId) {
    res.status(401).json({ error: 'Sign in required' });
    return;
  }

  const { subjectAgentId, key, content, metadata } = req.body as {
    subjectAgentId?: string;
    key?: string;
    content?: string;
    metadata?: Record<string, unknown>;
  };

  if (!subjectAgentId?.trim() || !key?.trim() || !content?.trim()) {
    res.status(400).json({ error: 'subjectAgentId, key, content required' });
    return;
  }

  const stored = await storeMemory({
    accountId,
    subjectAgentId: subjectAgentId.trim(),
    key: key.trim(),
    content: content.trim(),
    metadata,
  });

  res.status(201).json({
    persona: 'morv-agent',
    capability: 'memory',
    id: stored.id,
    friendlyMessage: `Saved under **${subjectAgentId.trim()}** / \`${key.trim()}\`. Ask me anytime in Memory mode.`,
    agentSteps: memoryAgentSteps('store'),
  });
});

router.post('/memory/query', async (req: Request, res: Response) => {
  const accountId = await getAccountId(req);
  if (!accountId) {
    res.status(401).json({ error: 'Sign in required' });
    return;
  }

  const { subjectAgentId, query: q, limit } = req.body as {
    subjectAgentId?: string;
    query?: string;
    limit?: number;
  };

  if (!q?.trim()) {
    res.status(400).json({ error: 'query required' });
    return;
  }

  const result = await queryMemory({
    accountId,
    subjectAgentId: subjectAgentId?.trim(),
    query: q.trim(),
    limit,
  });

  res.json({
    persona: 'morv-agent',
    capability: 'memory',
    ...result,
    friendlyMessage: formatMemoryFriendly(result.answer, result.entries.length),
    agentSteps: memoryAgentSteps('query', result.entries.length),
  });
});

export default router;
