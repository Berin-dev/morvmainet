/**
 * Base MCP ecosystem plugins — categories, handles, and agent/MCP hub metadata.
 */

export type BaseMcpPluginCategory =
  | 'wallet'
  | 'defi'
  | 'trade'
  | 'nft'
  | 'deploy'
  | 'buy'
  | 'ai'
  | 'payments';

export type BaseMcpPluginDef = {
  id: string;
  label: string;
  handle: string;
  category: BaseMcpPluginCategory;
  description: string;
  examples: string[];
  requiresBaseAccount: boolean;
  notFor?: string[];
};

export const BASE_MCP_PLUGINS: BaseMcpPluginDef[] = [
  {
    id: 'yield',
    label: 'Yield',
    handle: '@yield',
    category: 'defi',
    description: 'Compare APY, deposit, and earn on Base',
    examples: ['Compare yield on USDC', 'Deposit to earn'],
    requiresBaseAccount: true,
  },
  {
    id: 'askvenice',
    label: 'Ask Venice',
    handle: '@AskVenice',
    category: 'ai',
    description: 'Private AI inference via Venice',
    examples: ['Ask Venice to summarize this', 'Generate copy for my dapp'],
    requiresBaseAccount: true,
  },
  {
    id: 'kyber',
    label: 'Kyber Network',
    handle: '@KyberNetwork',
    category: 'trade',
    description: 'DEX aggregation and swaps on Base',
    examples: ['Swap 10 USDC to ETH via Kyber', 'Best rate for WETH → USDC'],
    requiresBaseAccount: true,
  },
  {
    id: 'opensea',
    label: 'OpenSea',
    handle: '@opensea',
    category: 'nft',
    description: 'Browse, buy, and mint NFT drops on OpenSea (not token deploy)',
    examples: ['Show floor price for collection', 'Buy cheapest NFT in collection'],
    requiresBaseAccount: true,
  },
  {
    id: 'o1',
    label: 'O1 Exchange',
    handle: '@o1_exchange',
    category: 'trade',
    description: 'Spot trading on O1 Exchange',
    examples: ['Place market buy on O1', 'Check O1 order book'],
    requiresBaseAccount: true,
  },
  {
    id: 'balancer',
    label: 'Balancer',
    handle: '@Balancer',
    category: 'defi',
    description: 'Liquidity pools and weighted swaps',
    examples: ['Add liquidity to Balancer pool', 'Swap via Balancer'],
    requiresBaseAccount: true,
  },
  {
    id: 'printr',
    label: 'Printr',
    handle: '@printr',
    category: 'deploy',
    description: 'Launch tokens and memecoins on Base',
    examples: ['Deploy token with Printr', 'Launch memecoin on Base'],
    requiresBaseAccount: true,
  },
  {
    id: 'bitrefill',
    label: 'Bitrefill',
    handle: '@bitrefill',
    category: 'buy',
    description: 'Buy gift cards and mobile top-ups with crypto',
    examples: ['Buy Amazon gift card with USDC', 'Top up phone with crypto'],
    requiresBaseAccount: true,
  },
  {
    id: 'flaunch',
    label: 'Flaunch',
    handle: '@flaunchgg',
    category: 'deploy',
    description: 'Fair-launch memecoin/token with image (NOT NFT)',
    examples: ['Fair launch my token', 'Deploy via Flaunch'],
    requiresBaseAccount: true,
  },
  {
    id: 'clawnch',
    label: 'Clawnch',
    handle: '@Clawnch_Bot',
    category: 'deploy',
    description: 'Agent and bot deployment on Base',
    examples: ['Deploy AI agent with Clawnch', 'Launch trading bot'],
    requiresBaseAccount: true,
  },
  {
    id: 'hydrex',
    label: 'Hydrex Fi',
    handle: '@HydrexFi',
    category: 'defi',
    description: 'Lending and borrowing on Base',
    examples: ['Borrow against collateral', 'Supply USDC to Hydrex'],
    requiresBaseAccount: true,
  },
  {
    id: 'brickken',
    label: 'Brickken',
    handle: '@Brickken',
    category: 'deploy',
    description: 'Tokenize real-world assets and launch offerings',
    examples: ['Tokenize asset with Brickken', 'Launch RWA offering'],
    requiresBaseAccount: true,
  },
  {
    id: 'gmgn',
    label: 'GMGN',
    handle: '@gmgnai',
    category: 'buy',
    description: 'Memecoin discovery and sniping on Base',
    examples: ['Find trending Base memecoins', 'Buy token via GMGN'],
    requiresBaseAccount: true,
  },
];

export const BASE_MCP_PLUGIN_CATEGORIES: { id: BaseMcpPluginCategory; label: string }[] = [
  { id: 'wallet', label: 'Wallet' },
  { id: 'defi', label: 'DeFi' },
  { id: 'trade', label: 'Trade' },
  { id: 'nft', label: 'NFT' },
  { id: 'deploy', label: 'Deploy' },
  { id: 'buy', label: 'Buy' },
  { id: 'ai', label: 'AI' },
  { id: 'payments', label: 'Payments' },
];

export function getPluginsByCategory(category: BaseMcpPluginCategory): BaseMcpPluginDef[] {
  return BASE_MCP_PLUGINS.filter((p) => p.category === category);
}

export function getPluginById(id: string): BaseMcpPluginDef | undefined {
  return BASE_MCP_PLUGINS.find((p) => p.id === id);
}

/** Annotate plugins with the routing-table "NOT for" list for UI tooltips. */
export function getPluginWithCapabilityHints(): Array<BaseMcpPluginDef & { notFor: string[]; needsInput: string[] }> {
  // Lazy import to avoid a cycle (catalog -> plugins -> catalog).
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { PLUGIN_CAPABILITIES } = require('./base-mcp-plugin-catalog') as typeof import('./base-mcp-plugin-catalog');
  return BASE_MCP_PLUGINS.map((p) => {
    const cap = PLUGIN_CAPABILITIES[p.id];
    return {
      ...p,
      notFor: cap?.notFor ?? [],
      needsInput: cap?.needsInput ?? [],
    };
  });
}

export function detectPluginCategory(message: string): BaseMcpPluginCategory | null {
  const lower = message.toLowerCase();
  if (/\b(nft|opensea|collectible|pfp|ntf)\b/.test(lower)) return 'nft';
  if (/\b(deploy|launch|fair.?launch|tokenize)\b/.test(lower) && !/\b(nft|collectible|pfp)\b/.test(lower)) {
    return 'deploy';
  }
  if (/\b(buy|gift.?card|top.?up|snipe|purchase)\b/.test(lower) && !/\b(nft|ntf)\b/.test(lower)) return 'buy';
  if (/\b(swap|trade|dex|kyber|o1)\b/.test(lower)) return 'trade';
  if (/\b(yield|apy|lend|borrow|deposit|earn|defi|liquidity)\b/.test(lower)) return 'defi';
  if (/\b(venice|ai|inference|generate)\b/.test(lower)) return 'ai';
  if (/\b(send|transfer|balance|wallet)\b/.test(lower)) return 'wallet';
  return null;
}

export function detectPluginId(message: string): string | null {
  const lower = message.toLowerCase();
  for (const p of BASE_MCP_PLUGINS) {
    if (lower.includes(p.id) || lower.includes(p.handle.toLowerCase()) || lower.includes(p.label.toLowerCase())) {
      return p.id;
    }
  }
  return null;
}
