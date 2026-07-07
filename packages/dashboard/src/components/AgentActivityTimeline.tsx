'use client';

import { CheckCircle2, Circle, Loader2, XCircle, MinusCircle } from 'lucide-react';
import type { AgentStep } from '@/lib/morv-api';

function StepIcon({ status }: { status: AgentStep['status'] }) {
  if (status === 'running') return <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[var(--morv-accent)]" />;
  if (status === 'done') return <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--morv-accent)]" />;
  if (status === 'error') return <XCircle className="h-4 w-4 shrink-0 text-red-400" />;
  if (status === 'skipped') return <MinusCircle className="h-4 w-4 shrink-0 text-[#555]" />;
  return <Circle className="h-4 w-4 shrink-0 text-[#444]" />;
}

export function AgentActivityTimeline({
  steps,
  title = 'Agent actions',
  compact,
  hideTitle,
}: {
  steps: AgentStep[];
  title?: string;
  compact?: boolean;
  hideTitle?: boolean;
}) {
  if (!steps.length) return null;

  return (
    <div className={`rounded border border-[#222] bg-black/50 ${compact ? 'p-3' : 'p-4'}`}>
      {!hideTitle && (
        <p className="mb-3 font-mono text-[10px] uppercase tracking-wider text-[#666]">{title}</p>
      )}
      <ol className="relative space-y-0">
        {steps.map((step, i) => (
          <li key={step.id} className="relative flex gap-3 pb-4 last:pb-0">
            {i < steps.length - 1 && (
              <span
                className="absolute left-[7px] top-5 h-[calc(100%-8px)] w-px bg-[#333]"
                aria-hidden
              />
            )}
            <StepIcon status={step.status} />
            <div className="min-w-0 flex-1 pt-0.5">
              <p
                className={`font-mono text-xs ${
                  step.status === 'running'
                    ? 'text-[var(--morv-accent)]'
                    : step.status === 'error'
                      ? 'text-red-300'
                      : step.status === 'done'
                        ? 'text-[#ddd]'
                        : 'text-[#666]'
                }`}
              >
                {step.label}
              </p>
              {step.detail && (
                <p className="mt-0.5 truncate font-mono text-[10px] text-[#555]" title={step.detail}>
                  {step.detail}
                </p>
              )}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

export const CONSOLE_RUNNING_STEPS: Record<string, AgentStep[]> = {
  task: [
    { id: '1', label: 'Discover x402 Bazaar', status: 'running' },
    { id: '2', label: 'Pick service for your prompt', status: 'pending' },
    { id: '3', label: 'Pay x402 (USDC)', status: 'pending' },
    { id: '4', label: 'MCP / HTTP call', status: 'pending' },
    { id: '5', label: 'AI summary', status: 'pending' },
  ],
  invoke: [
    { id: '1', label: 'AgentGuard + credits', status: 'running' },
    { id: '2', label: 'Pay x402 endpoint', status: 'pending' },
    { id: '3', label: 'MCP tools/call', status: 'pending' },
    { id: '4', label: 'AI summary', status: 'pending' },
  ],
  discovery: [
    { id: '1', label: 'AgentGuard check', status: 'running' },
    { id: '2', label: 'Search CDP Bazaar (free MCP)', status: 'pending' },
    { id: '3', label: 'Render catalog', status: 'pending' },
  ],
  market: [
    { id: '1', label: 'ETH oracle', status: 'running' },
    { id: '2', label: 'x402 API list', status: 'pending' },
  ],
  mcp: [
    { id: '1', label: 'AgentGuard + credits', status: 'running' },
    { id: '2', label: 'Connect MCP server', status: 'pending' },
    { id: '3', label: 'tools/call', status: 'pending' },
    { id: '4', label: 'AI summary', status: 'pending' },
  ],
  coinbase: [
    { id: '1', label: 'Coinbase product + ticker', status: 'running' },
    { id: '2', label: 'ETH oracle', status: 'pending' },
    { id: '3', label: 'AI summary', status: 'pending' },
  ],
  scrape: [
    { id: '1', label: 'Deduct credits / x402', status: 'running' },
    { id: '2', label: 'AI summary (3 bullets)', status: 'pending' },
    { id: '3', label: 'Return page content', status: 'pending' },
  ],
};

export function advanceRunningSteps(base: AgentStep[], statusText: string): AgentStep[] {
  const lower = statusText.toLowerCase();
  const steps = base.map((s) => ({ ...s }));
  if (lower.includes('discover') || lower.includes('search') || lower.includes('bazaar')) {
    steps[0]!.status = 'done';
    if (steps[1]) steps[1].status = 'running';
  }
  if (lower.includes('pay') || lower.includes('x402')) {
    steps.forEach((s, i) => {
      if (i < 2) s.status = 'done';
      else if (i === 2) s.status = 'running';
    });
  }
  if (lower.includes('mcp') || lower.includes('call') || lower.includes('gateway')) {
    steps.forEach((s, i) => {
      if (i < steps.length - 2) s.status = 'done';
      else if (i === steps.length - 2) s.status = 'running';
    });
  }
  if (lower.includes('summary') || lower.includes('ai')) {
    steps.forEach((s, i) => {
      if (i < steps.length - 1) s.status = 'done';
      else s.status = 'running';
    });
  }
  return steps;
}
