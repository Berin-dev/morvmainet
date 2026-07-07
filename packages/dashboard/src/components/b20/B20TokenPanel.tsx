'use client';

import { useState } from 'react';
import { B20PageShell } from '@/components/b20/B20PageShell';
import { B20ResultPanel } from '@/components/b20/B20ResultPanel';
import { decodeB20Address } from '@/lib/b20-client';
import { execB20Cli } from '@/lib/morv-api';

const NETWORK = 'mainnet' as const;

export function B20TokenPanel() {
  const [token, setToken] = useState('');
  const [wallet, setWallet] = useState('');
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<{ type: 'ok' | 'err' | 'dim' | 'cmd'; text: string }[]>([]);

  async function run(action: 'inspect' | 'balance' | 'decode') {
    const addr = token.trim();
    if (!addr) return;
    setBusy(true);
    setLines([{ type: 'cmd', text: action }]);
    try {
      if (action === 'decode') {
        const d = decodeB20Address(addr);
        setLines([
          { type: 'ok', text: `Address ${d.address}` },
          { type: 'ok', text: `B20 prefix: ${d.isB20Prefix ? 'yes' : 'no'} (${d.prefix})` },
          { type: 'ok', text: `Variant: ${d.variantName}` },
          { type: 'dim', text: `Salt excerpt: ${d.saltExcerpt}` },
        ]);
        return;
      }
      const commandId = action === 'inspect' ? 'inspect' : 'balance';
      const args =
        action === 'balance'
          ? { tokenAddress: addr, walletAddress: wallet.trim() || '' }
          : { tokenAddress: addr };
      const res = await execB20Cli(commandId, args, NETWORK);
      setLines((prev) => [
        ...prev,
        ...(res.lines ?? []).map((text) => ({ type: (res.ok ? 'ok' : 'err') as 'ok' | 'err', text })),
      ]);
    } catch (e) {
      setLines((prev) => [...prev, { type: 'err', text: e instanceof Error ? e.message : String(e) }]);
    } finally {
      setBusy(false);
    }
  }

  const inputClass =
    'w-full min-h-[44px] border border-[#333] bg-black px-3 py-2 font-mono text-xs text-white outline-none focus:border-[var(--morv-accent)]';

  return (
    <B20PageShell
      tag="B20 · Token"
      title="Token explorer"
      description="Read-only lookups on Base mainnet — inspect metadata, balances, and decode B20 address layout."
    >
      <label className="block">
        <span className="mb-1 block font-mono text-[10px] text-[#666]">B20 token address</span>
        <input value={token} onChange={(e) => setToken(e.target.value)} className={inputClass} placeholder="0xB20…" />
      </label>
      <label className="mt-4 block">
        <span className="mb-1 block font-mono text-[10px] text-[#666]">Wallet (for balance)</span>
        <input value={wallet} onChange={(e) => setWallet(e.target.value)} className={inputClass} placeholder="0x…" />
      </label>
      <div className="mt-4 flex flex-wrap gap-2">
        {(
          [
            ['decode', 'Decode address'],
            ['inspect', 'Inspect'],
            ['balance', 'Balance'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            disabled={busy || !token.trim()}
            onClick={() => void run(id)}
            className="border border-[#333] px-4 py-2 font-mono text-[10px] uppercase text-[#aaa] hover:border-[var(--morv-accent)] hover:text-[var(--morv-accent)] disabled:opacity-40"
          >
            {label}
          </button>
        ))}
      </div>
      <B20ResultPanel lines={lines} busy={busy} />
    </B20PageShell>
  );
}
