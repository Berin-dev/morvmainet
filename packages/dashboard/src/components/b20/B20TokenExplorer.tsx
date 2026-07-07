'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, RefreshCw, Search } from 'lucide-react';
import { B20PageShell } from '@/components/b20/B20PageShell';
import { fmtPct, fmtUsd, pctClass } from '@/components/b20/MorvAddressIdentity';
import { fetchB20TokenList, type B20TokenListItem } from '@/lib/morv-api';

const NETWORK = 'mainnet' as const;

export function B20TokenExplorer() {
  const [tokens, setTokens] = useState<B20TokenListItem[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (search?: string, sync = true) => {
    setBusy(true);
    setError('');
    try {
      const res = await fetchB20TokenList({ network: NETWORK, q: search, sync });
      setTokens(res.tokens);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, []);

  useEffect(() => {
    void load(undefined, true);
  }, [load]);

  return (
    <B20PageShell
      tag="B20 · Explorer"
      title="Token explorer"
      description="Morv B20 launches on Base mainnet — click a token for chart, overview, and Privy swap."
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#555]" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void load(q.trim() || undefined, false);
            }}
            placeholder="Search tokens"
            className="w-full border border-[#333] bg-black py-2.5 pl-9 pr-3 font-mono text-xs text-white outline-none focus:border-[var(--morv-accent)]"
          />
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={() => void load(q.trim() || undefined, true)}
          className="inline-flex items-center gap-2 border border-[#333] px-4 py-2 font-mono text-[10px] uppercase text-[#aaa] hover:border-[var(--morv-accent)]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
          Refresh
        </button>
        <Link href="/b20/launchpad" className="morv-btn-fill px-4 py-2 text-[10px]">
          Launch a token
        </Link>
      </div>

      {error && <p className="mt-4 font-mono text-xs text-red-400">{error}</p>}

      <div className="mt-6 overflow-x-auto border border-[#222]">
        <table className="min-w-full text-left font-mono text-[11px]">
          <thead className="border-b border-[#222] bg-[#0a0a0a] text-[#666]">
            <tr>
              <th className="px-4 py-3 font-normal uppercase">Token</th>
              <th className="px-3 py-3 font-normal uppercase">1H</th>
              <th className="px-3 py-3 font-normal uppercase">6H</th>
              <th className="px-3 py-3 font-normal uppercase">24H</th>
              <th className="px-3 py-3 font-normal uppercase">Vol.</th>
              <th className="px-3 py-3 font-normal uppercase">MCap.</th>
              <th className="px-3 py-3 font-normal uppercase">Txns</th>
            </tr>
          </thead>
          <tbody>
            {busy && tokens.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-[#666]">
                  <Loader2 className="mx-auto h-5 w-5 animate-spin" />
                </td>
              </tr>
            ) : tokens.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-10 text-center text-[#666]">
                  No launches indexed yet. Deploy via launchpad or refresh after Beryl is live.
                </td>
              </tr>
            ) : (
              tokens.map((t) => (
                <tr key={t.address} className="border-b border-[#1a1a1a] hover:bg-[#0d0d0d]">
                  <td className="px-4 py-3">
                    <Link href={`/b20/token/${t.address}`} className="flex items-center gap-3">
                      <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full border border-[#333] bg-[#111]">
                        {t.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={t.image} alt="" className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-[10px] text-[#555]">
                            B20
                          </div>
                        )}
                      </div>
                      <div>
                        <p className="font-semibold text-white">{t.name ?? 'Unknown'}</p>
                        <p className="text-[#888]">${t.symbol ?? '—'}</p>
                      </div>
                    </Link>
                  </td>
                  <td className={`px-3 py-3 ${pctClass(t.market?.priceChange1h)}`}>
                    {fmtPct(t.market?.priceChange1h)}
                  </td>
                  <td className={`px-3 py-3 ${pctClass(t.market?.priceChange6h)}`}>
                    {fmtPct(t.market?.priceChange6h)}
                  </td>
                  <td className={`px-3 py-3 ${pctClass(t.market?.priceChange24h)}`}>
                    {fmtPct(t.market?.priceChange24h)}
                  </td>
                  <td className="px-3 py-3 text-[#aaa]">{fmtUsd(t.market?.volume24h)}</td>
                  <td className="px-3 py-3 text-white">{fmtUsd(t.market?.marketCap)}</td>
                  <td className="px-3 py-3 text-[#aaa]">{t.market?.txns24h ?? '—'}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </B20PageShell>
  );
}
