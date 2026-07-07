import { one, query, run } from '../db';

export type B20LaunchRow = {
  token_address: string;
  network: string;
  factory_address: string;
  launcher_address: string;
  token_admin: string | null;
  fee_recipient: string | null;
  token_name: string | null;
  token_symbol: string | null;
  token_image: string | null;
  token_metadata: string | null;
  token_context: string | null;
  tx_hash: string | null;
  block_number: number | null;
  created_at: number;
  account_id: string | null;
  launcher_twitter_username: string | null;
  launcher_twitter_avatar: string | null;
  fee_twitter_username: string | null;
  fee_twitter_avatar: string | null;
  pool_hook: string | null;
  paired_token: string | null;
};

export type UpsertB20LaunchInput = {
  tokenAddress: string;
  network: string;
  factoryAddress: string;
  launcherAddress: string;
  tokenAdmin?: string | null;
  feeRecipient?: string | null;
  tokenName?: string | null;
  tokenSymbol?: string | null;
  tokenImage?: string | null;
  tokenMetadata?: string | null;
  tokenContext?: string | null;
  txHash?: string | null;
  blockNumber?: number | null;
  createdAt?: number;
  accountId?: string | null;
  launcherTwitterUsername?: string | null;
  launcherTwitterAvatar?: string | null;
  feeTwitterUsername?: string | null;
  feeTwitterAvatar?: string | null;
  poolHook?: string | null;
  pairedToken?: string | null;
};

export async function upsertB20Launch(input: UpsertB20LaunchInput): Promise<void> {
  const now = input.createdAt ?? Date.now() / 1000;
  await run(
    `INSERT INTO b20_launches (
      token_address, network, factory_address, launcher_address, token_admin, fee_recipient,
      token_name, token_symbol, token_image, token_metadata, token_context,
      tx_hash, block_number, created_at, account_id,
      launcher_twitter_username, launcher_twitter_avatar,
      fee_twitter_username, fee_twitter_avatar,
      pool_hook, paired_token
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
    ON CONFLICT (token_address) DO UPDATE SET
      token_admin = COALESCE(EXCLUDED.token_admin, b20_launches.token_admin),
      fee_recipient = COALESCE(EXCLUDED.fee_recipient, b20_launches.fee_recipient),
      token_name = COALESCE(EXCLUDED.token_name, b20_launches.token_name),
      token_symbol = COALESCE(EXCLUDED.token_symbol, b20_launches.token_symbol),
      token_image = COALESCE(EXCLUDED.token_image, b20_launches.token_image),
      token_metadata = COALESCE(EXCLUDED.token_metadata, b20_launches.token_metadata),
      token_context = COALESCE(EXCLUDED.token_context, b20_launches.token_context),
      tx_hash = COALESCE(EXCLUDED.tx_hash, b20_launches.tx_hash),
      block_number = COALESCE(EXCLUDED.block_number, b20_launches.block_number),
      account_id = COALESCE(EXCLUDED.account_id, b20_launches.account_id),
      launcher_twitter_username = COALESCE(EXCLUDED.launcher_twitter_username, b20_launches.launcher_twitter_username),
      launcher_twitter_avatar = COALESCE(EXCLUDED.launcher_twitter_avatar, b20_launches.launcher_twitter_avatar),
      fee_twitter_username = COALESCE(EXCLUDED.fee_twitter_username, b20_launches.fee_twitter_username),
      fee_twitter_avatar = COALESCE(EXCLUDED.fee_twitter_avatar, b20_launches.fee_twitter_avatar),
      pool_hook = COALESCE(EXCLUDED.pool_hook, b20_launches.pool_hook),
      paired_token = COALESCE(EXCLUDED.paired_token, b20_launches.paired_token)`,
    [
      input.tokenAddress.toLowerCase(),
      input.network,
      input.factoryAddress.toLowerCase(),
      input.launcherAddress.toLowerCase(),
      input.tokenAdmin?.toLowerCase() ?? null,
      input.feeRecipient?.toLowerCase() ?? null,
      input.tokenName ?? null,
      input.tokenSymbol ?? null,
      input.tokenImage ?? null,
      input.tokenMetadata ?? null,
      input.tokenContext ?? null,
      input.txHash ?? null,
      input.blockNumber ?? null,
      now,
      input.accountId ?? null,
      input.launcherTwitterUsername ?? null,
      input.launcherTwitterAvatar ?? null,
      input.feeTwitterUsername ?? null,
      input.feeTwitterAvatar ?? null,
      input.poolHook?.toLowerCase() ?? null,
      input.pairedToken?.toLowerCase() ?? null,
    ]
  );
}

export async function getB20Launch(tokenAddress: string): Promise<B20LaunchRow | null> {
  return one<B20LaunchRow>('SELECT * FROM b20_launches WHERE token_address = $1', [
    tokenAddress.toLowerCase(),
  ]);
}

export async function listB20Launches(params: {
  network?: string;
  q?: string;
  limit?: number;
  offset?: number;
}): Promise<B20LaunchRow[]> {
  const limit = Math.min(Math.max(params.limit ?? 50, 1), 100);
  const offset = Math.max(params.offset ?? 0, 0);
  const network = params.network ?? 'mainnet';
  const q = params.q?.trim().toLowerCase();

  if (q) {
    return query<B20LaunchRow>(
      `SELECT * FROM b20_launches
       WHERE network = $1 AND (
         lower(token_address) LIKE $2 OR lower(token_name) LIKE $2 OR lower(token_symbol) LIKE $2
       )
       ORDER BY created_at DESC LIMIT $3 OFFSET $4`,
      [network, `%${q}%`, limit, offset]
    );
  }

  return query<B20LaunchRow>(
    `SELECT * FROM b20_launches WHERE network = $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
    [network, limit, offset]
  );
}
