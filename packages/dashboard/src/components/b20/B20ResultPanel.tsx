'use client';

type Line = { type: 'ok' | 'err' | 'dim' | 'cmd'; text: string };

type Props = {
  lines: Line[];
  busy?: boolean;
};

export function B20ResultPanel({ lines, busy }: Props) {
  if (!lines.length && !busy) return null;

  return (
    <div className="mt-6 border border-[#222] bg-black/40 p-4">
      <p className="mb-2 font-mono text-[10px] uppercase text-[#555]">Output</p>
      <div className="max-h-64 space-y-1 overflow-y-auto font-mono text-xs leading-relaxed">
        {busy && <p className="text-[var(--morv-accent)]">Processing…</p>}
        {lines.map((line, i) => (
          <p
            key={`${i}-${line.text.slice(0, 12)}`}
            className={
              line.type === 'cmd'
                ? 'text-[#fbbf24]'
                : line.type === 'err'
                  ? 'text-red-400'
                  : line.type === 'dim'
                    ? 'text-[#666]'
                    : 'text-[#9ef0c9]'
            }
          >
            {line.text}
          </p>
        ))}
      </div>
    </div>
  );
}
