'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Loader2, LayoutGrid, User } from 'lucide-react';
import { MorvNav } from '@/components/MorvNav';
import { MorvUnifiedAgent } from '@/components/agents/MorvUnifiedAgent';
import { useMorvAuth } from '@/hooks/useMorvAuth';
import { fetchCredits, MorvApiError } from '@/lib/morv-api';

export default function MorvAgentsPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialPrompt = searchParams.get('q') ?? '';
  const { ready, authenticated, syncing, apiKey } = useMorvAuth();

  const [balance, setBalance] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!ready || syncing) return;
    if (!authenticated || !apiKey) {
      router.replace('/login?next=/agents');
      return;
    }
    void loadData(apiKey);
  }, [ready, syncing, authenticated, apiKey, router]);

  async function loadData(key: string) {
    setLoading(true);
    setError('');
    try {
      const credits = await fetchCredits(key);
      setBalance(credits.balanceUsd);
    } catch (err) {
      setError(err instanceof MorvApiError ? err.message : String(err));
      if (err instanceof MorvApiError && err.status === 401) router.replace('/login?next=/agents');
    } finally {
      setLoading(false);
    }
  }

  if (!ready || syncing || loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-morv-bg">
        <Loader2 className="h-8 w-8 animate-spin text-[var(--morv-accent)]" />
      </div>
    );
  }

  if (!apiKey) return null;

  return (
    <div className="min-h-screen bg-morv-bg text-white">
      <MorvNav />

      <main className="mx-auto max-w-3xl px-5 pb-20 pt-24 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="morv-section-tag">Morv Agent</p>
            <h1 className="font-sans text-[clamp(28px,4vw,40px)] font-black uppercase tracking-tight leading-tight">
              One gate.
              <br />
              <span className="text-[var(--morv-accent)]">You chat — I orchestrate.</span>
            </h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/mcp"
              className="flex items-center gap-2 border border-[#333] px-3 py-2 font-mono text-[10px] uppercase text-[#888] hover:border-[var(--morv-accent)] hover:text-white"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              MCP Hub
            </Link>
            <Link
              href="/profile"
              className="flex items-center gap-2 border border-[#333] px-3 py-2 font-mono text-[10px] uppercase text-[#888] hover:border-[var(--morv-accent)] hover:text-white"
            >
              <User className="h-3.5 w-3.5" />
              Profile
            </Link>
          </div>
        </div>
        <p className="mt-3 max-w-xl font-mono text-xs leading-relaxed text-[#888]">
          Integrity Guard, Collective Memory, Base MCP tools, and B20 — one conversation. Wallets and API keys are on{' '}
          <Link href="/profile" className="text-[var(--morv-accent)] hover:underline">
            Profile
          </Link>
          .
        </p>

        {error && (
          <p className="mt-4 border border-red-900/50 bg-red-950/30 px-4 py-2 font-mono text-xs text-red-300">
            {error}
          </p>
        )}

        <section className="mt-8">
          <MorvUnifiedAgent
            apiKey={apiKey}
            balance={balance}
            onBalanceChange={(b) => setBalance(b)}
            initialPrompt={initialPrompt}
          />
        </section>
      </main>
    </div>
  );
}
