import { one, rowToManifest, type DbMcpTool } from '../db';
import { resolveSelfUrl } from './env';
import { executeMcpPassthrough } from './mcp-passthrough';

const FETCH_TIMEOUT_MS = 12_000;

export function getSelfBaseUrl(): string {
  return resolveSelfUrl();
}

export function resolveToolEndpoint(endpoint: string): string {
  return endpoint.replace('http://localhost:3001', getSelfBaseUrl());
}

export async function getToolById(toolId: string) {
  const row = await one<DbMcpTool>('SELECT * FROM marketplace_tools WHERE id = $1', [toolId]);
  return row ? rowToManifest(row) : null;
}

async function executeMcpSchemeEndpoint(
  endpoint: string,
  toolId: string,
  input: Record<string, unknown>
): Promise<unknown> {
  const raw = endpoint.replace(/^mcp:\/\//, '');
  const mcpUrl = raw.startsWith('http') ? raw : `https://${raw}`;

  if (toolId === 'coinbase-agents-mcp' || mcpUrl.includes('agents.coinbase.com')) {
    return executeMcpPassthrough({
      endpoint: mcpUrl,
      toolName: typeof input.toolName === 'string' ? input.toolName : undefined,
      args: (input.args as Record<string, unknown>) ?? input,
      prompt: typeof input.prompt === 'string' ? input.prompt : undefined,
      priceUsd: typeof input.priceUsd === 'number' ? input.priceUsd : 0.02,
    });
  }

  return executeMcpPassthrough({
    endpoint: mcpUrl,
    toolName: typeof input.toolName === 'string' ? input.toolName : undefined,
    args: (input.args as Record<string, unknown>) ?? input,
    prompt: typeof input.prompt === 'string' ? input.prompt : undefined,
    priceUsd: typeof input.priceUsd === 'number' ? input.priceUsd : undefined,
  });
}

function enrichToolInput(toolId: string, input: Record<string, unknown>): Record<string, unknown> {
  const actionByTool: Record<string, string> = {
    'coinbase-products-get': 'products_get',
    'coinbase-products-list': 'products_list',
    'coinbase-products-candles': 'products_candles',
    'coinbase-products-ticker': 'products_ticker',
    'coinbase-balance': 'balance',
    'coinbase-orders-preview': 'orders_preview',
  };

  const action = actionByTool[toolId];
  if (action && !input.action) {
    return { action, product_id: input.product_id ?? input.productId ?? 'BTC-USD', ...input };
  }
  return input;
}

export async function executeMarketplaceTool(
  toolId: string,
  input: Record<string, unknown> = {}
): Promise<unknown> {
  const tool = await getToolById(toolId);
  if (!tool) throw new Error(`Tool '${toolId}' not found`);

  const enriched = enrichToolInput(toolId, input);
  const endpoint = resolveToolEndpoint(tool.endpoint);

  if (endpoint.startsWith('mcp://')) {
    const result = await executeMcpSchemeEndpoint(endpoint, toolId, enriched);
    return 'output' in (result as object) ? result : result;
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ input: enriched, toolId, timestamp: Date.now() }),
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
  });

  if (!res.ok) {
    throw new Error(await res.text());
  }

  const data = (await res.json()) as { output?: unknown };
  return data.output ?? data;
}
