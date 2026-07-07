'use client';

import { useState } from 'react';
import { ExternalLink, Play } from 'lucide-react';
import type { AgentRunResponse } from '@/lib/morv-api';

function hostFromUrl(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url.slice(0, 48);
  }
}

export function StructuredAgentResult({
  data,
  onInvoke,
  invokingUrl,
}: {
  data: AgentRunResponse;
  onInvoke?: (svc: { resource: string; priceUsd: string | null }) => void;
  invokingUrl?: string | null;
}) {
  const s = data.structured;
  if (!s) return null;

  if (s.kind === 'agent') {
    return (
      <div className="space-y-4">
        <div className="rounded border border-[#222] bg-black p-4">
          <p className="font-mono text-[10px] uppercase text-[#666]">Agent answer</p>
          <div className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-[#ddd]">{data.answer}</div>
        </div>
        <div className="flex flex-wrap gap-2">
          {s.mode === 'mcp' && (
            <span className="rounded border border-[var(--morv-accent)]/30 bg-[var(--morv-accent)]/10 px-2 py-1 font-mono text-[9px] uppercase text-[var(--morv-accent)]">
              MCP · {s.mcpTool ?? 'tool'}
            </span>
          )}
          {data.model && (
            <span className="rounded border border-[#333] px-2 py-1 font-mono text-[9px] uppercase text-[#888]">
              {data.model.provider} · {data.model.model}
            </span>
          )}
          {s.mode === 'http' && (
            <span className="rounded border border-[#333] px-2 py-1 font-mono text-[9px] uppercase text-[#888]">
              HTTP fallback
            </span>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded border border-[#222] bg-[#0a0a0a] p-3">
            <p className="font-mono text-[10px] uppercase text-[#666]">Endpoint</p>
            <p className="mt-1 break-all font-mono text-xs text-white">{s.mcpEndpoint ?? s.serviceUrl}</p>
            {s.toolsListed && s.toolsListed.length > 0 && (
              <p className="mt-2 font-mono text-[10px] text-[#555]">
                Tools: {s.toolsListed.slice(0, 5).join(', ')}
                {s.toolsListed.length > 5 ? '…' : ''}
              </p>
            )}
          </div>
          <div className="rounded border border-[#222] bg-[#0a0a0a] p-3">
            <p className="font-mono text-[10px] uppercase text-[#666]">Charged</p>
            <p className="mt-1 font-mono text-lg text-[var(--morv-accent)]">${s.chargedUsd.toFixed(4)}</p>
            <p className="font-mono text-[10px] text-[#555]">HTTP {s.httpStatus}</p>
          </div>
        </div>
        {s.responsePreview && (
          <div className="rounded border border-[#222] bg-black p-4">
            <p className="font-mono text-[10px] uppercase text-[#666]">Tool output</p>
            <pre className="mt-2 max-h-[240px] overflow-y-auto whitespace-pre-wrap font-mono text-[11px] text-[#aaa]">
              {s.responsePreview}
            </pre>
          </div>
        )}
      </div>
    );
  }

  if (s.kind === 'market') {
    return (
      <div className="space-y-4">
        {data.answer && (
          <div className="rounded border border-[var(--morv-accent)]/20 bg-[var(--morv-accent)]/5 p-4">
            <p className="text-sm leading-relaxed text-[#ddd]">{data.answer}</p>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded border border-[#222] bg-black p-4">
            <p className="font-mono text-[10px] uppercase text-[#666]">ETH / USD</p>
            <p className="mt-1 font-mono text-3xl font-bold tabular-nums text-white">
              ${s.ethPrice.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </p>
            <p className="mt-1 font-mono text-[10px] text-[#555]">{s.ethSource}</p>
          </div>
          <div className="rounded border border-[#222] bg-black p-4">
            <p className="font-mono text-[10px] uppercase text-[#666]">Next step</p>
            <p className="mt-2 text-sm text-[#aaa]">
              Click <span className="text-[var(--morv-accent)]">Run agent</span> on any row to pay &amp; call that
              x402 API (~$0.01). Read-only scan — no wallet trade.
            </p>
          </div>
        </div>
        <ServiceTable
          services={s.services}
          title={`x402 APIs (${s.services.length})`}
          onInvoke={onInvoke}
          invokingUrl={invokingUrl}
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <p className="font-mono text-xs text-[#888]">
        Query <span className="text-white">{s.query}</span> · {s.count} results · {s.source}
      </p>
      <p className="text-xs text-[#666]">
        Browse free below. Click <span className="text-[var(--morv-accent)]">Run agent</span> — Morv pays x402 and
        returns AI summary here. No need to open external sites.
      </p>
      <ServiceTable
        services={s.services}
        title="x402 services"
        onInvoke={onInvoke}
        invokingUrl={invokingUrl}
      />
    </div>
  );
}

function ServiceTable({
  services,
  title,
  onInvoke,
  invokingUrl,
}: {
  services: Array<{ rank: number; resource: string; priceUsd: string | null; type: string }>;
  title: string;
  onInvoke?: (svc: { resource: string; priceUsd: string | null }) => void;
  invokingUrl?: string | null;
}) {
  if (!services.length) {
    return <p className="text-sm text-[#666]">No services returned. Try a different query.</p>;
  }

  return (
    <div className="overflow-hidden rounded border border-[#222]">
      <p className="border-b border-[#222] bg-[#0a0a0a] px-3 py-2 font-mono text-[10px] uppercase tracking-wider text-[#666]">
        {title}
      </p>
      <div className="max-h-[320px] overflow-y-auto">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-[#111] font-mono text-[10px] uppercase text-[#666]">
            <tr>
              <th className="px-3 py-2">#</th>
              <th className="px-3 py-2">Service</th>
              <th className="px-3 py-2">Price</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {services.map((svc) => (
              <tr key={`${svc.rank}-${svc.resource}`} className="border-t border-[#1a1a1a]">
                <td className="px-3 py-2.5 font-mono text-[#555]">{svc.rank}</td>
                <td className="px-3 py-2.5">
                  <p className="font-medium text-white">{hostFromUrl(svc.resource)}</p>
                  <p className="mt-0.5 max-w-[280px] truncate font-mono text-[10px] text-[#555]">{svc.resource}</p>
                </td>
                <td className="px-3 py-2.5 font-mono text-[var(--morv-accent)]">
                  {svc.priceUsd ? `$${svc.priceUsd}` : 'free'}
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    {onInvoke && (
                      <button
                        type="button"
                        disabled={invokingUrl === svc.resource}
                        onClick={() => onInvoke({ resource: svc.resource, priceUsd: svc.priceUsd })}
                        className="inline-flex items-center gap-1 border border-[var(--morv-accent)]/40 px-2 py-1 font-mono text-[9px] uppercase text-[var(--morv-accent)] hover:bg-[var(--morv-accent)]/10 disabled:opacity-50"
                      >
                        <Play className="h-3 w-3" />
                        {invokingUrl === svc.resource ? '…' : 'Run agent'}
                      </button>
                    )}
                    <a
                      href={svc.resource.startsWith('http') ? svc.resource : undefined}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex text-[#666] hover:text-[var(--morv-accent)]"
                      title="Open API docs (optional)"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function ScrapeResult({
  output,
}: {
  output: {
    url?: string;
    title?: string;
    content?: string;
    summary?: string;
    summaryLlm?: boolean;
    status?: number;
  };
}) {
  const [showRaw, setShowRaw] = useState(false);
  return (
    <div className="space-y-3 rounded border border-[#222] bg-black p-4">
      {output.summary ? (
        <div>
          <p className="font-mono text-[10px] uppercase text-[#666]">
            Summary{output.summaryLlm ? ' · AI' : ''}
          </p>
          <div className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-[#ddd]">{output.summary}</div>
        </div>
      ) : null}
      <div>
        <p className="font-mono text-[10px] uppercase text-[#666]">Source</p>
        <p className="mt-1 text-sm font-medium text-white">{output.title ?? '—'}</p>
        <a
          href={output.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 block break-all font-mono text-xs text-[var(--morv-accent)] hover:underline"
        >
          {output.url}
        </a>
      </div>
      {output.content && (
        <div>
          <button
            type="button"
            onClick={() => setShowRaw((v) => !v)}
            className="font-mono text-[10px] uppercase text-[#666] hover:text-[var(--morv-accent)]"
          >
            {showRaw ? 'Hide raw text' : 'Show raw text'}
          </button>
          {showRaw && (
            <p className="mt-2 max-h-[160px] overflow-y-auto text-xs leading-relaxed text-[#777]">
              {output.content}
            </p>
          )}
        </div>
      )}
      {output.status && <p className="font-mono text-[10px] text-[#555]">HTTP {output.status}</p>}
    </div>
  );
}
