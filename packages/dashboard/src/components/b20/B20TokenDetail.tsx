'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, Copy, ExternalLink, Loader2 } from 'lucide-react';
import { MorvNav, MorvFooter } from '@/components/MorvNav';
import { MorvAddressIdentity } from '@/components/b20/MorvAddressIdentity';
import { B20TokenMarketHeader, B20TokenSwapPanel } from '@/components/b20/B20TokenSwapPanel';
import { fetchB20TokenDetail, type B20TokenDetailResponse } from '@/lib/morv-api';

const NETWORK = 'mainnet' as const;

export function B20TokenDetail({ address }: { address: string }) {
  const [data, setData] = useState<B20TokenDetailResponse | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    void fetchB20TokenDetail(address, NETWORK)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  }, [address]);

  const token = data?.token;
  const market = data?.market;
  const symbol = token?.symbol ?? 'TOKEN';
  const name = token?.name ?? 'Unknown token';

  return (
    <div className="min-h-screen bg-morv-bg text-white">
      <MorvNav />
      <main className="mx-auto max-w-6xl px-5 pb-24 pt-[72px] md:px-8">
        <Link
          href="/b20/token"
          className="mb-6 inline-flex items-center gap-2 font-mono text-[10px] uppercase text-[#666] hover:text-[var(--morv-accent)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to explorer
        </Link>

        {busy ? (
          <div className="flex justify-center py-20">
            <Loader2 className="h-6 w-6 animate-spin text-[#666]" />
          </div>
        ) : error ? (
          <p className="font-mono text-sm text-red-400">{error}</p>
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-6">
              <div className="flex items-start gap-4">
                <div className="h-16 w-16 overflow-hidden rounded-full border border-[#333] bg-[#111]">
                  {token?.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={token.image} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center font-mono text-sm text-[#555]">
                      B20
                    </div>
                  )}
                </div>
                <div>
                  <p className="font-mono text-[10px] uppercase text-[#555]">Discover · ${symbol}</p>
                  <h1 className="font-sans text-2xl font-bold text-white">{name}</h1>
                  <button
                    type="button"
                    onClick={() => void navigator.clipboard.writeText(address)}
                    className="mt-1 inline-flex items-center gap-1 font-mono text-[10px] text-[#666] hover:text-[var(--morv-accent)]"
                  >
                    {address.slice(0, 8)}…{address.slice(-6)}
                    <Copy className="h-3 w-3" />
                  </button>
                </div>
              </div>
              <B20TokenMarketHeader
                symbol={symbol}
                marketCap={market?.formatted?.marketCap ?? '—'}
                change24h={market?.formatted?.change24h ?? '—'}
                volume24h={market?.formatted?.volume24h ?? '—'}
              />
            </div>

            <div className="mt-8 grid gap-6 lg:grid-cols-[1fr_320px]">
              <div className="relative min-h-[420px] border border-[#222] bg-[#050505]">
                {market?.chartEmbedUrl ? (
                  <>
                    <iframe
                      title={`${symbol} chart`}
                      src={market.chartEmbedUrl}
                      className="h-[420px] w-full border-0"
                      allowFullScreen
                    />
                    <a
                      href={market.geckoUrl ?? 'https://www.geckoterminal.com/explore/base'}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="absolute bottom-2 right-3 font-mono text-[9px] text-[#555] hover:text-[var(--morv-accent)]"
                    >
                      Powered by GeckoTerminal ↗
                    </a>
                  </>
                ) : (
                  <div className="flex h-[420px] items-center justify-center font-mono text-xs text-[#555]">
                    Chart available after pool is indexed on GeckoTerminal
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <div className="border border-[#222] p-4">
                  <div className="mb-3 flex items-center gap-2">
                    <div className="h-10 w-10 overflow-hidden rounded-lg border border-[#333]">
                      {token?.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={token.image} alt="" className="h-full w-full object-cover" />
                      ) : null}
                    </div>
                    <div>
                      <p className="font-semibold text-white">{name}</p>
                      <span className="font-mono text-[9px] uppercase text-[#666]">Base</span>
                    </div>
                  </div>
                </div>

                <B20TokenSwapPanel tokenAddress={address as `0x${string}`} symbol={symbol} />

                <div className="border border-[#222] p-4">
                  <p className="mb-4 font-mono text-[10px] uppercase text-[#888]">Overview</p>
                  <div className="space-y-4">
                    {data?.launcher?.profile && (
                      <MorvAddressIdentity profile={data.launcher.profile} role="Launcher" />
                    )}
                    {data?.feeRecipient?.profile && (
                      <MorvAddressIdentity profile={data.feeRecipient.profile} role="Fee recipient" />
                    )}
                    <div className="flex justify-between gap-3 font-mono text-[10px]">
                      <span className="text-[#666]">Created</span>
                      <span className="text-[#aaa]">{token?.createdAgo ?? '—'}</span>
                    </div>
                    <div className="flex justify-between gap-3 font-mono text-[10px]">
                      <span className="text-[#666]">Chain</span>
                      <span className="text-[#aaa]">Base</span>
                    </div>
                    <div className="flex justify-between gap-3 font-mono text-[10px]">
                      <span className="text-[#666]">CA</span>
                      <a
                        href={`https://basescan.org/address/${address}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[var(--morv-accent)] hover:underline"
                      >
                        {address.slice(0, 6)}…{address.slice(-4)}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-2">
                    {token?.metadata && (
                      <a
                        href={token.metadata}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="border border-[#333] px-3 py-1.5 font-mono text-[9px] uppercase text-[#888] hover:border-[var(--morv-accent)]"
                      >
                        Metadata ↗
                      </a>
                    )}
                    {market?.geckoUrl && (
                      <a
                        href={market.geckoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="border border-[#333] px-3 py-1.5 font-mono text-[9px] uppercase text-[#888] hover:border-[var(--morv-accent)]"
                      >
                        GeckoTerminal ↗
                      </a>
                    )}
                    <a
                      href={`https://basescan.org/address/${address}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="border border-[#333] px-3 py-1.5 font-mono text-[9px] uppercase text-[#888] hover:border-[var(--morv-accent)]"
                    >
                      BaseScan ↗
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </main>
      <MorvFooter />
    </div>
  );
}
