'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Bot, Loader2 } from 'lucide-react';
import { MorvNav } from '@/components/MorvNav';
import { DashboardSidebar } from '@/components/DashboardSidebar';
import { AgentWalletCard } from '@/components/AgentWalletCard';
import { McpHubCatalog } from '@/components/mcp/McpHubCatalog';
import { useMorvAuth } from '@/hooks/useMorvAuth';
import {
  fetchBaseMcpCatalog,
  fetchBaseMcpStatus,
  MorvApiError,
  type BaseMcpPlugin,
  type MorvCatalogTool,
} from '@/lib/morv-api';

export default function McpHubPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { ready, authenticated, syncing, apiKey } = useMorvAuth();
  const [baseMcpBanner, setBaseMcpBanner] = useState('');

  const [plugins, setPlugins] = useState<BaseMcpPlugin[]>([]);
  const [morvTools, setMorvTools] = useState<MorvCatalogTool[]>([]);
  const [baseConnected, setBaseConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const flag = searchParams.get('base_mcp');
    if (flag === 'connected') setBaseMcpBanner('Agent Wallet connected — pick a tool below or ask in Agent chat.');
    if (flag === 'error') setBaseMcpBanner('Agent Wallet setup failed — try Allow again.');
  }, [searchParams]);

  useEffect(() => {
    if (!ready || syncing) return;
    if (!authenticated || !apiKey) {
      router.replace('/login?next=/mcp');
      return;
    }
    void loadData(apiKey);
  }, [ready, syncing, authenticated, apiKey, router]);

  async function loadData(key: string) {
    setLoading(true);
    setError('');
    try {
      const [catalog, status] = await Promise.all([fetchBaseMcpCatalog(), fetchBaseMcpStatus(key)]);
      setPlugins(catalog.plugins ?? []);
      setMorvTools(catalog.tools ?? []);
      setBaseConnected(status.connected);
    } catch (err) {
      setError(err instanceof MorvApiError ? err.message : String(err));
      if (err instanceof MorvApiError && err.status === 401) router.replace('/login?next=/mcp');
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

      <main className="mx-auto max-w-6xl px-5 pb-20 pt-24 md:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="morv-section-tag">MCP Hub</p>
            <h1 className="font-sans text-[clamp(28px,4vw,40px)] font-black uppercase tracking-tight leading-tight">
              Tools
              <br />
              <span className="text-[var(--morv-accent)]">on Base.</span>
            </h1>
            <p className="mt-3 max-w-2xl font-mono text-xs leading-relaxed text-[#888]">
              Browse Base MCP tools and Morv-native tools. Platform access is free — onchain actions use your
              Agent Wallet (you approve each write).
            </p>
          </div>
          <Link href="/agents" className="morv-btn-fill inline-flex items-center gap-2 px-5 py-2.5 text-[10px]">
            <Bot className="h-4 w-4" />
            Morv Agent
          </Link>
        </div>

        {baseMcpBanner && (
          <p className="mt-4 border border-[var(--morv-accent)]/30 bg-[var(--morv-accent)]/5 px-4 py-2 font-mono text-xs text-[#ccc]">
            {baseMcpBanner}
          </p>
        )}

        {error && (
          <p className="mt-4 border border-red-900/50 bg-red-950/30 px-4 py-2 font-mono text-xs text-red-300">
            {error}
          </p>
        )}

        <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_260px]">
          <section className="space-y-6">
            <McpHubCatalog
              apiKey={apiKey}
              plugins={plugins}
              morvTools={morvTools}
              baseConnected={baseConnected}
            />
          </section>

          <DashboardSidebar tools={[]}>
            <AgentWalletCard apiKey={apiKey} onStatusChange={setBaseConnected} />
          </DashboardSidebar>
        </div>
      </main>
    </div>
  );
}
