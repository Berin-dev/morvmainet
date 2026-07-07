import type { LucideIcon } from 'lucide-react';
import {
  Bot,
  LineChart,
  FileSearch,
  Rocket,
  Radio,
  Wallet,
  Zap,
  TrendingUp,
  Shield,
  Eye,
  Lock,
  Fingerprint,
  Scale,
  Terminal,
  Cpu,
} from 'lucide-react';

export type DemoLine = [string, string];

export interface ProjectItem {
  icon: LucideIcon;
  name: string;
  desc: string;
  tags: string[];
  demoId: string;
  href?: string;
}

export interface WorkflowItem {
  id: string;
  title: string;
  desc: string;
  cli: string;
  icon: LucideIcon;
  tier: 'free' | 'paid';
  href: string;
}

export type PlatformLayerId = 'guard' | 'commerce' | 'compliance' | 'trust';

export interface PlatformModule {
  icon: LucideIcon;
  label: string;
  desc: string;
  layer: PlatformLayerId;
}

export const PLATFORM_LAYERS: Record<PlatformLayerId, { title: string; subtitle: string }> = {
  guard: {
    title: 'Policy & payments',
    subtitle: 'Every spend path evaluated before execution.',
  },
  commerce: {
    title: 'Tools & settlement',
    subtitle: 'MCP catalog, x402, and Base USDC — routed through guard.',
  },
  compliance: {
    title: 'Token compliance',
    subtitle: 'B20 native controls at protocol layer.',
  },
  trust: {
    title: 'Identity & credentials',
    subtitle: 'Auth and secrets stay where they belong — not on Morv by default.',
  },
};

/** Unified platform stack — replaces duplicate AgentGuard + SDK module grids. */
export const PLATFORM_MODULES: PlatformModule[] = [
  {
    icon: Shield,
    label: 'AgentGuard',
    layer: 'guard',
    desc: 'Nine policy checks before every payment — daily caps, per-tx limits, velocity throttling, anomaly detection, auto-pause.',
  },
  {
    icon: Radio,
    label: 'x402 Auto-Pay',
    layer: 'guard',
    desc: '402 response → parse → guard → USDC on Base → retry. No manual payment handling in agent code.',
  },
  {
    icon: Eye,
    label: 'Audit ledger',
    layer: 'guard',
    desc: 'Every MCP invocation and credit deduction logged. Payroll and multi-agent flows remain fully auditable.',
  },
  {
    icon: Bot,
    label: 'MCP tools',
    layer: 'commerce',
    desc: 'Oracles, scrapers, x402 discovery — install from catalog or call via gateway; all traffic passes AgentGuard.',
  },
  {
    icon: Wallet,
    label: 'Base wallet',
    layer: 'commerce',
    desc: 'Privy login wallet + Agent Wallet on Base. Plugins and DeFi use your Agent Wallet — you approve each write.',
  },
  {
    icon: Terminal,
    label: 'CLI & web shell',
    layer: 'commerce',
    desc: 'morv run locally · morv-b20 on Base · same flows in the Morv console — no duplicate tooling.',
  },
  {
    icon: Scale,
    label: 'B20 policy registry',
    layer: 'compliance',
    desc: 'On-chain blocklist / allowlist — TRANSFER_SENDER and MINT_RECEIVER scopes without custom contracts.',
  },
  {
    icon: Lock,
    label: 'Freeze & pause',
    layer: 'compliance',
    desc: 'Native B20 pause, burnBlocked, and role gates for production compliance workflows.',
  },
  {
    icon: Fingerprint,
    label: 'Privy auth',
    layer: 'trust',
    desc: 'Wallet or social login with embedded Base wallet. Morv does not operate a password database.',
  },
  {
    icon: Cpu,
    label: 'Model providers',
    layer: 'trust',
    desc: 'Optional BYOM — OpenAI, Anthropic, Groq, xAI, Ollama. Provider keys live in your env; Morv API key is credits-only.',
  },
];

export const WORKFLOWS: WorkflowItem[] = [
  {
    id: 'agent',
    title: 'Morv Agent',
    desc: 'One chat — free agents run instantly in parallel. Paid APIs and tools show a Run card before credits move.',
    cli: 'Chat: "Find DeFi agents on Base"',
    icon: Bot,
    tier: 'free',
    href: '/agents',
  },
  {
    id: 'market',
    title: 'Market scan',
    desc: 'ETH oracle plus parallel agent search. Free agents answer immediately; paid catalog rows need Run.',
    cli: 'Chat: "ETH price and Base yield scan"',
    icon: LineChart,
    tier: 'free',
    href: '/agents',
  },
  {
    id: 'paid',
    title: 'Pay & Fetch',
    desc: 'Paid web scraper via MCP gateway — Run confirmation before credits or onchain USDC on Base.',
    cli: 'Chat: paste a URL to read and summarize',
    icon: Zap,
    tier: 'paid',
    href: '/agents',
  },
  {
    id: 'guard',
    title: 'AgentGuard',
    desc: 'Spending caps, auto-pause, and policy checks on every MCP/x402 call.',
    cli: 'morv guard status',
    icon: Shield,
    tier: 'free',
    href: '/mcp',
  },
  {
    id: 'b20',
    title: 'B20 compliance',
    desc: 'Base native token shell — status, decode, policy registry.',
    cli: 'morv-b20 status',
    icon: Scale,
    tier: 'free',
    href: '/b20',
  },
];

export const PROJECTS: ProjectItem[] = [
  {
    icon: Bot,
    name: 'Morv Agent',
    desc: 'One chat — Integrity Guard, memory, registry, paid APIs in parallel.',
    tags: ['Free agents', 'x402', 'Base'],
    demoId: 'agent',
    href: '/agents',
  },
  {
    icon: LineChart,
    name: 'Market scan',
    desc: 'ETH price + parallel agent search — free answers first, paid Run cards when needed.',
    tags: ['Free', 'Oracle'],
    demoId: 'market',
    href: '/agents',
  },
  {
    icon: FileSearch,
    name: 'Agent discovery',
    desc: 'Search paid APIs and registry agents on Base. Free agents run immediately; paid rows need Run.',
    tags: ['Registry', 'x402', 'Free browse'],
    demoId: 'research',
    href: '/agents',
  },
  {
    icon: Zap,
    name: 'Pay & Fetch',
    desc: 'Web scraper through MCP gateway — Run card before credits or onchain USDC.',
    tags: ['Gateway', 'USDC', 'Paid'],
    demoId: 'paid',
    href: '/agents',
  },
  {
    icon: Shield,
    name: 'AgentGuard',
    desc: 'Per-tx and daily caps, auto-pause, anomaly detection.',
    tags: ['AgentGuard', 'Policy'],
    demoId: 'guard',
    href: '/mcp',
  },
  {
    icon: Wallet,
    name: 'Payroll bot',
    desc: 'USDC payouts on merge events — SDK + GitHub MCP + AgentGuard.',
    tags: ['GitHub MCP', 'USDC'],
    demoId: 'payroll',
    href: '/agents',
  },
  {
    icon: Radio,
    name: 'Data aggregator',
    desc: 'Chain x402 APIs with micro-spend policy — confirm each paid Run in chat.',
    tags: ['x402', 'Gateway'],
    demoId: 'aggregator',
    href: '/agents',
  },
  {
    icon: TrendingUp,
    name: 'Yield optimizer',
    desc: 'Daily DeFi scan with weekly budget policy — free agents + paid tools in one thread.',
    tags: ['DeFi', 'AgentGuard'],
    demoId: 'yield',
    href: '/agents',
  },
];
