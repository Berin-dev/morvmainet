import { createPublicClient, http } from 'viem';
import { getB20Rpc } from './b20-server';
import type { B20NetworkId } from './b20-network';

export const B20_PRECOMPILES = {
  FACTORY: '0xB20f000000000000000000000000000000000000' as const,
  ACTIVATION: '0x8453000000000000000000000000000000000001' as const,
};

export const B20_FEATURES = {
  ASSET: '0xcdcc772fe4cbdb1029f822861176d09e646db96723d4c1e82ddfdeb8163ef54c' as `0x${string}`,
  STABLECOIN: '0xecfa0def2c10020caaf65e6155aa69c84b24892aaef76eeac52e0e2b3a0b8601' as `0x${string}`,
};

const activationAbi = [
  {
    name: 'isActivated',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'feature', type: 'bytes32' }],
    outputs: [{ type: 'bool' }],
  },
] as const;

const factoryAbi = [
  {
    name: 'getB20Address',
    type: 'function',
    stateMutability: 'view',
    inputs: [
      { name: 'variant', type: 'uint8' },
      { name: 'deployer', type: 'address' },
      { name: 'salt', type: 'bytes32' },
    ],
    outputs: [{ type: 'address' }],
  },
] as const;

export type BerylActivationStatus = {
  network: B20NetworkId;
  chainId: number;
  assetActivated: boolean;
  stablecoinActivated: boolean;
  factoryReachable: boolean;
  berylLive: boolean;
  checkedAt: string;
};

export async function fetchBerylActivation(network: B20NetworkId): Promise<BerylActivationStatus> {
  const { chain, url } = getB20Rpc(network);
  const client = createPublicClient({ chain, transport: http(url) });

  async function safeBool(fn: () => Promise<boolean>) {
    try {
      return await fn();
    } catch {
      return false;
    }
  }

  const [assetActivated, stablecoinActivated, factoryReachable] = await Promise.all([
    safeBool(() =>
      client.readContract({
        address: B20_PRECOMPILES.ACTIVATION,
        abi: activationAbi,
        functionName: 'isActivated',
        args: [B20_FEATURES.ASSET],
      })
    ),
    safeBool(() =>
      client.readContract({
        address: B20_PRECOMPILES.ACTIVATION,
        abi: activationAbi,
        functionName: 'isActivated',
        args: [B20_FEATURES.STABLECOIN],
      })
    ),
    safeBool(() =>
      client
        .readContract({
          address: B20_PRECOMPILES.FACTORY,
          abi: factoryAbi,
          functionName: 'getB20Address',
          args: [0, '0x0000000000000000000000000000000000000001', `0x${'00'.repeat(32)}`],
        })
        .then(() => true)
    ),
  ]);

  return {
    network,
    chainId: chain.id,
    assetActivated,
    stablecoinActivated,
    factoryReachable,
    berylLive: factoryReachable && (assetActivated || stablecoinActivated),
    checkedAt: new Date().toISOString(),
  };
}

export async function resolveDefaultB20Network(): Promise<B20NetworkId> {
  const fromEnv = process.env.MORV_B20_DEFAULT_NETWORK?.trim().toLowerCase();
  if (fromEnv === 'mainnet' || fromEnv === 'sepolia') return fromEnv;

  const mainnet = await fetchBerylActivation('mainnet');
  if (mainnet.berylLive) return 'mainnet';
  return 'sepolia';
}
