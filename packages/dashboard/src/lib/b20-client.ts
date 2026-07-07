import { createPublicClient, http, type Address } from 'viem';
import { base, baseSepolia } from 'viem/chains';

export const B20_PRECOMPILES = {
  FACTORY: '0xB20f000000000000000000000000000000000000' as Address,
  ACTIVATION: '0x8453000000000000000000000000000000000001' as Address,
  POLICY: '0x8453000000000000000000000000000000000002' as Address,
};

export const B20_FEATURES = {
  ASSET: '0xcdcc772fe4cbdb1029f822861176d09e646db96723d4c1e82ddfdeb8163ef54c' as `0x${string}`,
  STABLECOIN: '0xecfa0def2c10020caaf65e6155aa69c84b24892aaef76eeac52e0e2b3a0b8601' as `0x${string}`,
  POLICY_REGISTRY: '0xb582ebae03f16fee49a6763f78df482fb11ae73f103ed0d330bbe556aa90a43f' as `0x${string}`,
};

const B20_PREFIX = '0xb200000000000000000000';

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

export function decodeB20Address(tokenAddress: string) {
  const addr = tokenAddress.toLowerCase().replace(/^0x/, '');
  if (addr.length !== 40) throw new Error('Invalid address length');

  const full = `0x${addr}` as Address;
  const prefix = `0x${addr.slice(0, 20)}`;
  const variantByte = parseInt(addr.slice(20, 22), 16);
  const saltExcerpt = `0x${addr.slice(22)}`;

  let variantName: string;
  if (variantByte === 0) variantName = 'ASSET';
  else if (variantByte === 1) variantName = 'STABLECOIN';
  else variantName = `UNKNOWN (${variantByte})`;

  return {
    address: full,
    prefix,
    isB20Prefix: prefix === B20_PREFIX,
    variantByte,
    variantName,
    saltExcerpt,
  };
}

export async function fetchB20Status(network: 'mainnet' | 'sepolia' = 'mainnet') {
  const chain = network === 'mainnet' ? base : baseSepolia;
  const client = createPublicClient({ chain, transport: http() });

  async function safe<T>(fn: () => Promise<T>) {
    try {
      return { ok: true as const, value: await fn() };
    } catch (e) {
      return { ok: false as const, error: e instanceof Error ? e.message : String(e) };
    }
  }

  const [assetOn, stableOn, policyOn, factoryProbe] = await Promise.all([
    safe(() =>
      client.readContract({
        address: B20_PRECOMPILES.ACTIVATION,
        abi: activationAbi,
        functionName: 'isActivated',
        args: [B20_FEATURES.ASSET],
      })
    ),
    safe(() =>
      client.readContract({
        address: B20_PRECOMPILES.ACTIVATION,
        abi: activationAbi,
        functionName: 'isActivated',
        args: [B20_FEATURES.STABLECOIN],
      })
    ),
    safe(() =>
      client.readContract({
        address: B20_PRECOMPILES.ACTIVATION,
        abi: activationAbi,
        functionName: 'isActivated',
        args: [B20_FEATURES.POLICY_REGISTRY],
      })
    ),
    safe(() =>
      client.readContract({
        address: B20_PRECOMPILES.FACTORY,
        abi: factoryAbi,
        functionName: 'getB20Address',
        args: [0, '0x0000000000000000000000000000000000000001', `0x${'00'.repeat(32)}`],
      })
    ),
  ]);

  const berylLive =
    factoryProbe.ok && ((assetOn.ok && assetOn.value) || (stableOn.ok && stableOn.value));

  return {
    network: chain.name,
    chainId: chain.id,
    factoryReachable: factoryProbe.ok,
    berylLive,
    assetOn,
    stableOn,
    policyOn,
  };
}
