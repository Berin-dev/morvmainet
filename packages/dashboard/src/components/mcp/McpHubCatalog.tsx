'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Bot, ExternalLink, Loader2, Play, Zap } from 'lucide-react';
import {
  callBaseMcpPlugin,
  type BaseMcpPlugin,
  type MorvCatalogTool,
  type ActionOutcomeView,
} from '@/lib/morv-api';
import { OutcomeCard } from '@/components/OutcomeCard';
import { formatAgentReplyForDisplay } from '@/lib/format-agent-reply';

const CATEGORY_LABELS: Record<string, string> = {
  all: 'All',
  defi: 'DeFi',
  trade: 'Trade',
  nft: 'NFT',
  deploy: 'Deploy',
  buy: 'Buy',
  ai: 'AI',
  morv: 'Morv Native',
  b20: 'B20',
};

type Props = {
  apiKey: string;
  plugins: BaseMcpPlugin[];
  morvTools: MorvCatalogTool[];
  baseConnected: boolean;
};

function normalizeUiText(text: string): string {
  return text.replace(/\bplugins\b/gi, 'tools').replace(/\bplugin\b/gi, 'tool');
}

function agentHref(prompt: string, pluginId?: string) {
  const q = new URLSearchParams({ q: prompt });
  if (pluginId) q.set('plugin', pluginId);
  return `/agents?${q.toString()}`;
}

export function McpHubCatalog({ apiKey, plugins, morvTools, baseConnected }: Props) {
  const [category, setCategory] = useState<string>('all');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [result, setResult] = useState<{
    id: string;
    text: string;
    approvalUrl?: string;
    outcome?: ActionOutcomeView;
  } | null>(null);
  const [error, setError] = useState('');
  const [needsWallet, setNeedsWallet] = useState(false);

  const tabs = useMemo(() => {
    const cats = new Set(plugins.map((p) => p.category).filter((c) => c !== 'wallet'));
    return ['all', ...Array.from(cats), 'morv', 'b20'];
  }, [plugins]);

  const filteredPlugins = useMemo(() => {
    if (category === 'all') return plugins;
    if (category === 'morv' || category === 'b20') return [];
    return plugins.filter((p) => p.category === category);
  }, [plugins, category]);

  const filteredMorv = useMemo(() => {
    if (category === 'b20') return [];
    if (category === 'all' || category === 'morv') return morvTools;
    return [];
  }, [morvTools, category]);

  async function runPlugin(plugin: BaseMcpPlugin) {
    if (!baseConnected) {
      setNeedsWallet(true);
      setError('Create your Agent Wallet first — tap **Allow — Connect Base Account** on Profile, then try again.');
      return;
    }
    setBusyId(plugin.id);
    setError('');
    setNeedsWallet(false);
    setResult(null);
    try {
      const prompt = plugin.examples[0] ?? `Help me with ${plugin.label}`;
      const res = await callBaseMcpPlugin(apiKey, plugin.id, prompt);
      if (res.needsAgentWallet) {
        setNeedsWallet(true);
        setError(normalizeUiText(res.error ?? 'Create your Agent Wallet first.'));
        return;
      }
      const text =
        normalizeUiText(res.friendlyMessage ?? '') ||
        'Done — open Morv Agent if you want a deeper explanation.';
      setResult({ id: plugin.id, text, approvalUrl: res.approvalUrl, outcome: res.outcome });
    } catch (e) {
      const errText = e instanceof Error ? e.message : String(e);
      setError(normalizeUiText(errText));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {tabs.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setCategory(id)}
            className={`border px-3 py-1.5 font-mono text-[10px] uppercase tracking-wider transition-colors ${
              category === id
                ? 'border-[var(--morv-accent)] bg-[var(--morv-accent)]/10 text-white'
                : 'border-[#333] text-[#888] hover:border-[#555] hover:text-white'
            }`}
          >
            {CATEGORY_LABELS[id] ?? id}
          </button>
        ))}
      </div>

      {category === 'b20' && (
        <div className="morv-card p-6">
          <p className="text-sm font-semibold text-white">B20 native tokens</p>
          <p className="mt-2 text-xs leading-relaxed text-[#888]">
            Deploy Beryl (B20) tokens on Base Sepolia — use the B20 terminal (testnet only).
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/agents?q=Deploy%20B20%20token" className="morv-btn-fill inline-flex items-center gap-2 px-4 py-2 text-[10px]">
              <Bot className="h-3.5 w-3.5" /> Deploy via Agent
            </Link>
            <Link href="/b20" className="morv-btn-ghost inline-flex items-center gap-2 px-4 py-2 text-[10px]">
              B20 terminal <ExternalLink className="h-3 w-3" />
            </Link>
          </div>
        </div>
      )}

      {(error || needsWallet) && (
        <p className="border border-amber-900/50 bg-amber-950/20 px-4 py-2 text-xs leading-relaxed text-amber-200">
          {normalizeUiText(error.replace(/\*\*/g, ''))}
        </p>
      )}

      {result && (
        <div className="space-y-3">
          {result.outcome?.approvalUrl && (
            <OutcomeCard
              outcome={result.outcome}
              prominent
              apiKey={apiKey}
              onOutcomeUpdate={(next) => setResult((r) => (r ? { ...r, outcome: next } : r))}
            />
          )}
          <div className="border border-[var(--morv-accent)]/30 bg-[#0a0a0a] p-4">
            <p className="mb-2 font-mono text-[10px] uppercase text-[var(--morv-accent)]">Result · {result.id}</p>
            <p className="text-sm leading-relaxed text-[#ddd]">
              {formatAgentReplyForDisplay(result.text, result.outcome)}
            </p>
          </div>
          {result.outcome && !result.outcome.approvalUrl && <OutcomeCard outcome={result.outcome} compact />}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {filteredPlugins.map((plugin) => (
          <article key={plugin.id} className="morv-card flex flex-col p-5">
            <div className="mb-2 flex items-start justify-between gap-2">
              <div>
                <p className="font-mono text-[10px] uppercase text-[var(--morv-accent)]">{plugin.handle}</p>
                <h3 className="text-sm font-semibold text-white">{plugin.label}</h3>
              </div>
              <span className="shrink-0 border border-[#333] px-2 py-0.5 font-mono text-[9px] uppercase text-[#666]">
                {plugin.category}
              </span>
            </div>
            <p className="flex-1 text-xs leading-relaxed text-[#888]">{plugin.description}</p>
            {plugin.notFor && plugin.notFor.length > 0 && (
              <p
                className="mt-2 font-mono text-[10px] leading-relaxed text-[#888]"
                title={`NOT for: ${plugin.notFor.join('; ')}`}
              >
                NOT for: <span className="text-[#aaa]">{plugin.notFor.slice(0, 3).join(' · ')}</span>
              </p>
            )}
            {plugin.examples[0] && (
              <p className="mt-2 font-mono text-[10px] text-[#555]">example: {plugin.examples[0]}</p>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busyId === plugin.id}
                onClick={() => void runPlugin(plugin)}
                className="morv-btn-fill inline-flex min-h-[36px] items-center gap-1.5 px-3 text-[10px]"
              >
                {busyId === plugin.id ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Play className="h-3.5 w-3.5" />
                )}
                Run
              </button>
              <Link
                href={agentHref(plugin.examples[0] ?? `Use ${plugin.label}`, plugin.id)}
                className="morv-btn-ghost inline-flex min-h-[36px] items-center gap-1.5 px-3 text-[10px]"
              >
                <Bot className="h-3.5 w-3.5" /> Agent
              </Link>
            </div>
            {plugin.requiresBaseAccount && !baseConnected && (
              <p className="mt-2 font-mono text-[9px] text-amber-400">Requires Agent Wallet</p>
            )}
          </article>
        ))}

        {filteredMorv.map((tool) => (
          <article key={tool.id} className="morv-card flex flex-col p-5">
            <div className="mb-2 flex items-center gap-2">
              <Zap className="h-4 w-4 text-[var(--morv-accent)]" />
              <h3 className="text-sm font-semibold text-white">{tool.name}</h3>
            </div>
            <p className="flex-1 text-xs leading-relaxed text-[#888]">{tool.description}</p>
            <p className="mt-2 font-mono text-[9px] text-[#6ee7b7]">Free · Morv hosted</p>
            <Link
              href={agentHref(`Use ${tool.name}: `)}
              className="morv-btn-ghost mt-4 inline-flex min-h-[36px] w-fit items-center gap-1.5 px-3 text-[10px]"
            >
              <Bot className="h-3.5 w-3.5" /> Open in Agent
            </Link>
          </article>
        ))}
      </div>

      {filteredPlugins.length === 0 && filteredMorv.length === 0 && category !== 'b20' && (
        <p className="font-mono text-xs text-[#666]">No tools in this category.</p>
      )}
    </div>
  );
}
