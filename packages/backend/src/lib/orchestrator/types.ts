/**
 * Shared orchestrator types — extracted from agent-orchestrator for maintainability.
 */

import type { ActionOutcome } from '../action-outcome';
import type { AgentStep } from '../agent-steps';
import type { B20NetworkId } from '../b20-network';
import type { getPlatformCapabilities } from '../platform-readiness';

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
