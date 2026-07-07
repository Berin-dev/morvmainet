import { randomBytes } from 'crypto';
import { one, run } from '../db';

export type BaseMcpConnectionRow = {
  account_id: string;
  access_token: string;
  refresh_token: string | null;
  expires_at: number | null;
  scopes: string | null;
  wallet_address: string | null;
  client_id: string;
  connected_at: number;
  updated_at: number;
};

export type OAuthPendingState = {
  state: string;
  account_id: string;
  code_verifier: string;
  client_id: string;
  created_at: number;
};

export async function ensureBaseMcpTables(): Promise<void> {
  await run(`
    CREATE TABLE IF NOT EXISTS base_mcp_connections (
      account_id TEXT PRIMARY KEY,
      access_token TEXT NOT NULL,
      refresh_token TEXT,
      expires_at DOUBLE PRECISION,
      scopes TEXT,
      wallet_address TEXT,
      client_id TEXT NOT NULL,
      connected_at DOUBLE PRECISION NOT NULL,
      updated_at DOUBLE PRECISION NOT NULL
    );

    CREATE TABLE IF NOT EXISTS base_mcp_oauth_pending (
      state TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      code_verifier TEXT NOT NULL,
      client_id TEXT NOT NULL,
      created_at DOUBLE PRECISION NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_base_mcp_oauth_pending_account ON base_mcp_oauth_pending(account_id);
  `);
}

export async function getBaseMcpConnection(accountId: string): Promise<BaseMcpConnectionRow | null> {
  return one<BaseMcpConnectionRow>('SELECT * FROM base_mcp_connections WHERE account_id = $1', [accountId]);
}

export async function upsertBaseMcpConnection(row: Omit<BaseMcpConnectionRow, 'connected_at' | 'updated_at'> & {
  connected_at?: number;
}): Promise<void> {
  const now = Date.now() / 1000;
  const existing = await getBaseMcpConnection(row.account_id);
  await run(
    `INSERT INTO base_mcp_connections (
      account_id, access_token, refresh_token, expires_at, scopes, wallet_address, client_id, connected_at, updated_at
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
    ON CONFLICT (account_id) DO UPDATE SET
      access_token = EXCLUDED.access_token,
      refresh_token = EXCLUDED.refresh_token,
      expires_at = EXCLUDED.expires_at,
      scopes = EXCLUDED.scopes,
      wallet_address = COALESCE(EXCLUDED.wallet_address, base_mcp_connections.wallet_address),
      client_id = EXCLUDED.client_id,
      updated_at = EXCLUDED.updated_at`,
    [
      row.account_id,
      row.access_token,
      row.refresh_token,
      row.expires_at,
      row.scopes,
      row.wallet_address,
      row.client_id,
      existing?.connected_at ?? row.connected_at ?? now,
      now,
    ]
  );
}

export async function deleteBaseMcpConnection(accountId: string): Promise<void> {
  await run('DELETE FROM base_mcp_connections WHERE account_id = $1', [accountId]);
}

export async function updateBaseMcpWalletAddress(accountId: string, walletAddress: string): Promise<void> {
  const now = Date.now() / 1000;
  await run('UPDATE base_mcp_connections SET wallet_address = $2, updated_at = $3 WHERE account_id = $1', [
    accountId,
    walletAddress.toLowerCase(),
    now,
  ]);
}

export async function saveOAuthPending(pending: OAuthPendingState): Promise<void> {
  await run(
    `INSERT INTO base_mcp_oauth_pending (state, account_id, code_verifier, client_id, created_at)
     VALUES ($1,$2,$3,$4,$5)`,
    [pending.state, pending.account_id, pending.code_verifier, pending.client_id, pending.created_at]
  );
}

export async function consumeOAuthPending(state: string): Promise<OAuthPendingState | null> {
  const row = await one<OAuthPendingState>(
    'SELECT state, account_id, code_verifier, client_id, created_at FROM base_mcp_oauth_pending WHERE state = $1',
    [state]
  );
  if (!row) return null;
  await run('DELETE FROM base_mcp_oauth_pending WHERE state = $1', [state]);
  return row;
}

export async function purgeStaleOAuthPending(maxAgeSec = 600): Promise<void> {
  const cutoff = Date.now() / 1000 - maxAgeSec;
  await run('DELETE FROM base_mcp_oauth_pending WHERE created_at < $1', [cutoff]);
}

export function newOAuthState(): string {
  return randomBytes(24).toString('base64url');
}
