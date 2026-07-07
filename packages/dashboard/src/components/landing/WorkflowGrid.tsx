'use client';

import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { WORKFLOWS } from '@/lib/landing-data';

export function WorkflowGrid() {
  return (
    <div className="mt-10 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {WORKFLOWS.map((w) => {
        const Icon = w.icon;
        return (
          <div key={w.id} className="morv-card flex flex-col p-4">
            <div className="mb-2 flex items-center justify-between">
              <Icon className="h-5 w-5 text-[var(--morv-accent)]" strokeWidth={1.75} />
              <span
                className={`rounded px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase ${
                  w.tier === 'free' ? 'bg-[var(--morv-accent)]/10 text-[var(--morv-accent)]' : 'bg-morv-orange/15 text-morv-orange'
                }`}
              >
                {w.tier}
              </span>
            </div>
            <p className="text-sm font-semibold text-white">{w.title}</p>
            <p className="mt-1.5 flex-1 text-[12px] leading-relaxed text-[#888]">{w.desc}</p>
            <pre className="mt-3 overflow-x-auto border border-[#222] bg-black p-2.5 font-mono text-[10px] leading-relaxed text-[#aaa]">
              {w.cli}
            </pre>
            <Link
              href={w.href}
              className="mt-3 inline-flex items-center gap-1 font-mono text-[10px] uppercase tracking-wider text-[var(--morv-accent)] hover:underline"
            >
              {w.href.startsWith('/') ? 'Open in console' : 'Run in console'}
              <ArrowUpRight className="h-3 w-3" />
            </Link>
          </div>
        );
      })}
    </div>
  );
}
