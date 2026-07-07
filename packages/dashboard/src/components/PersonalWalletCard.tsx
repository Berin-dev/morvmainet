'use client';

import { useCallback, useEffect, useState } from 'react';
import { ArrowDownToLine, ArrowUpFromLine, Loader2, QrCode, RefreshCw, Wallet } from 'lucide-react';
import { usePrivyWalletActions } from '@/hooks/usePrivyWalletActions';
import { fetchWalletBalances } from '@/lib/morv-api';
import { otherToken, type WalletToken } from '@/lib/wallet-tokens';
import { TokenSelect, WalletBalances } from '@/components/WalletBalances';
import { useMorvAuth } from '@/hooks/useMorvAuth';

type Props = {
  compact?: boolean;
};

export function PersonalWalletCard({ compact }: Props) {
  const { apiKey } = useMorvAuth();
  const {
    walletAddress,
    busy,
    status,
    error,
    deposit,
    withdraw,
    swap,
    setError,
  } = usePrivyWalletActions();

  const [tab, setTab] = useState<'deposit' | 'withdraw' | 'swap'>('deposit');
  const [depositToken, setDepositToken] = useState<WalletToken>('USDC');
  const [withdrawToken, setWithdrawToken] = useState<WalletToken>('USDC');
  const [withdrawTo, setWithdrawTo] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [swapTokenIn, setSwapTokenIn] = useState<WalletToken>('ETH');
  const [swapTokenOut, setSwapTokenOut] = useState<WalletToken>('USDC');
  const [swapAmount, setSwapAmount] = useState('');
  const [balances, setBalances] = useState({ eth: '0', usdc: '0' });
  const [balLoading, setBalLoading] = useState(false);

  const refreshBalances = useCallback(async () => {
    if (!apiKey) return;
    setBalLoading(true);
    try {
      const res = await fetchWalletBalances(apiKey);
      if (res.personal) {
        setBalances({ eth: res.personal.eth, usdc: res.personal.usdc });
      }
    } catch {
      /* optional */
    } finally {
      setBalLoading(false);
    }
  }, [apiKey]);

  useEffect(() => {
    void refreshBalances();
  }, [refreshBalances, walletAddress, status]);

  async function handleWithdraw() {
    setError('');
    if (!withdrawTo.trim() || !withdrawAmount.trim()) return;
    await withdraw(withdrawToken, withdrawTo.trim(), withdrawAmount.trim());
    void refreshBalances();
  }

  async function handleSwap() {
    setError('');
    if (!swapAmount.trim()) return;
    await swap(swapTokenIn, swapTokenOut, swapAmount.trim());
    void refreshBalances();
  }

  return (
    <div className="morv-card p-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Wallet className="h-4 w-4 text-[var(--morv-accent)]" />
          <div>
            <p className="text-xs font-semibold text-white">Personal wallet</p>
            <p className="font-mono text-[9px] text-[#666]">Privy · Base</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void refreshBalances()}
          disabled={balLoading || !apiKey}
          className="text-[#666] hover:text-white"
          aria-label="Refresh balances"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${balLoading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {walletAddress ? (
        <p className="mb-2 truncate font-mono text-[10px] text-[#888]">
          {walletAddress.slice(0, 8)}…{walletAddress.slice(-6)}
        </p>
      ) : (
        <p className="mb-2 text-xs text-amber-300">Sign in to use your Privy wallet.</p>
      )}

      <WalletBalances eth={balances.eth} usdc={balances.usdc} loading={balLoading} />

      {!compact && (
        <div className="mb-3 flex gap-1 border border-[#222] p-0.5">
          {(['deposit', 'withdraw', 'swap'] as const).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setTab(id);
                setError('');
              }}
              className={`flex-1 px-2 py-1.5 font-mono text-[9px] uppercase ${
                tab === id ? 'bg-[var(--morv-accent)]/15 text-white' : 'text-[#666] hover:text-[#aaa]'
              }`}
            >
              {id}
            </button>
          ))}
        </div>
      )}

      {tab === 'deposit' && (
        <div className="space-y-2">
          <TokenSelect label="Token to receive" value={depositToken} onChange={setDepositToken} />
          <p className="text-[11px] leading-relaxed text-[#888]">
            Deposit via Privy — QR code and address for the token you pick on Base.
          </p>
          <button
            type="button"
            disabled={busy || !walletAddress}
            onClick={() => void deposit(depositToken)}
            className="morv-btn-fill flex w-full min-h-[40px] items-center justify-center gap-2 text-[10px]"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <QrCode className="h-3.5 w-3.5" />}
            Deposit {depositToken}
          </button>
        </div>
      )}

      {tab === 'withdraw' && !compact && (
        <div className="space-y-2">
          <TokenSelect label="Token to send" value={withdrawToken} onChange={setWithdrawToken} />
          <input
            type="text"
            placeholder="Recipient 0x…"
            value={withdrawTo}
            onChange={(e) => setWithdrawTo(e.target.value)}
            className="w-full border border-[#333] bg-black px-2 py-1.5 font-mono text-[10px] text-white outline-none focus:border-[var(--morv-accent)]"
          />
          <input
            type="text"
            inputMode="decimal"
            placeholder={`${withdrawToken} amount`}
            value={withdrawAmount}
            onChange={(e) => setWithdrawAmount(e.target.value)}
            className="w-full border border-[#333] bg-black px-2 py-1.5 font-mono text-[10px] text-white outline-none focus:border-[var(--morv-accent)]"
          />
          <button
            type="button"
            disabled={busy || !walletAddress}
            onClick={() => void handleWithdraw()}
            className="morv-btn-ghost flex w-full min-h-[40px] items-center justify-center gap-2 text-[10px]"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ArrowUpFromLine className="h-3.5 w-3.5" />}
            Withdraw {withdrawToken}
          </button>
        </div>
      )}

      {tab === 'swap' && !compact && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <TokenSelect
              label="From"
              value={swapTokenIn}
              onChange={(t) => {
                setSwapTokenIn(t);
                if (t === swapTokenOut) setSwapTokenOut(otherToken(t));
              }}
            />
            <TokenSelect
              label="To"
              value={swapTokenOut}
              onChange={(t) => {
                setSwapTokenOut(t);
                if (t === swapTokenIn) setSwapTokenIn(otherToken(t));
              }}
              exclude={swapTokenIn}
            />
          </div>
          <input
            type="text"
            inputMode="decimal"
            placeholder={`${swapTokenIn} amount`}
            value={swapAmount}
            onChange={(e) => setSwapAmount(e.target.value)}
            className="w-full border border-[#333] bg-black px-2 py-1.5 font-mono text-[10px] text-white outline-none focus:border-[var(--morv-accent)]"
          />
          <button
            type="button"
            disabled={busy || !walletAddress}
            onClick={() => void handleSwap()}
            className="morv-btn-fill flex w-full min-h-[40px] items-center justify-center gap-2 text-[10px]"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
            Swap {swapTokenIn} → {swapTokenOut}
          </button>
        </div>
      )}

      {compact && tab !== 'deposit' && (
        <p className="text-[10px] text-[#666]">Open Profile for withdraw & swap.</p>
      )}

      {error && <p className="mt-2 text-[10px] text-red-400">{error}</p>}
      {status && !error && (
        <p className="mt-2 break-all text-[10px] text-emerald-400">{status}</p>
      )}

      <p className="mt-3 flex items-center gap-1 font-mono text-[8px] text-[#555]">
        <ArrowDownToLine className="h-3 w-3" />
        DeFi tools use Agent Wallet — this is your login wallet.
      </p>
    </div>
  );
}
