import { Router, Request, Response } from 'express';
import { searchX402Services } from '../lib/x402-discovery';
import { summarizeScrapedPage } from '../lib/web-llm';
import { legacyCoinbaseToolsEnabled } from '../lib/base-mcp-config';
import {
  coinbaseBalance,
  coinbaseProductBook,
  coinbaseProductCandles,
  coinbaseProductGet,
  coinbaseProductTicker,
  coinbaseProductsList,
} from '../lib/coinbase-market';
import {
  COINBASE_TRADE_ACTIONS,
  getTradePerTxLimitUsd,
  isCoinbaseConfigured,
} from '../lib/coinbase-config';
import { coinbaseTradeAction } from '../lib/coinbase-cli-runner';
import { executeMcpPassthrough, listMcpTools } from '../lib/mcp-passthrough';
import { resolveSelfUrl } from '../lib/env';

const router = Router();

function stripHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractMeta(html: string, name: string): string | undefined {
  const re = new RegExp(`<meta[^>]+(?:name|property)=["']${name}["'][^>]+content=["']([^"']+)`, 'i');
  return html.match(re)?.[1]?.trim();
}

async function fetchEthUsd(): Promise<{ price: number; source: string }> {
  const sources = [
    async () => {
      const res = await fetch(
        'https://api.coingecko.com/api/v3/simple/price?ids=ethereum&vs_currencies=usd',
        { signal: AbortSignal.timeout(8_000) }
      );
      if (!res.ok) throw new Error(`CoinGecko ${res.status}`);
      const data = (await res.json()) as { ethereum?: { usd?: number } };
      const price = data.ethereum?.usd;
      if (typeof price !== 'number') throw new Error('CoinGecko missing price');
      return { price: parseFloat(price.toFixed(2)), source: 'coingecko' };
    },
    async () => {
      const res = await fetch(
        'https://api.binance.com/api/v3/ticker/price?symbol=ETHUSDT',
        { signal: AbortSignal.timeout(8_000) }
      );
      if (!res.ok) throw new Error(`Binance ${res.status}`);
      const data = (await res.json()) as { price?: string };
      const price = parseFloat(data.price ?? '');
      if (!Number.isFinite(price)) throw new Error('Binance missing price');
      return { price: parseFloat(price.toFixed(2)), source: 'binance' };
    },
  ];

  let lastErr: unknown;
  for (const fn of sources) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(`ETH price unavailable: ${lastErr}`);
}

router.post('/web-scraper/execute', async (req: Request, res: Response) => {
  const { input } = req.body as {
    input?: { url?: string; selector?: string; summarize?: boolean; question?: string };
  };
  const url = input?.url ?? 'https://docs.base.org/ai-agents';
  const shouldSummarize = input?.summarize !== false;

  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': 'Morv-Agent/1.0 (+https://morv.run)',
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: AbortSignal.timeout(15_000),
      redirect: 'follow',
    });
    const html = await response.text();
    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = titleMatch?.[1]?.trim() ?? 'Untitled';
    const description = extractMeta(html, 'description') ?? extractMeta(html, 'og:description');
    const content = stripHtml(html).slice(0, 4000);
    const links = [...html.matchAll(/href=["'](https?:\/\/[^"']+)["']/gi)]
      .map((m) => m[1])
      .filter((u) => !u.includes('javascript:'))
      .slice(0, 8);

    const baseOutput = {
      url: response.url || url,
      title,
      description,
      content,
      links,
      selector: input?.selector ?? 'body',
      status: response.status,
      contentLength: content.length,
      scrapedAt: Date.now(),
      source: 'morv-web-scraper',
    };

    let summary: string | undefined;
    let summaryLlm = false;
    if (shouldSummarize && content.length > 40) {
      const syn = await summarizeScrapedPage({
        url: baseOutput.url,
        title,
        content,
        question: input?.question,
      });
      summary = syn.answer;
      summaryLlm = syn.llmUsed;
    }

    res.json({
      output: {
        ...baseOutput,
        summary,
        summaryLlm,
      },
    });
  } catch (err) {
    res.status(502).json({ error: `Scrape failed: ${String(err)}` });
  }
});

router.post('/eth-price/execute', async (_req: Request, res: Response) => {
  try {
    const { price, source } = await fetchEthUsd();
    res.json({
      output: {
        price,
        currency: 'USD',
        pair: 'ETH/USD',
        timestamp: Date.now(),
        source,
        chain: 'base',
      },
    });
  } catch (err) {
    res.status(502).json({ error: String(err) });
  }
});

router.post('/x402-discovery/execute', async (req: Request, res: Response) => {
  const { input } = req.body as { input?: { query?: string; limit?: number; type?: string } };
  const query = input?.query ?? 'base defi';
  const limit = input?.limit;
  const type = input?.type ?? 'http';

  try {
    const result = await searchX402Services({ query, limit, type });

    res.json({
      output: {
        query: result.query,
        type,
        count: result.count,
        services: result.services.map(({ rank, resource, type: svcType, priceUsd, metadata, source }) => ({
          rank,
          resource,
          type: svcType,
          priceUsd,
          metadata,
          source,
        })),
        discoveredAt: Date.now(),
        source: result.primarySource,
        sources: result.sources,
      },
    });
  } catch (err) {
    res.status(502).json({ error: `x402 discovery failed: ${String(err)}` });
  }
});

router.post('/github-search/execute', async (req: Request, res: Response) => {
  const { input } = req.body as { input?: { query?: string } };
  const query = input?.query?.trim() ?? '';
  if (!query) {
    res.status(400).json({ error: 'query required' });
    return;
  }

  try {
    const resGh = await fetch(
      `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=stars&per_page=5`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'Morv-Agent/1.0',
        },
        signal: AbortSignal.timeout(10_000),
      }
    );
    if (!resGh.ok) throw new Error(`GitHub API ${resGh.status}`);
    const data = (await resGh.json()) as {
      items?: Array<{ full_name: string; stargazers_count: number; html_url: string; description?: string }>;
    };
    const results = (data.items ?? []).map((r) => ({
      name: r.full_name,
      stars: r.stargazers_count,
      url: r.html_url,
      description: r.description,
    }));
    res.json({ output: { query, results, source: 'github-api' } });
  } catch (err) {
    res.status(502).json({ error: `GitHub search failed: ${String(err)}` });
  }
});

router.post('/coinbase-market/execute', async (req: Request, res: Response) => {
  if (!legacyCoinbaseToolsEnabled()) {
    res.status(410).json({
      error: 'Legacy Coinbase market tools disabled. Use Base MCP — connect Base Account at /base-mcp/connect.',
      docs: 'https://docs.base.org/ai-agents/quickstart',
    });
    return;
  }
  const { input } = req.body as {
    input?: {
      action?: string;
      product_id?: string;
      productId?: string;
      quote?: string;
      limit?: number;
      granularity?: number;
      level?: number;
    };
  };
  const action = (input?.action ?? 'products_get').toLowerCase();
  const productId = input?.product_id ?? input?.productId ?? 'BTC-USD';

  try {
    let output: unknown;
    switch (action) {
      case 'products_list':
        output = await coinbaseProductsList({ quote: input?.quote, limit: input?.limit });
        break;
      case 'products_get':
        output = await coinbaseProductGet(productId);
        break;
      case 'products_ticker':
        output = await coinbaseProductTicker(productId);
        break;
      case 'products_candles':
        output = await coinbaseProductCandles(
          productId,
          input?.granularity ?? 3600,
          input?.limit ?? 24
        );
        break;
      case 'products_book':
        output = await coinbaseProductBook(productId, input?.level ?? 1);
        break;
      case 'balance':
        output = await coinbaseBalance();
        break;
      default:
        res.status(400).json({ error: `Unknown coinbase action: ${action}` });
        return;
    }
    res.json({ output: { ...((output as object) ?? {}), action, queriedAt: Date.now() } });
  } catch (err) {
    res.status(502).json({ error: String(err) });
  }
});

router.post('/coinbase-trade/execute', async (req: Request, res: Response) => {
  if (!legacyCoinbaseToolsEnabled()) {
    res.status(410).json({
      error: 'Legacy Coinbase trade tools disabled. Use Base MCP for swaps and transfers.',
      docs: 'https://docs.base.org/ai-agents/quickstart',
    });
    return;
  }
  const { input } = req.body as {
    input?: {
      action?: string;
      confirm?: boolean;
      estimated_usd?: number;
      estimatedUsd?: number;
      [key: string]: unknown;
    };
  };

  if (!isCoinbaseConfigured()) {
    res.status(503).json({
      error: 'CDP API key required for trading (CDP_API_KEY_NAME + CDP_API_KEY_PRIVATE_KEY)',
    });
    return;
  }

  const action = (input?.action ?? '').toLowerCase();
  if (!action) {
    res.status(400).json({ error: 'action required (orders_preview, orders_create, convert_quote, etc.)' });
    return;
  }

  const isWrite = COINBASE_TRADE_ACTIONS.has(action);
  if (isWrite && !input?.confirm) {
    res.status(400).json({
      error: `Trading action "${action}" requires confirm: true after reviewing preview`,
      hint: 'Call orders_preview first, then retry with confirm: true',
    });
    return;
  }

  const estUsd = parseFloat(String(input?.estimated_usd ?? input?.estimatedUsd ?? '0')) || 0;
  if (isWrite && estUsd > getTradePerTxLimitUsd()) {
    res.status(403).json({
      error: `Trade amount $${estUsd} exceeds MORV_AGENTGUARD_TRADE_PER_TX_USD ($${getTradePerTxLimitUsd()})`,
    });
    return;
  }

  try {
    const result = await coinbaseTradeAction(action, input ?? {});
    if (!result.ok) {
      res.status(502).json({
        error: result.stderr || `Coinbase CLI failed (exit ${result.exitCode})`,
        command: result.command,
      });
      return;
    }
    res.json({
      output: {
        action,
        data: result.data,
        confirmed: Boolean(input?.confirm),
        source: 'coinbase-cli',
        executedAt: Date.now(),
      },
    });
  } catch (err) {
    res.status(502).json({ error: String(err) });
  }
});

router.post('/mcp-passthrough/execute', async (req: Request, res: Response) => {
  const { input } = req.body as {
    input?: {
      endpoint?: string;
      toolName?: string;
      args?: Record<string, unknown>;
      prompt?: string;
      priceUsd?: number;
    };
  };

  if (!input?.endpoint?.trim()) {
    res.status(400).json({ error: 'endpoint required' });
    return;
  }
  if (!input.toolName?.trim() && !input.prompt?.trim()) {
    res.status(400).json({ error: 'toolName or prompt required' });
    return;
  }

  try {
    const result = await executeMcpPassthrough({
      endpoint: input.endpoint,
      toolName: input.toolName,
      args: input.args,
      prompt: input.prompt,
      priceUsd: input.priceUsd,
    });
    res.json({ output: result });
  } catch (err) {
    res.status(502).json({ error: String(err) });
  }
});

router.post('/mcp-list/execute', async (req: Request, res: Response) => {
  const { input } = req.body as { input?: { endpoint?: string; priceUsd?: number } };
  if (!input?.endpoint?.trim()) {
    res.status(400).json({ error: 'endpoint required' });
    return;
  }
  try {
    const result = await listMcpTools(input.endpoint, input.priceUsd);
    res.json({ output: result });
  } catch (err) {
    res.status(502).json({ error: String(err) });
  }
});

router.post('/agentic-wallet/execute', async (req: Request, res: Response) => {
  const { input } = req.body as {
    input?: {
      toolName?: string;
      args?: Record<string, unknown>;
      prompt?: string;
      priceUsd?: number;
    };
  };

  const endpoint = process.env.CDP_AGENTIC_WALLET_MCP_URL?.trim();
  if (!endpoint) {
    res.status(503).json({
      error: 'CDP Agentic Wallet MCP is local-only (npx @coinbase/payments-mcp)',
      hint: 'Set CDP_AGENTIC_WALLET_MCP_URL only if you deploy an HTTP MCP bridge. For x402 pay on Morv, use Bankr (BANKR_*) or MORV_X402_PRIVATE_KEY.',
      docs: 'https://docs.cdp.coinbase.com/agentic-wallet/mcp/welcome',
    });
    return;
  }

  try {
    const result = await executeMcpPassthrough({
      endpoint,
      toolName: input?.toolName,
      args: input?.args,
      prompt: input?.prompt,
      priceUsd: input?.priceUsd ?? 0.01,
    });
    res.json({
      output: {
        ...result,
        walletMcp: endpoint,
        source: 'cdp-agentic-wallet',
      },
    });
  } catch (err) {
    res.status(502).json({ error: String(err) });
  }
});

router.post('/base-onchain/execute', async (req: Request, res: Response) => {
  if (!legacyCoinbaseToolsEnabled()) {
    res.status(410).json({
      error: 'Legacy AgentKit onchain route disabled. Use Base MCP (mcp.base.org).',
      docs: 'https://docs.base.org/ai-agents/quickstart',
    });
    return;
  }
  const { input } = req.body as {
    input?: { action?: string; prompt?: string; toolName?: string; args?: Record<string, unknown> };
  };

  const agentkitUrl =
    process.env.AGENTKIT_MCP_URL?.trim() || `${resolveSelfUrl()}/tools/mcp-passthrough/execute`;

  res.status(501).json({
    error: 'AgentKit onchain writes require AGENTKIT_MCP_URL or use MCP passthrough with your AgentKit server',
    hint: 'Set AGENTKIT_MCP_URL to your AgentKit MCP endpoint, or use the MCP Connect tab',
    fallbackEndpoint: agentkitUrl,
    input,
  });
});

router.post('/sentiment/execute', (req: Request, res: Response) => {
  const { input } = req.body as { input?: { text?: string } };
  const text = input?.text ?? '';
  const lower = text.toLowerCase();
  const pos = ['good', 'bull', 'up', 'gain', 'positive', 'buy'].filter((w) => lower.includes(w)).length;
  const neg = ['bad', 'bear', 'down', 'loss', 'negative', 'sell'].filter((w) => lower.includes(w)).length;
  const score = pos + neg === 0 ? 0.5 : pos / (pos + neg);
  res.json({
    output: {
      sentiment: score >= 0.6 ? 'positive' : score <= 0.4 ? 'negative' : 'neutral',
      score: parseFloat(score.toFixed(2)),
      text: text.slice(0, 500),
      source: 'morv-sentiment-heuristic',
    },
  });
});

export default router;
