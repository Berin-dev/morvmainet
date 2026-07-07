import { base, baseSepolia } from '@account-kit/infra';
import {
  AcpAgent,
  AssetToken,
  AgentSort,
  OnlineStatus,
  PrivyAlchemyEvmProviderAdapter,
  type JobRoomEntry,
  type JobSession,
  type AcpAgentDetail,
} from '@virtuals-protocol/acp-node-v2';
import { challengeAgentClaim } from './adversarial-agent';
import { queryMemory, storeMemory } from './agent-memory';
import { getAcpConfig, type AcpConfig } from './acp-config';

export type AcpRunnerStatus = {
  enabled: boolean;
  running: boolean;
  walletAddress?: string;
  agentId?: string;
  chain?: string;
  offerings: string[];
  lastError?: string;
  startedAt?: string;
};

const EXPECTED_OFFERINGS = ['contextLookup', 'integrityaudit'];

let agent: AcpAgent | null = null;
let status: AcpRunnerStatus = {
  enabled: false,
  running: false,
  offerings: EXPECTED_OFFERINGS,
};

const jobRequirements = new Map<string, Record<string, unknown>>();

function jobKey(session: JobSession): string {
  return `${session.chainId}:${session.jobId}`;
}

function normalizeOffering(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]/g, '');
}

function parseRequirement(content: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(content) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    /* free-text requirement */
  }
  return { raw: content };
}

async function deliverForOffering(
  offeringKey: string,
  req: Record<string, unknown>,
  config: AcpConfig
): Promise<string> {
  if (offeringKey.includes('contextlookup') || offeringKey === 'contextlookup') {
    const result = await queryMemory({
      accountId: config.memoryAccountId,
      subjectAgentId: typeof req.subjectAgentId === 'string' ? req.subjectAgentId : undefined,
      query:
        typeof req.query === 'string'
          ? req.query
          : typeof req.raw === 'string'
            ? req.raw
            : JSON.stringify(req),
    });
    return JSON.stringify({
      summary: result.answer,
      entryCount: result.entries.length,
      entries: result.entries.slice(0, 8),
      llmUsed: result.llmUsed,
    });
  }

  if (offeringKey.includes('integrityaudit') || offeringKey.includes('integrity')) {
    const claim =
      typeof req.claim === 'string'
        ? req.claim
        : typeof req.raw === 'string'
          ? req.raw
          : JSON.stringify(req);
    const evidenceUrl = typeof req.evidenceUrl === 'string' ? req.evidenceUrl : undefined;
    const { verdict } = await challengeAgentClaim({ claim, sourceUrl: evidenceUrl });
    return JSON.stringify(verdict);
  }

  return JSON.stringify({ error: 'Unknown offering', offering: offeringKey, received: req });
}

function resolveOfferingKey(session: JobSession): string {
  const job = session.job as { description?: string; offeringName?: string; name?: string } | undefined;
  const raw = job?.offeringName ?? job?.description ?? job?.name ?? '';
  return normalizeOffering(raw);
}

async function handleEntry(session: JobSession, entry: JobRoomEntry, config: AcpConfig): Promise<void> {
  const offeringKey = resolveOfferingKey(session);
  const offeringLabel = session.job?.description ?? (offeringKey || 'unknown');

  if (entry.kind === 'system') {
    switch (entry.event.type) {
      case 'job.created':
        console.log(`[Morv ACP] job.created id=${session.jobId} offering=${offeringLabel}`);
        return;
      case 'job.completed':
        console.log(`[Morv ACP] job.completed id=${session.jobId}`);
        jobRequirements.delete(jobKey(session));
        return;
      default:
        break;
    }
  }

  if (entry.kind === 'message' && entry.contentType === 'requirement' && session.status === 'open') {
    const req = parseRequirement(entry.content);
    jobRequirements.set(jobKey(session), req);
    await session.setBudget(AssetToken.usdc(config.offeringPriceUsd, session.chainId));
    console.log(`[Morv ACP] budget set job=${session.jobId} offering=${offeringLabel}`);
    return;
  }

  if (entry.kind === 'system' && entry.event.type === 'job.funded') {
    const req = jobRequirements.get(jobKey(session)) ?? {};
    const deliverable = await deliverForOffering(offeringKey, req, config);
    await session.submit(deliverable);
    console.log(`[Morv ACP] submitted job=${session.jobId} offering=${offeringLabel}`);
    return;
  }

  if (entry.kind === 'message') {
    const provider = session.job?.providerAddress ?? config.walletAddress;
    try {
      await storeMemory({
        accountId: config.memoryAccountId,
        subjectAgentId: provider,
        key: `acp-job-${session.jobId}`,
        content: await session.toContext(),
        metadata: { source: 'acp', jobId: session.jobId, chainId: session.chainId },
      });
    } catch (err) {
      console.warn('[Morv ACP] memory sync skipped:', err instanceof Error ? err.message : err);
    }
  }
}

export function getAcpRunnerStatus(): AcpRunnerStatus {
  return { ...status };
}

export function getRunningAcpAgent(): AcpAgent | null {
  return agent;
}

/** Registry search — uses the live ACP client when online. */
export async function browseAcpRegistryAgents(
  keyword: string,
  topK = 8
): Promise<AcpAgentDetail[]> {
  if (!agent || !status.running) return [];
  try {
    return await agent.browseAgents(keyword.trim() || 'agent', {
      sortBy: [AgentSort.SUCCESSFUL_JOB_COUNT, AgentSort.SUCCESS_RATE],
      topK: Math.min(Math.max(topK, 1), 12),
      isOnline: OnlineStatus.ALL,
      showHidden: false,
    });
  } catch (err) {
    console.warn('[Morv ACP] browseAgents failed:', err instanceof Error ? err.message : err);
    return [];
  }
}

const RECONNECT_DELAYS_MS = [3_000, 8_000, 20_000, 45_000, 90_000];

async function sleepMs(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

async function connectAcpProvider(config: AcpConfig): Promise<void> {
  const chains = config.chainName === 'baseSepolia' ? [baseSepolia] : [base];
  const provider = await PrivyAlchemyEvmProviderAdapter.create({
    walletAddress: config.walletAddress,
    walletId: config.walletId,
    signerPrivateKey: config.signerPrivateKey,
    chains,
    builderCode: config.builderCode,
  });

  agent = await AcpAgent.create({ provider });

  agent.on('entry', async (session, entry) => {
    try {
      await handleEntry(session, entry, config);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[Morv ACP] entry error job=${session.jobId}:`, msg);
    }
  });

  await agent.start(() => {
    console.log('[Morv ACP] Online — SSE listener active · offerings: contextLookup, integrityaudit');
  });

  status = { ...status, running: true, startedAt: new Date().toISOString(), lastError: undefined };
}

export async function startVirtualsAcpRunner(): Promise<void> {
  const config = getAcpConfig();
  if (!config) {
    status = { enabled: false, running: false, offerings: EXPECTED_OFFERINGS };
    console.log('[Morv ACP] Skipped — set ACP_AGENT_WALLET, ACP_WALLET_ID, ACP_SIGNER_PRIVATE_KEY');
    return;
  }

  status = {
    enabled: true,
    running: false,
    walletAddress: config.walletAddress,
    agentId: config.agentId,
    chain: config.chainName,
    offerings: EXPECTED_OFFERINGS,
  };

  for (let attempt = 0; attempt <= RECONNECT_DELAYS_MS.length; attempt++) {
    try {
      await connectAcpProvider(config);
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      status = { ...status, running: false, lastError: msg };
      console.error(`[Morv ACP] start failed (attempt ${attempt + 1}):`, msg);
      if (agent) {
        try {
          await agent.stop();
        } catch {
          /* ignore */
        }
        agent = null;
      }
      if (attempt >= RECONNECT_DELAYS_MS.length) break;
      await sleepMs(RECONNECT_DELAYS_MS[attempt] ?? 90_000);
    }
  }

  console.error('[Morv ACP] Gave up reconnecting — check Privy wallet + ACP env on Railway');
}

export async function stopVirtualsAcpRunner(): Promise<void> {
  if (agent) {
    await agent.stop();
    agent = null;
  }
  status = { ...status, running: false };
}
