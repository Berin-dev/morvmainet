'use client';

import { Copy } from 'lucide-react';
import type { MorvAddressProfile } from '@/lib/morv-api';

function copyAddress(address: string) {
  void navigator.clipboard.writeText(address);
}

export function MorvAddressIdentity({
  profile,
  role,
}: {
  profile: MorvAddressProfile;
  role?: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="h-9 w-9 shrink-0 overflow-hidden rounded-full border border-[#333] bg-[#111]">
        {profile.avatarUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={profile.avatarUrl} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center font-mono text-[10px] text-[#555]">
            {profile.address.slice(2, 4).toUpperCase()}
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        {role && <p className="font-mono text-[9px] uppercase text-[#555]">{role}</p>}
        <p className="truncate font-mono text-xs font-semibold text-white">{profile.label}</p>
        <button
          type="button"
          onClick={() => copyAddress(profile.address)}
          className="mt-0.5 inline-flex items-center gap-1 font-mono text-[10px] text-[#666] hover:text-[var(--morv-accent)]"
        >
          {profile.address.slice(0, 6)}…{profile.address.slice(-4)}
          <Copy className="h-3 w-3" />
        </button>
      </div>
    </div>
  );
}

function fmtUsd(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(2)}K`;
  return `$${n.toFixed(2)}`;
}

function fmtPct(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return `${n > 0 ? '+' : ''}${n.toFixed(2)}%`;
}

export function pctClass(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n) || n === 0) return 'text-[#666]';
  return n > 0 ? 'text-emerald-400' : 'text-red-400';
}

export { fmtUsd, fmtPct };
