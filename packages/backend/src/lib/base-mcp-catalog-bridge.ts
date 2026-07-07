/**
 * Unified Base MCP catalog — single source for backend + SDK alignment.
 * SDK copy: packages/morv/src/integrations/base-mcp-catalog.ts (keep in sync).
 */

export type MorvCatalogTool = {
  id: string;
  name: string;
  description: string;
  category: string;
  pricing: { type: 'free' | 'per_request'; pricePerRequestUsd?: number };
  verified: boolean;
  docs?: string;
  endpoint?: string;
  deprecated?: boolean;
};

export const BASE_MCP_OFFICIAL = {
  id: 'base-mcp',
  name: 'Base MCP',
  description: 'Official wallet + onchain tools on Base via mcp.base.org (OAuth Base Account)',
  endpoint: 'https://mcp.base.org/mcp',
  docs: 'https://docs.base.org/ai-agents/quickstart',
} as const;

export const MORV_BASE_MCP_CATALOG: MorvCatalogTool[] = [
  {
    id: 'base-mcp',
    name: 'Base MCP (Wallet & Onchain)',
    description: 'Balance, transfer, swap, sign, x402 pay, and DeFi plugins — user approves in Base Account',
    category: 'crypto',
    pricing: { type: 'free' },
    verified: true,
    docs: BASE_MCP_OFFICIAL.docs,
    endpoint: BASE_MCP_OFFICIAL.endpoint,
  },
  {
    id: 'base-x402-discovery',
    name: 'x402 Service Discovery',
    description: 'Discover paid x402 APIs — Bankr + CDP Bazaar',
    category: 'developer',
    pricing: { type: 'free' },
    verified: true,
    docs: 'https://docs.base.org/ai-agents',
  },
  {
    id: 'base-eth-price',
    name: 'ETH Price Oracle',
    description: 'ETH/USD snapshot for agents',
    category: 'crypto',
    pricing: { type: 'free' },
    verified: true,
  },
  {
    id: 'base-web-scraper',
    name: 'Web Scraper',
    description: 'Fetch and summarize web pages',
    category: 'web',
    pricing: { type: 'per_request', pricePerRequestUsd: 0.01 },
    verified: true,
  },
  {
    id: 'mcp-passthrough',
    name: 'Remote MCP',
    description: 'Third-party MCP servers (non-Base-MCP URLs)',
    category: 'developer',
    pricing: { type: 'per_request', pricePerRequestUsd: 0.02 },
    verified: true,
  },
  {
    id: 'coinbase-products-get',
    name: 'Coinbase Market (legacy)',
    description: 'Spot price via Coinbase API — use Base MCP when legacy flag is off',
    category: 'crypto',
    pricing: { type: 'free' },
    verified: true,
    deprecated: true,
    docs: 'https://docs.cdp.coinbase.com/coinbase-for-agents/overview',
  },
  {
    id: 'coinbase-trade',
    name: 'Coinbase Trade (legacy)',
    description: 'CDP trade execution — deprecated in favor of Base MCP',
    category: 'trading',
    pricing: { type: 'per_request', pricePerRequestUsd: 0.02 },
    verified: true,
    deprecated: true,
  },
  {
    id: 'base-onchain-tools',
    name: 'AgentKit Onchain (legacy)',
    description: 'Server-side AgentKit — deprecated in favor of Base MCP user wallet',
    category: 'crypto',
    pricing: { type: 'per_request', pricePerRequestUsd: 0.01 },
    verified: true,
    deprecated: true,
  },
];

export function listMorvBaseMcpCatalogTools(includeDeprecated = true): MorvCatalogTool[] {
  if (includeDeprecated) return MORV_BASE_MCP_CATALOG;
  return MORV_BASE_MCP_CATALOG.filter((t) => !t.deprecated);
}
