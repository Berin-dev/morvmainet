import type { LucideIcon } from 'lucide-react';
import {
  Activity,
  Coins,
  FileSearch,
  KeyRound,
  Rocket,
  Shield,
  Sparkles,
  Blocks,
} from 'lucide-react';

export type B20FeatureCard = {
  id: string;
  href: string;
  title: string;
  description: string;
  tag: string;
  icon: LucideIcon;
  accent?: boolean;
  /** Shown first on hub — primary launch path */
  primary?: boolean;
};

export const B20_FEATURE_CARDS: B20FeatureCard[] = [
  {
    id: 'launchpad',
    href: '/b20/launchpad',
    title: 'Launchpad',
    description:
      'Trade-ready launch on Base — B20 token, Uniswap v4 pool, locked LP, MEV guard. No manual add-liquidity step.',
    tag: 'Recommended',
    icon: Rocket,
    accent: true,
    primary: true,
  },
  {
    id: 'deploy',
    href: '/b20/deploy',
    title: 'Token only (no pool)',
    description:
      'Plain B20 via Base precompile — roles, supply cap, mint. Not tradeable until someone adds liquidity elsewhere.',
    tag: 'Advanced',
    icon: Sparkles,
  },
  {
    id: 'status',
    href: '/b20/status',
    title: 'Network status',
    description: 'Beryl activation registry, server wallet balance, and mainnet readiness.',
    tag: 'Read',
    icon: Activity,
  },
  {
    id: 'token',
    href: '/b20/token',
    title: 'Token explorer',
    description: 'Browse Morv B20 launches on Base — market data, overview, and Privy swap on each token page.',
    tag: 'Read',
    icon: FileSearch,
  },
  {
    id: 'manage',
    href: '/b20/manage',
    title: 'Mint & transfer',
    description: 'Mint supply, transfer between wallets, and approve spenders on your B20 token.',
    tag: 'Write',
    icon: Coins,
  },
  {
    id: 'roles',
    href: '/b20/roles',
    title: 'Roles & policy',
    description: 'Grant or revoke roles, attach policy rules, pause features, and set supply caps.',
    tag: 'Admin',
    icon: KeyRound,
  },
  {
    id: 'contracts',
    href: '/b20/contracts',
    title: 'Mainnet contracts',
    description: 'Morv launchpad stack on Base — factory, hook, locker, extensions.',
    tag: 'Onchain',
    icon: Blocks,
  },
  {
    id: 'docs',
    href: 'https://docs.base.org/get-started/launch-b20-token',
    title: 'Base B20 docs',
    description: 'Official Base guide — activation registry, createB20, and Beryl precompile reference.',
    tag: 'External',
    icon: Shield,
  },
];

export const B20_MAINNET_CHAIN_ID = 8453;

export const B20_PRIMARY_CARD = B20_FEATURE_CARDS.find((c) => c.primary)!;

export const B20_SECONDARY_CARDS = B20_FEATURE_CARDS.filter((c) => !c.primary);
