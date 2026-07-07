'use client';

import { Fragment } from 'react';
import {
  Bot,
  CheckCircle2,
  Coins,
  Layers,
  MessageSquare,
  Shield,
  Sparkles,
  Zap,
} from 'lucide-react';

const MCP_PLUGINS = [
  'Flaunch',
  'OpenSea',
  'Kyber',
  'Hydrex',
  'Printr',
  'GMGN',
  'Venice',
  'O1',
  'Balancer',
  'Bitrefill',
  'Clawnch',
  'Brickken',
  'Yield',
] as const;

const FEATURE_PILLS = ['Integrity', 'Memory', 'Registry', 'x402 API'] as const;

type BranchId = 'mcp' | 'b20' | 'features';

const BRANCHES: { id: BranchId; title: string; subtitle: string }[] = [
  { id: 'b20', title: 'B20', subtitle: 'tokens' },
  { id: 'mcp', title: 'Base MCP', subtitle: 'plugins' },
  { id: 'features', title: 'Agent tools', subtitle: 'free · parallel' },
];

type Step = { title: string; subtitle?: string };

const TAIL_BY_BRANCH: Record<BranchId, Step[]> = {
  mcp: [
    { title: 'Execute', subtitle: 'web_request' },
    { title: 'x402', subtitle: 'USDC' },
    { title: 'AgentGuard', subtitle: 'policy' },
  ],
  b20: [
    { title: 'Execute', subtitle: 'B20 shell' },
    { title: 'AgentGuard', subtitle: 'policy' },
  ],
  features: [{ title: 'Execute', subtitle: 'parallel' }],
};

type NodeProps = {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  glow?: boolean;
};

function FlowNode({ title, subtitle, icon, glow }: NodeProps) {
  return (
    <div
      className={`relative shrink-0 border bg-[#0c0c0c] w-[92px] px-2 py-2.5 sm:w-[100px] ${
        glow
          ? 'border-[var(--morv-accent)] shadow-[0_0_24px_rgba(255,176,32,0.2)]'
          : 'border-[var(--morv-orange)]/80 shadow-[0_0_14px_rgba(255,107,44,0.12)]'
      }`}
    >
      <div className="flex flex-col items-center gap-1 text-center">
        {icon && <span className={glow ? 'text-[var(--morv-accent)]' : 'text-[var(--morv-orange)]'}>{icon}</span>}
        <p className="font-mono text-[9px] font-bold uppercase leading-tight tracking-wide text-white">{title}</p>
        {subtitle && <p className="font-mono text-[8px] leading-tight text-[#888]">{subtitle}</p>}
      </div>
      {glow && <span className="flow-node-pulse pointer-events-none absolute inset-0 border border-[var(--morv-accent)]/30" />}
    </div>
  );
}

function HConnector({ wide }: { wide?: boolean }) {
  return (
    <div className="flex shrink-0 items-center self-center" aria-hidden>
      <div className={`relative h-px flow-connector-active ${wide ? 'w-4 sm:w-6' : 'w-2 sm:w-3'}`}>
        <span className="flow-dot-h" />
      </div>
    </div>
  );
}

function BranchFork() {
  return (
    <div className="flex shrink-0 flex-col items-center justify-center self-stretch py-2" aria-hidden>
      <div className="relative w-px min-h-[8px] flex-1 flow-connector-active">
        <span className="flow-dot-v" />
      </div>
      <div className="relative h-px w-3 flow-connector-active">
        <span className="flow-dot-h" />
      </div>
    </div>
  );
}

function MergeFork() {
  return (
    <div className="flex shrink-0 flex-col items-center justify-center self-stretch py-2" aria-hidden>
      <div className="relative h-px w-3 flow-connector-active">
        <span className="flow-dot-h" />
      </div>
      <div className="relative w-px min-h-[8px] flex-1 flow-connector-active">
        <span className="flow-dot-v" />
      </div>
    </div>
  );
}

function BranchIcon({ id, className }: { id: BranchId; className?: string }) {
  const cls = className ?? 'h-3.5 w-3.5';
  switch (id) {
    case 'mcp':
      return <Layers className={cls} strokeWidth={2} />;
    case 'b20':
      return <Sparkles className={cls} strokeWidth={2} />;
    case 'features':
      return <Bot className={cls} strokeWidth={2} />;
  }
}

function StepIcon({ title, className }: { title: string; className: string }) {
  switch (title) {
    case 'Execute':
      return <Zap className={className} strokeWidth={2} />;
    case 'AgentGuard':
      return <Shield className={className} strokeWidth={2} />;
    case 'x402':
      return <Coins className={className} strokeWidth={2} />;
    default:
      return null;
  }
}

function PluginPills() {
  return (
    <div className="flex max-w-[140px] shrink-0 flex-wrap gap-0.5">
      {MCP_PLUGINS.map((name) => (
        <span
          key={name}
          className="rounded border border-[var(--morv-accent)]/50 bg-[var(--morv-accent)]/5 px-1 py-px font-mono text-[6px] uppercase text-[var(--morv-accent)]"
        >
          {name}
        </span>
      ))}
    </div>
  );
}

function FeaturePills() {
  return (
    <div className="flex max-w-[100px] shrink-0 flex-wrap gap-0.5">
      {FEATURE_PILLS.map((name) => (
        <span
          key={name}
          className="rounded border border-[var(--morv-accent)]/50 bg-[var(--morv-accent)]/5 px-1 py-px font-mono text-[6px] uppercase text-[var(--morv-accent)]"
        >
          {name}
        </span>
      ))}
    </div>
  );
}

function BranchRow({ branch, iconCls }: { branch: (typeof BRANCHES)[number]; iconCls: string }) {
  const steps = TAIL_BY_BRANCH[branch.id];

  return (
    <div className="flex items-center">
      <FlowNode
        title={branch.title}
        subtitle={branch.subtitle}
        icon={<BranchIcon id={branch.id} className={iconCls} />}
      />

      {branch.id === 'mcp' && (
        <>
          <HConnector />
          <PluginPills />
        </>
      )}

      {branch.id === 'features' && (
        <>
          <HConnector />
          <FeaturePills />
        </>
      )}

      {steps.map((step) => (
        <Fragment key={step.title}>
          <HConnector />
          <FlowNode
            title={step.title}
            subtitle={step.subtitle}
            icon={<StepIcon title={step.title} className={iconCls} />}
          />
        </Fragment>
      ))}
    </div>
  );
}

function HorizontalRuntimeGraph() {
  const iconCls = 'h-3.5 w-3.5';

  return (
    <div className="relative w-full overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div
        className="pointer-events-none absolute inset-0 opacity-30"
        style={{
          backgroundImage:
            'linear-gradient(#1a1a1a 1px, transparent 1px), linear-gradient(90deg, #1a1a1a 1px, transparent 1px)',
          backgroundSize: '20px 20px',
        }}
      />

      <div className="relative flex min-w-0 flex-col items-stretch gap-4 py-2 md:min-w-[680px] md:flex-row md:items-center">
        <FlowNode
          title="Request"
          subtitle="POST /chat"
          icon={<MessageSquare className={iconCls} strokeWidth={2} />}
        />
        <HConnector wide />
        <FlowNode
          title="Morv Agent"
          subtitle="orchestrator"
          icon={<Bot className={iconCls} strokeWidth={2} />}
          glow
        />

        <BranchFork />
        <div className="flex shrink-0 flex-col justify-center gap-2 py-1">
          {BRANCHES.map((b) => (
            <BranchRow key={b.id} branch={b} iconCls={iconCls} />
          ))}
        </div>

        <MergeFork />
        <HConnector wide />
        <FlowNode
          title="Result"
          subtitle="Agent Wallet"
          icon={<CheckCircle2 className={iconCls} strokeWidth={2} />}
          glow
        />
      </div>
    </div>
  );
}

export function AgentFlowDiagram() {
  return (
    <div className="morv-terminal-frame w-full overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222] bg-[#0a0a0a] px-3 py-2">
        <span className="font-mono text-[10px] uppercase tracking-wider text-[var(--morv-accent)]">
          MORV RUNTIME · BASE 8453
        </span>
        <span className="flex items-center gap-1.5 font-mono text-[9px] text-[#555]">
          <span className="flow-live-dot h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--morv-accent)]" />
          <span>all routes live</span>
        </span>
      </div>
      <div className="relative bg-[#060606] p-4 md:p-6">
        <HorizontalRuntimeGraph />
      </div>
      <div className="border-t border-[#222] bg-[#0a0a0a] px-3 py-2 font-mono text-[9px] text-[#555]">
        req → Morv Agent → B20 · MCP · tools → result
      </div>
    </div>
  );
}
