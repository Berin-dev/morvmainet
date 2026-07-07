/** B20 / Beryl network status — dynamic activation via on-chain registry. */
import type { B20LaunchpadStack } from './b20-launchpad-config';
import { getB20LaunchpadStack, isLaunchpadDeployed } from './b20-launchpad-config';

export type B20NetworkId = 'mainnet' | 'sepolia';

export type B20NetworkMeta = {
  id: B20NetworkId;
  label: string;
  chainId: number;
  /** Static fallback — use live.berylStatus from GET /b20/networks when available */
  berylStatus: 'live' | 'prepared';
  defaultNetwork: boolean;
  note: string;
  launchpadDeployed: boolean;
  launchpad?: B20LaunchpadStack | null;
};

export const B20_NETWORKS: Record<B20NetworkId, B20NetworkMeta> = {
  sepolia: {
    id: 'sepolia',
    label: 'Base Sepolia',
    chainId: 84532,
    berylStatus: 'live',
    defaultNetwork: false,
    note: 'Beryl active — use for B20 testing',
    launchpadDeployed: isLaunchpadDeployed('sepolia'),
    launchpad: getB20LaunchpadStack('sepolia'),
  },
  mainnet: {
    id: 'mainnet',
    label: 'Base Mainnet',
    chainId: 8453,
    berylStatus: 'prepared',
    defaultNetwork: true,
    note: 'B20 mainnet — activation registry enables deploy after go-live',
    launchpadDeployed: isLaunchpadDeployed('mainnet'),
    launchpad: getB20LaunchpadStack('mainnet'),
  },
};

/** Sync fallback — prefer resolveDefaultB20Network() for writes. */
export function defaultB20Network(): B20NetworkId {
  const fromEnv = process.env.MORV_B20_DEFAULT_NETWORK?.trim().toLowerCase();
  if (fromEnv === 'mainnet' || fromEnv === 'sepolia') return fromEnv;
  return 'mainnet';
}

export function enrichB20Networks(live: {
  mainnet: { berylLive: boolean };
  sepolia: { berylLive: boolean };
  default: B20NetworkId;
}) {
  return {
    mainnet: {
      ...B20_NETWORKS.mainnet,
      berylStatus: live.mainnet.berylLive ? ('live' as const) : ('prepared' as const),
      defaultNetwork: live.default === 'mainnet',
      note: live.mainnet.berylLive
        ? 'Beryl live — simple deploy + Morv launchpad ready'
        : 'Registry not active yet — scheduled July 8 2026 18:00 UTC',
    },
    sepolia: {
      ...B20_NETWORKS.sepolia,
      berylStatus: live.sepolia.berylLive ? ('live' as const) : ('prepared' as const),
      defaultNetwork: live.default === 'sepolia',
      note: live.sepolia.berylLive ? 'Beryl active — use for all B20 testing' : 'Beryl not detected on Sepolia RPC',
    },
  };
}
