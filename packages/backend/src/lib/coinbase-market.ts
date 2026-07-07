/**
 * Coinbase market data — public Exchange API (no key) for reads; CLI for balance when CDP key set.
 */

import { isCoinbaseConfigured } from './coinbase-config';
import { coinbaseTradeAction } from './coinbase-cli-runner';

const EXCHANGE_BASE = 'https://api.exchange.coinbase.com';

async function exchangeGet<T>(path: string): Promise<T> {
  const res = await fetch(`${EXCHANGE_BASE}${path}`, {
    headers: { Accept: 'application/json', 'User-Agent': 'Morv-Agent/1.0' },
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`Coinbase Exchange ${res.status}: ${await res.text()}`);
  return res.json() as Promise<T>;
}

export async function coinbaseProductsList(params?: {
  quote?: string;
  limit?: number;
}): Promise<unknown> {
  const quote = params?.quote?.toUpperCase() ?? 'USD';
  const limit = Math.min(params?.limit ?? 50, 200);

  const all = await exchangeGet<Array<{ id: string; base_currency: string; quote_currency: string }>>(
    '/products'
  );
  const filtered = all
    .filter((p) => p.quote_currency === quote)
    .slice(0, limit)
    .map((p) => ({ product_id: p.id, base: p.base_currency, quote: p.quote_currency }));
  return {
    products: filtered,
    count: filtered.length,
    source: 'coinbase-exchange-public',
    authenticated: isCoinbaseConfigured(),
  };
}

export async function coinbaseProductGet(productId: string): Promise<unknown> {
  const id = productId.toUpperCase().replace(/\s/g, '');

  const [product, ticker, stats] = await Promise.all([
    exchangeGet<unknown>(`/products/${encodeURIComponent(id)}`),
    exchangeGet<{ price: string; volume: string; time: string }>(
      `/products/${encodeURIComponent(id)}/ticker`
    ).catch(() => null),
    exchangeGet<{ open: string; high: string; low: string; volume: string }>(
      `/products/${encodeURIComponent(id)}/stats`
    ).catch(() => null),
  ]);

  return {
    product_id: id,
    product,
    ticker,
    stats,
    source: 'coinbase-exchange-public',
    authenticated: false,
  };
}

export async function coinbaseProductTicker(productId: string): Promise<unknown> {
  const id = productId.toUpperCase();
  const ticker = await exchangeGet<{ trade_id: number; price: string; size: string; time: string }>(
    `/products/${encodeURIComponent(id)}/ticker`
  );
  return {
    product_id: id,
    price: parseFloat(ticker.price),
    size: parseFloat(ticker.size),
    time: ticker.time,
    source: 'coinbase-exchange-public',
  };
}

export async function coinbaseProductCandles(
  productId: string,
  granularity = 3600,
  limit = 24
): Promise<unknown> {
  const id = productId.toUpperCase();
  const candles = await exchangeGet<number[][]>(
    `/products/${encodeURIComponent(id)}/candles?granularity=${granularity}`
  );
  const sliced = candles.slice(0, Math.min(limit, 300)).map(([time, low, high, open, close, volume]) => ({
    time,
    low,
    high,
    open,
    close,
    volume,
  }));
  return {
    product_id: id,
    granularity,
    candles: sliced,
    count: sliced.length,
    source: 'coinbase-exchange-public',
  };
}

export async function coinbaseProductBook(productId: string, level = 1): Promise<unknown> {
  const id = productId.toUpperCase();
  const book = await exchangeGet<{ bids: [string, string][]; asks: [string, string][] }>(
    `/products/${encodeURIComponent(id)}/book?level=${level}`
  );
  return {
    product_id: id,
    bids: book.bids?.slice(0, 10),
    asks: book.asks?.slice(0, 10),
    source: 'coinbase-exchange-public',
  };
}

export async function coinbaseBalance(): Promise<unknown> {
  if (!isCoinbaseConfigured()) {
    throw new Error('CDP API key required for balance (set CDP_API_KEY_NAME + CDP_API_KEY_PRIVATE_KEY)');
  }
  const result = await coinbaseTradeAction('balance', {});
  if (!result.ok) {
    throw new Error(result.stderr || 'Coinbase balance failed');
  }
  return { accounts: result.data, source: 'coinbase-cli', authenticated: true };
}
