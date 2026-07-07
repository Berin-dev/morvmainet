'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ExternalLink, Loader2 } from 'lucide-react';
import { MorvNav, MorvFooter } from '@/components/MorvNav';
import { B20_PRIMARY_CARD, B20_SECONDARY_CARDS } from '@/lib/b20-features';
import { fetchB20Networks, fetchB20Wallet, fetchB20Launchpad } from '@/lib/morv-api';

function FeatureCard({
  card,
  large,
}: {
  card: (typeof B20_SECONDARY_CARDS)[number] | typeof B20_PRIMARY_CARD;
  large?: boolean;
}) {
  const Icon = card.icon;
  const external = card.href.startsWith('http');

  const inner = (
    <>
      <div className="flex items-start justify-between gap-3">
        <div
          className={`flex items-center justify-center border ${
            large ? 'h-12 w-12' : 'h-10 w-10'
          } ${
            card.accent
              ? 'border-[var(--morv-accent)]/40 bg-[var(--morv-accent)]/10 text-[var(--morv-accent)]'
              : 'border-[#333] bg-[#0a0a0a] text-[#aaa]'
          }`}
        >
          <Icon className={large ? 'h-6 w-6' : 'h-5 w-5'} />
        </div>
        <span className="font-mono text-[9px] uppercase text-[#555]">{card.tag}</span>
      </div>
      <h2
        className={`mt-4 font-sans font-bold uppercase tracking-wide text-white ${
          large ? 'text-base' : 'text-sm'
        }`}
      >
        {card.title}
      </h2>
      <p className={`mt-2 font-mono leading-relaxed text-[#777] ${large ? 'text-xs' : 'text-[11px]'}`}>
        {card.description}
      </p>
      {large && (
        <span className="mt-4 inline-flex items-center gap-1 font-mono text-[10px] text-[var(--morv-accent)]">
          Open launchpad <ArrowRight className="h-3.5 w-3.5" />
        </span>
      )}
      {external && !large && (
        <span className="mt-3 inline-flex items-center gap-1 font-mono text-[10px] text-[#666]">
          Open <ExternalLink className="h-3 w-3" />
        </span>
      )}
    </>
  );

  const className = `group block border p-5 transition hover:border-[var(--morv-accent)]/50 hover:bg-[var(--morv-accent)]/[0.03] ${
    card.accent ? 'border-[var(--morv-accent)]/25' : 'border-[#222]'
  } ${large ? 'sm:col-span-2' : ''}`;

  if (external) {
    return (
      <a href={card.href} target="_blank" rel="noopener noreferrer" className={className}>
        {inner}
      </a>
    );
  }

  return (
    <Link href={card.href} className={className}>
      {inner}
    </Link>
  );
}

export function B20Hub() {
  const [loading, setLoading] = useState(true);
  const [berylLive, setBerylLive] = useState(false);
  const [walletEth, setWalletEth] = useState<string | null>(null);
  const [walletConfigured, setWalletConfigured] = useState(false);
  const [factoryAddr, setFactoryAddr] = useState<string | null>(null);

  useEffect(() => {
    void Promise.all([fetchB20Networks(), fetchB20Wallet('mainnet'), fetchB20Launchpad('mainnet')])
      .then(([nets, wallet, launchpad]) => {
        setBerylLive(Boolean(nets.activation?.mainnet.berylLive));
        setWalletConfigured(wallet.configured);
        setWalletEth(wallet.wallet?.eth ?? null);
        setFactoryAddr(launchpad.factory);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-morv-bg text-white">
      <MorvNav />
      <main className="mx-auto max-w-5xl px-5 pb-24 pt-[72px] md:px-8">
        <p className="morv-section-tag">B20 · Base mainnet</p>
        <h1 className="font-sans text-[clamp(28px,4vw,44px)] font-black uppercase leading-tight text-white">
          B20
          <span className="text-[var(--morv-accent)]"> hub</span>
        </h1>
        <p className="mt-3 max-w-2xl font-mono text-xs leading-relaxed text-[#888]">
          Launch trade-ready tokens with Morv launchpad (pool + locked LP in one tx). Use token-only deploy when you
          need a plain B20 without a market. Beryl activation required for writes — check status below.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          {loading ? (
            <span className="inline-flex items-center gap-2 font-mono text-xs text-[#666]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Checking mainnet…
            </span>
          ) : (
            <>
              <span
                className={`border px-3 py-1.5 font-mono text-[10px] uppercase ${
                  berylLive
                    ? 'border-emerald-500/40 text-emerald-400'
                    : 'border-amber-500/30 text-amber-400'
                }`}
              >
                Beryl {berylLive ? 'live' : 'pending activation'}
              </span>
              <span className="border border-[#333] px-3 py-1.5 font-mono text-[10px] uppercase text-[#888]">
                Chain 8453
              </span>
              {factoryAddr ? (
                <span className="border border-[#333] px-3 py-1.5 font-mono text-[10px] uppercase text-[#888]">
                  MorvB20Launchpad {factoryAddr.slice(0, 10)}…
                </span>
              ) : (
                <span className="border border-amber-500/30 px-3 py-1.5 font-mono text-[10px] uppercase text-amber-400">
                  Launchpad not configured
                </span>
              )}
              {walletConfigured ? (
                <span className="border border-[var(--morv-accent)]/30 px-3 py-1.5 font-mono text-[10px] uppercase text-[var(--morv-accent)]">
                  Wallet {walletEth} ETH
                </span>
              ) : (
                <span className="border border-[#333] px-3 py-1.5 font-mono text-[10px] uppercase text-[#666]">
                  Read-only — set MORV_B20_PRIVATE_KEY for writes
                </span>
              )}
            </>
          )}
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2">
          <FeatureCard card={B20_PRIMARY_CARD} large />
          {B20_SECONDARY_CARDS.map((card) => (
            <FeatureCard key={card.id} card={card} />
          ))}
        </div>
      </main>
      <MorvFooter />
    </div>
  );
}
