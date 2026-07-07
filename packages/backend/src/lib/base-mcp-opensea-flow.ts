/**
 * OpenSea plugin flow — https://github.com/base/skills/blob/master/skills/base-mcp/plugins/opensea.md
 * web_request (api.opensea.io) + send_calls
 */

import type { BaseMcpCallResult } from './base-mcp-client';
import type { PluginFlowResult } from './base-mcp-flow-utils';
import { baseMcpLog } from './base-mcp-debug';
import {
  callWebRequest,
  extractOpenSeaDropSlug,
  getAgentWalletAddress,
  loadBaseMcpTools,
  parseJsonOutput,
  submitSendCalls,
} from './base-mcp-flow-utils';

const OPENSEA_API = 'https://api.opensea.io/api/v2';
const SEAPORT = '0x0000000000000068f116a894984e2db1123eb395';
const NATIVE_ZERO = '0x0000000000000000000000000000000000000000';

const openseaKeyCache = new Map<string, { key: string; expiresAt: number }>();

function envOpenSeaKey(): string | undefined {
  return process.env.OPENSEA_API_KEY?.trim() || undefined;
}

async function ensureOpenSeaApiKey(accountId: string, tools: Awaited<ReturnType<typeof loadBaseMcpTools>>): Promise<string> {
  const fromEnv = envOpenSeaKey();
  if (fromEnv) return fromEnv;

  const cached = openseaKeyCache.get(accountId);
  if (cached && cached.expiresAt > Date.now() / 1000 + 60) return cached.key;

  let parsed: Record<string, unknown> | null = null;
  try {
    const res = await fetch(`${OPENSEA_API}/auth/keys`, {
      method: 'POST',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(30_000),
    });
    if (res.ok) parsed = (await res.json()) as Record<string, unknown>;
  } catch {
    /* try MCP path */
  }

  if (!parsed) {
    try {
      const raw = await callWebRequest(accountId, tools, {
        method: 'POST',
        url: `${OPENSEA_API}/auth/keys`,
      });
      parsed = parseJsonOutput(raw);
    } catch {
      /* fall through */
    }
  }

  const key =
    (typeof parsed?.api_key === 'string' && parsed.api_key) ||
    (typeof parsed?.apiKey === 'string' && parsed.apiKey) ||
    null;
  if (!key) {
    baseMcpLog('error', 'opensea_api_key_failed', {
      account: accountId.slice(-6),
      hadParsed: Boolean(parsed),
      keys: parsed ? Object.keys(parsed).join(',') : '',
    });
    throw new Error('OPENSEA_API_KEY_FAILED');
  }

  baseMcpLog('debug', 'opensea_api_key_ok', { account: accountId.slice(-6), via: fromEnv ? 'env' : 'api' });

  const expiresAt =
    typeof parsed?.expires_at === 'string'
      ? Math.floor(new Date(parsed.expires_at).getTime() / 1000)
      : Date.now() / 1000 + 29 * 24 * 3600;
  openseaKeyCache.set(accountId, { key, expiresAt });
  return key;
}

function openseaHeaders(apiKey: string): Record<string, string> {
  return { 'X-API-KEY': apiKey, Accept: 'application/json' };
}

function mintBodyToSendCallsInput(mint: Record<string, unknown>): Record<string, unknown> {
  const chain = typeof mint.chain === 'string' ? mint.chain : 'base';
  const to = mint.to;
  const data = mint.data;
  const value = mint.value ?? '0x0';
  if (typeof to !== 'string' || typeof data !== 'string') {
    throw new Error('OPENSEA_MINT_INVALID_RESPONSE');
  }
  return {
    chain,
    calls: [{ to, value, data }],
  };
}

function swapTransactionsToSendCalls(
  chain: string,
  transactions: Array<Record<string, unknown>>
): Array<{ chain: string; calls: Array<{ to: string; value: string; data: string }> }> {
  return transactions.map((tx) => {
    const txChain = typeof tx.chain === 'string' ? tx.chain : chain;
    const to = tx.to;
    const data = tx.data;
    const value =
      (typeof tx.value_hex === 'string' && tx.value_hex) ||
      (typeof tx.value === 'string' && tx.value.startsWith('0x') ? tx.value : undefined) ||
      '0x0';
    if (typeof to !== 'string' || typeof data !== 'string') {
      throw new Error('OPENSEA_SWAP_INVALID_RESPONSE');
    }
    return { chain: txChain, calls: [{ to, value, data }] };
  });
}

/** List upcoming drops on Base — no onchain tx. */
export async function runOpenSeaListDropsFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps = ['opensea_api_key', 'opensea_list_drops'];
  const tools = await loadBaseMcpTools(params.accountId);
  const apiKey = await ensureOpenSeaApiKey(params.accountId, tools);

  const raw = await callWebRequest(params.accountId, tools, {
    method: 'GET',
    url: `${OPENSEA_API}/drops?type=upcoming&chains=base`,
    headers: openseaHeaders(apiKey),
  });

  const parsed = parseJsonOutput(raw);
  const drops = Array.isArray(parsed?.drops)
    ? parsed!.drops
    : Array.isArray(parsed)
      ? parsed
      : [];

  const summary = (drops as Record<string, unknown>[])
    .slice(0, 8)
    .map((d) => {
      const slug = d.slug ?? d.collection_slug ?? d.name;
      const name = d.name ?? slug;
      return typeof slug === 'string' ? `• ${name} (slug: ${slug})` : null;
    })
    .filter(Boolean)
    .join('\n');

  const text =
    summary.length > 0
      ? `Upcoming OpenSea drops on Base:\n${summary}\n\nReply: mint drop <slug> on opensea`
      : 'No upcoming OpenSea drops found on Base right now. Try Flaunch to launch from your own image.';

  return {
    toolName: 'web_request',
    output: { drops, summary: text },
    rawText: text,
    flow: 'opensea_list_drops',
    steps,
  };
}

/** Public preview of upcoming drops (no Agent Wallet required). */
export async function fetchOpenSeaDropsPreview(): Promise<{
  drops: Array<{ slug: string; name: string }>;
  summary: string;
}> {
  const apiKey = process.env.OPENSEA_API_KEY?.trim();
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (apiKey) headers['X-API-KEY'] = apiKey;

  const res = await fetch(`${OPENSEA_API}/drops?type=upcoming&chains=base`, {
    headers,
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new Error('OPENSEA_DROPS_UNAVAILABLE');

  const parsed = (await res.json()) as Record<string, unknown>;
  const raw = Array.isArray(parsed?.drops) ? parsed.drops : Array.isArray(parsed) ? parsed : [];
  const drops = (raw as Record<string, unknown>[])
    .slice(0, 12)
    .map((d) => {
      const slug = String(d.slug ?? d.collection_slug ?? d.name ?? '').trim();
      const name = String(d.name ?? slug);
      return slug ? { slug, name } : null;
    })
    .filter((d): d is { slug: string; name: string } => Boolean(d));

  const summary =
    drops.length > 0
      ? drops.map((d) => `• ${d.name} (${d.slug})`).join('\n')
      : 'No upcoming OpenSea drops on Base right now.';

  return { drops, summary };
}

/** Mint an OpenSea drop by slug → send_calls. */
export async function runOpenSeaDropMintFlow(params: {
  accountId: string;
  message: string;
  slug: string;
  quantity?: number;
}): Promise<PluginFlowResult> {
  const steps: string[] = [];
  const tools = await loadBaseMcpTools(params.accountId);
  const apiKey = await ensureOpenSeaApiKey(params.accountId, tools);
  steps.push('opensea_api_key');

  const minter = await getAgentWalletAddress(params.accountId, tools);
  steps.push('get_wallets');

  const qty = params.quantity ?? 1;
  const mintRaw = await callWebRequest(params.accountId, tools, {
    method: 'POST',
    url: `${OPENSEA_API}/drops/${encodeURIComponent(params.slug)}/mint`,
    headers: openseaHeaders(apiKey),
    body: JSON.stringify({ minter, quantity: qty }),
  });
  steps.push('opensea_mint_prepare');

  const mint = parseJsonOutput(mintRaw);
  if (!mint) throw new Error('OPENSEA_MINT_FAILED');

  const input = mintBodyToSendCallsInput(mint);
  steps.push('send_calls');
  const submitted = await submitSendCalls(params.accountId, tools, input);

  return {
    ...submitted,
    flow: 'opensea_drop_mint',
    steps,
    output: {
      slug: params.slug,
      quantity: qty,
      prepare: mint,
      submit: submitted.output,
    },
    rawText: submitted.rawText,
    approvalUrl: submitted.approvalUrl,
  };
}

/** OpenSea swap quote → send_calls (one or more txs). */
export async function runOpenSeaSwapFlow(params: {
  accountId: string;
  message: string;
  fromChain?: string;
  fromToken?: string;
  toToken?: string;
  amount?: string;
}): Promise<PluginFlowResult> {
  const steps: string[] = [];
  const tools = await loadBaseMcpTools(params.accountId);
  const apiKey = await ensureOpenSeaApiKey(params.accountId, tools);
  steps.push('opensea_api_key');

  const address = await getAgentWalletAddress(params.accountId, tools);
  steps.push('get_wallets');

  const fromChain = params.fromChain ?? 'base';
  const fromAddress =
    params.fromToken ??
    '0x0000000000000000000000000000000000000000';
  const toChain = 'base';
  const toAddress =
    params.toToken ?? '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913';
  const quantity = params.amount ?? parseSwapAmount(params.message) ?? '1000000';

  const qs = new URLSearchParams({
    from_chain: fromChain,
    from_address: fromAddress,
    to_chain: toChain,
    to_address: toAddress,
    quantity,
    address,
  });

  const quoteRaw = await callWebRequest(params.accountId, tools, {
    method: 'GET',
    url: `${OPENSEA_API}/swap/quote?${qs}`,
    headers: openseaHeaders(apiKey),
  });
  steps.push('opensea_swap_quote');

  const quote = parseJsonOutput(quoteRaw);
  const txs = (quote?.transactions as Array<Record<string, unknown>> | undefined) ?? [];
  if (!txs.length) throw new Error('OPENSEA_SWAP_NO_ROUTE');

  let last: BaseMcpCallResult | null = null;
  for (const batch of swapTransactionsToSendCalls(fromChain, txs)) {
    steps.push('send_calls');
    const submitted = await submitSendCalls(params.accountId, tools, batch);
    last = {
      toolName: submitted.toolName,
      output: submitted.output,
      rawText: submitted.rawText,
      approvalUrl: submitted.approvalUrl,
    };
    if (submitted.approvalUrl) break;
  }

  if (!last) throw new Error('OPENSEA_SWAP_FAILED');

  return {
    ...last,
    flow: 'opensea_swap',
    steps,
  };
}

function parseSwapAmount(message: string): string | null {
  const eth = message.match(/\b(\d+(?:\.\d+)?)\s*eth\b/i);
  if (eth) {
    const wei = BigInt(Math.floor(parseFloat(eth[1]!) * 1e18));
    return wei.toString();
  }
  const usdc = message.match(/\b(\d+(?:\.\d+)?)\s*usdc\b/i);
  if (usdc) {
    const units = BigInt(Math.floor(parseFloat(usdc[1]!) * 1e6));
    return units.toString();
  }
  return null;
}

/** Collection floor + stats (read-only). */
export async function runOpenSeaCollectionStatsFlow(params: {
  accountId: string;
  slug: string;
}): Promise<PluginFlowResult> {
  const steps = ['opensea_api_key', 'opensea_stats'];
  const tools = await loadBaseMcpTools(params.accountId);
  const apiKey = await ensureOpenSeaApiKey(params.accountId, tools);

  const [statsRaw, bestRaw] = await Promise.all([
    callWebRequest(params.accountId, tools, {
      method: 'GET',
      url: `${OPENSEA_API}/collections/${encodeURIComponent(params.slug)}/stats`,
      headers: openseaHeaders(apiKey),
    }),
    callWebRequest(params.accountId, tools, {
      method: 'GET',
      url: `${OPENSEA_API}/listings/collection/${encodeURIComponent(params.slug)}/best`,
      headers: openseaHeaders(apiKey),
    }),
  ]);

  const stats = parseJsonOutput(statsRaw);
  const best = parseJsonOutput(bestRaw);
  const floor = (stats as Record<string, unknown> | null)?.total;
  const text = `OpenSea collection **${params.slug}** — floor/stats loaded. Cheapest listings included.`;

  return {
    toolName: 'web_request',
    output: { slug: params.slug, stats, bestListings: best, floor },
    rawText: text,
    flow: 'opensea_collection_stats',
    steps,
  };
}

/** Search collections on OpenSea. */
export async function runOpenSeaSearchFlow(params: {
  accountId: string;
  query: string;
}): Promise<PluginFlowResult> {
  const steps = ['opensea_api_key', 'opensea_search'];
  const tools = await loadBaseMcpTools(params.accountId);
  const apiKey = await ensureOpenSeaApiKey(params.accountId, tools);
  const qs = new URLSearchParams({ query: params.query, type: 'collections' });
  const raw = await callWebRequest(params.accountId, tools, {
    method: 'GET',
    url: `${OPENSEA_API}/search?${qs}`,
    headers: openseaHeaders(apiKey),
  });
  return {
    toolName: 'web_request',
    output: parseJsonOutput(raw),
    flow: 'opensea_search',
    steps,
  };
}

/** Buy cheapest listing from collection slug → send_calls. */
export async function runOpenSeaBuyNftFlow(params: {
  accountId: string;
  message: string;
  slug: string;
}): Promise<PluginFlowResult> {
  const steps: string[] = ['opensea_api_key', 'opensea_listings', 'opensea_fulfill', 'send_calls'];
  const tools = await loadBaseMcpTools(params.accountId);
  const apiKey = await ensureOpenSeaApiKey(params.accountId, tools);
  const buyer = await getAgentWalletAddress(params.accountId, tools);

  const listingsRaw = await callWebRequest(params.accountId, tools, {
    method: 'GET',
    url: `${OPENSEA_API}/listings/collection/${encodeURIComponent(params.slug)}/best?limit=3`,
    headers: openseaHeaders(apiKey),
  });
  const listings = parseJsonOutput(listingsRaw);
  const orders = (listings?.listings as Array<Record<string, unknown>> | undefined) ?? [];
  const first = orders[0];
  const hash = first?.order_hash ?? first?.hash;
  const chain = typeof first?.chain === 'string' ? first.chain : 'base';
  if (typeof hash !== 'string') throw new Error('OPENSEA_NO_LISTINGS');

  const fulfillRaw = await callWebRequest(params.accountId, tools, {
    method: 'POST',
    url: `${OPENSEA_API}/listings/cross_chain_fulfillment_data`,
    headers: openseaHeaders(apiKey),
    body: JSON.stringify({
      listings: [{ hash, chain, protocol_address: SEAPORT }],
      fulfiller: { address: buyer },
      payment: { chain, address: NATIVE_ZERO },
    }),
  });
  const fulfill = parseJsonOutput(fulfillRaw);
  const txs = (fulfill?.transactions as Array<Record<string, unknown>> | undefined) ?? [];
  if (!txs.length) throw new Error('OPENSEA_FULFILL_FAILED');

  let last: BaseMcpCallResult | null = null;
  for (const batch of swapTransactionsToSendCalls(chain, txs)) {
    const submitted = await submitSendCalls(params.accountId, tools, batch);
    last = {
      toolName: submitted.toolName,
      output: submitted.output,
      rawText: submitted.rawText,
      approvalUrl: submitted.approvalUrl,
    };
    if (submitted.approvalUrl) break;
  }
  if (!last) throw new Error('OPENSEA_BUY_FAILED');

  return {
    ...last,
    flow: 'opensea_buy_nft',
    steps,
    output: { slug: params.slug, listing: first, fulfill, submit: last.output },
  };
}

/** Browse cheapest floor prices on Base (read-only). */
export async function runOpenSeaBrowseCheapestFlow(params: {
  accountId: string;
  message: string;
}): Promise<PluginFlowResult> {
  const steps = ['opensea_api_key', 'opensea_trending', 'opensea_floors'];
  const tools = await loadBaseMcpTools(params.accountId);
  const apiKey = await ensureOpenSeaApiKey(params.accountId, tools);

  let slugs: string[] = [];
  try {
    const trendingRaw = await callWebRequest(params.accountId, tools, {
      method: 'GET',
      url: `${OPENSEA_API}/collections/trending?limit=12`,
      headers: openseaHeaders(apiKey),
    });
    const trending = parseJsonOutput(trendingRaw);
    const collections = (trending?.collections as Array<Record<string, unknown>> | undefined) ?? [];
    slugs = collections
      .map((c) => (typeof c.collection === 'string' ? c.collection : typeof c.slug === 'string' ? c.slug : null))
      .filter((s): s is string => Boolean(s))
      .slice(0, 8);
  } catch {
  }

  if (!slugs.length) {
    const dropsRaw = await callWebRequest(params.accountId, tools, {
      method: 'GET',
      url: `${OPENSEA_API}/drops?type=upcoming&chains=base`,
      headers: openseaHeaders(apiKey),
    });
    const drops = parseJsonOutput(dropsRaw);
    const list = Array.isArray(drops?.drops) ? drops!.drops : [];
    slugs = (list as Record<string, unknown>[])
      .map((d) => (typeof d.slug === 'string' ? d.slug : typeof d.collection_slug === 'string' ? d.collection_slug : null))
      .filter((s): s is string => Boolean(s))
      .slice(0, 6);
  }

  if (!slugs.length) throw new Error('OPENSEA_BROWSE_EMPTY');

  const floors: Array<{ slug: string; floorEth: number | null; name?: string }> = [];
  await Promise.all(
    slugs.map(async (slug) => {
      try {
        const statsRaw = await callWebRequest(params.accountId, tools, {
          method: 'GET',
          url: `${OPENSEA_API}/collections/${encodeURIComponent(slug)}/stats`,
          headers: openseaHeaders(apiKey),
        });
        const stats = parseJsonOutput(statsRaw) as Record<string, unknown> | null;
        const total = stats?.total as Record<string, unknown> | undefined;
        const floor = total?.floor_price;
        const floorEth =
          typeof floor === 'number'
            ? floor
            : typeof floor === 'string'
              ? parseFloat(floor)
              : null;
        const name = typeof stats?.name === 'string' ? stats.name : slug;
        floors.push({ slug, floorEth: Number.isFinite(floorEth) ? floorEth! : null, name });
      } catch {
        floors.push({ slug, floorEth: null });
      }
    })
  );

  const ranked = floors
    .filter((f) => f.floorEth != null && f.floorEth > 0)
    .sort((a, b) => (a.floorEth ?? 0) - (b.floorEth ?? 0));

  const lines =
    ranked.length > 0
      ? ranked
          .slice(0, 8)
          .map((f, i) => `${i + 1}. **${f.name ?? f.slug}** — floor ~${f.floorEth!.toFixed(4)} ETH (slug: \`${f.slug}\`)`)
          .join('\n')
      : slugs.map((s, i) => `${i + 1}. \`${s}\` — floor unavailable, try: floor price for ${s}`).join('\n');

  const text = `Cheapest OpenSea floors on Base:\n${lines}\n\nTo buy: **buy cheapest NFT in collection <slug>**`;

  return {
    toolName: 'web_request',
    output: { floors: ranked, slugs },
    rawText: text,
    flow: 'opensea_browse_cheapest',
    steps,
  };
}

/** Route all OpenSea sub-flows from message intent. */
export async function runOpenSeaPluginFlow(params: {
  accountId: string;
  message: string;
  dropSlug?: string;
  quantity?: number;
}): Promise<PluginFlowResult> {
  const lower = params.message.toLowerCase();
  const slug = params.dropSlug ?? extractOpenSeaDropSlug(params.message);
  const collectionSlug =
    slug ??
    params.message.match(/\bcollection[:\s]+([a-z0-9][a-z0-9-]{2,64})\b/i)?.[1]?.toLowerCase() ??
    null;

  const wantsCheapestBrowse =
    !collectionSlug &&
    (/\b(termurah|cheapest|murah|paling\s+murah|floor\s+price|lowest\s+price)\b/i.test(lower) ||
      /\b(bukan|not this|yang lain|other|different|lain)\b/i.test(lower)) &&
    /\b(nft|check|cek|lihat|browse|search|find|opensea|cari)\b/i.test(lower);

  if (/\b(create|buat)\b/i.test(lower) && /\bnft\b/i.test(lower) && !slug) {
    return runOpenSeaListDropsFlow({ accountId: params.accountId, message: params.message });
  }

  if (wantsCheapestBrowse) {
    return runOpenSeaBrowseCheapestFlow({ accountId: params.accountId, message: params.message });
  }
  if (/\b(floor|stats|price)\b/i.test(lower) && !collectionSlug) {
    return {
      toolName: 'guide',
      output: { needsCollection: true },
      rawText:
        'Name a collection — e.g. **floor price for cool-cats-base**, or ask **check nft termurah di opensea** for cheapest floors on Base.',
      flow: 'opensea_needs_collection',
      steps: [],
    };
  }
  if (/\b(search|find)\b/i.test(params.message)) {
    const q = params.message.replace(/opensea|search|find|nft/gi, '').trim() || 'base';
    return runOpenSeaSearchFlow({ accountId: params.accountId, query: q });
  }
  if (collectionSlug && /\b(floor|stats|price)\b/i.test(lower)) {
    return runOpenSeaCollectionStatsFlow({ accountId: params.accountId, slug: collectionSlug });
  }
  if (collectionSlug && /\b(buy|purchase|cheapest)\b/i.test(lower)) {
    return runOpenSeaBuyNftFlow({ accountId: params.accountId, message: params.message, slug: collectionSlug });
  }
  if (slug && /\b(mint|drop)\b/i.test(lower)) {
    return runOpenSeaDropMintFlow({
      accountId: params.accountId,
      message: params.message,
      slug,
      quantity: params.quantity,
    });
  }
  if (/\b(mint|drop)\b/i.test(lower) && !params.message.match(/https?:\/\S+/i)) {
    return runOpenSeaListDropsFlow({ accountId: params.accountId, message: params.message });
  }
  if (/\b(swap|trade)\b/i.test(lower)) {
    return runOpenSeaSwapFlow({ accountId: params.accountId, message: params.message });
  }
  if (collectionSlug) {
    return runOpenSeaCollectionStatsFlow({ accountId: params.accountId, slug: collectionSlug });
  }
  return runOpenSeaListDropsFlow({ accountId: params.accountId, message: params.message });
}
