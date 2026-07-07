'use client';

import Link from 'next/link';
import { PROJECTS } from '@/lib/landing-data';
import { NEW_USER_CREDIT_USD } from '@/lib/feature-flags';

export function ProjectScrollBelt() {
  const items = [...PROJECTS, ...PROJECTS];

  return (
    <div className="mt-12 w-full max-w-full overflow-x-hidden pb-2">
      <p className="mb-5 text-center font-mono text-xs uppercase tracking-[0.1em] text-[#666]">
        What developers build with Morv
        <span className="mt-1 block text-[10px] normal-case tracking-normal text-[#888]">
          Sign in — ${NEW_USER_CREDIT_USD} free credit for new accounts
        </span>
      </p>
      <div className="relative w-full overflow-hidden">
        <div className="belt-track flex w-max animate-belt-scroll gap-3 will-change-transform hover:[animation-play-state:paused]">
        {items.map((p, i) => {
          const Icon = p.icon;
          return (
            <Link
              key={`${p.demoId}-${i}`}
              href={p.href ?? '/login'}
              className="group relative w-[280px] shrink-0 overflow-hidden border border-[#333] bg-[#0d0d0d] p-5 text-left no-underline transition hover:border-[#555]"
            >
              <div className="absolute inset-x-0 top-0 h-0.5 scale-x-0 bg-[var(--morv-accent)] transition group-hover:scale-x-100" />
              <Icon className="mb-3 h-6 w-6 text-[var(--morv-accent)]" strokeWidth={1.75} />
              <p className="mb-1 text-sm font-bold uppercase tracking-tight text-white">{p.name}</p>
              <p className="mb-3 text-[12px] leading-relaxed text-[#888]">{p.desc}</p>
              <div className="flex flex-wrap gap-1.5">
                {p.tags.map((t) => (
                  <span
                    key={t}
                    className="rounded-full border border-[#222] bg-[#151515] px-2 py-0.5 font-mono text-[10px] text-[#666]"
                  >
                    {t}
                  </span>
                ))}
              </div>
            </Link>
          );
        })}
        </div>
      </div>
    </div>
  );
}
