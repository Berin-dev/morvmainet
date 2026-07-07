import { run } from './client';

export async function migrateSchema(): Promise<void> {
  await run(`
    CREATE TABLE IF NOT EXISTS accounts (
      id TEXT PRIMARY KEY,
      email TEXT,
      api_key TEXT UNIQUE NOT NULL,
      credit_balance_usd DOUBLE PRECISION DEFAULT 10,
      created_at DOUBLE PRECISION NOT NULL,
      privy_user_id TEXT UNIQUE,
      wallet_address TEXT,
      auth_provider TEXT DEFAULT 'api_key'
    );

    CREATE TABLE IF NOT EXISTS agents (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      name TEXT,
      policy_json TEXT NOT NULL,
      is_paused INTEGER DEFAULT 0,
      created_at DOUBLE PRECISION NOT NULL
    );

    CREATE TABLE IF NOT EXISTS usage_records (
      id SERIAL PRIMARY KEY,
      account_id TEXT NOT NULL,
      agent_id TEXT NOT NULL,
      tool_id TEXT,
      amount_usd DOUBLE PRECISION NOT NULL,
      category TEXT DEFAULT 'general',
      timestamp DOUBLE PRECISION NOT NULL
    );

    CREATE TABLE IF NOT EXISTS billing_statements (
      id TEXT PRIMARY KEY,
      account_id TEXT NOT NULL,
      period_start DOUBLE PRECISION NOT NULL,
      period_end DOUBLE PRECISION NOT NULL,
      total_cost_usd DOUBLE PRECISION NOT NULL,
      platform_fee_usd DOUBLE PRECISION NOT NULL,
      created_at DOUBLE PRECISION NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gateway_payments (
      request_id TEXT PRIMARY KEY,
      tool_id TEXT NOT NULL,
      agent_id TEXT NOT NULL,
      tx_hash TEXT,
      amount_usd DOUBLE PRECISION NOT NULL,
      platform_fee_usd DOUBLE PRECISION NOT NULL,
      timestamp DOUBLE PRECISION NOT NULL
    );

    CREATE TABLE IF NOT EXISTS credit_transactions (
      id SERIAL PRIMARY KEY,
      account_id TEXT NOT NULL,
      agent_id TEXT,
      amount_usd DOUBLE PRECISION NOT NULL,
      type TEXT NOT NULL,
      memo TEXT,
      category TEXT,
      timestamp DOUBLE PRECISION NOT NULL
    );

    CREATE TABLE IF NOT EXISTS marketplace_tools (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT NOT NULL,
      version TEXT NOT NULL,
      author TEXT NOT NULL,
      category TEXT NOT NULL,
      pricing_type TEXT NOT NULL,
      price_per_request_usd DOUBLE PRECISION,
      endpoint TEXT NOT NULL,
      schema_input TEXT NOT NULL,
      schema_output TEXT NOT NULL,
      tags TEXT NOT NULL,
      verified INTEGER DEFAULT 0,
      rating DOUBLE PRECISION DEFAULT 0,
      installs INTEGER DEFAULT 0
    );

    CREATE INDEX IF NOT EXISTS idx_accounts_api_key ON accounts(api_key);
    CREATE INDEX IF NOT EXISTS idx_accounts_privy ON accounts(privy_user_id);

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
    CREATE INDEX IF NOT EXISTS idx_usage_account_ts ON usage_records(account_id, timestamp);

    CREATE TABLE IF NOT EXISTS x_users (
      twitter_id TEXT PRIMARY KEY,
      twitter_username TEXT,
      account_id TEXT NOT NULL,
      linked_at DOUBLE PRECISION NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_x_users_account ON x_users(account_id);

    CREATE TABLE IF NOT EXISTS x_bot_jobs (
      tweet_id TEXT PRIMARY KEY,
      account_id TEXT,
      author_id TEXT,
      status TEXT NOT NULL,
      intent_json TEXT,
      reply_tweet_id TEXT,
      outcome_json TEXT,
      error_text TEXT,
      created_at DOUBLE PRECISION NOT NULL,
      updated_at DOUBLE PRECISION NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_x_bot_jobs_status ON x_bot_jobs(status, created_at);

    CREATE TABLE IF NOT EXISTS b20_launches (
      token_address TEXT PRIMARY KEY,
      network TEXT NOT NULL DEFAULT 'mainnet',
      factory_address TEXT NOT NULL,
      launcher_address TEXT NOT NULL,
      token_admin TEXT,
      fee_recipient TEXT,
      token_name TEXT,
      token_symbol TEXT,
      token_image TEXT,
      token_metadata TEXT,
      token_context TEXT,
      tx_hash TEXT,
      block_number BIGINT,
      created_at DOUBLE PRECISION NOT NULL,
      account_id TEXT,
      launcher_twitter_username TEXT,
      launcher_twitter_avatar TEXT,
      fee_twitter_username TEXT,
      fee_twitter_avatar TEXT,
      pool_hook TEXT,
      paired_token TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_b20_launches_created ON b20_launches(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_b20_launches_launcher ON b20_launches ((lower(launcher_address)));
    CREATE INDEX IF NOT EXISTS idx_b20_launches_network ON b20_launches(network, created_at DESC);
  `);
}
