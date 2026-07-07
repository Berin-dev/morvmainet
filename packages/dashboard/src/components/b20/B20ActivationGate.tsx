'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { fetchB20Networks } from '@/lib/morv-api';
import {
  formatActivationCountdown,
  formatActivationScheduleLabel,
  padCountdownUnit,
  type ActivationCountdown,
} from '@/lib/b20-activation-schedule';

const POLL_MS = 30_000;

function CountdownUnit({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <span className="min-w-[2.5rem] border border-[#333] bg-[#0a0a0a]/90 px-1.5 py-2 text-center font-mono text-lg font-bold tabular-nums text-white sm:min-w-[2.75rem] sm:text-xl">
        {value}
      </span>
      <span className="font-mono text-[8px] uppercase tracking-wider text-[#666]">{label}</span>
    </div>
  );
}

function CountdownDisplay({ countdown }: { countdown: ActivationCountdown }) {
  return (
    <div className="flex items-start justify-center gap-1.5 sm:gap-2">
      <CountdownUnit label="d" value={padCountdownUnit(countdown.days)} />
      <span className="mt-2 font-mono text-base text-[#555]">:</span>
      <CountdownUnit label="h" value={padCountdownUnit(countdown.hours)} />
      <span className="mt-2 font-mono text-base text-[#555]">:</span>
      <CountdownUnit label="m" value={padCountdownUnit(countdown.minutes)} />
      <span className="mt-2 font-mono text-base text-[#555]">:</span>
      <CountdownUnit label="s" value={padCountdownUnit(countdown.seconds)} />
    </div>
  );
}

export function B20ActivationGate({ children }: { children: React.ReactNode }) {
  const [locked, setLocked] = useState(true);
  const [checking, setChecking] = useState(true);
  const [countdown, setCountdown] = useState<ActivationCountdown>(() => formatActivationCountdown());

  useEffect(() => {
    let cancelled = false;

    async function check() {
      try {
        const nets = await fetchB20Networks();
        if (!cancelled) {
          setLocked(!nets.activation?.mainnet.berylLive);
        }
      } catch {
        if (!cancelled) setLocked(true);
      } finally {
        if (!cancelled) setChecking(false);
      }
    }

    void check();
    const id = setInterval(() => void check(), POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  useEffect(() => {
    if (!locked) return;
    const id = setInterval(() => setCountdown(formatActivationCountdown()), 1000);
    return () => clearInterval(id);
  }, [locked]);

  if (!locked) {
    return <>{children}</>;
  }

  return (
    <div className="relative">
      <div aria-hidden className="pointer-events-none select-none blur-sm brightness-[0.82]">
        {children}
      </div>

      <div
        className="fixed inset-0 z-[900] bg-black/20 backdrop-blur-sm"
        aria-hidden
      />

      <div className="pointer-events-none fixed inset-0 z-[901] flex items-center justify-center p-4">
        <div
          className="pointer-events-auto w-full max-w-[17rem] border border-[var(--morv-accent)]/30 bg-[#0a0a0a]/85 px-4 py-4 shadow-lg backdrop-blur-md sm:max-w-xs"
          role="status"
          aria-live="polite"
          aria-label="B20 mainnet activation countdown"
        >
          <p className="text-center font-mono text-[9px] uppercase tracking-wider text-[#666]">
            B20 mainnet · locked
          </p>

          <div className="mt-3">
            {checking ? (
              <div className="flex items-center justify-center gap-2 py-3 font-mono text-[10px] text-[#666]">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Checking Beryl…
              </div>
            ) : countdown.past ? (
              <p className="py-2 text-center font-mono text-[10px] leading-relaxed text-amber-400/90">
                Activation window open — waiting for on-chain Beryl
              </p>
            ) : (
              <CountdownDisplay countdown={countdown} />
            )}
          </div>

          <p className="mt-3 text-center font-mono text-[9px] leading-relaxed text-[#555]">
            {formatActivationScheduleLabel()}
          </p>

          <Link
            href="/dashboard"
            className="mt-3 flex items-center justify-center gap-1.5 font-mono text-[9px] uppercase text-[#777] transition hover:text-[var(--morv-accent)]"
          >
            <ArrowLeft className="h-3 w-3" />
            Back to Morv
          </Link>
        </div>
      </div>
    </div>
  );
}