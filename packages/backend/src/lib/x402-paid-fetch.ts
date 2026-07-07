import { createWalletClient, http, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { base } from 'viem/chains';
import { DEFAULT_BASE_RPC } from '../chain/constants';
import { createBankrX402Fetch } from './bankr-x402-fetch';
import { getBankrConfig, isBankrConfigured } from './bankr-client';

export type X402ProviderMode = 'bankr' | 'viem' | 'plain';

export function getX402PrivateKey(): Hex | null {
  const raw =
    process.env.MORV_X402_PRIVATE_KEY?.trim() ||
    process.env.MORV_WALLET_PRIVATE_KEY?.trim() ||
    process.env.MORV_B20_PRIVATE_KEY?.trim();
  if (!raw) return null;
  return (raw.startsWith('0x') ? raw : `0x${raw}`) as Hex;
}

export function resolveX402Provider(): X402ProviderMode {
  const env = (process.env.X402_PROVIDER ?? 'auto').toLowerCase();
  if (env === 'bankr') return isBankrConfigured() ? 'bankr' : 'plain';
  if (env === 'morv' || env === 'viem') return getX402PrivateKey() ? 'viem' : 'plain';
  if (isBankrConfigured()) return 'bankr';
  if (getX402PrivateKey()) return 'viem';
  return 'plain';
}

export type X402PaidFetchResult = {
  fetchFn: typeof fetch;
  provider: X402ProviderMode;
};

export async function createX402PaidFetch(listedPriceUsd: number): Promise<X402PaidFetchResult> {
  const priceUsd = Math.max(listedPriceUsd, 0.01);
  const maxUsd = priceUsd + 0.05;
  const provider = resolveX402Provider();

  if (provider === 'bankr') {
    return { fetchFn: createBankrX402Fetch(maxUsd), provider: 'bankr' };
  }

  const privateKey = getX402PrivateKey();
  if (provider === 'viem' && privateKey) {
    const rpcUrl = process.env.BASE_RPC_URL?.trim() || DEFAULT_BASE_RPC;
    const maxMicro = BigInt(Math.ceil(maxUsd * 1_000_000));

    const { wrapFetchWithPayment } = await import('x402-fetch');
    const account = privateKeyToAccount(privateKey);
    const wallet = createWalletClient({
      account,
      chain: base,
      transport: http(rpcUrl),
    });

    return {
      fetchFn: wrapFetchWithPayment(fetch, wallet, maxMicro) as typeof fetch,
      provider: 'viem',
    };
  }

  return { fetchFn: fetch, provider: 'plain' };
}

export function x402WalletStatus(): {
  provider: X402ProviderMode;
  bankr: boolean;
  viemKey: boolean;
} {
  return {
    provider: resolveX402Provider(),
    bankr: isBankrConfigured(),
    viemKey: Boolean(getX402PrivateKey()),
  };
}

/** @deprecated use createX402PaidFetch */
export async function createX402PaidFetchLegacy(listedPriceUsd: number): Promise<typeof fetch> {
  const { fetchFn } = await createX402PaidFetch(listedPriceUsd);
  return fetchFn;
}
