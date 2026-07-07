'use client';

import { useState } from 'react';
import { B20PageShell } from '@/components/b20/B20PageShell';
import { B20ResultPanel } from '@/components/b20/B20ResultPanel';
import { execB20Deploy } from '@/lib/morv-api';

const NETWORK = 'mainnet' as const;

export function B20SimpleDeployPanel() {
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<{ type: 'ok' | 'err' | 'dim' | 'cmd'; text: string }[]>([]);
  const [variant, setVariant] = useState<'asset' | 'stablecoin'>('asset');
  const [name, setName] = useState('');
  const [symbol, setSymbol] = useState('');
  const [decimals, setDecimals] = useState('18');
  const [currency, setCurrency] = useState('USD');
  const [initialAdmin, setInitialAdmin] = useState('');
  const [supplyCap, setSupplyCap] = useState('');
  const [minter, setMinter] = useState('');

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setLines([{ type: 'cmd', text: `createB20 on Base mainnet` }]);
    try {
      const res = await execB20Deploy(
        {
          variant,
          name: name.trim(),
          symbol: symbol.trim(),
          decimals,
          currency,
          initialAdmin: initialAdmin || undefined,
          supplyCap: supplyCap || undefined,
          minter: minter || undefined,
          salt: `morv-b20-${Date.now().toString(36)}`,
        },
        NETWORK
      );
      setLines((prev) => [
        ...prev,
        ...(res.lines ?? []).map((text) => ({ type: (res.ok ? 'ok' : 'err') as 'ok' | 'err', text })),
      ]);
      if (!res.ok) setLines((prev) => [...prev, { type: 'err', text: res.error ?? 'Deploy failed' }]);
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
      tag="B20 · Token only"
      title="Token only (no pool)"
      description="Plain B20 via the Base precompile. Creates a token only — not tradeable on a DEX until liquidity is added manually elsewhere."
    >
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        <div className="flex gap-2">
          {(['asset', 'stablecoin'] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setVariant(v)}
              className={`flex-1 border px-3 py-2 font-mono text-[10px] uppercase ${
                variant === v
                  ? 'border-[var(--morv-accent)] text-[var(--morv-accent)]'
                  : 'border-[#333] text-[#666]'
              }`}
            >
              {v}
            </button>
          ))}
        </div>
        <label className="block">
          <span className="mb-1 block font-mono text-[10px] text-[#666]">Name *</span>
          <input required value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1 block font-mono text-[10px] text-[#666]">Symbol *</span>
          <input required value={symbol} onChange={(e) => setSymbol(e.target.value)} className={inputClass} />
        </label>
        {variant === 'asset' ? (
          <label className="block">
            <span className="mb-1 block font-mono text-[10px] text-[#666]">Decimals</span>
            <input value={decimals} onChange={(e) => setDecimals(e.target.value)} className={inputClass} />
          </label>
        ) : (
          <label className="block">
            <span className="mb-1 block font-mono text-[10px] text-[#666]">Currency</span>
            <input value={currency} onChange={(e) => setCurrency(e.target.value)} className={inputClass} />
          </label>
        )}
        <label className="block">
          <span className="mb-1 block font-mono text-[10px] text-[#666]">Initial admin (optional)</span>
          <input value={initialAdmin} onChange={(e) => setInitialAdmin(e.target.value)} className={inputClass} placeholder="0x…" />
        </label>
        <label className="block">
          <span className="mb-1 block font-mono text-[10px] text-[#666]">Supply cap (optional)</span>
          <input value={supplyCap} onChange={(e) => setSupplyCap(e.target.value)} className={inputClass} />
        </label>
        <label className="block">
          <span className="mb-1 block font-mono text-[10px] text-[#666]">Minter address (optional)</span>
          <input value={minter} onChange={(e) => setMinter(e.target.value)} className={inputClass} placeholder="0x…" />
        </label>
        <button type="submit" disabled={busy} className="morv-btn-fill w-full py-3 text-[10px] disabled:opacity-50">
          Deploy token (no pool)
        </button>
      </form>
      <B20ResultPanel lines={lines} busy={busy} />
    </B20PageShell>
  );
}
