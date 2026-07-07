import { isAcpConfigured } from './acp-config';

const IS_PRODUCTION = process.env.NODE_ENV === 'production';

export function resolveSelfUrl(): string {
  if (process.env.MORV_SELF_URL) {
    return process.env.MORV_SELF_URL.replace(/\/$/, '');
  }
  const railway = process.env.RAILWAY_PUBLIC_DOMAIN;
  if (railway) {
    return `https://${railway.replace(/^https?:\/\//, '')}`;
  }
  return `http://localhost:${process.env.PORT ?? 3001}`;
}

export function getCorsOrigins(): string[] | true {
  const raw = process.env.MORV_CORS_ORIGINS;
  if (raw) {
    const origins = raw
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean);
    if (origins.length > 0) return origins;
  }
  if (IS_PRODUCTION) {
    return ['https://morv.run', 'https://www.morv.run'];
  }
  return true;
}

export function validateProductionEnv(): string[] {
  if (!IS_PRODUCTION) return [];

  const missing: string[] = [];
  if (!process.env.MORV_TREASURY) missing.push('MORV_TREASURY');
  if (!process.env.PRIVY_APP_ID && !process.env.NEXT_PUBLIC_PRIVY_APP_ID) {
    missing.push('PRIVY_APP_ID');
  }
  if (!process.env.PRIVY_APP_SECRET) missing.push('PRIVY_APP_SECRET');
  if (!process.env.DATABASE_URL && !process.env.DATABASE_PRIVATE_URL && !process.env.POSTGRES_URL) {
    missing.push('DATABASE_URL');
  }
  return missing;
}

export function logEnvStatus(): void {
  console.log('[Morv Backend] env:', {
    NODE_ENV: process.env.NODE_ENV,
    PORT: process.env.PORT,
    DATABASE_URL: Boolean(process.env.DATABASE_URL),
    DATABASE_PRIVATE_URL: Boolean(process.env.DATABASE_PRIVATE_URL),
    MORV_TREASURY: Boolean(process.env.MORV_TREASURY),
    PRIVY_APP_ID: Boolean(process.env.PRIVY_APP_ID ?? process.env.NEXT_PUBLIC_PRIVY_APP_ID),
    PRIVY_APP_SECRET: Boolean(process.env.PRIVY_APP_SECRET),
    BASE_RPC_URL: process.env.BASE_RPC_URL ?? '(default mainnet.base.org)',
    LLM: {
      provider: process.env.MORV_LLM_PROVIDER ?? 'auto',
      groq: Boolean(process.env.GROQ_API_KEY),
      xai: Boolean(process.env.XAI_API_KEY || process.env.GROK_API_KEY),
      bai: Boolean(process.env.BAI_API_KEY),
    },
    X402_WALLET: Boolean(
      process.env.MORV_X402_PRIVATE_KEY || process.env.MORV_WALLET_PRIVATE_KEY || process.env.MORV_B20_PRIVATE_KEY
    ),
    B20: {
      wallet: Boolean(process.env.MORV_B20_PRIVATE_KEY),
      defaultNetwork: process.env.MORV_B20_DEFAULT_NETWORK ?? '(auto)',
      launchpadMainnet: Boolean(process.env.MORV_B20_LAUNCHPAD_FACTORY),
    },
    BANKR: Boolean(process.env.BANKR_API_KEY && process.env.BANKR_AGENT_ADDRESS),
    COINBASE_CDP: Boolean(
      process.env.CDP_API_KEY_FILE ||
        (process.env.CDP_API_KEY_NAME && process.env.CDP_API_KEY_PRIVATE_KEY)
    ),
    X402_PROVIDER: process.env.X402_PROVIDER ?? 'auto',
    AGENTGUARD: {
      dailyUsd: process.env.MORV_AGENTGUARD_DAILY_USD ?? '50',
      perTxUsd: process.env.MORV_AGENTGUARD_PER_TX_USD ?? '10',
    },
    ACP: isAcpConfigured(),
  });
}

export function getProductionWarnings(): string[] {
  const warnings: string[] = [];
  if (IS_PRODUCTION && !process.env.MORV_CORS_ORIGINS) {
    warnings.push('MORV_CORS_ORIGINS not set — using default morv.run origins only');
  }
  return warnings;
}
