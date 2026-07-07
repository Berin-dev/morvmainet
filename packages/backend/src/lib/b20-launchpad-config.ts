import type { Address } from 'viem';
import type { B20NetworkId } from './b20-network';

export type B20LaunchpadStack = {
  factory: Address;
  hook: Address;
  locker: Address;
  feeLocker: Address;
  vault: Address;
  airdrop: Address;
  devBuy: Address;
  mevModule: Address;
  weth: Address;
};

const BASE_WETH = '0x4200000000000000000000000000000000000006' as Address;

function envAddress(key: string): Address | undefined {
  const v = process.env[key]?.trim();
  if (!v || !/^0x[a-fA-F0-9]{40}$/.test(v)) return undefined;
  return v as Address;
}

function mainnetStackFromEnv(): B20LaunchpadStack | null {
  const factory = envAddress('MORV_B20_LAUNCHPAD_FACTORY');
  const hook = envAddress('MORV_B20_LAUNCHPAD_HOOK');
  const locker = envAddress('MORV_B20_LAUNCHPAD_LOCKER');
  if (!factory || !hook || !locker) return null;

  return {
    factory,
    hook,
    locker,
    feeLocker: envAddress('MORV_B20_LAUNCHPAD_FEE_LOCKER') ?? locker,
    vault: envAddress('MORV_B20_LAUNCHPAD_VAULT') ?? factory,
    airdrop: envAddress('MORV_B20_LAUNCHPAD_AIRDROP') ?? factory,
    devBuy: envAddress('MORV_B20_LAUNCHPAD_DEV_BUY') ?? factory,
    mevModule: envAddress('MORV_B20_LAUNCHPAD_MEV') ?? factory,
    weth: envAddress('MORV_B20_WETH') ?? BASE_WETH,
  };
}

function sepoliaStackFromEnv(): B20LaunchpadStack | null {
  const factory = envAddress('MORV_B20_LAUNCHPAD_FACTORY_SEPOLIA');
  const hook = envAddress('MORV_B20_LAUNCHPAD_HOOK_SEPOLIA');
  const locker = envAddress('MORV_B20_LAUNCHPAD_LOCKER_SEPOLIA');
  if (!factory || !hook || !locker) return null;

  return {
    factory,
    hook,
    locker,
    feeLocker: envAddress('MORV_B20_LAUNCHPAD_FEE_LOCKER_SEPOLIA') ?? locker,
    vault: envAddress('MORV_B20_LAUNCHPAD_VAULT_SEPOLIA') ?? factory,
    airdrop: envAddress('MORV_B20_LAUNCHPAD_AIRDROP_SEPOLIA') ?? factory,
    devBuy: envAddress('MORV_B20_LAUNCHPAD_DEV_BUY_SEPOLIA') ?? factory,
    mevModule: envAddress('MORV_B20_LAUNCHPAD_MEV_SEPOLIA') ?? factory,
    weth: envAddress('MORV_B20_WETH_SEPOLIA') ?? BASE_WETH,
  };
}

export function getB20LaunchpadStack(network: B20NetworkId): B20LaunchpadStack | null {
  if (network === 'mainnet') return mainnetStackFromEnv();
  return sepoliaStackFromEnv();
}

export function isLaunchpadDeployed(network: B20NetworkId): boolean {
  return getB20LaunchpadStack(network) !== null;
}

/** Canonical B20-as-token0 ticks for ~10 ETH starting market cap (100B supply). */
export const LAUNCHPAD_TICK_IF_TOKEN0_IS_B20 = -230_400;
export const LAUNCHPAD_TICK_SPACING = 60;

export function launchpadStandardPositions() {
  const start = LAUNCHPAD_TICK_IF_TOKEN0_IS_B20;
  return {
    tickLower: [start, start + 100_800, start + 201_600],
    tickUpper: [start + 100_800, start + 201_600, start + 302_400],
    positionBps: [5000, 3000, 2000] as const,
  };
}
