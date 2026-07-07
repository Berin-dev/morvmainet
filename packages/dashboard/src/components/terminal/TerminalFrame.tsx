'use client';

import type { ReactNode } from 'react';

export function TerminalFrame({
  title,
  meta,
  footer,
  children,
  className = '',
}: {
  title?: string;
  meta?: string;
  footer?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`morv-terminal-frame ${className}`}>
      {(title || meta) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222] bg-[#0a0a0a] px-3 py-2 font-mono text-[10px] uppercase tracking-wider text-[#666]">
          <span className="text-[var(--morv-accent)]">{title ?? 'MORV.SHELL'}</span>
          {meta && <span>{meta}</span>}
        </div>
      )}
      <div className="p-4 font-mono text-sm">{children}</div>
      {footer && (
        <div className="border-t border-[#222] bg-[#0a0a0a] px-3 py-2 font-mono text-[10px] text-[#555]">{footer}</div>
      )}
    </div>
  );
}

export function TerminalStatusBar({ items }: { items: string[] }) {
  return (
    <div className="mb-4 flex flex-wrap gap-x-4 gap-y-1 border border-[#222] bg-[#0a0a0a] px-3 py-2 font-mono text-[10px] uppercase tracking-wider text-[#666]">
      {items.map((item) => (
        <span key={item}>
          <span className="text-[var(--morv-accent)]">▸</span> {item}
        </span>
      ))}
    </div>
  );
}
