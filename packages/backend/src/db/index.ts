import { migrateSchema } from './schema';
import { seedMarketplaceTools } from './seed';
import { setDbReady } from './state';

export { query, one, run, getPool, closePool, pingDb } from './client';

export interface DbMcpTool {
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
}

let initialized = false;

export async function initDb(): Promise<void> {
  if (initialized) return;
  await migrateSchema();
  await seedMarketplaceTools();
  initialized = true;
  setDbReady(true);
  console.log('[Morv DB] PostgreSQL ready');
}

export function rowToManifest(row: DbMcpTool) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    version: row.version,
    author: row.author,
    category: row.category,
    pricing: {
      type: row.pricing_type as 'free' | 'per_request' | 'subscription',
      pricePerRequestUsd: row.price_per_request_usd ?? undefined,
    },
    endpoint: row.endpoint,
    schema: {
      input: JSON.parse(row.schema_input) as Record<string, unknown>,
      output: JSON.parse(row.schema_output) as Record<string, unknown>,
    },
    tags: row.tags.split(','),
    verified: Boolean(row.verified),
    rating: row.rating,
    installs: row.installs,
  };
}
