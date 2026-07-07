import { listConfiguredLlmProviders } from './llm-router';
import { resolveX402Provider, x402WalletStatus } from './x402-paid-fetch';
import { isDbReady } from '../db/state';

export class PlatformNotReadyError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'PlatformNotReadyError';
    this.code = code;
  }
}

export function isLlmConfigured(): boolean {
  return listConfiguredLlmProviders().length > 0;
}

export function isX402PaymentReady(): boolean {
  return resolveX402Provider() !== 'plain';
}

export function getPlatformCapabilities() {
  const x402 = x402WalletStatus();
  const llmProviders = listConfiguredLlmProviders().map((p) => p.id);
  return {
    database: isDbReady(),
    llm: llmProviders.length > 0,
    llmProviders,
    x402: x402.provider !== 'plain',
    x402Provider: x402.provider,
    bankr: x402.bankr,
    viemKey: x402.viemKey,
  };
}

export function assertLlmConfigured(feature: string): void {
  if (isLlmConfigured()) return;
  throw new PlatformNotReadyError(
    'llm_missing',
    `${feature} requires an LLM on morv-api. Set GROQ_API_KEY, XAI_API_KEY, or BAI_API_KEY.`
  );
}

export function assertX402PaymentReady(feature = 'Paid x402 / MCP calls'): void {
  if (isX402PaymentReady()) return;
  throw new PlatformNotReadyError(
    'x402_missing',
    `${feature} require on-chain x402 payment. Set BANKR_API_KEY + BANKR_AGENT_ADDRESS, or MORV_X402_PRIVATE_KEY with USDC on Base.`
  );
}

export function assertDatabaseReady(): void {
  if (isDbReady()) return;
  throw new PlatformNotReadyError(
    'database_missing',
    'Database not connected. Set DATABASE_URL on morv-api (PostgreSQL).'
  );
}
