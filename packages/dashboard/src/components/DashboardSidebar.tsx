'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Terminal } from 'lucide-react';
import type { MarketplaceTool } from '@/lib/morv-api';

type Props = {
  apiKey?: string;
  balance?: number | null;
  tools: MarketplaceTool[];
  onBalanceChange?: (b: number) => void;
  children?: ReactNode;
};

export function DashboardSidebar({ tools, children }: Props) {
  return (
    <aside className="space-y-4">
      {children}
      <Link
        href="/b20"
        className="morv-card block p-5 no-underline transition-colors hover:border-[var(--morv-accent)]"
      >
        <div className="mb-2 flex items-center justify-between">
          <p className="flex items-center gap-2 text-sm font-semibold text-white">
            <Terminal className="h-4 w-4 text-[var(--morv-accent)]" />
            Morv-B20
          </p>
          <ArrowUpRight className="h-4 w-4 text-[#666]" />
        </div>
        <p className="text-xs text-[#888]">Base native tokens — guided terminal</p>
      </Link>
      {tools.length > 0 && (
        <div className="morv-card p-5">
          <p className="mb-3 text-sm font-semibold text-white">Morv tools</p>
          <ul className="space-y-2 text-xs">
            {tools.slice(0, 6).map((t) => (
              <li key={t.id} className="font-mono text-[#888]">
                {t.name}
              </li>
            ))}
          </ul>
        </div>
      )}
    </aside>
  );
}
