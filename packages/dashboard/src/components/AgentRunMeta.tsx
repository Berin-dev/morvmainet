'use client';

import { Shield, Plug } from 'lucide-react';
import { basescanTxUrl } from '@/lib/usdc';
import type { AgentRunResponse } from '@/lib/morv-api';

type RunMeta = Partial<
  Pick<
    AgentRunResponse,
    | 'toolCalls'
    | 'toolIds'
    | 'toolId'
    | 'costUsd'
    | 'billing'
    | 'live'
    | 'llmUsed'
    | 'scenarioLabel'
    | 'agentGuard'
  >
> & { txHash?: string; paidOnchain?: boolean };

export function AgentRunMeta({ meta }: { meta: RunMeta }) {
  const isPaid = (meta.costUsd ?? 0) > 0 || meta.billing === 'paid' || meta.paidOnchain;

  const badge = meta.paidOnchain
    ? { label: 'x402 ONCHAIN', className: 'bg-morv-orange/15 text-morv-orange' }
    : isPaid
      ? { label: 'PAID · CREDITS', className: 'bg-morv-orange/15 text-morv-orange' }
      : { label: 'FREE', className: 'bg-[var(--morv-accent)]/10 text-[var(--morv-accent)]' };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded px-2 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider ${badge.className}`}>
          {badge.label}
        </span>
        {meta.scenarioLabel && (
          <span className="font-mono text-[10px] text-[#666]">{meta.scenarioLabel}</span>
        )}
        {meta.llmUsed && (
          <span className="font-mono text-[10px] text-[#666]">LLM summary</span>
        )}
        {!meta.llmUsed && meta.live === false && meta.billing !== 'paid' && (
          <span className="font-mono text-[10px] text-[#666]">Direct MCP data</span>
        )}
      </div>

      {meta.toolCalls && meta.toolCalls.length > 0 && (
        <div className="rounded border border-[#222] bg-black/40 p-3">
          <p className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#666]">
            <Plug className="h-3 w-3" />
            MCP tool chain ({meta.toolCalls.length})
          </p>
          <ul className="space-y-1.5">
            {meta.toolCalls.map((tc) => (
              <li key={tc.toolId} className="flex flex-wrap items-baseline gap-x-2 font-mono text-[11px]">
                <span className={tc.status === 'ok' ? 'text-[var(--morv-accent)]' : 'text-red-400'}>
                  {tc.status === 'ok' ? '✓' : '✗'} {tc.toolId}
                </span>
                <span className="text-[#555]">{tc.durationMs}ms</span>
                <span className="text-[#666]">
                  {tc.costUsd > 0 ? `$${tc.costUsd.toFixed(4)} USDC` : 'included free'}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {meta.agentGuard && (
        <div className="rounded border border-[#222] bg-black/40 p-3">
          <p className="mb-2 flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[#666]">
            <Shield className="h-3 w-3" />
            AgentGuard
          </p>
          <div className="flex flex-wrap gap-3 font-mono text-[11px]">
            <span className={meta.agentGuard.status === 'approved' ? 'text-[var(--morv-accent)]' : 'text-red-400'}>
              {meta.agentGuard.status === 'approved' ? 'Approved' : 'Blocked'}
            </span>
            <span className="text-[#666]">
              {meta.agentGuard.checksPassed} checks · daily ${meta.agentGuard.policy.dailyLimitUsd} · per-tx $
              {meta.agentGuard.policy.perTxLimitUsd}
              {meta.agentGuard.dailySpentUsd != null && (
                <> · spent 24h ${meta.agentGuard.dailySpentUsd.toFixed(2)}</>
              )}
            </span>
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] text-[#666]">
        {meta.costUsd != null && (
          <span>
            Credits charged:{' '}
            <span className="text-white">
              {meta.costUsd === 0 ? '$0' : `$${meta.costUsd.toFixed(3)} USDC`}
            </span>
          </span>
        )}
        {meta.txHash && (
          <a
            href={basescanTxUrl(meta.txHash)}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[var(--morv-accent)] hover:underline"
          >
            BaseScan tx ↗
          </a>
        )}
      </div>
    </div>
  );
}
