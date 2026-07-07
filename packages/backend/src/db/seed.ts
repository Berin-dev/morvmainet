import { one, run } from './client';
import { resolveSelfUrl } from '../lib/env';

type ToolSeed = {
  id: string;
  name: string;
  description: string;
  version: string;
  author: string;
  category: string;
  pricing_type: string;
  price_per_request_usd: number | null;
  endpoint: string;
  schema_input: string;
  schema_output: string;
  tags: string;
  verified: number;
  rating: number;
  installs: number;
};

const DEFAULT_TOOLS: ToolSeed[] = [
  {
    id: 'web-scraper',
    name: 'Web Scraper',
    description: 'Fetch and parse web pages for agent consumption',
    version: '1.0.0',
    author: 'Morv Labs',
    category: 'web',
    pricing_type: 'per_request',
    price_per_request_usd: 0.01,
    endpoint: 'http://localhost:3001/tools/web-scraper/execute',
    schema_input: JSON.stringify({ url: { type: 'string' }, selector: { type: 'string' } }),
    schema_output: JSON.stringify({ content: { type: 'string' } }),
    tags: 'web,scrape,data',
    verified: 1,
    rating: 4.8,
    installs: 1200,
  },
  {
    id: 'eth-price',
    name: 'ETH Price Feed',
    description: 'Real-time ETH/USD price from onchain oracles',
    version: '1.0.0',
    author: 'Morv Labs',
    category: 'crypto',
    pricing_type: 'per_request',
    price_per_request_usd: 0.005,
    endpoint: 'http://localhost:3001/tools/eth-price/execute',
    schema_input: JSON.stringify({}),
    schema_output: JSON.stringify({ price: { type: 'number' }, timestamp: { type: 'number' } }),
    tags: 'crypto,price,base',
    verified: 1,
    rating: 4.9,
    installs: 3400,
  },
  {
    id: 'github-search',
    name: 'GitHub Search',
    description: 'Search GitHub repos, issues, and code',
    version: '1.0.0',
    author: 'Morv Labs',
    category: 'developer',
    pricing_type: 'per_request',
    price_per_request_usd: 0.02,
    endpoint: 'http://localhost:3001/tools/github-search/execute',
    schema_input: JSON.stringify({ query: { type: 'string' }, type: { type: 'string' } }),
    schema_output: JSON.stringify({ results: { type: 'array' } }),
    tags: 'github,developer,code',
    verified: 1,
    rating: 4.7,
    installs: 890,
  },
  {
    id: 'sentiment-analyzer',
    name: 'Sentiment Analyzer',
    description: 'Analyze text sentiment for trading signals',
    version: '1.0.0',
    author: 'Community',
    category: 'ai',
    pricing_type: 'free',
    price_per_request_usd: null,
    endpoint: 'http://localhost:3001/tools/sentiment/execute',
    schema_input: JSON.stringify({ text: { type: 'string' } }),
    schema_output: JSON.stringify({ sentiment: { type: 'string' }, score: { type: 'number' } }),
    tags: 'ai,sentiment,nlp',
    verified: 0,
    rating: 4.2,
    installs: 450,
  },
];

const BASE_TOOLS: ToolSeed[] = [
  {
    id: 'base-onchain-tools',
    name: 'Base Onchain Tools (AgentKit)',
    description: 'Official Base onchain actions via Coinbase AgentKit',
    version: '1.0.0',
    author: 'Base / Coinbase',
    category: 'crypto',
    pricing_type: 'per_request',
    price_per_request_usd: 0.01,
    endpoint: 'http://localhost:3001/tools/base-onchain/execute',
    schema_input: JSON.stringify({ action: { type: 'string' } }),
    schema_output: JSON.stringify({ result: { type: 'object' } }),
    tags: 'base,onchain,agentkit,official',
    verified: 1,
    rating: 4.9,
    installs: 5000,
  },
  {
    id: 'base-x402-discovery',
    name: 'Base x402 Service Discovery',
    description: 'Discover paid x402 APIs — Bankr search (primary) + CDP Bazaar fallback',
    version: '1.0.0',
    author: 'Morv · Bankr + CDP',
    category: 'developer',
    pricing_type: 'free',
    price_per_request_usd: null,
    endpoint: 'http://localhost:3001/tools/x402-discovery/execute',
    schema_input: JSON.stringify({ query: { type: 'string' } }),
    schema_output: JSON.stringify({ services: { type: 'array' } }),
    tags: 'base,x402,bankr,cdp,discovery',
    verified: 1,
    rating: 4.8,
    installs: 3200,
  },
  {
    id: 'baselings-defi',
    name: 'Baselings DeFi MCP',
    description: '42 DeFi tools for Base chain',
    version: '1.2.0',
    author: 'Baselings',
    category: 'finance',
    pricing_type: 'per_request',
    price_per_request_usd: 0.005,
    endpoint: 'npx://baselings-mcp',
    schema_input: JSON.stringify({ tool: { type: 'string' } }),
    schema_output: JSON.stringify({ data: { type: 'object' } }),
    tags: 'base,defi,uniswap,community',
    verified: 0,
    rating: 4.5,
    installs: 890,
  },
  {
    id: 'base-eth-price',
    name: 'Base ETH Price Oracle',
    description: 'ETH/USD price for Base agents (CoinGecko public API)',
    version: '1.0.0',
    author: 'Morv Labs',
    category: 'crypto',
    pricing_type: 'free',
    price_per_request_usd: null,
    endpoint: 'http://localhost:3001/tools/eth-price/execute',
    schema_input: JSON.stringify({}),
    schema_output: JSON.stringify({ price: { type: 'number' } }),
    tags: 'base,price,oracle',
    verified: 1,
    rating: 4.9,
    installs: 3400,
  },
  {
    id: 'base-web-scraper',
    name: 'Base Web Scraper',
    description: 'Web data for Base agent workflows',
    version: '1.0.0',
    author: 'Morv Labs',
    category: 'web',
    pricing_type: 'free',
    price_per_request_usd: null,
    endpoint: 'http://localhost:3001/tools/web-scraper/execute',
    schema_input: JSON.stringify({ url: { type: 'string' } }),
    schema_output: JSON.stringify({ content: { type: 'string' } }),
    tags: 'base,web,scrape',
    verified: 1,
    rating: 4.7,
    installs: 1200,
  },
  {
    id: 'coinbase-products-get',
    name: 'Coinbase Product Get',
    description: 'Spot price, volume, stats for any Coinbase pair (BTC-USD default)',
    version: '1.0.0',
    author: 'Coinbase / Morv',
    category: 'crypto',
    pricing_type: 'free',
    price_per_request_usd: null,
    endpoint: 'http://localhost:3001/tools/coinbase-market/execute',
    schema_input: JSON.stringify({ action: { type: 'string' }, product_id: { type: 'string' } }),
    schema_output: JSON.stringify({ product: { type: 'object' } }),
    tags: 'coinbase,price,market,read',
    verified: 1,
    rating: 4.9,
    installs: 2100,
  },
  {
    id: 'coinbase-products-list',
    name: 'Coinbase Products List',
    description: 'List tradable Coinbase pairs filtered by quote currency',
    version: '1.0.0',
    author: 'Coinbase / Morv',
    category: 'crypto',
    pricing_type: 'free',
    price_per_request_usd: null,
    endpoint: 'http://localhost:3001/tools/coinbase-market/execute',
    schema_input: JSON.stringify({ action: { type: 'string' }, quote: { type: 'string' }, limit: { type: 'number' } }),
    schema_output: JSON.stringify({ products: { type: 'array' } }),
    tags: 'coinbase,market,list',
    verified: 1,
    rating: 4.8,
    installs: 1800,
  },
  {
    id: 'coinbase-products-candles',
    name: 'Coinbase OHLCV Candles',
    description: 'Historical candle data for technical analysis',
    version: '1.0.0',
    author: 'Coinbase / Morv',
    category: 'crypto',
    pricing_type: 'per_request',
    price_per_request_usd: 0.005,
    endpoint: 'http://localhost:3001/tools/coinbase-market/execute',
    schema_input: JSON.stringify({
      action: { type: 'string' },
      product_id: { type: 'string' },
      granularity: { type: 'number' },
    }),
    schema_output: JSON.stringify({ candles: { type: 'array' } }),
    tags: 'coinbase,candles,ohlcv',
    verified: 1,
    rating: 4.7,
    installs: 950,
  },
  {
    id: 'coinbase-products-ticker',
    name: 'Coinbase Live Ticker',
    description: 'Real-time last trade price for a Coinbase product',
    version: '1.0.0',
    author: 'Coinbase / Morv',
    category: 'crypto',
    pricing_type: 'free',
    price_per_request_usd: null,
    endpoint: 'http://localhost:3001/tools/coinbase-market/execute',
    schema_input: JSON.stringify({ action: { type: 'string' }, product_id: { type: 'string' } }),
    schema_output: JSON.stringify({ price: { type: 'number' } }),
    tags: 'coinbase,ticker,price',
    verified: 1,
    rating: 4.9,
    installs: 1600,
  },
  {
    id: 'coinbase-balance',
    name: 'Coinbase Portfolio Balance',
    description: 'Account balances — requires CDP API key on server',
    version: '1.0.0',
    author: 'Coinbase / Morv',
    category: 'finance',
    pricing_type: 'per_request',
    price_per_request_usd: 0.01,
    endpoint: 'http://localhost:3001/tools/coinbase-market/execute',
    schema_input: JSON.stringify({ action: { type: 'string' } }),
    schema_output: JSON.stringify({ accounts: { type: 'array' } }),
    tags: 'coinbase,balance,portfolio',
    verified: 1,
    rating: 4.6,
    installs: 720,
  },
  {
    id: 'coinbase-orders-preview',
    name: 'Coinbase Order Preview',
    description: 'Preview a trade on Coinbase — no execution',
    version: '1.0.0',
    author: 'Coinbase / Morv',
    category: 'trading',
    pricing_type: 'per_request',
    price_per_request_usd: 0.01,
    endpoint: 'http://localhost:3001/tools/coinbase-trade/execute',
    schema_input: JSON.stringify({
      action: { type: 'string' },
      product_id: { type: 'string' },
      side: { type: 'string' },
      size: { type: 'string' },
    }),
    schema_output: JSON.stringify({ data: { type: 'object' } }),
    tags: 'coinbase,trade,preview',
    verified: 1,
    rating: 4.5,
    installs: 410,
  },
  {
    id: 'coinbase-trade',
    name: 'Coinbase Trade Execute',
    description: 'Execute trade — requires confirm:true + CDP key',
    version: '1.0.0',
    author: 'Coinbase / Morv',
    category: 'trading',
    pricing_type: 'per_request',
    price_per_request_usd: 0.02,
    endpoint: 'http://localhost:3001/tools/coinbase-trade/execute',
    schema_input: JSON.stringify({
      action: { type: 'string' },
      confirm: { type: 'boolean' },
      estimated_usd: { type: 'number' },
    }),
    schema_output: JSON.stringify({ data: { type: 'object' } }),
    tags: 'coinbase,trade,execute',
    verified: 1,
    rating: 4.4,
    installs: 280,
  },
  {
    id: 'mcp-passthrough',
    name: 'MCP Passthrough',
    description: 'Call any remote MCP server by URL + tool name or prompt',
    version: '1.0.0',
    author: 'Morv Labs',
    category: 'developer',
    pricing_type: 'per_request',
    price_per_request_usd: 0.02,
    endpoint: 'http://localhost:3001/tools/mcp-passthrough/execute',
    schema_input: JSON.stringify({
      endpoint: { type: 'string' },
      toolName: { type: 'string' },
      prompt: { type: 'string' },
      args: { type: 'object' },
    }),
    schema_output: JSON.stringify({ output: { type: 'object' } }),
    tags: 'mcp,passthrough,remote',
    verified: 1,
    rating: 4.8,
    installs: 1100,
  },
  {
    id: 'mcp-list-tools',
    name: 'MCP List Tools',
    description: 'List available tools on a remote MCP server',
    version: '1.0.0',
    author: 'Morv Labs',
    category: 'developer',
    pricing_type: 'per_request',
    price_per_request_usd: 0.01,
    endpoint: 'http://localhost:3001/tools/mcp-list/execute',
    schema_input: JSON.stringify({ endpoint: { type: 'string' } }),
    schema_output: JSON.stringify({ tools: { type: 'array' } }),
    tags: 'mcp,list,discovery',
    verified: 1,
    rating: 4.7,
    installs: 890,
  },
  {
    id: 'cdp-agentic-wallet',
    name: 'CDP Agentic Wallet MCP',
    description: 'Agentic wallet x402 payments via CDP MCP',
    version: '1.0.0',
    author: 'Coinbase CDP',
    category: 'payments',
    pricing_type: 'per_request',
    price_per_request_usd: 0.01,
    endpoint: 'http://localhost:3001/tools/agentic-wallet/execute',
    schema_input: JSON.stringify({ toolName: { type: 'string' }, prompt: { type: 'string' }, args: { type: 'object' } }),
    schema_output: JSON.stringify({ output: { type: 'object' } }),
    tags: 'cdp,agentic,x402,wallet',
    verified: 1,
    rating: 4.6,
    installs: 650,
  },
  {
    id: 'coinbase-agents-mcp',
    name: 'Coinbase for Agents Remote MCP',
    description: 'Passthrough to agents.coinbase.com/mcp',
    version: '1.0.0',
    author: 'Coinbase',
    category: 'trading',
    pricing_type: 'per_request',
    price_per_request_usd: 0.02,
    endpoint: 'mcp://agents.coinbase.com/mcp',
    schema_input: JSON.stringify({ toolName: { type: 'string' }, prompt: { type: 'string' }, args: { type: 'object' } }),
    schema_output: JSON.stringify({ output: { type: 'object' } }),
    tags: 'coinbase,mcp,agents,trading',
    verified: 1,
    rating: 4.7,
    installs: 920,
  },
];

async function upsertTool(tool: ToolSeed): Promise<void> {
  await run(
    `INSERT INTO marketplace_tools
      (id, name, description, version, author, category, pricing_type, price_per_request_usd,
       endpoint, schema_input, schema_output, tags, verified, rating, installs)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
     ON CONFLICT (id) DO UPDATE SET
       name = EXCLUDED.name,
       description = EXCLUDED.description,
       endpoint = EXCLUDED.endpoint,
       pricing_type = EXCLUDED.pricing_type,
       price_per_request_usd = EXCLUDED.price_per_request_usd,
       tags = EXCLUDED.tags,
       verified = EXCLUDED.verified`,
    [
      tool.id,
      tool.name,
      tool.description,
      tool.version,
      tool.author,
      tool.category,
      tool.pricing_type,
      tool.price_per_request_usd,
      tool.endpoint,
      tool.schema_input,
      tool.schema_output,
      tool.tags,
      tool.verified,
      tool.rating,
      tool.installs,
    ]
  );
}

export async function syncInternalToolEndpoints(): Promise<void> {
  const base = resolveSelfUrl();
  const endpoints: Record<string, string> = {
    'base-eth-price': `${base}/tools/eth-price/execute`,
    'base-web-scraper': `${base}/tools/web-scraper/execute`,
    'base-x402-discovery': `${base}/tools/x402-discovery/execute`,
    'base-onchain-tools': `${base}/tools/base-onchain/execute`,
    'web-scraper': `${base}/tools/web-scraper/execute`,
    'eth-price': `${base}/tools/eth-price/execute`,
    'coinbase-products-get': `${base}/tools/coinbase-market/execute`,
    'coinbase-products-list': `${base}/tools/coinbase-market/execute`,
    'coinbase-products-candles': `${base}/tools/coinbase-market/execute`,
    'coinbase-products-ticker': `${base}/tools/coinbase-market/execute`,
    'coinbase-balance': `${base}/tools/coinbase-market/execute`,
    'coinbase-orders-preview': `${base}/tools/coinbase-trade/execute`,
    'coinbase-trade': `${base}/tools/coinbase-trade/execute`,
    'mcp-passthrough': `${base}/tools/mcp-passthrough/execute`,
    'mcp-list-tools': `${base}/tools/mcp-list/execute`,
    'cdp-agentic-wallet': `${base}/tools/agentic-wallet/execute`,
    'coinbase-agents-mcp': 'mcp://agents.coinbase.com/mcp',
  };

  for (const [id, endpoint] of Object.entries(endpoints)) {
    await run('UPDATE marketplace_tools SET endpoint = $1 WHERE id = $2', [endpoint, id]);
  }

  for (const id of [
    'base-x402-discovery',
    'base-eth-price',
    'coinbase-products-get',
    'coinbase-products-list',
    'coinbase-products-ticker',
  ]) {
    await run(
      `UPDATE marketplace_tools SET pricing_type = 'free', price_per_request_usd = NULL WHERE id = $1`,
      [id]
    );
  }
}

export async function seedMarketplaceTools(): Promise<void> {
  const row = await one<{ c: string }>('SELECT COUNT(*)::text AS c FROM marketplace_tools');
  const count = parseInt(row?.c ?? '0', 10);

  if (count === 0) {
    for (const tool of DEFAULT_TOOLS) {
      await upsertTool(tool);
    }
  }

  for (const tool of BASE_TOOLS) {
    await upsertTool(tool);
  }

  await syncInternalToolEndpoints();
}
