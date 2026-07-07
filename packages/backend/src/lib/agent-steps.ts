export type AgentStepStatus = 'pending' | 'running' | 'done' | 'error' | 'skipped';

export type AgentStep = {
  id: string;
  label: string;
  status: AgentStepStatus;
  detail?: string;
};

export function stepsForDiscovery(): AgentStep[] {
  return [
    { id: 'guard', label: 'AgentGuard policy check', status: 'done' },
    { id: 'discover', label: 'Search CDP x402 Bazaar (MCP)', status: 'done' },
    { id: 'render', label: 'Build service catalog', status: 'done' },
  ];
}

export function stepsForMarket(): AgentStep[] {
  return [
    { id: 'guard', label: 'AgentGuard policy check', status: 'done' },
    { id: 'discover', label: 'Fetch yield / x402 endpoints', status: 'done' },
    { id: 'eth', label: 'Live ETH oracle (CoinGecko → Binance)', status: 'done' },
    { id: 'llm', label: 'AI market synthesis', status: 'done' },
  ];
}

export function stepsForTask(params: {
  discoveryQuery: string;
  serviceUrl: string;
  mcpTool?: string;
  mode?: string;
  chargedUsd: number;
  llmUsed: boolean;
}): AgentStep[] {
  return [
    { id: 'guard', label: 'AgentGuard + credit check', status: 'done' },
    {
      id: 'discover',
      label: 'Discover x402 services',
      status: 'done',
      detail: params.discoveryQuery,
    },
    {
      id: 'pick',
      label: 'Select best API for prompt',
      status: 'done',
      detail: params.serviceUrl.slice(0, 48) + '…',
    },
    {
      id: 'pay',
      label: 'Pay x402 (USDC via server wallet)',
      status: 'done',
      detail: `$${params.chargedUsd.toFixed(4)}`,
    },
    {
      id: 'call',
      label: params.mode === 'mcp' ? `MCP tools/call · ${params.mcpTool ?? 'tool'}` : 'HTTP x402 fetch',
      status: 'done',
    },
    {
      id: 'llm',
      label: 'AI summary in console',
      status: params.llmUsed ? 'done' : 'skipped',
    },
  ];
}

export function stepsForInvoke(params: {
  serviceUrl: string;
  mcpTool?: string;
  mode?: string;
  chargedUsd: number;
  llmUsed: boolean;
  hadDiscovery: boolean;
}): AgentStep[] {
  const steps: AgentStep[] = [
    { id: 'guard', label: 'AgentGuard + credit check', status: 'done' },
  ];
  if (params.hadDiscovery) {
    steps.push({ id: 'discover', label: 'Context discovery (free)', status: 'done' });
  }
  steps.push(
    {
      id: 'pay',
      label: 'Pay x402 endpoint',
      status: 'done',
      detail: `$${params.chargedUsd.toFixed(4)} · ${params.serviceUrl.slice(0, 40)}…`,
    },
    {
      id: 'call',
      label: params.mode === 'mcp' ? `MCP · ${params.mcpTool ?? 'invoke'}` : 'HTTP invoke',
      status: 'done',
    },
    {
      id: 'llm',
      label: 'AI summary',
      status: params.llmUsed ? 'done' : 'skipped',
    }
  );
  return steps;
}
