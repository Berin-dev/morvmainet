export type DiscoveryService = {
  rank: number;
  resource: string;
  type: string;
  priceUsd: string | null;
};

export type StructuredAgentResult =
  | {
      kind: 'discovery';
      query: string;
      count: number;
      services: DiscoveryService[];
      source: string;
    }
  | {
      kind: 'market';
      ethPrice: number;
      ethSource: string;
      currency: string;
      query: string;
      services: DiscoveryService[];
      source: string;
    }
  | {
      kind: 'agent';
      prompt: string;
      serviceUrl: string;
      listedPriceUsd: string | null;
      chargedUsd: number;
      httpStatus: number;
      responsePreview: string;
      paidOnchain: boolean;
      mode?: 'mcp' | 'http';
      mcpTool?: string;
      mcpEndpoint?: string;
      toolsListed?: string[];
    };

export function buildStructuredResult(
  kind: 'discovery' | 'market' | 'agent',
  toolOutput: Record<string, unknown>
): StructuredAgentResult {
  const discovery = toolOutput['base-x402-discovery'] as
    | { query?: string; count?: number; services?: DiscoveryService[]; source?: string }
    | undefined;
  const eth = toolOutput['base-eth-price'] as
    | { price?: number; source?: string; currency?: string }
    | undefined;

  const services = discovery?.services ?? [];

  if (kind === 'agent') {
    const invoke = toolOutput['x402-invoke'] as
      | {
          prompt?: string;
          serviceUrl?: string;
          listedPriceUsd?: string | null;
          chargedUsd?: number;
          httpStatus?: number;
          responsePreview?: string;
          paidOnchain?: boolean;
          mode?: 'mcp' | 'http';
          mcpTool?: string;
          mcpEndpoint?: string;
          toolsListed?: string[];
        }
      | undefined;
    return {
      kind: 'agent',
      prompt: invoke?.prompt ?? '',
      serviceUrl: invoke?.serviceUrl ?? '',
      listedPriceUsd: invoke?.listedPriceUsd ?? null,
      chargedUsd: invoke?.chargedUsd ?? 0,
      httpStatus: invoke?.httpStatus ?? 0,
      responsePreview: invoke?.responsePreview ?? '',
      paidOnchain: invoke?.paidOnchain ?? false,
      mode: invoke?.mode,
      mcpTool: invoke?.mcpTool,
      mcpEndpoint: invoke?.mcpEndpoint,
      toolsListed: invoke?.toolsListed,
    };
  }

  if (kind === 'market' && eth) {
    return {
      kind: 'market',
      ethPrice: eth.price ?? 0,
      ethSource: eth.source ?? 'oracle',
      currency: eth.currency ?? 'USD',
      query: discovery?.query ?? 'yield base defi',
      services,
      source: discovery?.source ?? 'cdp-x402-bazaar',
    };
  }

  return {
    kind: 'discovery',
    query: discovery?.query ?? 'base',
    count: discovery?.count ?? services.length,
    services,
    source: discovery?.source ?? 'cdp-x402-bazaar',
  };
}

export function buildMarketBrief(structured: Extract<StructuredAgentResult, { kind: 'market' }>): string {
  const eth = `$${structured.ethPrice.toLocaleString(undefined, { minimumFractionDigits: 2 })}`;
  const n = structured.services.length;
  if (n === 0) {
    return `ETH ${eth} (${structured.ethSource}). No x402 APIs in this scan — try x402 Browse with a different query.`;
  }

  const priced = structured.services
    .map((s) => ({
      host: hostFromResource(s.resource),
      resource: s.resource,
      price: parseFloat(s.priceUsd ?? '999') || 999,
    }))
    .sort((a, b) => a.price - b.price);

  const cheapest = priced[0]!;
  const priceStr = cheapest.price < 999 ? `$${cheapest.price.toFixed(4)}` : 'free';

  return [
    `ETH ${eth} (${structured.ethSource}).`,
    `${n} x402 APIs on Base — cheapest ${cheapest.host} at ${priceStr}.`,
    `Pick a row and click Run agent to pay & call (~$0.01). No trade executed.`,
  ].join(' ');
}

function hostFromResource(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url.slice(0, 32);
  }
}

export function buildSummaryText(structured: StructuredAgentResult): string {
  if (structured.kind === 'market') {
    return buildMarketBrief(structured);
  }
  if (structured.kind === 'agent') {
    const via = structured.mode === 'mcp' && structured.mcpTool
      ? `MCP tool ${structured.mcpTool}`
      : 'HTTP';
    return `Agent executed via ${via} · charged $${structured.chargedUsd.toFixed(4)}`;
  }
  return `Found ${structured.count} x402-paid APIs for "${structured.query}" via ${structured.source}. Pick one and click Run agent — no need to open external sites.`;
}

function previewResponse(body: unknown, max = 1200): string {
  if (typeof body === 'string') return body.slice(0, max);
  const raw = JSON.stringify(body, null, 2);
  return raw.length <= max ? raw : `${raw.slice(0, max)}…`;
}

export { previewResponse };
