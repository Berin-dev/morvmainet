'use client';

import { useState } from 'react';
import { B20PageShell } from '@/components/b20/B20PageShell';
import { B20ResultPanel } from '@/components/b20/B20ResultPanel';
import { useMorvAuth } from '@/hooks/useMorvAuth';
import { execB20LaunchpadDeploy } from '@/lib/morv-api';
import { getStoredAccountId } from '@/lib/session';

const NETWORK = 'mainnet' as const;

export function B20LaunchpadPanel() {
  const { privyUser, walletAddress } = useMorvAuth();
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<{ type: 'ok' | 'err' | 'dim' | 'cmd'; text: string }[]>([]);
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [decimals, setDecimals] = useState('18');
  const [tokenAdmin, setTokenAdmin] = useState('');
  const [marketCapEth, setMarketCapEth] = useState('10');
  const [devBuyEth, setDevBuyEth] = useState('');
  const [metadata, setMetadata] = useState('');

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setLines([{ type: 'cmd', text: 'deployB20Token via Morv launchpad factory' }]);
    try {
      const res = await execB20LaunchpadDeploy(
        {
          name: name.trim(),
          symbol: symbol.trim(),
          decimals,
          tokenAdmin: tokenAdmin || undefined,
          marketCapEth,
          devBuyEth: devBuyEth || undefined,
          metadata: metadata || undefined,
          salt: `morv-launchpad-${Date.now().toString(36)}`,
          launcherProfile: getStoredAccountId()
            ? {
                accountId: getStoredAccountId()!,
                twitterUsername: privyUser?.twitter?.username ?? undefined,
                twitterAvatarUrl: privyUser?.twitter?.profilePictureUrl ?? undefined,
                walletAddress: walletAddress ?? undefined,
              }
            : undefined,
        },
        NETWORK
      );
      setLines((prev) => [
        ...prev,
        ...(res.lines ?? []).map((text) => ({ type: (res.ok ? 'ok' : 'err') as 'ok' | 'err', text })),
      ]);
      if (!res.ok) setLines((prev) => [...prev, { type: 'err', text: res.error ?? 'Launch failed' }]);
    } catch (err) {
      setLines((prev) => [...prev, { type: 'err', text: err instanceof Error ? err.message : String(err) }]);
    } finally {
      setBusy(false);
    }
  }

  const inputClass =
    'w-full min-h-[44px] border border-[#333] bg-black px-3 py-2 font-mono text-xs text-white outline-none focus:border-[var(--morv-accent)]';

  return (
    <B20PageShell
      tag="B20 · Launchpad"
      title="Launchpad"
      description="Trade-ready launch — B20 token, Uniswap v4 pool, and locked LP in one transaction. MorvB20Launchpad on Base mainnet."
    >
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        <label className="block">
          <span className="mb-1 block font-mono text-[10px] text-[#666]">Name *</span>
          <input required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1 block font-mono text-[10px] text-[#666]">Symbol *</span>
          <input required value={symbol} onChange={(e) => setSymbol(e.target.value)} className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1 block font-mono text-[10px] text-[#666]">Decimals</span>
          <input value={decimals} onChange={(e) => setDecimals(e.target.value)} className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1 block font-mono text-[10px] text-[#666]">Token admin (blank = server wallet)</span>
          <input value={tokenAdmin} onChange={(e) => setTokenAdmin(e.target.value)} className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1 block font-mono text-[10px] text-[#666]">Starting market cap (ETH)</span>
          <input value={marketCapEth} onChange={(e) => setMarketCapEth(e.target.value)} className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1 block font-mono text-[10px] text-[#666]">Dev buy ETH (optional)</span>
          <input value={devBuyEth} onChange={(e) => setDevBuyEth(e.target.value)} className={inputClass} placeholder="0.01" />
        </label>
        <label className="block">
          <span className="mb-1 block font-mono text-[10px] text-[#666]">Metadata URI (optional)</span>
          <input value={metadata} onChange={(e) => setMetadata(e.target.value)} className={inputClass} />
        </label>
        <button type="submit" disabled={busy} className="morv-btn-fill w-full py-3 text-[10px] disabled:opacity-50">
          Launch on mainnet
        </button>
      </form>
      <B20ResultPanel lines={lines} busy={busy} />
    </B20PageShell>
  );
}
