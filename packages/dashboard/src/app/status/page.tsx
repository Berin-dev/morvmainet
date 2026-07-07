'use client';

import { useEffect, useState } from 'react';
import { MorvNav } from '@/components/MorvNav';
import { morvFetch } from '@/lib/morv-api';

type PlatformStatus = {
  ok: boolean;
  service: string;
  database: boolean;
  llm: { provider?: string; configured: boolean };
  x402: boolean;
  x402Provider?: string;
  bankr: boolean;
  botx: boolean;
  baseMcp: string;
  selfUrl: string;
};

function Pill({ label, ok }: { label: string; ok: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-2 border px-3 py-1 font-mono text-[10px] uppercase tracking-wider ${
        ok
          ? 'border-[var(--morv-accent)]/40 bg-[var(--morv-accent)]/10 text-[var(--morv-accent)]'
          : 'border-red-900/50 bg-red-950/30 text-red-300'
      }`}
    >
      <span className={`h-2 w-2 rounded-full ${ok ? 'bg-[var(--morv-accent)]' : 'bg-red-400'}`} />
      {label}
    </span>
  );
}

export default function StatusPage() {
  const [data, setData] = useState<PlatformStatus | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    void morvFetch<PlatformStatus>('/status')
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  return (
    <div className="min-h-screen bg-morv-bg text-white">
      <MorvNav />
      <main className="mx-auto max-w-3xl px-5 pb-20 pt-24 md:px-8">
        <p className="morv-section-tag">Status</p>
        <h1 className="font-sans text-[clamp(24px,3.5vw,36px)] font-black uppercase tracking-tight">
          Platform health
        </h1>
        <p className="mt-2 max-w-xl font-mono text-xs leading-relaxed text-[#888]">
          Live capability report — useful for debugging what the Agent can and cannot reach right now.
        </p>

        {error && (
          <p className="mt-4 border border-red-900/50 bg-red-950/30 px-4 py-2 font-mono text-xs text-red-300">
            {error}
          </p>
        )}

        {data ? (
          <div className="mt-8 space-y-4">
            <div className="morv-card p-5">
              <p className="mb-3 font-mono text-[10px] uppercase text-[var(--morv-accent)]">Overall</p>
              <Pill label={data.ok ? 'Operational' : 'Degraded'} ok={data.ok} />
              <p className="mt-2 font-mono text-[10px] text-[#666]">{data.selfUrl}</p>
            </div>

            <div className="morv-card p-5">
              <p className="mb-3 font-mono text-[10px] uppercase text-[var(--morv-accent)]">Dependencies</p>
              <div className="flex flex-wrap gap-2">
                <Pill label={`Database · ${data.database ? 'ok' : 'down'}`} ok={data.database} />
                <Pill
                  label={`LLM · ${data.llm.provider ?? 'unset'}${data.llm.configured ? '' : ' (not configured)'}`}
                  ok={data.llm.configured}
                />
                <Pill label={`x402 · ${data.x402Provider ?? 'plain'}`} ok={data.x402} />
                <Pill label={`Bankr · ${data.bankr ? 'configured' : 'not configured'}`} ok={data.bankr} />
                <Pill label={`BotX · ${data.botx ? 'enabled' : 'disabled'}`} ok={data.botx} />
                <Pill label={`Base MCP · ${data.baseMcp}`} ok={Boolean(data.baseMcp)} />
              </div>
            </div>

            <div className="morv-card p-5">
              <p className="mb-2 font-mono text-[10px] uppercase text-[var(--morv-accent)]">Notes</p>
              <ul className="space-y-1 font-mono text-[11px] leading-relaxed text-[#aaa]">
                <li>• x402 plain = paid APIs disabled (use Bankr or direct viem wallet to settle).</li>
                <li>• LLM not configured → Agent replies degrade to clarification only.</li>
                <li>• BotX disabled → @morvlabs replies off; everything else keeps working.</li>
              </ul>
            </div>
          </div>
        ) : (
          !error && <p className="mt-8 font-mono text-xs text-[#666]">Loading…</p>
        )}
      </main>
    </div>
  );
}