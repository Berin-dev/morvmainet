'use client';

import { useState } from 'react';
import { B20PageShell } from '@/components/b20/B20PageShell';
import { B20ResultPanel } from '@/components/b20/B20ResultPanel';
import { execB20Cli } from '@/lib/morv-api';

const NETWORK = 'mainnet' as const;

type Action = 'mint' | 'transfer' | 'approve';

export function B20ManagePanel() {
  const [action, setAction] = useState<Action>('mint');
  const [token, setToken] = useState('');
  const [to, setTo] = useState('');
  const [amount, setAmount] = useState('');
  const [spender, setSpender] = useState('');
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<{ type: 'ok' | 'err' | 'dim' | 'cmd'; text: string }[]>([]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setLines([{ type: 'cmd', text: action }]);
    try {
      const args: Record<string, string> = { tokenAddress: token.trim() };
      if (action === 'approve') {
        args.spender = spender.trim();
        args.amount = amount.trim();
      } else {
        args.to = to.trim();
        args.amount = amount.trim();
      }
      const res = await execB20Cli(action, args, NETWORK);
      setLines((prev) => [
        ...prev,
        ...(res.lines ?? []).map((text) => ({ type: (res.ok ? 'ok' : 'err') as 'ok' | 'err', text })),
      ]);
      if (!res.ok) setLines((prev) => [...prev, { type: 'err', text: res.error ?? 'Failed' }]);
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
      tag="B20 · Manage"
      title="Mint & transfer"
      description="On-chain writes on Base mainnet via morv-api server wallet."
    >
      <div className="mb-4 flex gap-2">
        {(['mint', 'transfer', 'approve'] as const).map((a) => (
          <button
            key={a}
            type="button"
            onClick={() => setAction(a)}
            className={`flex-1 border px-2 py-2 font-mono text-[10px] uppercase ${
              action === a ? 'border-[var(--morv-accent)] text-[var(--morv-accent)]' : 'border-[#333] text-[#666]'
            }`}
          >
            {a}
          </button>
        ))}
      </div>
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        <label className="block">
          <span className="mb-1 block font-mono text-[10px] text-[#666]">Token address *</span>
          <input required value={token} onChange={(e) => setToken(e.target.value)} className={inputClass} />
        </label>
        {action === 'approve' ? (
          <>
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] text-[#666]">Spender *</span>
              <input required value={spender} onChange={(e) => setSpender(e.target.value)} className={inputClass} />
            </label>
          </>
        ) : (
          <label className="block">
            <span className="mb-1 block font-mono text-[10px] text-[#666]">Recipient *</span>
            <input required value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} />
          </label>
        )}
        <label className="block">
          <span className="mb-1 block font-mono text-[10px] text-[#666]">Amount *</span>
          <input required value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} />
        </label>
        <button type="submit" disabled={busy} className="morv-btn-fill w-full py-3 text-[10px] disabled:opacity-50">
          Submit on mainnet
        </button>
      </form>
      <B20ResultPanel lines={lines} busy={busy} />
    </B20PageShell>
  );
}
