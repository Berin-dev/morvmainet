'use client';

import type { WalletToken } from '@/lib/wallet-tokens';
import { formatBalanceAmount } from '@/lib/wallet-tokens';

type Props = {
  eth: string;
  usdc: string;
  loading?: boolean;
  compact?: boolean;
};

export function WalletBalances({ eth, usdc, loading, compact }: Props) {
  if (loading) {
    return <p className="mb-3 font-mono text-[10px] text-[#666]">Loading balances…</p>;
  }

  const rows: Array<{ token: WalletToken; value: string }> = [
    { token: 'ETH', value: eth },
    { token: 'USDC', value: usdc },
  ];

  return (
    <div className={`mb-3 grid gap-2 ${compact ? 'grid-cols-2' : 'grid-cols-2'}`}>
      {rows.map((row) => (
        <div key={row.token} className="border border-[#222] bg-black/40 px-2.5 py-2">
          <p className="font-mono text-[8px] uppercase tracking-wider text-[#666]">{row.token}</p>
          <p className="font-mono text-sm font-semibold text-white">
            {formatBalanceAmount(row.value, row.token)}
          </p>
        </div>
      ))}
    </div>
  );
}

export function TokenSelect({
  value,
  onChange,
  label,
  exclude,
}: {
  value: WalletToken;
  onChange: (t: WalletToken) => void;
  label: string;
  exclude?: WalletToken;
}) {
  const options = (['ETH', 'USDC'] as WalletToken[]).filter((t) => t !== exclude);
  return (
    <label className="block">
      <span className="mb-1 block font-mono text-[8px] uppercase tracking-wider text-[#666]">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as WalletToken)}
        className="w-full border border-[#333] bg-black px-2 py-1.5 font-mono text-[10px] text-white outline-none focus:border-[var(--morv-accent)]"
      >
        {options.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>
    </label>
  );
}
