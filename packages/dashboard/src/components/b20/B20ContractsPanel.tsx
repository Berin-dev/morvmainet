'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { B20PageShell } from '@/components/b20/B20PageShell';
import { B20_PRECOMPILES } from '@/lib/b20-client';
import { fetchB20Launchpad } from '@/lib/morv-api';

const STACK_LABELS = [
  ['MorvB20Launchpad', 'factory'],
  ['MorvLaunchpadHookDynamicFee', 'hook'],
  ['MorvLpLocker', 'locker'],
  ['MorvFeeLocker', 'feeLocker'],
  ['MorvVault', 'vault'],
  ['MorvAirdrop', 'airdrop'],
  ['MorvDevBuy', 'devBuy'],
  ['MorvMev2BlockDelay', 'mevModule'],
] as const;

export function B20ContractsPanel() {
  const [stack, setStack] = useState<Record<string, string> | null>(null);
  const [deployed, setDeployed] = useState(false);

  useEffect(() => {
    void fetchB20Launchpad('mainnet').then((r) => {
      setDeployed(r.deployed);
      setStack(r.stack);
    });
  }, []);

  return (
    <B20PageShell
      tag="B20 · Contracts"
      title="Mainnet contracts"
      description="Morv launchpad on Base mainnet (chain 8453). Set addresses via MORV_B20_LAUNCHPAD_* env after forge deploy."
    >
      <div
        className={`border px-4 py-3 font-mono text-xs ${
          deployed
            ? 'border-emerald-500/30 bg-emerald-500/5 text-emerald-300/90'
            : 'border-amber-500/30 bg-amber-500/5 text-amber-300/90'
        }`}
      >
        Status: {deployed ? 'configured on morv-api' : 'not configured — redeploy with Deploy.s.sol then set env'}
      </div>

      <div className="mt-6 space-y-2">
        <p className="font-mono text-[10px] uppercase text-[#555]">Base precompiles</p>
        {[
          ['B20 Factory', B20_PRECOMPILES.FACTORY],
          ['Activation Registry', B20_PRECOMPILES.ACTIVATION],
        ].map(([label, addr]) => (
          <div key={label} className="flex flex-wrap items-baseline justify-between gap-2 border border-[#222] px-3 py-2">
            <span className="font-mono text-[10px] text-[#888]">{label}</span>
            <a
              href={`https://basescan.org/address/${addr}`}
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-[10px] text-[var(--morv-accent)] hover:underline"
            >
              {addr}
            </a>
          </div>
        ))}
      </div>

      <div className="mt-8 space-y-2">
        <p className="font-mono text-[10px] uppercase text-[#555]">Morv launchpad (Deploy.s.sol)</p>
        {STACK_LABELS.map(([label, key]) => {
          const addr = stack?.[key];
          return (
            <div key={label} className="flex flex-wrap items-baseline justify-between gap-2 border border-[#222] px-3 py-2">
              <span className="font-mono text-[10px] text-[#888]">{label}</span>
              {addr ? (
                <a
                  href={`https://basescan.org/address/${addr}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-mono text-[10px] text-[var(--morv-accent)] hover:underline"
                >
                  {addr}
                </a>
              ) : (
                <span className="font-mono text-[10px] text-[#555]">—</span>
              )}
            </div>
          );
        })}
      </div>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/b20/launchpad" className="morv-btn-fill px-4 py-2 text-[10px]">
          Launch a token
        </Link>
        <Link href="/b20/status" className="morv-btn-ghost border border-[#333] px-4 py-2 text-[10px]">
          Check Beryl status
        </Link>
      </div>
    </B20PageShell>
  );
}
