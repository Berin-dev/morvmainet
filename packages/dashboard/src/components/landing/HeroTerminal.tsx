'use client';

import { useEffect, useRef, useState } from 'react';

type Line = { type: 'dim' | 'in' | 'out' | 'ok' | 'code'; text: string };

const BOOT: Line[] = [
  { type: 'dim', text: 'morv.run · Base 8453 · Agent Wallet ready' },
  { type: 'code', text: 'morv agent session --parallel' },
  { type: 'ok', text: '✓ Integrity Guard · Collective Memory · online' },
];

const SCENARIOS: Line[][] = [
  [
    { type: 'in', text: '@morvlabs swap 10 USDC → ETH' },
    { type: 'out', text: 'route → Base MCP · @KyberNetwork' },
    { type: 'out', text: 'execute · web_request · quote' },
    { type: 'out', text: 'AgentGuard · $4.20 · daily $200 ok' },
    { type: 'ok', text: '→ approve send_calls in Agent Wallet' },
  ],
  [
    { type: 'in', text: 'create nft from image on tweet' },
    { type: 'out', text: 'route → Base MCP · @flaunchgg' },
    { type: 'out', text: 'x402 · USDC settle · Base' },
    { type: 'out', text: 'AgentGuard · per-tx $50 ok' },
    { type: 'ok', text: '→ approval URL ready' },
  ],
  [
    { type: 'in', text: 'check this token claim for manipulation' },
    { type: 'out', text: 'route → Integrity Guard (free · parallel)' },
    { type: 'ok', text: '→ verdict: weak evidence · no onchain tx' },
  ],
  [
    { type: 'in', text: 'deploy B20 token on Sepolia' },
    { type: 'out', text: 'route → B20 shell · morv-b20' },
    { type: 'out', text: 'AgentGuard · deploy policy ok' },
    { type: 'ok', text: '→ sign deploy in Agent Wallet' },
  ],
];

const CLS: Record<Line['type'], string> = {
  dim: 'text-[#666]',
  code: 'text-[#ccc]',
  in: 'text-white',
  out: 'text-[#aaa]',
  ok: 'text-[var(--morv-accent)]',
};

export function HeroTerminal() {
  const [lines, setLines] = useState<Line[]>([]);
  const [scenario, setScenario] = useState(0);
  const [lineIdx, setLineIdx] = useState(0);
  const [phase, setPhase] = useState<'boot' | 'run'>('boot');
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (phase === 'boot') {
      if (lineIdx >= BOOT.length) {
        setPhase('run');
        setLineIdx(0);
        return;
      }
      const t = setTimeout(() => {
        setLines((prev) => [...prev, BOOT[lineIdx]!]);
        setLineIdx((i) => i + 1);
      }, 320);
      return () => clearTimeout(t);
    }

    const script = SCENARIOS[scenario % SCENARIOS.length]!;
    if (lineIdx >= script.length) {
      const t = setTimeout(() => {
        setLines((prev) => [...prev, { type: 'dim', text: '— — —' }]);
        setScenario((s) => (s + 1) % SCENARIOS.length);
        setLineIdx(0);
      }, 1400);
      return () => clearTimeout(t);
    }

    const t = setTimeout(() => {
      setLines((prev) => [...prev.slice(-24), script[lineIdx]!]);
      setLineIdx((i) => i + 1);
    }, 480);
    return () => clearTimeout(t);
  }, [phase, lineIdx, scenario]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [lines]);

  return (
    <div className="morv-terminal-frame w-full max-w-xl text-left">
      <div className="flex items-center justify-between border-b border-[#222] bg-[#0a0a0a] px-3 py-2 font-mono text-[10px] uppercase tracking-wider">
        <span className="text-[var(--morv-accent)]">MORV AGENT SHELL</span>
        <span className="flex items-center gap-1.5 text-[#555]">
          <span className="flow-live-dot h-1.5 w-1.5 rounded-full bg-[var(--morv-accent)]" />
          live
        </span>
      </div>
      <div ref={scrollRef} className="h-[280px] overflow-y-auto p-4 font-mono text-[11px] leading-relaxed md:text-xs">
        {lines.map((line, i) => (
          <p key={i} className={CLS[line.type]}>
            {line.type === 'code' ? '> ' : line.type === 'in' ? '❯ ' : line.type === 'out' ? '  ' : ''}
            {line.text}
          </p>
        ))}
        <p className="mt-1">
          <span className="text-[var(--morv-accent)]">❯ </span>
          <span className="inline-block h-3.5 w-2 animate-pulse bg-[var(--morv-accent)]" />
        </p>
      </div>
      <div className="border-t border-[#222] bg-[#0a0a0a] px-3 py-2 font-mono text-[10px] text-[#444]">
        req → Morv Agent → MCP · B20 · guard → result
      </div>
    </div>
  );
}
