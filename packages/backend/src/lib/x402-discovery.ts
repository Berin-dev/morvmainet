const CDP_DISCOVERY_URL =
  process.env.X402_DISCOVERY_URL ??
  'https://api.cdp.coinbase.com/platform/v2/x402/discovery/search';

export type DiscoveredService = {
  rank: number;
  resource: string;
  type: string;
  priceUsd: string | null;
  metadata?: unknown;
  source: string;
};

function parsePriceFromAccepts(accepts: unknown): string | null {
  if (!Array.isArray(accepts) || !accepts.length) return null;
  const first = accepts[0] as { maxAmountRequired?: string; amount?: string } | undefined;
  const amountRaw = first?.maxAmountRequired ?? first?.amount;
  if (!amountRaw || Number.isNaN(Number(amountRaw))) return null;
  const micro = Number(amountRaw);
  return (micro / 1_000_000).toFixed(4);
}

function normalizeItems(
  raw: Array<Record<string, unknown>>,
  source: string,
  startRank = 1
): DiscoveredService[] {
  return raw.map((item, index) => {
    const resource = String(item.resource ?? item.url ?? item.endpoint ?? 'unknown');
    const accepts = item.accepts;
    const priceUsd =
      typeof item.priceUsd === 'string'
        ? item.priceUsd
        : parsePriceFromAccepts(accepts) ??
          (typeof item.price === 'number' ? item.price.toFixed(4) : null);

    return {
      rank: startRank + index,
      resource,
      type: String(item.type ?? 'http'),
      priceUsd,
      metadata: item.metadata ?? item.description ?? null,
      source,
    };
  });
}

async function searchCdpBazaar(query: string, limit: number, type: string): Promise<DiscoveredService[]> {
  const params = new URLSearchParams({ query, limit: String(limit), type });
  const res = await fetch(`${CDP_DISCOVERY_URL}?${params.toString()}`, {
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`CDP discovery ${res.status}`);

  const data = (await res.json()) as {
    resources?: Array<Record<string, unknown>>;
    items?: Array<Record<string, unknown>>;
  };
  const raw = data.resources ?? data.items ?? [];
  return normalizeItems(raw.slice(0, limit), 'cdp-x402-bazaar');
}

async function searchBankrRegistry(query: string, limit: number): Promise<DiscoveredService[]> {
  const apiKey = process.env.BANKR_API_KEY?.trim();
  const params = new URLSearchParams({ query, limit: String(limit) });
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const base = process.env.BANKR_API_URL?.trim() || 'https://api.bankr.bot';
  const candidates = [
    process.env.BANKR_X402_DISCOVERY_URL?.trim(),
    `${base}/v1/x402/search`,
    `${base}/v1/x402/marketplace/search`,
    `${base}/v1/marketplace/x402/search`,
  ].filter((u): u is string => Boolean(u));

  let lastErr = 'Bankr discovery unavailable';
  for (const url of candidates) {
    try {
      const res = await fetch(`${url}?${params.toString()}`, {
        headers,
        signal: AbortSignal.timeout(12_000),
      });
      if (!res.ok) {
        lastErr = `Bankr discovery ${res.status} @ ${url}`;
        continue;
      }

      const data = (await res.json()) as {
        services?: Array<Record<string, unknown>>;
        resources?: Array<Record<string, unknown>>;
        items?: Array<Record<string, unknown>>;
        results?: Array<Record<string, unknown>>;
      };

      const raw = data.services ?? data.resources ?? data.items ?? data.results ?? [];
      if (!raw.length) continue;
      return normalizeItems(raw.slice(0, limit), 'bankr-x402-search');
    } catch (err) {
      lastErr = err instanceof Error ? err.message : String(err);
    }
  }

  throw new Error(lastErr);
}

export async function searchX402Services(params: {
  query: string;
  limit?: number;
  type?: string;
}): Promise<{
  query: string;
  count: number;
  services: DiscoveredService[];
  sources: string[];
  primarySource: string;
}> {
  const query = params.query.trim() || 'base agent';
  const limit = Math.min(Math.max(params.limit ?? 12, 1), 20);
  const type = params.type ?? 'http';

  const merged = new Map<string, DiscoveredService>();
  const sources: string[] = [];

  const [bankrSettled, cdpSettled] = await Promise.allSettled([
    searchBankrRegistry(query, limit),
    searchCdpBazaar(query, limit, type),
  ]);

  if (bankrSettled.status === 'fulfilled' && bankrSettled.value.length) {
    sources.push('bankr-x402-search');
    for (const s of bankrSettled.value) merged.set(s.resource, s);
  } else if (bankrSettled.status === 'rejected') {
    console.warn('[x402-discovery] Bankr search skipped:', bankrSettled.reason);
  }

  if (cdpSettled.status === 'fulfilled' && cdpSettled.value.length) {
    sources.push('cdp-x402-bazaar');
    for (const s of cdpSettled.value) {
      if (!merged.has(s.resource)) merged.set(s.resource, { ...s, source: 'cdp-x402-bazaar' });
    }
  } else if (cdpSettled.status === 'rejected') {
    console.warn('[x402-discovery] CDP search skipped:', cdpSettled.reason);
  }

  if (!merged.size && bankrSettled.status === 'rejected' && cdpSettled.status === 'rejected') {
    throw cdpSettled.reason;
  }

  const services = [...merged.values()]
    .slice(0, limit)
    .map((s, i) => ({ ...s, rank: i + 1 }));

  const primarySource = sources.includes('bankr-x402-search')
    ? 'bankr-x402-search+cdp-x402-bazaar'
    : 'cdp-x402-bazaar';

  return {
    query,
    count: services.length,
    services,
    sources,
    primarySource,
  };
}
