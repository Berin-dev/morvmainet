'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Loader2 } from 'lucide-react';
import { usePrivyWalletActions } from '@/hooks/usePrivyWalletActions';
import { useMorvAuth } from '@/hooks/useMorvAuth';
import { fmtUsd } from '@/components/b20/MorvAddressIdentity';

type Props = {
  tokenAddress: `0x${string}`;
  symbol: string;
  decimals?: number;
};

export function B20TokenSwapPanel({ tokenAddress, symbol, decimals = 18 }: Props) {
  const { authenticated } = useMorvAuth();
  const { walletAddress, busy, status, error, swapTokens } = usePrivyWalletActions();
  const [tab, setTab] = useState<'buy' | 'sell'>('buy');
  const [amount, setAmount] = useState('');

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!amount.trim()) return;
    if (tab === 'buy') {
      await swapTokens({
        tokenIn: 'ETH',
        tokenOut: tokenAddress,
        amountHuman: amount.trim(),
      });
    } else {
      await swapTokens({
        tokenIn: tokenAddress,
        tokenOut: 'ETH',
        amountHuman: amount.trim(),
        decimalsIn: decimals,
      });
    }
  }

  if (!authenticated) {
    return (
      <div className="border border-[#222] p-4">
        <p className="font-mono text-xs text-[#888]">Sign in with Privy to buy or sell via your wallet.</p>
        <Link href="/login" className="morv-btn-fill mt-3 inline-block px-4 py-2 text-[10px]">
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="border border-[#222] p-4">
      <div className="mb-3 flex items-center justify-between">
        <p className="font-mono text-[10px] uppercase text-[#888]">Quick buy / sell</p>
        <span className="font-mono text-[9px] text-[#555]">Privy · Kyber</span>
      </div>

      <div className="mb-4 flex border border-[#222] p-0.5">
        {(['buy', 'sell'] as const).map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex-1 py-2 font-mono text-[10px] uppercase ${
              tab === id ? 'bg-[var(--morv-accent)]/15 text-white' : 'text-[#666]'
            }`}
          >
            {id}
          </button>
        ))}
      </div>

      {walletAddress && (
        <p className="mb-3 truncate font-mono text-[10px] text-[#666]">
          {walletAddress.slice(0, 8)}…{walletAddress.slice(-6)}
        </p>
      )}

      <form onSubmit={(e) => void onSubmit(e)} className="space-y-3">
        <label className="block">
          <span className="mb-1 block font-mono text-[9px] text-[#555]">
            {tab === 'buy' ? 'ETH amount' : `${symbol} amount`}
          </span>
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder={tab === 'buy' ? '0.01' : '1000'}
            className="w-full border border-[#333] bg-black px-3 py-2 font-mono text-xs text-white outline-none focus:border-[var(--morv-accent)]"
          />
        </label>
        <button
          type="submit"
          disabled={busy || !amount.trim()}
          className="morv-btn-fill flex w-full items-center justify-center gap-2 py-2.5 text-[10px] disabled:opacity-50"
        >
          {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          {tab === 'buy' ? `Buy ${symbol}` : `Sell ${symbol}`}
        </button>
      </form>

      {status && <p className="mt-2 font-mono text-[10px] text-emerald-400">{status}</p>}
      {error && <p className="mt-2 font-mono text-[10px] text-red-400">{error}</p>}
      <p className="mt-3 font-mono text-[9px] leading-relaxed text-[#555]">
        Swaps route through Kyber on Base. Confirm in Privy.
      </p>
    </div>
  );
}

export function B20TokenMarketHeader({
  symbol,
  marketCap,
  change24h,
  volume24h,
}: {
  symbol: string;
  marketCap: string;
  change24h: string;
  volume24h: string;
}) {
  return (
    <div className="text-right">
      <p className="font-mono text-[10px] uppercase text-[#666]">Market cap</p>
      <p className="font-sans text-2xl font-bold text-white">{marketCap}</p>
      <p className="mt-1 font-mono text-[10px] text-[#888]">
        ${symbol} · 24h {change24h} · Vol {volume24h}
      </p>
    </div>
  );
}

export { fmtUsd };
