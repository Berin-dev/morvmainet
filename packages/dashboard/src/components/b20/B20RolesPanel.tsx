'use client';

import { useState } from 'react';
import { B20PageShell } from '@/components/b20/B20PageShell';
import { B20ResultPanel } from '@/components/b20/B20ResultPanel';
import { execB20Cli } from '@/lib/morv-api';

const NETWORK = 'mainnet' as const;

type Action = 'role-check' | 'role-grant' | 'role-revoke' | 'policy-attach' | 'supply-cap' | 'pause';

export function B20RolesPanel() {
  const [action, setAction] = useState<Action>('role-check');
  const [token, setToken] = useState('');
  const [roleName, setRoleName] = useState('MINTER');
  const [account, setAccount] = useState('');
  const [policyId, setPolicyId] = useState('');
  const [scope, setScope] = useState('transfer');
  const [cap, setCap] = useState('');
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState<{ type: 'ok' | 'err' | 'dim' | 'cmd'; text: string }[]>([]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setLines([{ type: 'cmd', text: action }]);
    try {
      let args: Record<string, string> = {};
      if (action === 'policy-attach') {
        args = { tokenAddress: token.trim(), scope, policyId: policyId.trim() };
      } else if (action === 'supply-cap') {
        args = { tokenAddress: token.trim(), cap: cap.trim() };
      } else if (action === 'pause') {
        args = { tokenAddress: token.trim(), features: 'all' };
      } else {
        args = { tokenAddress: token.trim(), roleName, account: account.trim() };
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

  const actions: { id: Action; label: string }[] = [
    { id: 'role-check', label: 'Check role' },
    { id: 'role-grant', label: 'Grant' },
    { id: 'role-revoke', label: 'Revoke' },
    { id: 'policy-attach', label: 'Policy' },
    { id: 'supply-cap', label: 'Supply cap' },
    { id: 'pause', label: 'Pause' },
  ];

  return (
    <B20PageShell
      tag="B20 · Admin"
      title="Roles & policy"
      description="Administrative B20 controls on Base mainnet."
    >
      <div className="mb-4 flex flex-wrap gap-2">
        {actions.map((a) => (
          <button
            key={a.id}
            type="button"
            onClick={() => setAction(a.id)}
            className={`border px-2 py-1.5 font-mono text-[9px] uppercase ${
              action === a.id ? 'border-[var(--morv-accent)] text-[var(--morv-accent)]' : 'border-[#333] text-[#666]'
            }`}
          >
            {a.label}
          </button>
        ))}
      </div>
      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        <label className="block">
          <span className="mb-1 block font-mono text-[10px] text-[#666]">Token address *</span>
          <input required value={token} onChange={(e) => setToken(e.target.value)} className={inputClass} />
        </label>
        {action === 'policy-attach' && (
          <>
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] text-[#666]">Scope</span>
              <input value={scope} onChange={(e) => setScope(e.target.value)} className={inputClass} />
            </label>
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] text-[#666]">Policy ID</span>
              <input value={policyId} onChange={(e) => setPolicyId(e.target.value)} className={inputClass} />
            </label>
          </>
        )}
        {action === 'supply-cap' && (
          <label className="block">
            <span className="mb-1 block font-mono text-[10px] text-[#666]">New cap</span>
            <input value={cap} onChange={(e) => setCap(e.target.value)} className={inputClass} />
          </label>
        )}
        {!['policy-attach', 'supply-cap', 'pause'].includes(action) && (
          <>
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] text-[#666]">Role</span>
              <input value={roleName} onChange={(e) => setRoleName(e.target.value)} className={inputClass} />
            </label>
            <label className="block">
              <span className="mb-1 block font-mono text-[10px] text-[#666]">Account</span>
              <input required value={account} onChange={(e) => setAccount(e.target.value)} className={inputClass} />
            </label>
          </>
        )}
        <button type="submit" disabled={busy} className="morv-btn-fill w-full py-3 text-[10px] disabled:opacity-50">
          Run on mainnet
        </button>
      </form>
      <B20ResultPanel lines={lines} busy={busy} />
    </B20PageShell>
  );
}
