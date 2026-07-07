/**
 * Authoritative Base MCP plugin capabilities — used for LLM routing hints,
 * deterministic router validation, and clarify messages (avoid wrong plugin/schema).
 */

export type PluginCapability = {
  id: string;
  category: string;
  /** What this plugin actually does on Base MCP. */
  purpose: string;
  /** Common user intents that must NOT use this plugin. */
  notFor: string[];
  /** Required inputs before running (user-facing). */
  needsInput: string[];
  /** Good example prompts. */
  examples: string[];
};

export const PLUGIN_CAPABILITIES: Record<string, PluginCapability> = {
  kyber: {
    id: 'kyber',
    category: 'trade',
    purpose: 'DEX swap ETH ↔ USDC (and tokens) via Kyber aggregator + Agent Wallet send_calls',
    notFor: ['NFT browse/buy/mint', 'gift cards', 'token fair launch', 'yield/earn', 'AI chat'],
    needsInput: ['swap amount', 'from/to token e.g. 0.01 ETH to USDC'],
    examples: ['swap 0.01 ETH to USDC on my Agent Wallet'],
  },
  o1: {
    id: 'o1',
    category: 'trade',
    purpose: 'Spot buy/sell on O1 Exchange',
    notFor: ['NFT', 'gift cards', 'Kyber-style generic swap unless user says O1'],
    needsInput: ['trade side and size'],
    examples: ['buy ETH on O1 exchange'],
  },
  opensea: {
    id: 'opensea',
    category: 'nft',
    purpose: 'NFT on Base — browse floors, buy listing, mint OpenSea drops (NOT upload-image create)',
    notFor: ['memecoin/token fair launch', 'gift cards', 'generic ERC20 deploy', 'DEX swap'],
    needsInput: ['collection slug for buy/floor', 'drop slug for mint', 'or browse: check nft termurah'],
    examples: [
      'check nft termurah di opensea',
      'mint drop cool-cats-base on opensea',
      'buy cheapest NFT in collection azuki',
    ],
  },
  flaunch: {
    id: 'flaunch',
    category: 'deploy',
    purpose: 'Fair-launch **token/memecoin** with logo image → IPFS + launch prepare + send_calls',
    notFor: ['NFT create/mint/buy', 'OpenSea drops', 'gift cards', 'B20 tokens'],
    needsInput: ['token image URL or attachment', 'fair launch / flaunch keyword', 'NOT the word NFT'],
    examples: ['fair launch my token $PEPE on flaunch (+ image)'],
  },
  printr: {
    id: 'printr',
    category: 'deploy',
    purpose: 'Launch memecoin/token via Printr (image + optional initial buy USD)',
    notFor: ['NFT', 'OpenSea', 'gift cards'],
    needsInput: ['image URL', 'token name/symbol implied in message'],
    examples: ['launch memecoin with printr (+ image)'],
  },
  clawnch: {
    id: 'clawnch',
    category: 'deploy',
    purpose: 'List/deploy/buy agent tokens on Clawnch',
    notFor: ['NFT OpenSea', 'gift cards', 'Kyber swap'],
    needsInput: ['deploy vs buy intent'],
    examples: ['deploy agent on clawnch', 'list clawnch launches'],
  },
  brickken: {
    id: 'brickken',
    category: 'deploy',
    purpose: 'RWA / tokenized offering prepare flow',
    notFor: ['NFT', 'memecoin snipe', 'gift cards'],
    needsInput: ['RWA / offering details'],
    examples: ['tokenize asset with brickken'],
  },
  yield: {
    id: 'yield',
    category: 'defi',
    purpose: 'Yield/APY info and deposit on Base (Yo protocol docs path)',
    notFor: ['swap', 'NFT', 'gift cards'],
    needsInput: ['deposit amount if supplying'],
    examples: ['compare yield on USDC', 'deposit to earn'],
  },
  hydrex: {
    id: 'hydrex',
    category: 'defi',
    purpose: 'Hydrex portfolio, positions, swap, add liquidity',
    notFor: ['NFT', 'OpenSea', 'gift cards unless unrelated'],
    needsInput: ['swap amount or pool action'],
    examples: ['hydrex portfolio', 'swap on hydrex'],
  },
  balancer: {
    id: 'balancer',
    category: 'defi',
    purpose: 'Balancer pool quote / swap API',
    notFor: ['NFT', 'gift cards'],
    needsInput: ['pool or swap context'],
    examples: ['balancer quote for USDC/WETH'],
  },
  bitrefill: {
    id: 'bitrefill',
    category: 'buy',
    purpose: 'Gift cards and mobile top-ups (Bitrefill x402 search)',
    notFor: ['NFT buy', 'DEX swap', 'token launch', 'buy this nft'],
    needsInput: ['product e.g. Amazon gift card'],
    examples: ['buy Amazon gift card with USDC on bitrefill'],
  },
  gmgn: {
    id: 'gmgn',
    category: 'buy',
    purpose: 'Trending memecoins + snipe/buy on Base via GMGN',
    notFor: ['OpenSea NFT', 'gift cards', 'fair launch deploy'],
    needsInput: ['token or snipe amount'],
    examples: ['trending memecoins on base gmgn'],
  },
  askvenice: {
    id: 'askvenice',
    category: 'ai',
    purpose: 'Venice AI chat / models (optional x402 wallet balance)',
    notFor: ['onchain swap', 'NFT', 'gift cards'],
    needsInput: ['prompt for inference'],
    examples: ['ask venice to summarize this'],
  },
};

/** LLM + agent routing table with NOT FOR guardrails. */
export function formatPluginRoutingHintsForLlm(): string {
  return Object.values(PLUGIN_CAPABILITIES)
    .map((p) => {
      const needs = p.needsInput.length ? `Needs: ${p.needsInput.join('; ')}.` : '';
      const not = p.notFor.length ? `NOT for: ${p.notFor.join('; ')}.` : '';
      return `${p.id} (${p.category}): ${p.purpose}. ${not} ${needs} e.g. "${p.examples[0]}"`;
    })
    .join('\n');
}

const NFT_RE = /\b(nft|ntf|collectible|pfp|opensea|floor\s+price|collection)\b/i;
const TOKEN_LAUNCH_RE = /\b(flaunch|fair\s*launch|memecoin|token\s+biral|launch\s+token|deploy\s+token)\b/i;
const GIFT_RE = /\b(gift\s*card|bitrefill|top.?up|mobile\s+recharge)\b/i;
const SWAP_RE = /\b(swap|trade)\b/i;

/**
 * If user message clearly conflicts with chosen plugin, return clarify text.
 * Used before running flows to prevent schema/API mismatches.
 */
export function detectPluginMisroute(message: string, pluginId: string): string | null {
  const lower = message.toLowerCase();
  const cap = PLUGIN_CAPABILITIES[pluginId];
  if (!cap) return null;

  if (pluginId === 'flaunch' && NFT_RE.test(message)) {
    return (
      '**Flaunch** launches **tokens/memecoins**, not NFTs.\n\n' +
      'For NFTs use **OpenSea**: browse (**check nft termurah di opensea**), **mint drop `<slug>`**, or **buy cheapest in collection `<slug>`**.'
    );
  }

  if (pluginId === 'printr' && NFT_RE.test(message) && !TOKEN_LAUNCH_RE.test(message)) {
    return '**Printr** deploys **tokens**, not NFTs. Use **OpenSea** for NFT actions.';
  }

  if (pluginId === 'bitrefill' && (NFT_RE.test(message) || (/\bbuy\b/i.test(lower) && /\b(nft|this)\b/i.test(lower)))) {
    return '**Bitrefill** is for **gift cards / top-ups**, not NFTs. For NFT buy use **OpenSea** with a collection slug.';
  }

  if ((pluginId === 'kyber' || pluginId === 'o1') && NFT_RE.test(message) && !SWAP_RE.test(message)) {
    return 'That sounds like an **NFT** request — use **OpenSea**, not a DEX swap plugin.';
  }

  if (pluginId === 'gmgn' && NFT_RE.test(message) && !/\b(memecoin|snipe|trending|gmgn)\b/i.test(lower)) {
    return '**GMGN** is for **memecoin** trending/snipe, not OpenSea NFTs.';
  }

  if (pluginId === 'opensea' && TOKEN_LAUNCH_RE.test(message) && !NFT_RE.test(message)) {
    return (
      'That sounds like **token fair launch** — use **Flaunch** or **Printr** with an image, not OpenSea.'
    );
  }

  if (pluginId === 'askvenice' && (SWAP_RE.test(message) || NFT_RE.test(message) || GIFT_RE.test(message))) {
    return '**Ask Venice** is AI inference only — use Kyber (swap), OpenSea (NFT), or Bitrefill (gift cards).';
  }

  return null;
}

/** Pick better plugin when category default would misroute. */
export function refineCategoryPlugin(message: string, category: string, defaultId: string): string {
  const lower = message.toLowerCase();
  if (category === 'deploy' && NFT_RE.test(message)) return 'opensea';
  if (category === 'buy' && NFT_RE.test(message) && !GIFT_RE.test(message)) return 'opensea';
  if (category === 'deploy' && /\bprintr\b/i.test(lower)) return 'printr';
  if (category === 'deploy' && /\bclawnch\b/i.test(lower)) return 'clawnch';
  if (category === 'trade' && /\bo1\b/i.test(lower)) return 'o1';
  if (category === 'defi' && /\bhydrex\b/i.test(lower)) return 'hydrex';
  if (category === 'defi' && /\bbalancer\b/i.test(lower)) return 'balancer';
  return defaultId;
}
