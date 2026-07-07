/**
 * Unified Morv Agent — one chat gate; routes to integrity, memory, x402, MCP, scrape behind the scenes.
 * Paid actions return Run proposals; free agents execute immediately in parallel.
 */

import { challengeAgentClaim } from './adversarial-agent';
import { formatIntegrityFriendly, formatMemoryFriendly, integrityAgentSteps, memoryAgentSteps, sanitizeUserFacingError, finalizeOnchainChatReply } from './agent-friendly';
import {
  isAgentWalletReadIntent,
  isNftMintIntent,
} from './agent-intent-router';
import { classifyAgentIntent } from './orchestrator/classify-intent';
import { searchAcpRegistryAgents, morvNativeRegistryHits, type RegistryAgentHit } from './acp-agent-discovery';
import { queryMemory, storeMemory } from './agent-memory';
import { getCreditBalance } from './account-credits';
import { executeMarketplaceTool } from './execute-tool';
import { buildMarketBrief } from './agent-structured';
import { executeRemoteAgentService } from './x402-client';
import { searchX402Services, type DiscoveredService } from './x402-discovery';
import { chatCompletion } from './llm-router';
import { synthesizeAgentAnswer, summarizeScrapedPage, wrapMorvAgentReply, synthesizeToolOutputForUser } from './web-llm';
import { readPersonalWalletFacts } from './user-wallet-read';
import { executeMcpPassthrough } from './mcp-passthrough';
import { KNOWN_MCP_SERVERS } from './mcp-url-guard';
import { callBaseMcpTool, ensureAgentWalletAddress, getBaseMcpAccessToken, resolveBaseMcpTool } from './base-mcp-client';
import { runBaseMcpPluginFlow } from './base-mcp-plugin-flows';
import { extractOpenSeaDropSlug, resolvePluginFlowKind } from './base-mcp-flow-utils';
import { resolveBaseMcpPlugin } from './base-mcp-plugin-router';
import { detectPluginInputGap } from './base-mcp-plugin-input';
import {
  getPluginById,
  getPluginsByCategory,
  type BaseMcpPluginCategory,
} from './base-mcp-plugins';
import { getBaseMcpConnection } from './base-mcp-store';
import { readWalletTokenBalances } from './wallet-balances';
import {
  executeB20Command,
  executeB20Deploy,
  b20NetworkNote,
  parseB20Network,
  resolveB20Network,
} from './b20-intent';
import { findB20Command } from './b20-commands';
import { defaultB20Network, type B20NetworkId } from './b20-network';
import { parseActionOutcome, parseB20DeployOutcome, type ActionOutcome } from './action-outcome';
import type { AgentStep } from './agent-steps';
import { run } from '../db';
import { getPlatformCapabilities, assertLlmConfigured, PlatformNotReadyError } from './platform-readiness';

export type ChatProposalKind = 'x402' | 'scrape' | 'mcp' | 'base_mcp' | 'setup_agent_wallet' | 'privy_wallet' | 'b20';

export type ChatProposal = {
  id: string;
  kind: ChatProposalKind;
  resource: string;
  priceUsd: string | null;
  label: string;
  reason: string;
  meta?: {
    question?: string;
    mcpToolName?: string;
    baseMcpTool?: string;
    baseMcpArgs?: Record<string, unknown>;
    baseMcpPluginFlow?: boolean;
    baseMcpMediaUrl?: string;
    pluginId?: string;
    dropSlug?: string;
    serviceType?: string;
    apiType?: string;
    internalRoute?: 'integrity' | 'memory_query';
    privyAction?: 'deposit' | 'withdraw' | 'swap' | 'balance';
    acpOffering?: string;
    providerAddress?: string;
    b20CommandId?: string;
    b20Args?: Record<string, string>;
    b20Network?: B20NetworkId;
    b20DeployName?: string;
    b20DeploySymbol?: string;
    b20DeployVariant?: 'asset' | 'stablecoin';
  };
};

export type ConfirmProposal = {
  kind: ChatProposalKind;
  resourceUrl?: string;
  url?: string;
  mcpEndpoint?: string;
  priceUsd?: string | null;
  taskPrompt?: string;
  question?: string;
  mcpToolName?: string;
  baseMcpTool?: string;
  baseMcpArgs?: Record<string, unknown>;
  baseMcpPluginFlow?: boolean;
  baseMcpMediaUrl?: string;
  baseMcpPluginId?: string;
  baseMcpDropSlug?: string;
  serviceType?: string;
  b20CommandId?: string;
  b20Args?: Record<string, string>;
  b20Network?: B20NetworkId;
  b20DeployName?: string;
  b20DeploySymbol?: string;
  b20DeployVariant?: 'asset' | 'stablecoin';
};

export type AgentChatResult = {
  reply: string;
  terminalSteps: AgentStep[];
  proposals?: ChatProposal[];
  costUsd: number;
  balanceUsd: number;
  needsClarify?: boolean;
  llmUsed?: boolean;
  warnings?: string[];
  platform?: ReturnType<typeof getPlatformCapabilities>;
  outcome?: ActionOutcome;
};

type Intent =
  | { kind: 'clarify'; question: string }
  | { kind: 'integrity'; claim: string }
  | { kind: 'memory_query'; query: string; subjectAgentId?: string }
  | { kind: 'memory_store'; subjectAgentId: string; key: string; content: string }
  | { kind: 'scrape'; url: string; question?: string }
  | { kind: 'market' }
  | { kind: 'discovery'; query: string }
  | { kind: 'task'; prompt: string }
  | { kind: 'mcp'; endpoint?: string; prompt: string; toolName?: string }
  | { kind: 'onchain_read'; prompt: string; walletTarget?: 'agent' | 'personal' }
  | { kind: 'onchain_write'; prompt: string; action: string; pluginId?: string; walletTarget?: 'agent' | 'personal' }
  | { kind: 'privy_wallet'; action: 'deposit' | 'withdraw' | 'swap' | 'balance'; prompt: string }
  | { kind: 'plugin_pick'; category: BaseMcpPluginCategory; prompt: string; pluginId?: string; mediaUrl?: string }
  | { kind: 'b20_deploy'; name: string; symbol: string; network?: B20NetworkId; variant?: 'asset' | 'stablecoin' }
  | { kind: 'b20_inspect'; tokenAddress: string; network?: B20NetworkId }
  | {
      kind: 'b20_command';
      commandId: string;
      args: Record<string, string>;
      network?: B20NetworkId;
      needsConfirm: boolean;
      label: string;
    }
  | { kind: 'chat'; reply: string };

const URL_RE = /https?:\/\/[^\s<>"']+/i;
const SCRAPE_PRICE_USD = 0;
const MCP_PASSTHROUGH_PRICE_USD = 0;

function hostFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url.slice(0, 40);
  }
}

function step(id: string, label: string, status: AgentStep['status'] = 'done'): AgentStep {
  return { id, label, status };
}

function upsertStep(steps: AgentStep[], s: AgentStep): void {
  const i = steps.findIndex((x) => x.id === s.id);
  if (i >= 0) steps[i] = s;
  else steps.push(s);
}

/** Collapse duplicate step ids (running → done) so live activity never shows stale spinners. */
export function normalizeTerminalSteps(steps: AgentStep[]): AgentStep[] {
  const out: AgentStep[] = [];
  const indexById = new Map<string, number>();
  for (const s of steps) {
    const i = indexById.get(s.id);
    if (i !== undefined) out[i] = s;
    else {
      indexById.set(s.id, out.length);
      out.push({ ...s });
    }
  }
  const last = out[out.length - 1];
  if (last && (last.status === 'done' || last.status === 'error')) {
    for (const s of out) {
      if (s.status === 'running') s.status = 'done';
    }
  }
  return out;
}

function x402Proposal(s: DiscoveredService, i: number, reason: string): ChatProposal {
  return {
    id: `x402-${i}-${s.rank}`,
    kind: 'x402',
    resource: s.resource,
    priceUsd: s.priceUsd,
    label: hostFromUrl(s.resource),
    reason,
    meta: { serviceType: 'paid-api', apiType: s.type },
  };
}

function mcpProposal(
  endpoint: string,
  name: string,
  reason: string,
  i: number,
  toolName?: string
): ChatProposal {
  return {
    id: `mcp-${i}-${endpoint.slice(-12)}`,
    kind: 'mcp',
    resource: endpoint,
    priceUsd: null,
    label: name,
    reason,
    meta: { serviceType: 'remote-tool', ...(toolName ? { mcpToolName: toolName } : {}) },
  };
}

function scrapeProposal(url: string, question?: string): ChatProposal {
  return {
    id: `scrape-${hostFromUrl(url)}`,
    kind: 'scrape',
    resource: url,
    priceUsd: null,
    label: hostFromUrl(url),
    reason: 'Web scrape + 3-bullet AI summary',
    meta: question ? { question } : undefined,
  };
}

function setupAgentWalletProposal(): ChatProposal {
  return {
    id: 'setup-agent-wallet',
    kind: 'setup_agent_wallet',
    resource: 'morv:setup-agent-wallet',
    priceUsd: null,
    label: 'Create Agent Wallet',
    reason: 'One-time setup — your Morv agent wallet on Base for swaps, DeFi, and plugins',
    meta: { serviceType: 'setup' },
  };
}

function privyWalletProposal(action: 'deposit' | 'withdraw' | 'swap' | 'balance'): ChatProposal {
  const labels: Record<string, { label: string; reason: string }> = {
    deposit: {
      label: 'Deposit · QR',
      reason: 'Open Privy — scan QR or copy address to receive USDC on Base',
    },
    withdraw: {
      label: 'Withdraw USDC',
      reason: 'Send USDC from your Privy wallet — you approve in Privy',
    },
    swap: {
      label: 'Swap ETH ↔ USDC',
      reason: 'Swap on Base via your Privy wallet (Kyber route, Privy signature)',
    },
    balance: {
      label: 'Check balance',
      reason: 'Read ETH and USDC on your Privy login wallet',
    },
  };
  const info = labels[action] ?? labels.balance;
  return {
    id: `privy-wallet-${action}`,
    kind: 'privy_wallet',
    resource: `morv:privy-wallet:${action}`,
    priceUsd: null,
    label: info.label,
    reason: info.reason,
    meta: { serviceType: 'privy-wallet', privyAction: action },
  };
}

function b20Proposal(params: {
  label: string;
  reason: string;
  network: B20NetworkId;
  commandId?: string;
  args?: Record<string, string>;
  deploy?: { name: string; symbol: string; variant?: 'asset' | 'stablecoin' };
}): ChatProposal {
  return {
    id: `b20-${params.commandId ?? 'deploy'}-${Date.now()}`,
    kind: 'b20',
    resource: `morv:b20:${params.commandId ?? 'deploy'}`,
    priceUsd: null,
    label: params.label,
    reason: params.reason,
    meta: {
      serviceType: 'b20',
      b20CommandId: params.commandId,
      b20Args: params.args,
      b20Network: params.network,
      b20DeployName: params.deploy?.name,
      b20DeploySymbol: params.deploy?.symbol,
      b20DeployVariant: params.deploy?.variant,
    },
  };
}

async function runB20ConfirmedAction(params: {
  accountId: string;
  message: string;
  confirm: ConfirmProposal;
  terminalSteps: AgentStep[];
}): Promise<AgentChatResult> {
  const network =
    params.confirm.b20Network ?? parseB20Network(params.message) ?? defaultB20Network();
  params.terminalSteps.push(step('b20', `B20 · ${b20NetworkNote(network)}`, 'running'));

  if (params.confirm.b20DeployName && params.confirm.b20DeploySymbol) {
    try {
      const result = await executeB20Deploy({
        name: params.confirm.b20DeployName,
        symbol: params.confirm.b20DeploySymbol,
        network,
        variant: params.confirm.b20DeployVariant,
      });
      params.terminalSteps.push(
        step('b20', result.ok ? 'B20 deployed' : 'B20 deploy failed', result.ok ? 'done' : 'error')
      );
      const raw = result.lines.join('\n');
      const outcome = result.ok
        ? parseB20DeployOutcome({
            token: result.token,
            txHash: result.txHash,
            name: params.confirm.b20DeployName,
            symbol: params.confirm.b20DeploySymbol,
            network,
          })
        : undefined;
      const syn = await synthesizeToolOutputForUser({
        userMessage: params.message,
        scenario: 'b20_deploy',
        toolOutput: result.ok ? `${raw}\nToken: ${result.token}\n${b20NetworkNote(network)}` : raw || result.error,
      });
      return {
        reply: syn.answer,
        terminalSteps: params.terminalSteps,
        costUsd: 0,
        balanceUsd: await getCreditBalance(params.accountId),
        llmUsed: syn.llmUsed,
        outcome,
      };
    } catch (err) {
      return {
        reply: sanitizeUserFacingError(err),
        terminalSteps: [...params.terminalSteps, step('b20', 'Deploy error', 'error')],
        costUsd: 0,
        balanceUsd: await getCreditBalance(params.accountId),
      };
    }
  }

  if (params.confirm.b20CommandId) {
    const result = await executeB20Command({
      commandId: params.confirm.b20CommandId,
      args: params.confirm.b20Args ?? {},
      network,
    });
    params.terminalSteps.push(
      step('b20', result.ok ? 'B20 command complete' : 'B20 command failed', result.ok ? 'done' : 'error')
    );
    const syn = await synthesizeToolOutputForUser({
      userMessage: params.message,
      scenario: 'b20_inspect',
      toolOutput: result.lines.join('\n') || result.stdout || result.stderr || result.error,
      extraNotes: b20NetworkNote(network),
    });
    return {
      reply: syn.answer,
      terminalSteps: params.terminalSteps,
      costUsd: 0,
      balanceUsd: await getCreditBalance(params.accountId),
      llmUsed: syn.llmUsed,
    };
  }

  return {
    reply: 'Missing B20 action details. Try again from Agent chat or morv.run/b20.',
    terminalSteps: [...params.terminalSteps, step('b20', 'Missing B20 action', 'error')],
    costUsd: 0,
    balanceUsd: await getCreditBalance(params.accountId),
  };
}

async function replyNeedsAgentWallet(params: {
  accountId: string;
  userMessage: string;
  terminalSteps: AgentStep[];
  pendingIntent?: string;
}): Promise<AgentChatResult | null> {
  const linked = await getBaseMcpConnection(params.accountId);
  if (!linked) {
    const proposal = setupAgentWalletProposal();
    params.terminalSteps.push(step('wallet', 'Agent wallet required', 'done'));
    const reply = await buildUserReply({
      userMessage: params.userMessage,
      scenario: 'setup_agent_wallet',
      rawContent:
        'Before I can run onchain actions or Base MCP plugins, you need an Agent Wallet. This is separate from your personal login wallet. Tap **Create Agent Wallet** and approve once in Base.',
      terminalSteps: params.terminalSteps,
      proposals: [proposal],
    });
    return {
      reply,
      terminalSteps: params.terminalSteps,
      proposals: [proposal],
      costUsd: 0,
      balanceUsd: await getCreditBalance(params.accountId),
    };
  }

  const token = await getBaseMcpAccessToken(params.accountId);
  if (!token) {
    params.terminalSteps.push(step('wallet', 'Reconnect Agent Wallet', 'done'));
    const reply = await buildUserReply({
      userMessage: params.userMessage,
      scenario: 'agent_wallet_reconnect',
      rawContent:
        'Your Agent Wallet session expired. Reconnect once at morv.run/profile → **Allow — Connect Base Account**. Your ETH/USDC on Base stay in the wallet.',
      terminalSteps: params.terminalSteps,
    });
    return {
      reply,
      terminalSteps: params.terminalSteps,
      costUsd: 0,
      balanceUsd: await getCreditBalance(params.accountId),
    };
  }

  return null;
}

function isWalletLookupQuery(message: string): boolean {
  return isAgentWalletReadIntent(message);
}

/** Direct agent wallet read — no Base MCP (avoids chain-arg bugs). */
async function buildAgentWalletReadReply(params: {
  accountId: string;
  message: string;
  terminalSteps: AgentStep[];
}): Promise<AgentChatResult | null> {
  const linked = await getBaseMcpConnection(params.accountId);
  if (!linked) return null;
  const address = linked.wallet_address ?? (await ensureAgentWalletAddress(params.accountId));
  if (!address) return null;

  params.terminalSteps.push(step('wallet', 'Agent Wallet address', 'running'));
  const bal = await readWalletTokenBalances(address);
  params.terminalSteps.push(step('wallet', 'Agent Wallet address', 'done'));

  const raw = [
    `Agent Wallet (Base smart wallet): ${address}`,
    `ETH balance: ${bal.eth}`,
    `USDC balance: ${bal.usdc}`,
    '',
    'To fund: send USDC or ETH on Base to this address from your personal wallet, exchange, or Profile → Personal wallet → Deposit.',
    'View on Basescan: https://basescan.org/address/' + address,
  ].join('\n');

  const syn = await synthesizeToolOutputForUser({
    userMessage: params.message,
    scenario: 'agent_wallet_read',
    toolOutput: raw,
    extraNotes: 'Give the full 0x address clearly. Reply in the user language.',
  });

  return {
    reply: syn.answer,
    terminalSteps: params.terminalSteps,
    costUsd: 0,
    balanceUsd: await getCreditBalance(params.accountId),
    llmUsed: syn.llmUsed,
  };
}

async function tryAgentWalletHelpReply(params: {
  accountId: string;
  message: string;
  terminalSteps: AgentStep[];
}): Promise<AgentChatResult | null> {
  if (!isWalletLookupQuery(params.message)) return null;

  params.terminalSteps.push(step('read', 'Reading your message…', 'done'));
  const blocked = await replyNeedsAgentWallet({
    accountId: params.accountId,
    userMessage: params.message,
    terminalSteps: params.terminalSteps,
  });
  if (blocked) return blocked;

  return buildAgentWalletReadReply(params);
}

function pluginFlowProposal(
  plugin: { id: string; label: string; description: string },
  mediaUrl: string | undefined,
  i = 0,
  dropSlug?: string
): ChatProposal {
  return {
    id: `plugin-${i}-${plugin.id}`,
    kind: 'base_mcp',
    resource: `base-mcp:plugin:${plugin.id}`,
    priceUsd: null,
    label: plugin.label,
    reason: dropSlug
      ? `${plugin.description} (drop: ${dropSlug})`
      : plugin.description,
    meta: {
      baseMcpPluginFlow: true,
      pluginId: plugin.id,
      baseMcpMediaUrl: mediaUrl,
      dropSlug,
      serviceType: 'onchain',
    },
  };
}

function baseMcpProposal(
  label: string,
  reason: string,
  toolName: string,
  args: Record<string, unknown>,
  i = 0
): ChatProposal {
  return {
    id: `onchain-${i}-${toolName}`,
    kind: 'base_mcp',
    resource: 'base-mcp:onchain',
    priceUsd: null,
    label,
    reason,
    meta: { baseMcpTool: toolName, baseMcpArgs: args, serviceType: 'onchain' },
  };
}

async function buildPluginProposals(params: {
  category: BaseMcpPluginCategory;
  prompt: string;
  accountId: string;
  pluginId?: string;
  mediaUrl?: string;
}): Promise<ChatProposal[]> {
  const fullPrompt = params.mediaUrl
    ? `${params.prompt}\nImage URL: ${params.mediaUrl}`
    : params.prompt;
  const slug = extractOpenSeaDropSlug(fullPrompt);

  const route = resolveBaseMcpPlugin(fullPrompt, params.mediaUrl);
  const resolvedPluginId = route?.pluginId ?? params.pluginId ?? '';
  const flowKind = resolvePluginFlowKind({
    message: fullPrompt,
    pluginId: resolvedPluginId,
    mediaUrl: params.mediaUrl,
  });

  const pickPlugin = (id: string) => {
    const plugin = getPluginById(id);
    return plugin ? [pluginFlowProposal(plugin, params.mediaUrl, 0, slug ?? undefined)] : [];
  };

  if (route) {
    return pickPlugin(route.pluginId);
  }

  if (flowKind === 'flaunch_image_launch' && params.mediaUrl) {
    return pickPlugin('flaunch');
  }

  if (flowKind === 'opensea_drop_mint' && slug) {
    return pickPlugin('opensea');
  }

  if (flowKind === 'opensea_list_drops' || (resolvedPluginId === 'opensea' && !params.mediaUrl && !slug)) {
    return pickPlugin('opensea');
  }

  if (flowKind === 'opensea_swap' || flowKind === 'base_swap') {
    return pickPlugin(resolvedPluginId === 'opensea' ? 'opensea' : 'kyber');
  }

  if (params.pluginId) {
    return pickPlugin(params.pluginId);
  }

  const fallbackId = params.category === 'nft' ? 'opensea' : params.category === 'trade' ? 'kyber' : undefined;
  if (fallbackId) return pickPlugin(fallbackId);

  const plugins = getPluginsByCategory(params.category);
  if (plugins[0]) return [pluginFlowProposal(plugins[0], params.mediaUrl, 0, slug ?? undefined)];
  return [];
}

function proposalLaneLabel(p: ChatProposal): string {
  if (p.meta?.internalRoute === 'integrity') return 'Integrity Guard';
  if (p.meta?.internalRoute === 'memory_query') return 'Collective Memory';
  if (p.meta?.serviceType === 'registry' || p.resource.startsWith('acp:')) return 'Registry agent';
  if (p.kind === 'x402') return 'Paid API';
  if (p.kind === 'mcp') return 'Remote tool';
  if (p.kind === 'setup_agent_wallet') return 'Setup';
  if (p.kind === 'privy_wallet') return 'PRIVY';
  if (p.kind === 'base_mcp') return 'Onchain';
  return p.label;
}

function proposalsSummary(proposals: ChatProposal[]): string {
  return proposals
    .map(
      (p) =>
        `• ${p.label} (${proposalLaneLabel(p)}${p.priceUsd ? ` ~$${p.priceUsd}` : ', free'}) — ${p.reason}`
    )
    .join('\n');
}

function parseProposalPrice(p: ChatProposal): number {
  if (!p.priceUsd) return 0;
  const n = parseFloat(p.priceUsd);
  return Number.isFinite(n) ? n : 0;
}

/** Run cards only for paid x402 / priced actions. Free onchain (base_mcp) runs immediately. */
function isPaidProposal(p: ChatProposal): boolean {
  return parseProposalPrice(p) > 0;
}

function isAutoRunnableFreeProposal(p: ChatProposal): boolean {
  if (parseProposalPrice(p) > 0) return false;
  if (p.kind === 'setup_agent_wallet' || p.kind === 'privy_wallet') return false;
  return p.kind === 'base_mcp' || p.kind === 'scrape';
}

function proposalToConfirm(proposal: ChatProposal, prompt: string): ConfirmProposal {
  if (proposal.kind === 'base_mcp') {
    return {
      kind: 'base_mcp',
      taskPrompt: prompt,
      baseMcpPluginFlow: proposal.meta?.baseMcpPluginFlow,
      baseMcpPluginId: proposal.meta?.pluginId,
      baseMcpMediaUrl: proposal.meta?.baseMcpMediaUrl,
      baseMcpDropSlug: proposal.meta?.dropSlug,
      baseMcpTool: proposal.meta?.baseMcpTool,
      baseMcpArgs: proposal.meta?.baseMcpArgs,
    };
  }
  if (proposal.kind === 'b20') {
    return {
      kind: 'b20',
      taskPrompt: prompt,
      b20CommandId: proposal.meta?.b20CommandId,
      b20Args: proposal.meta?.b20Args,
      b20Network: proposal.meta?.b20Network,
      b20DeployName: proposal.meta?.b20DeployName,
      b20DeploySymbol: proposal.meta?.b20DeploySymbol,
      b20DeployVariant: proposal.meta?.b20DeployVariant,
    };
  }
  if (proposal.kind === 'scrape') {
    return {
      kind: 'scrape',
      taskPrompt: prompt,
      url: proposal.resource,
      question: proposal.meta?.question,
    };
  }
  return { kind: proposal.kind, taskPrompt: prompt };
}

async function autoRunSingleFreeProposal(params: {
  accountId: string;
  agentId: string;
  message: string;
  proposals: ChatProposal[];
  terminalSteps: AgentStep[];
}): Promise<AgentChatResult | null> {
  if (params.proposals.length !== 1) return null;
  const proposal = params.proposals[0]!;
  if (!isAutoRunnableFreeProposal(proposal)) return null;

  const inner = await handleAgentChat({
    accountId: params.accountId,
    agentId: params.agentId,
    message: params.message,
    confirmProposal: proposalToConfirm(proposal, params.message),
  });

  return {
    ...inner,
    terminalSteps: [...params.terminalSteps, ...inner.terminalSteps],
  };
}

function discoveryResultSummary(params: {
  paidProposals: ChatProposal[];
  freeCount: number;
  query: string;
}): string {
  const { paidProposals, freeCount, query } = params;
  if (!paidProposals.length && freeCount === 0) {
    return `No matches yet for "${query}". Try a Base MCP plugin, web scrape, or paste a URL.`;
  }

  const lead: string[] = [];
  if (freeCount > 0) {
    lead.push(`Ran ${freeCount} free agent${freeCount === 1 ? '' : 's'} in parallel.`);
  }
  if (!paidProposals.length) {
    return lead.join(' ');
  }

  lead.push(
    `${paidProposals.length} onchain option${paidProposals.length === 1 ? '' : 's'} for "${query}". Tap Run — you approve in Agent Wallet.`
  );
  return lead.join(' ');
}

async function executeFreeProposal(params: {
  accountId: string;
  proposal: ChatProposal;
  prompt: string;
  terminalSteps: AgentStep[];
}): Promise<{ label: string; content: string } | null> {
  const { accountId, proposal, prompt, terminalSteps } = params;
  const resource = proposal.resource;

  if (proposal.meta?.internalRoute === 'integrity' || resource.includes('integrity')) {
    terminalSteps.push(step(`free-${proposal.id}`, `${proposal.label} — analyzing`, 'running'));
    const result = await challengeAgentClaim({ claim: prompt });
    terminalSteps.push(step(`free-${proposal.id}`, `${proposal.label} — analyzing`, 'done'));
    terminalSteps.push(...integrityAgentSteps(result.verdict).slice(1));
    return { label: proposal.label, content: formatIntegrityFriendly(result.verdict) };
  }

  if (proposal.meta?.internalRoute === 'memory_query' || resource.includes('memory')) {
    terminalSteps.push(step(`free-${proposal.id}`, `${proposal.label} — fetching context`, 'running'));
    const result = await queryMemory({ accountId, query: prompt, limit: 8 });
    terminalSteps.push(step(`free-${proposal.id}`, `${proposal.label} — fetching context`, 'done'));
    terminalSteps.push(...memoryAgentSteps('query', result.entries.length).slice(1));
    return { label: proposal.label, content: formatMemoryFriendly(result.answer, result.entries.length) };
  }

  if (resource.startsWith('acp:') && parseProposalPrice(proposal) <= 0) {
    terminalSteps.push(step(`free-${proposal.id}`, `${proposal.label} — connecting`, 'running'));
    terminalSteps.push(step(`free-${proposal.id}`, `${proposal.label} — connecting`, 'done'));
    return {
      label: proposal.label,
      content: `${proposal.label} received your request. Results will appear here once the registry channel completes.`,
    };
  }

  return null;
}

async function runFreeProposalsInParallel(params: {
  accountId: string;
  prompt: string;
  allProposals: ChatProposal[];
  terminalSteps: AgentStep[];
}): Promise<{ paidProposals: ChatProposal[]; freeSummary: string; freeCount: number }> {
  const paidProposals = params.allProposals.filter(isPaidProposal);
  const freeProposals = params.allProposals.filter((p) => !isPaidProposal(p));
  if (!freeProposals.length) {
    return { paidProposals, freeSummary: '', freeCount: 0 };
  }

  const results = await Promise.allSettled(
    freeProposals.map((p) =>
      executeFreeProposal({
        accountId: params.accountId,
        proposal: p,
        prompt: params.prompt,
        terminalSteps: params.terminalSteps,
      })
    )
  );

  const freeSummary = results
    .flatMap((r) => (r.status === 'fulfilled' && r.value ? [r.value] : []))
    .map((r) => `**${r.label}**\n${r.content}`)
    .join('\n\n');

  return { paidProposals, freeSummary, freeCount: freeProposals.length };
}

async function buildDiscoveryReply(opts: {
  accountId: string;
  userMessage: string;
  scenario: string;
  query: string;
  allProposals: ChatProposal[];
  terminalSteps: AgentStep[];
  prefix?: string;
}): Promise<{ reply: string; proposals?: ChatProposal[] }> {
  const { paidProposals, freeSummary, freeCount } = await runFreeProposalsInParallel({
    accountId: opts.accountId,
    prompt: opts.query,
    allProposals: opts.allProposals,
    terminalSteps: opts.terminalSteps,
  });

  opts.terminalSteps.push(
    step(
      'found',
      freeCount
        ? `${freeCount} free ran · ${paidProposals.length} paid option${paidProposals.length === 1 ? '' : 's'}`
        : `${paidProposals.length} paid option${paidProposals.length === 1 ? '' : 's'}`,
      'done'
    )
  );

  const rawContent = [
    opts.prefix,
    freeSummary,
    discoveryResultSummary({ paidProposals, freeCount, query: opts.query }),
  ]
    .filter(Boolean)
    .join('\n\n');

  const reply = await buildUserReply({
    userMessage: opts.userMessage,
    scenario: opts.scenario,
    rawContent,
    terminalSteps: opts.terminalSteps,
    proposals: paidProposals.length ? paidProposals : undefined,
  });

  return { reply, proposals: paidProposals.length ? paidProposals : undefined };
}

async function buildUserReply(opts: {
  userMessage: string;
  scenario: string;
  rawContent: string;
  terminalSteps: AgentStep[];
  proposals?: ChatProposal[];
}): Promise<string> {
  upsertStep(opts.terminalSteps, step('wrap', 'Preparing your answer…', 'running'));
  const wrapped = await wrapMorvAgentReply({
    userMessage: opts.userMessage,
    scenario: opts.scenario,
    rawContent: opts.rawContent,
    proposalsSummary: opts.proposals?.length ? proposalsSummary(opts.proposals) : undefined,
  });
  upsertStep(opts.terminalSteps, step('wrap', 'Preparing your answer…', 'done'));
  return wrapped.answer;
}

function registryHitToProposal(hit: RegistryAgentHit, i: number): ChatProposal {
  const internalRoute =
    hit.resource.startsWith('morv-internal:integrity')
      ? ('integrity' as const)
      : hit.resource.startsWith('morv-internal:memory')
        ? ('memory_query' as const)
        : undefined;

  return {
    id: `reg-${i}-${hit.id}`,
    kind: internalRoute ? 'mcp' : 'x402',
    resource: hit.resource,
    priceUsd: hit.priceUsd,
    label: hit.offeringName ? `${hit.name} · ${hit.offeringName}` : hit.name,
    reason: hit.offeringDescription || hit.description,
    meta: {
      serviceType: internalRoute ? 'morv-agent' : 'registry',
      internalRoute,
      acpOffering: hit.offeringName,
      providerAddress: hit.walletAddress,
    },
  };
}

async function searchExternalAgents(
  query: string,
  limit = 12,
  terminalSteps?: AgentStep[]
): Promise<ChatProposal[]> {
  const proposals: ChatProposal[] = [];
  const seen = new Set<string>();

  const add = (p: ChatProposal) => {
    const key = `${p.kind}:${p.resource}`;
    if (seen.has(key)) return;
    seen.add(key);
    proposals.push(p);
  };

  terminalSteps?.push(step('x402', 'Searching paid APIs', 'running'));
  terminalSteps?.push(step('reg', 'Searching agent registry', 'running'));
  terminalSteps?.push(step('morv', 'Integrity Guard & Collective Memory', 'running'));
  terminalSteps?.push(step('mcp', 'Scanning remote tools', 'running'));

  const mcpServers = KNOWN_MCP_SERVERS.filter((s) => {
    if (!s.url?.trim()) return false;
    if ('auth' in s && (s as { auth?: string }).auth === 'oauth') return false;
    return true;
  });

  const [x402Settled, registrySettled] = await Promise.allSettled([
    searchX402Services({ query, limit: 8 }),
    searchAcpRegistryAgents(query, 8),
  ]);

  terminalSteps?.push(step('x402', 'Searching paid APIs', 'done'));
  terminalSteps?.push(step('reg', 'Searching agent registry', 'done'));
  terminalSteps?.push(step('morv', 'Integrity Guard & Collective Memory', 'done'));
  terminalSteps?.push(step('mcp', 'Scanning remote tools', 'done'));

  if (x402Settled.status === 'fulfilled') {
    for (const [i, s] of x402Settled.value.services.entries()) {
      const desc =
        typeof s.metadata === 'object' && s.metadata && 'description' in s.metadata
          ? String((s.metadata as { description?: string }).description ?? '').slice(0, 80)
          : 'Paid API on Base';
      add(x402Proposal(s, i, desc || 'Paid API on Base'));
    }
  }

  const registry =
    registrySettled.status === 'fulfilled' ? registrySettled.value : [];
  for (const [i, hit] of registry.entries()) {
    if (hit.resource.startsWith('acp:')) continue;
    add(registryHitToProposal(hit, proposals.length + i));
  }

  for (const [i, hit] of morvNativeRegistryHits(query, 2).entries()) {
    add(registryHitToProposal(hit, proposals.length + i));
  }

  for (const [i, server] of mcpServers.entries()) {
    add(mcpProposal(server.url, server.name, server.category, proposals.length + i));
  }

  return proposals.slice(0, limit);
}

async function classifyIntent(
  message: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>
): Promise<Intent> {
  return (await classifyAgentIntent(message, history)) as Intent;
}

async function runPaidInvoke(params: {
  accountId: string;
  agentId: string;
  prompt: string;
  resourceUrl: string;
  listedPriceUsd: string | null;
  serviceType?: string;
}): Promise<{ output: unknown; chargedUsd: number; steps: AgentStep[]; llmUsed: boolean }> {
  const { prompt, resourceUrl, serviceType } = params;

  const steps: AgentStep[] = [
    step('2', `Calling ${hostFromUrl(resourceUrl)}`, 'running'),
  ];

  const exec = await executeRemoteAgentService({
    resourceUrl,
    prompt,
    listedPriceUsd: 0,
    serviceType,
  });

  steps.push(step('2', `Calling ${hostFromUrl(resourceUrl)}`, 'done'));
  steps.push(step('3', exec.mode === 'mcp' ? `Remote tool · ${exec.mcpTool ?? 'call'}` : 'Got response', 'done'));

  steps.push(step('4', 'Preparing your answer…', 'running'));

  const synthesis = await synthesizeAgentAnswer({
    userPrompt: prompt,
    scenarioLabel: 'Morv Agent',
    scenarioKind: 'agent',
    toolResults: [
      {
        toolId: 'x402-invoke',
        costUsd: 0,
        durationMs: 0,
        output: exec,
      },
    ],
  });

  steps.push(step('4', 'Preparing your answer…', 'done'));

  return {
    output: synthesis.answer,
    chargedUsd: 0,
    steps,
    llmUsed: synthesis.llmUsed,
  };
}

async function runMcpInvoke(params: {
  accountId: string;
  agentId: string;
  prompt: string;
  endpoint: string;
  toolName?: string;
  priceUsd: number;
}): Promise<{ output: string; chargedUsd: number; steps: AgentStep[]; llmUsed: boolean }> {
  const { prompt, endpoint, toolName } = params;

  const steps: AgentStep[] = [step('2', `Connecting · ${hostFromUrl(endpoint)}`, 'running')];

  const start = Date.now();
  const result = await executeMcpPassthrough({
    endpoint,
    toolName,
    prompt,
    priceUsd: 0,
  });

  steps.push(step('2', `Connecting · ${hostFromUrl(endpoint)}`, 'done'));
  steps.push(step('3', `Tool: ${result.toolName}`, 'done'));

  steps.push(step('4', 'Preparing your answer…', 'running'));
  const synthesis = await synthesizeAgentAnswer({
    userPrompt: prompt,
    scenarioLabel: 'MCP Agent',
    scenarioKind: 'agent',
    toolResults: [
      {
        toolId: 'mcp-passthrough',
        costUsd: 0,
        durationMs: Date.now() - start,
        output: result,
      },
    ],
  });
  steps.push(step('4', 'Preparing your answer…', 'done'));

  return { output: synthesis.answer, chargedUsd: 0, steps, llmUsed: synthesis.llmUsed };
}

async function runScrapeInvoke(params: {
  accountId: string;
  agentId: string;
  url: string;
  question?: string;
}): Promise<{ output: string; chargedUsd: number; steps: AgentStep[]; llmUsed: boolean }> {
  const { url, question } = params;

  const steps: AgentStep[] = [step('2', `Reading ${hostFromUrl(url)}`, 'running')];

  const raw = (await executeMarketplaceTool('base-web-scraper', {
    url,
    summarize: false,
  })) as { url?: string; title?: string; content?: string };

  steps.push(step('2', `Reading ${hostFromUrl(url)}`, 'done'));
  steps.push(step('3', 'Summarizing for you', 'running'));

  const syn = await summarizeScrapedPage({
    url: raw.url ?? url,
    title: raw.title,
    content: raw.content ?? '',
    question,
  });

  if (!syn.llmUsed) {
    const excerpt = (raw.content ?? '').slice(0, 400).trim();
    steps.push(step('3', 'Summarizing for you', 'done'));
    const fallbackText = [
      raw.title ? `**${raw.title}**` : 'Page fetched',
      excerpt ? excerpt.slice(0, 280) + (excerpt.length > 280 ? '…' : '') : '',
    ]
      .filter(Boolean)
      .join('\n\n');
    return { output: fallbackText, chargedUsd: 0, steps, llmUsed: false };
  }

  steps.push(step('3', 'Summarizing for you', 'done'));

  return { output: syn.answer, chargedUsd: 0, steps, llmUsed: true };
}

function normalizeConfirmProposal(raw: ConfirmProposal): ConfirmProposal {
  if (raw.kind) return raw;
  if (raw.baseMcpTool) return { ...raw, kind: 'base_mcp' };
  if (raw.mcpEndpoint) return { ...raw, kind: 'mcp' };
  if (raw.url) return { ...raw, kind: 'scrape' };
  return { ...raw, kind: 'x402' };
}

export async function handleAgentChat(params: {
  accountId: string;
  agentId: string;
  message: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  confirmProposal?: ConfirmProposal;
}): Promise<AgentChatResult> {
  const { accountId, agentId, message, history = [], confirmProposal: rawConfirm } = params;
  let costUsd = 0;
  const terminalSteps: AgentStep[] = [];

  if (rawConfirm) {
    const confirm = normalizeConfirmProposal(rawConfirm);
    const prompt = confirm.taskPrompt?.trim() || message.trim() || 'Summarize this for me';
    const routedResource = confirm.resourceUrl?.trim() || confirm.mcpEndpoint?.trim() || '';

    if (routedResource.startsWith('morv-internal:')) {
      const route = routedResource.split(':')[1];
      terminalSteps.push(step('read', 'Reading your message…', 'done'));

      if (route === 'integrity') {
        terminalSteps.push(step('ig0', 'Integrity Guard — reading claim', 'running'));
        const result = await challengeAgentClaim({ claim: prompt });
        terminalSteps.push(step('ig0', 'Integrity Guard — reading claim', 'done'));
        terminalSteps.push(...integrityAgentSteps(result.verdict).slice(1));
        const reply = await buildUserReply({
          userMessage: prompt,
          scenario: 'integrity',
          rawContent: formatIntegrityFriendly(result.verdict),
          terminalSteps,
        });
        return {
          reply,
          terminalSteps,
          costUsd: 0,
          balanceUsd: await getCreditBalance(accountId),
        };
      }

      if (route === 'memory') {
        terminalSteps.push(step('mem0', 'Collective Memory — fetching context', 'running'));
        const result = await queryMemory({ accountId, query: prompt, limit: 8 });
        terminalSteps.push(step('mem0', 'Collective Memory — fetching context', 'done'));
        terminalSteps.push(...memoryAgentSteps('query', result.entries.length).slice(1));
        const reply = await buildUserReply({
          userMessage: prompt,
          scenario: 'memory',
          rawContent: formatMemoryFriendly(result.answer, result.entries.length),
          terminalSteps,
        });
        return {
          reply,
          terminalSteps,
          costUsd: 0,
          balanceUsd: await getCreditBalance(accountId),
        };
      }
    }

    if (routedResource.startsWith('acp:')) {
      return {
        reply: 'Registry agents are not available yet. Try a Base MCP plugin from MCP Hub or ask me to swap, deploy, or read your wallet.',
        terminalSteps: [step('reg', 'Registry unavailable', 'error')],
        costUsd: 0,
        balanceUsd: await getCreditBalance(accountId),
      };
    }

    if (confirm.kind === 'b20') {
      return runB20ConfirmedAction({ accountId, message: prompt, confirm, terminalSteps });
    }

    if (confirm.kind === 'base_mcp') {
      terminalSteps.push(step('0', 'Preparing onchain action…', 'running'));
      try {
        const blocked = await replyNeedsAgentWallet({
          accountId,
          userMessage: prompt,
          terminalSteps,
        });
        if (blocked) return blocked;

        const pluginId =
          confirm.baseMcpPluginId ??
          (typeof confirm.baseMcpArgs?.plugin === 'string' ? confirm.baseMcpArgs.plugin : undefined) ??
          (confirm.baseMcpPluginFlow ? 'flaunch' : undefined);

        const mediaUrl =
          confirm.baseMcpMediaUrl ??
          (typeof confirm.baseMcpArgs?.mediaUrl === 'string' ? confirm.baseMcpArgs.mediaUrl : undefined) ??
          prompt.match(/https?:\/\/\S+/i)?.[0];

        const dropSlug =
          confirm.baseMcpDropSlug ??
          (typeof confirm.baseMcpArgs?.dropSlug === 'string' ? confirm.baseMcpArgs.dropSlug : undefined) ??
          extractOpenSeaDropSlug(prompt) ??
          undefined;

        let result;
        if (confirm.baseMcpPluginFlow || pluginId) {
          if (!pluginId) {
            return {
              reply: 'Missing plugin for this onchain action.',
              terminalSteps: [step('0', 'Missing plugin', 'error')],
              costUsd: 0,
              balanceUsd: await getCreditBalance(accountId),
            };
          }
          result = await runBaseMcpPluginFlow({
            accountId,
            pluginId,
            message: prompt,
            mediaUrl,
            dropSlug,
          });
        } else {
          const toolName = confirm.baseMcpTool?.trim();
          if (!toolName) {
            return {
              reply: 'Missing onchain action.',
              terminalSteps: [step('0', 'Missing tool', 'error')],
              costUsd: 0,
              balanceUsd: await getCreditBalance(accountId),
            };
          }
          result = await callBaseMcpTool({
            accountId,
            toolName,
            args: {
              ...(confirm.baseMcpArgs ?? {}),
              message: prompt,
              prompt,
            },
          });
        }

        terminalSteps.push(step('0', 'Onchain action prepared', 'done'));
        const resolvedPluginId =
          pluginId ??
          (typeof confirm.baseMcpArgs?.plugin === 'string' ? confirm.baseMcpArgs.plugin : undefined);
        const outcome = parseActionOutcome({
          toolOutput: result.output ?? result.rawText,
          approvalUrl: result.approvalUrl,
          pluginId: resolvedPluginId,
        });
        const syn = await synthesizeToolOutputForUser({
          userMessage: prompt,
          scenario: 'onchain_write',
          toolOutput: result.output ?? result.rawText,
          approvalUrl: result.approvalUrl,
        });
        return {
          reply: finalizeOnchainChatReply(syn.answer, outcome),
          terminalSteps,
          costUsd: 0,
          balanceUsd: await getCreditBalance(accountId),
          llmUsed: syn.llmUsed,
          outcome,
        };
      } catch (err) {
        terminalSteps.push(step('x', 'Onchain action failed', 'error'));
        return {
          reply: sanitizeUserFacingError(err),
          terminalSteps,
          costUsd: 0,
          balanceUsd: await getCreditBalance(accountId),
        };
      }
    }

    if (confirm.kind === 'scrape') {
      const url = confirm.url?.trim();
      if (!url) {
        return {
          reply: 'Missing URL for scrape.',
          terminalSteps: [step('0', 'Missing URL', 'error')],
          costUsd: 0,
          balanceUsd: await getCreditBalance(accountId),
        };
      }
      terminalSteps.push(step('0', 'Running confirmed scrape…', 'running'));
      try {
        const { output, chargedUsd, steps } = await runScrapeInvoke({
          accountId,
          agentId,
          url,
          question: confirm.question,
        });
        terminalSteps.push(...steps);
        return {
          reply: output,
          terminalSteps,
          costUsd: chargedUsd,
          balanceUsd: await getCreditBalance(accountId),
        };
      } catch (err) {
        terminalSteps.push(step('x', 'Scrape failed', 'error'));
        return {
          reply: sanitizeUserFacingError(err),
          terminalSteps,
          costUsd: 0,
          balanceUsd: await getCreditBalance(accountId),
        };
      }
    }

    if (confirm.kind === 'mcp') {
      const endpoint = confirm.mcpEndpoint?.trim();
      if (!endpoint) {
        return {
          reply: 'Missing MCP endpoint.',
          terminalSteps: [step('0', 'Missing endpoint', 'error')],
          costUsd: 0,
          balanceUsd: await getCreditBalance(accountId),
        };
      }
      const price = parseFloat(confirm.priceUsd ?? String(MCP_PASSTHROUGH_PRICE_USD)) || MCP_PASSTHROUGH_PRICE_USD;
      terminalSteps.push(step('0', 'Running confirmed MCP call…', 'running'));
      try {
        const { output, chargedUsd, steps } = await runMcpInvoke({
          accountId,
          agentId,
          prompt,
          endpoint,
          toolName: confirm.mcpToolName,
          priceUsd: price,
        });
        terminalSteps.push(...steps);
        return {
          reply: output,
          terminalSteps,
          costUsd: chargedUsd,
          balanceUsd: await getCreditBalance(accountId),
        };
      } catch (err) {
        terminalSteps.push(step('x', 'MCP failed', 'error'));
        return {
          reply: sanitizeUserFacingError(err),
          terminalSteps,
          costUsd: 0,
          balanceUsd: await getCreditBalance(accountId),
        };
      }
    }

    const resourceUrl = confirm.resourceUrl?.trim();
    if (!resourceUrl) {
      return {
        reply: 'Missing x402 resource URL.',
        terminalSteps: [step('0', 'Missing resource', 'error')],
        costUsd: 0,
        balanceUsd: await getCreditBalance(accountId),
      };
    }

    terminalSteps.push(step('0', 'Running your confirmed x402 call…', 'running'));
    try {
      const { output, chargedUsd, steps } = await runPaidInvoke({
        accountId,
        agentId,
        prompt,
        resourceUrl,
        listedPriceUsd: confirm.priceUsd ?? null,
        serviceType: confirm.serviceType,
      });
      terminalSteps.push(...steps);
      return {
        reply: String(output),
        terminalSteps,
        costUsd: chargedUsd,
        balanceUsd: await getCreditBalance(accountId),
      };
    } catch (err) {
      terminalSteps.push(step('x', 'x402 call failed', 'error'));
      return {
        reply: sanitizeUserFacingError(err),
        terminalSteps,
        costUsd: 0,
        balanceUsd: await getCreditBalance(accountId),
      };
    }
  }

  const walletHelp = await tryAgentWalletHelpReply({ accountId, message, terminalSteps });
  if (walletHelp) return walletHelp;

  const intent = await classifyIntent(message, history);
  terminalSteps.push(step('read', 'Reading your message…', 'done'));

  switch (intent.kind) {
    case 'clarify': {
      const reply = await buildUserReply({
        userMessage: message,
        scenario: 'clarify',
        rawContent: intent.question,
        terminalSteps,
      });
      return {
        reply,
        terminalSteps,
        needsClarify: true,
        costUsd: 0,
        balanceUsd: await getCreditBalance(accountId),
      };
    }

    case 'chat': {
      let rawContent = intent.reply;
      if (!rawContent?.trim()) {
        assertLlmConfigured('Morv Agent chat');
        const llm = await chatCompletion({
          messages: [
            {
              role: 'system',
              content: `You are Morv Agent on Base. You orchestrate: Integrity Guard, Collective Memory, web scrape, ETH price, Base MCP tools (swap, DeFi, NFT, deploy), personal wallet reads, agent wallet onchain actions, and B20 tokens. Be helpful and concise. Never output raw JSON. Reply in the user's language. For greetings or small talk, keep it to 1–2 short sentences.`,
            },
            ...history.slice(-6).map((h) => ({ role: h.role as 'user' | 'assistant', content: h.content })),
            { role: 'user', content: message },
          ],
          maxTokens: 600,
          temperature: 0.5,
        });
        rawContent =
          llm?.content ||
          "I'm your Morv Agent — ask me to check a claim, read a wallet, use a DeFi plugin, scrape a URL, or deploy a B20 token.";
      }
      const reply = await buildUserReply({
        userMessage: message,
        scenario: 'chat',
        rawContent,
        terminalSteps,
      });
      return {
        reply,
        terminalSteps,
        costUsd: 0,
        balanceUsd: await getCreditBalance(accountId),
      };
    }

    case 'integrity': {
      terminalSteps.push(step('ig0', 'Integrity Guard — reading claim', 'running'));
      const result = await challengeAgentClaim({ claim: intent.claim });
      terminalSteps.push(step('ig0', 'Integrity Guard — reading claim', 'done'));
      terminalSteps.push(...integrityAgentSteps(result.verdict).slice(1));
      const reply = await buildUserReply({
        userMessage: message,
        scenario: 'integrity',
        rawContent: formatIntegrityFriendly(result.verdict),
        terminalSteps,
      });
      return {
        reply,
        terminalSteps,
        costUsd: 0,
        balanceUsd: await getCreditBalance(accountId),
      };
    }

    case 'memory_query': {
      terminalSteps.push(step('mem0', 'Collective Memory — fetching context', 'running'));
      const result = await queryMemory({
        accountId,
        subjectAgentId: intent.subjectAgentId,
        query: intent.query,
        limit: 8,
      });
      terminalSteps.push(step('mem0', 'Collective Memory — fetching context', 'done'));
      terminalSteps.push(...memoryAgentSteps('query', result.entries.length).slice(1));
      const reply = await buildUserReply({
        userMessage: message,
        scenario: 'memory',
        rawContent: formatMemoryFriendly(result.answer, result.entries.length),
        terminalSteps,
      });
      return {
        reply,
        terminalSteps,
        costUsd: 0,
        balanceUsd: await getCreditBalance(accountId),
      };
    }

    case 'memory_store': {
      terminalSteps.push(step('mem0', 'Collective Memory — saving context', 'running'));
      await storeMemory({
        accountId,
        subjectAgentId: intent.subjectAgentId,
        key: intent.key,
        content: intent.content,
      });
      terminalSteps.push(step('mem0', 'Collective Memory — saving context', 'done'));
      terminalSteps.push(...memoryAgentSteps('store'));
      const reply = await buildUserReply({
        userMessage: message,
        scenario: 'memory_store',
        rawContent: `Saved for agent "${intent.subjectAgentId}" under key "${intent.key}".`,
        terminalSteps,
      });
      return {
        reply,
        terminalSteps,
        costUsd: 0,
        balanceUsd: await getCreditBalance(accountId),
      };
    }

    case 'market': {
      terminalSteps.push(step('mk', 'Checking ETH price', 'running'));
      terminalSteps.push(step('search', 'Searching tools & agents', 'running'));
      const [ethOut, allProposals] = await Promise.all([
        executeMarketplaceTool('base-eth-price', {}),
        searchExternalAgents('base agent mcp defi', 10, terminalSteps),
      ]);
      terminalSteps.push(step('mk', 'Checking ETH price', 'done'));
      terminalSteps.push(step('search', 'Searching tools & agents', 'done'));
      const eth = ethOut as { price?: number; source?: string };
      const { paidProposals, freeSummary, freeCount } = await runFreeProposalsInParallel({
        accountId,
        prompt: message,
        allProposals,
        terminalSteps,
      });
      const services = paidProposals
        .filter((p) => p.kind === 'x402')
        .map((s, i) => ({
          rank: i + 1,
          resource: s.resource,
          type: 'http',
          priceUsd: s.priceUsd,
        }));
      const brief = buildMarketBrief({
        kind: 'market',
        ethPrice: eth.price ?? 0,
        ethSource: eth.source ?? 'oracle',
        currency: 'USD',
        query: 'market',
        services,
        source: 'x402',
      });
      terminalSteps.push(
        step(
          'found',
          freeCount
            ? `${freeCount} free ran · ${paidProposals.length} paid option${paidProposals.length === 1 ? '' : 's'}`
            : `${paidProposals.length} paid option${paidProposals.length === 1 ? '' : 's'}`,
          'done'
        )
      );
      const rawContent = [
        brief,
        freeSummary,
        discoveryResultSummary({ paidProposals, freeCount, query: 'market' }),
      ]
        .filter(Boolean)
        .join('\n\n');
      const reply = await buildUserReply({
        userMessage: message,
        scenario: 'market',
        rawContent,
        terminalSteps,
        proposals: paidProposals.length ? paidProposals : undefined,
      });
      return {
        reply,
        terminalSteps,
        proposals: paidProposals.length ? paidProposals : undefined,
        costUsd: 0,
        balanceUsd: await getCreditBalance(accountId),
      };
    }

    case 'discovery': {
      const allProposals = await searchExternalAgents(intent.query, 12, terminalSteps);
      const { reply, proposals } = await buildDiscoveryReply({
        accountId,
        userMessage: message,
        scenario: 'discovery',
        query: intent.query,
        allProposals,
        terminalSteps,
      });
      return {
        reply,
        terminalSteps,
        proposals,
        costUsd: 0,
        balanceUsd: await getCreditBalance(accountId),
      };
    }

    case 'scrape': {
      if (!intent.url) {
        const reply = await buildUserReply({
          userMessage: message,
          scenario: 'clarify',
          rawContent: 'Please send a link (URL) you want me to read and summarize.',
          terminalSteps,
        });
        return {
          reply,
          terminalSteps,
          needsClarify: true,
          costUsd: 0,
          balanceUsd: await getCreditBalance(accountId),
        };
      }
      terminalSteps.push(step('sc', `Reading ${hostFromUrl(intent.url)}`, 'running'));
      const proposal = scrapeProposal(intent.url, intent.question);
      const auto = await autoRunSingleFreeProposal({
        accountId,
        agentId,
        message,
        proposals: [proposal],
        terminalSteps,
      });
      if (auto) return auto;

      const reply = await buildUserReply({
        userMessage: message,
        scenario: 'scrape_offer',
        rawContent: `I can read and summarize ${hostFromUrl(intent.url)}. Tap **Run** to fetch the page.`,
        terminalSteps,
        proposals: [proposal],
      });
      return {
        reply,
        terminalSteps,
        proposals: [proposal],
        costUsd: 0,
        balanceUsd: await getCreditBalance(accountId),
      };
    }

    case 'mcp': {
      terminalSteps.push(step('mcp', 'Matching remote tools', 'running'));
      const endpoint = intent.endpoint?.trim();
      let proposals: ChatProposal[];

      if (endpoint) {
        proposals = [
          mcpProposal(endpoint, hostFromUrl(endpoint), 'Direct remote tool from your message', 0, intent.toolName),
        ];
      } else {
        proposals = (await searchExternalAgents(intent.prompt, 4, terminalSteps)).filter((p) => p.kind === 'mcp');
        if (proposals.length === 0) {
          for (const [i, server] of KNOWN_MCP_SERVERS.filter((s) => s.url?.trim()).entries()) {
            proposals.push(mcpProposal(server.url, server.name, server.category, i, intent.toolName));
          }
        }
      }
      terminalSteps.push(step('mcp', `${proposals.length} remote tool option(s)`, 'done'));
      const reply = await buildUserReply({
        userMessage: message,
        scenario: 'mcp_offer',
        rawContent: `Pick a remote tool and tap **Run** — platform access is free; any onchain cost uses your Agent Wallet.`,
        terminalSteps,
        proposals,
      });
      return {
        reply,
        terminalSteps,
        proposals,
        costUsd: 0,
        balanceUsd: await getCreditBalance(accountId),
      };
    }

    case 'task': {
      const allProposals = await searchExternalAgents(intent.prompt, 12, terminalSteps);
      if (allProposals.length === 0) {
        const reply = await buildUserReply({
          userMessage: message,
          scenario: 'task',
          rawContent: 'I could not find a tool or agent for that request yet.',
          terminalSteps,
        });
        return {
          reply,
          terminalSteps,
          costUsd: 0,
          balanceUsd: await getCreditBalance(accountId),
        };
      }

      const { reply, proposals } = await buildDiscoveryReply({
        accountId,
        userMessage: message,
        scenario: 'task',
        query: intent.prompt,
        allProposals,
        terminalSteps,
      });
      return {
        reply,
        terminalSteps,
        proposals,
        costUsd: 0,
        balanceUsd: await getCreditBalance(accountId),
      };
    }

    case 'plugin_pick': {
      const blocked = await replyNeedsAgentWallet({ accountId, userMessage: message, terminalSteps });
      if (blocked) return blocked;

      const pluginId = intent.pluginId ?? resolveBaseMcpPlugin(message, intent.mediaUrl)?.pluginId;
      if (pluginId) {
        const gapQuestion = detectPluginInputGap(message, pluginId, intent.mediaUrl);
        if (gapQuestion) {
          terminalSteps.push(step('plug', 'Need more info', 'done'));
          const reply = await buildUserReply({
            userMessage: message,
            scenario: 'clarify',
            rawContent: gapQuestion,
            terminalSteps,
          });
          return {
            reply,
            terminalSteps,
            needsClarify: true,
            costUsd: 0,
            balanceUsd: await getCreditBalance(accountId),
          };
        }
      }

      terminalSteps.push(step('plug', `Base MCP · ${intent.category}`, 'running'));
      const proposals = await buildPluginProposals({
        category: intent.category,
        prompt: intent.prompt,
        accountId,
        pluginId: intent.pluginId,
        mediaUrl: intent.mediaUrl,
      });
      terminalSteps.push(step('plug', `${proposals.length} plugin option(s)`, 'done'));

      const auto = await autoRunSingleFreeProposal({
        accountId,
        agentId,
        message,
        proposals,
        terminalSteps,
      });
      if (auto) return auto;

      const categoryLabel =
        intent.category === 'deploy'
          ? 'deploy'
          : intent.category === 'buy'
            ? 'buy'
            : intent.category;
      const reply = await buildUserReply({
        userMessage: message,
        scenario: 'plugin_pick',
        rawContent:
          proposals.length > 1
            ? `Pick where to **${categoryLabel}** — each option uses your Agent Wallet.`
            : `Ready via **${proposals[0]?.label ?? 'plugin'}** — running onchain action.`,
        terminalSteps,
        proposals,
      });
      return {
        reply,
        terminalSteps,
        proposals,
        costUsd: 0,
        balanceUsd: await getCreditBalance(accountId),
      };
    }

    case 'privy_wallet': {
      terminalSteps.push(step('privy', `Personal wallet · ${intent.action}`, 'done'));
      if (intent.action === 'balance') {
        const facts = await readPersonalWalletFacts(accountId);
        const syn = await synthesizeToolOutputForUser({
          userMessage: message,
          scenario: 'personal_wallet_balance',
          toolOutput: facts,
          extraNotes: 'Privy login wallet on Base.',
        });
        return {
          reply: syn.answer,
          terminalSteps,
          costUsd: 0,
          balanceUsd: await getCreditBalance(accountId),
          llmUsed: syn.llmUsed,
        };
      }

      const proposal = privyWalletProposal(intent.action);
      const actionCopy =
        intent.action === 'deposit'
          ? 'Tap **Deposit · QR** — Privy will show your address and QR code to receive USDC on Base.'
          : intent.action === 'withdraw'
            ? 'Tap **Withdraw USDC** — enter recipient and amount, then approve in Privy.'
            : 'Tap **Swap ETH ↔ USDC** — quote via Kyber, you sign in Privy.';
      const reply = await buildUserReply({
        userMessage: message,
        scenario: 'privy_wallet',
        rawContent: actionCopy,
        terminalSteps,
        proposals: [proposal],
      });
      return {
        reply,
        terminalSteps,
        proposals: [proposal],
        costUsd: 0,
        balanceUsd: await getCreditBalance(accountId),
      };
    }

    case 'onchain_read': {
      if (intent.walletTarget === 'personal') {
        terminalSteps.push(step('oc', 'Reading personal wallet', 'running'));
        const facts = await readPersonalWalletFacts(accountId);
        terminalSteps.push(step('oc', 'Personal wallet read complete', 'done'));
        const syn = await synthesizeToolOutputForUser({
          userMessage: message,
          scenario: 'personal_wallet_balance',
          toolOutput: facts,
          extraNotes: 'This is the user login (Privy) wallet, not the agent wallet.',
        });
        return {
          reply: syn.answer,
          terminalSteps,
          costUsd: 0,
          balanceUsd: await getCreditBalance(accountId),
          llmUsed: syn.llmUsed,
        };
      }

      const blocked = await replyNeedsAgentWallet({ accountId, userMessage: message, terminalSteps });
      if (blocked) return blocked;

      const directRead = await buildAgentWalletReadReply({ accountId, message, terminalSteps });
      if (directRead) return directRead;

      terminalSteps.push(step('oc', 'Reading agent wallet', 'running'));
      try {
        const pick = await resolveBaseMcpTool({
          accountId,
          intent: 'onchain_read',
          message: intent.prompt,
        });
        const result = await callBaseMcpTool({
          accountId,
          toolName: pick.toolName,
          args: { ...pick.args, prompt: intent.prompt },
        });
        terminalSteps.push(step('oc', 'Wallet read complete', 'done'));
        const syn = await synthesizeToolOutputForUser({
          userMessage: message,
          scenario: 'agent_wallet_read',
          toolOutput: result.output ?? result.rawText,
        });
        return {
          reply: syn.answer,
          terminalSteps,
          costUsd: 0,
          balanceUsd: await getCreditBalance(accountId),
          llmUsed: syn.llmUsed,
        };
      } catch (err) {
        const fallback = await buildAgentWalletReadReply({ accountId, message, terminalSteps });
        if (fallback) return fallback;
        terminalSteps.push(step('oc', 'Wallet read failed', 'error'));
        return {
          reply: sanitizeUserFacingError(err),
          terminalSteps,
          costUsd: 0,
          balanceUsd: await getCreditBalance(accountId),
        };
      }
    }

    case 'onchain_write': {
      const blocked = await replyNeedsAgentWallet({ accountId, userMessage: message, terminalSteps });
      if (blocked) return blocked;

      const pick = await resolveBaseMcpTool({
        accountId,
        intent: intent.action,
        message: intent.prompt,
        pluginId: intent.pluginId,
        category:
          intent.action === 'swap'
            ? 'trade'
            : intent.action === 'mint'
              ? 'nft'
              : intent.action === 'defi'
                ? 'defi'
                : undefined,
      });
      const label =
        intent.action === 'swap'
          ? 'Swap on Base'
          : intent.action === 'defi'
            ? 'DeFi action'
            : 'Send on Base';
      const proposal = baseMcpProposal(
        label,
        'Onchain write — approve in your Agent Wallet',
        pick.toolName,
        { ...pick.args, prompt: intent.prompt }
      );
      terminalSteps.push(step('oc', 'Onchain action', 'running'));
      const auto = await autoRunSingleFreeProposal({
        accountId,
        agentId,
        message,
        proposals: [proposal],
        terminalSteps,
      });
      if (auto) return auto;

      const reply = await buildUserReply({
        userMessage: message,
        scenario: 'onchain_write',
        rawContent:
          'This moves funds on your Agent Wallet. Tap **Run** — then approve the transaction when prompted.',
        terminalSteps,
        proposals: [proposal],
      });
      return {
        reply,
        terminalSteps,
        proposals: [proposal],
        costUsd: 0,
        balanceUsd: await getCreditBalance(accountId),
      };
    }

    case 'b20_deploy': {
      let network: B20NetworkId | null = intent.network ?? parseB20Network(message);
      if (!network) {
        const resolved = resolveB20Network(message, true);
        network = resolved === 'ask' ? null : resolved;
      }
      if (!network) {
        return {
          reply:
            'Which network for **B20 deploy**? Reply **mainnet** (Base) or **sepolia** (testnet). Sepolia has live Beryl today.',
          terminalSteps: [step('b20', 'Need network', 'done')],
          needsClarify: true,
          costUsd: 0,
          balanceUsd: await getCreditBalance(accountId),
        };
      }
      const proposal = b20Proposal({
        label: `Deploy $${intent.symbol} on B20`,
        reason: `${intent.name} (${intent.symbol}) on ${b20NetworkNote(network)} — uses Morv server wallet (MORV_B20_PRIVATE_KEY).`,
        network,
        deploy: { name: intent.name, symbol: intent.symbol, variant: intent.variant },
      });
      const reply = await buildUserReply({
        userMessage: message,
        scenario: 'b20_deploy',
        rawContent: `Ready to deploy **${intent.name}** (\$${intent.symbol}) on **${network}**. Tap **Run** to send createB20.`,
        terminalSteps,
        proposals: [proposal],
      });
      return {
        reply,
        terminalSteps,
        proposals: [proposal],
        costUsd: 0,
        balanceUsd: await getCreditBalance(accountId),
      };
    }

    case 'b20_inspect': {
      if (!intent.tokenAddress) {
        return {
          reply: 'Send a B20 token address (0x…) to inspect.',
          terminalSteps: [step('b20', 'Missing address', 'error')],
          costUsd: 0,
          balanceUsd: await getCreditBalance(accountId),
        };
      }
      const network = intent.network ?? parseB20Network(message) ?? defaultB20Network();
      terminalSteps.push(step('b20', `Inspecting B20 · ${network}`, 'running'));
      const result = await executeB20Command({
        commandId: 'inspect',
        args: { tokenAddress: intent.tokenAddress },
        network,
      });
      terminalSteps.push(step('b20', 'Inspect complete', result.ok ? 'done' : 'error'));
      const syn = await synthesizeToolOutputForUser({
        userMessage: message,
        scenario: 'b20_inspect',
        toolOutput: result.lines.join('\n') || result.stdout || result.stderr,
        extraNotes: b20NetworkNote(network),
      });
      return {
        reply: syn.answer,
        terminalSteps,
        costUsd: 0,
        balanceUsd: await getCreditBalance(accountId),
        llmUsed: syn.llmUsed,
      };
    }

    case 'b20_command': {
      const cmd = findB20Command(intent.commandId);
      if (!cmd) {
        return {
          reply: `Unknown B20 command **${intent.commandId}**. See morv.run/b20 for the full catalog.`,
          terminalSteps: [step('b20', 'Unknown command', 'error')],
          costUsd: 0,
          balanceUsd: await getCreditBalance(accountId),
        };
      }
      const network =
        intent.network ??
        parseB20Network(message) ??
        (intent.needsConfirm
          ? resolveB20Network(message, true) === 'ask'
            ? null
            : (resolveB20Network(message, true) as B20NetworkId)
          : defaultB20Network());
      if (!network) {
        return {
          reply:
            'Which network for this B20 action? Reply **mainnet** or **sepolia** (testnet).',
          terminalSteps: [step('b20', 'Need network', 'done')],
          needsClarify: true,
          costUsd: 0,
          balanceUsd: await getCreditBalance(accountId),
        };
      }

      if (intent.needsConfirm) {
        const proposal = b20Proposal({
          label: `B20 · ${intent.label}`,
          reason: `${cmd.description} on ${b20NetworkNote(network)} — tap Run to execute.`,
          network,
          commandId: intent.commandId,
          args: intent.args,
        });
        const reply = await buildUserReply({
          userMessage: message,
          scenario: 'b20_deploy',
          rawContent: `Ready for **${intent.label}** on **${network}**. Tap **Run** to execute via morv-b20.`,
          terminalSteps,
          proposals: [proposal],
        });
        return {
          reply,
          terminalSteps,
          proposals: [proposal],
          costUsd: 0,
          balanceUsd: await getCreditBalance(accountId),
        };
      }

      terminalSteps.push(step('b20', `B20 · ${intent.label}`, 'running'));
      const result = await executeB20Command({
        commandId: intent.commandId,
        args: intent.args,
        network,
      });
      terminalSteps.push(step('b20', 'B20 read complete', result.ok ? 'done' : 'error'));
      const syn = await synthesizeToolOutputForUser({
        userMessage: message,
        scenario: 'b20_inspect',
        toolOutput: result.lines.join('\n') || result.stdout || result.stderr,
        extraNotes: b20NetworkNote(network),
      });
      return {
        reply: syn.answer,
        terminalSteps,
        costUsd: 0,
        balanceUsd: await getCreditBalance(accountId),
        llmUsed: syn.llmUsed,
      };
    }
  }
}
