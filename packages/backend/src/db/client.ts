import { Pool, type QueryResultRow } from 'pg';

let pool: Pool | null = null;

export function getDatabaseUrl(): string {
  const url =
    process.env.DATABASE_URL ??
    process.env.DATABASE_PRIVATE_URL ??
    process.env.POSTGRES_URL;
  if (!url) {
    throw new Error('DATABASE_URL is required — link Railway PostgreSQL to this service');
  }
  return url;
}

function poolSsl(connectionString: string): false | { rejectUnauthorized: boolean } {
  if (process.env.PGSSLMODE === 'disable') return false;
  if (connectionString.includes('sslmode=disable')) return false;
  // Railway private network — no TLS
  if (connectionString.includes('.railway.internal')) return false;
  return { rejectUnauthorized: false };
}

export function getPool(): Pool {
  if (!pool) {
    const connectionString = getDatabaseUrl();
    pool = new Pool({
      connectionString,
      ssl: poolSsl(connectionString),
      max: 10,
      connectionTimeoutMillis: 10_000,
    });
  }
  return pool;
}

export async function pingDb(): Promise<boolean> {
  try {
    await getPool().query('SELECT 1');
    return true;
  } catch {
    return false;
  }
}

export async function query<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params: unknown[] = []
): Promise<T[]> {
  const result = await getPool().query<T>(sql, params);
  return result.rows;
}

export async function one<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params: unknown[] = []
): Promise<T | null> {
  const rows = await query<T>(sql, params);
  return rows[0] ?? null;
}

export async function run(sql: string, params: unknown[] = []): Promise<void> {
  await getPool().query(sql, params);
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
