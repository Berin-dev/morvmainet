'use client';

import { useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';

export const MORV_TOKEN_CA = '0xa88c82e8e9aec2cb3340e2d6202b834b71d7a3db6b121c8853c832a626278614';

export const MORV_DEXSCREENER_URL = `https://dexscreener.com/base/${MORV_TOKEN_CA}`;

export function MorvTokenBar() {
  const [copied, setCopied] = useState(false);

  async function copyCa() {
    try {
      await navigator.clipboard.writeText(MORV_TOKEN_CA);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="flex w-full flex-col gap-2 border border-[#333] bg-[#0d0d0d] px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[10px] uppercase tracking-wide">
          <span className="font-bold text-[var(--morv-accent)]">$MORV</span>
          <span className="text-[#555]">·</span>
          <span className="text-[#666]">CA</span>
        </div>
        <div className="flex min-w-0 items-start gap-2">
          <a
            href={MORV_DEXSCREENER_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="min-w-0 flex-1 break-all font-mono text-[10px] leading-relaxed text-[#ccc] underline decoration-[#444] underline-offset-2 transition hover:text-[var(--morv-accent)] hover:decoration-[var(--morv-accent)] sm:text-[11px]"
          >
            {MORV_TOKEN_CA}
          </a>
          <button
            type="button"
            onClick={() => void copyCa()}
            className="inline-flex shrink-0 items-center gap-1 border border-[#333] px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-[#aaa] transition hover:border-[var(--morv-accent)] hover:text-[var(--morv-accent)]"
            aria-label="Copy contract address"
            title={copied ? 'Copied' : 'Copy CA'}
          >
            {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
            {copied ? 'OK' : 'Copy'}
          </button>
        </div>
      </div>
      <a
        href={MORV_DEXSCREENER_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex shrink-0 items-center justify-center gap-1 self-start border border-[#333] px-2 py-1 font-mono text-[9px] uppercase tracking-wider text-[#aaa] transition hover:border-morv-orange hover:text-morv-orange sm:self-center"
      >
        DEX
        <ExternalLink className="h-3 w-3" />
      </a>
    </div>
  );
}
