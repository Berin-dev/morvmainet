export type TokenMarketStats = {
  priceUsd: number | null;
  priceChange: { h1: number | null; h6: number | null; h24: number | null };
  volume24h: number | null;
  marketCap: number | null;
  txns24h: number | null;
  pairAddress: string | null;
  /** GeckoTerminal pool or token page */
  geckoUrl: string | null;
  /** CoinGecko GeckoTerminal embed iframe */
  chartEmbedUrl: string | null;
  /** @deprecated use geckoUrl */
  dexUrl: string | null;
};

/** @deprecated alias */
export type DexPairStats = TokenMarketStats;

const GECKO_API = 'https://api.geckoterminal.com/api/v2';

type GeckoPool = {
  attributes?: {
    address?: string;
    name?: string;
    token_price_usd?: string;
    market_cap_usd?: string;
    reserve_in_usd?: string;
    price_change_percentage?: { h1?: string; h6?: string; h24?: string };
    volume_usd?: { h24?: string };
    transactions?: { h24?: { buys?: number; sells?: number } };
  };
};

function geckoChartEmbed(poolAddress: string): string {
  const params = new URLSearchParams({
    embed: '1',
    info: '0',
    swaps: '0',
    light_chart: '0',
    chart_type: 'price',
    resolution: '15m',
    bg_color: '050505',
  });
  return `https://www.geckoterminal.com/base/pools/${poolAddress}?${params.toString()}`;
}

function geckoTokenChartEmbed(tokenAddress: string): string {
  const params = new URLSearchParams({
    embed: '1',
    info: '0',
    swaps: '0',
    light_chart: '0',
    chart_type: 'price',
    resolution: '15m',
    bg_color: '050505',
  });
  return `https://www.geckoterminal.com/base/tokens/${tokenAddress}?${params.toString()}`;
}

function parseNum(v: string | number | undefined | null): number | null {
  if (v == null) return null;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}

async function fetchGeckoTokenStats(tokenAddress: string): Promise<TokenMarketStats | null> {
  try {
    const res = await fetch(
      `${GECKO_API}/networks/base/tokens/${tokenAddress.toLowerCase()}/pools?page=1`,
      {
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(12_000),
      }
    );
    if (!res.ok) return null;

    const json = (await res.json()) as { data?: GeckoPool[] };
    const pools = json.data ?? [];
    if (pools.length === 0) {
      return {
        priceUsd: null,
        priceChange: { h1: null, h6: null, h24: null },
        volume24h: null,
        marketCap: null,
        txns24h: null,
        pairAddress: null,
        geckoUrl: `https://www.geckoterminal.com/base/tokens/${tokenAddress.toLowerCase()}`,
        chartEmbedUrl: geckoTokenChartEmbed(tokenAddress.toLowerCase()),
        dexUrl: null,
      };
    }

    const best = [...pools].sort(
      (a, b) =>
        (parseNum(b.attributes?.reserve_in_usd) ?? 0) - (parseNum(a.attributes?.reserve_in_usd) ?? 0)
    )[0];

    const attrs = best.attributes;
    const poolAddress = attrs?.address ?? null;
    const tx = attrs?.transactions?.h24;
    const txCount = tx ? (tx.buys ?? 0) + (tx.sells ?? 0) : null;

    const geckoUrl = poolAddress
      ? `https://www.geckoterminal.com/base/pools/${poolAddress}`
      : `https://www.geckoterminal.com/base/tokens/${tokenAddress.toLowerCase()}`;

    return {
      priceUsd: parseNum(attrs?.token_price_usd),
      priceChange: {
        h1: parseNum(attrs?.price_change_percentage?.h1),
        h6: parseNum(attrs?.price_change_percentage?.h6),
        h24: parseNum(attrs?.price_change_percentage?.h24),
      },
      volume24h: parseNum(attrs?.volume_usd?.h24),
      marketCap: parseNum(attrs?.market_cap_usd),
      txns24h: txCount,
      pairAddress: poolAddress,
      geckoUrl,
      chartEmbedUrl: poolAddress
        ? geckoChartEmbed(poolAddress)
        : geckoTokenChartEmbed(tokenAddress.toLowerCase()),
      dexUrl: geckoUrl,
    };
  } catch {
    return null;
  }
}

/** DexScreener fallback when Gecko has no pool yet */
async function fetchDexScreenerFallback(tokenAddress: string): Promise<TokenMarketStats | null> {
  try {
    const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`, {
      signal: AbortSignal.timeout(12_000),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      pairs?: Array<{
        pairAddress?: string;
        url?: string;
        priceUsd?: string;
        priceChange?: { h1?: number; h6?: number; h24?: number };
        volume?: { h24?: number };
        marketCap?: number;
        txns?: { h24?: { buys?: number; sells?: number } };
        liquidity?: { usd?: number };
      }>;
    };
    const pairs = json.pairs ?? [];
    if (pairs.length === 0) return null;

    const onBase = pairs.filter((p) => !p.url || p.url.includes('/base/'));
    const best =
      (onBase.length ? onBase : pairs).sort(
        (a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0)
      )[0] ?? pairs[0];

    const txns = best.txns?.h24;
    const poolAddress = best.pairAddress ?? null;

    return {
      priceUsd: best.priceUsd ? Number(best.priceUsd) : null,
      priceChange: {
        h1: best.priceChange?.h1 ?? null,
        h6: best.priceChange?.h6 ?? null,
        h24: best.priceChange?.h24 ?? null,
      },
      volume24h: best.volume?.h24 ?? null,
      marketCap: best.marketCap ?? null,
      txns24h: txns ? (txns.buys ?? 0) + (txns.sells ?? 0) : null,
      pairAddress: poolAddress,
      geckoUrl: poolAddress
        ? `https://www.geckoterminal.com/base/pools/${poolAddress}`
        : `https://www.geckoterminal.com/base/tokens/${tokenAddress.toLowerCase()}`,
      chartEmbedUrl: poolAddress
        ? geckoChartEmbed(poolAddress)
        : geckoTokenChartEmbed(tokenAddress.toLowerCase()),
      dexUrl: best.url ?? null,
    };
  } catch {
    return null;
  }
}

export async function fetchTokenMarketStats(tokenAddress: string): Promise<TokenMarketStats | null> {
  const gecko = await fetchGeckoTokenStats(tokenAddress);
  if (gecko && (gecko.pairAddress || gecko.priceUsd != null)) return gecko;
  const fallback = await fetchDexScreenerFallback(tokenAddress);
  if (fallback) return fallback;
  return gecko;
}

/** @deprecated use fetchTokenMarketStats */
export const fetchDexPairStats = fetchTokenMarketStats;

export function formatUsd(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(2)}K`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toFixed(6)}`;
}

export function formatPct(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  const sign = n > 0 ? '+' : '';
  return `${sign}${n.toFixed(2)}%`;
}

export function timeAgo(unixSec: number): string {
  const diff = Date.now() / 1000 - unixSec;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}
