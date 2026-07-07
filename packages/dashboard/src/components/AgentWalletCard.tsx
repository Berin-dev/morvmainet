'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Copy, ExternalLink, Loader2, RefreshCw, Shield, Unlink, Wallet } from 'lucide-react';
import { connectBaseMcp, disconnectBaseMcp, fetchBaseMcpStatus, fetchWalletBalances, type BaseMcpStatus } from '@/lib/morv-api';
import { useMorvAuth } from '@/hooks/useMorvAuth';
import { WalletBalances, TokenSelect } from '@/components/WalletBalances';
import { otherToken, type WalletToken } from '@/lib/wallet-tokens';

type Props = {
  apiKey: string;
  variant?: 'card' | 'banner';
  onStatusChange?: (connected: boolean) => void;
};

/** Agent Wallet = Base Account smart wallet for Morv onchain actions (separate from Privy login wallet). */
export function AgentWalletCard({ apiKey, variant = 'card', onStatusChange }: Props) {
  const { refreshAgentWallet } = useMorvAuth();
  const [status, setStatus] = useState<BaseMcpStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [balances, setBalances] = useState({ eth: '0', usdc: '0' });
  const [balLoading, setBalLoading] = useState(false);
  const [tab, setTab] = useState<'deposit' | 'withdraw' | 'swap'>('deposit');
  const [depositToken, setDepositToken] = useState<WalletToken>('USDC');
  const [withdrawToken, setWithdrawToken] = useState<WalletToken>('USDC');
  const [swapTokenIn, setSwapTokenIn] = useState<WalletToken>('ETH');
  const [swapTokenOut, setSwapTokenOut] = useState<WalletToken>('USDC');
  const [copied, setCopied] = useState(false);
  const [resolvedAddress, setResolvedAddress] = useState<string | null>(null);

  async function refresh() {
    try {
      const s = await fetchBaseMcpStatus(apiKey);
      setStatus(s);
      if (s.walletAddress) setResolvedAddress(s.walletAddress);
      onStatusChange?.(s.connected);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  const refreshBalances = useCallback(async () => {
    if (!apiKey) return;
    setBalLoading(true);
    try {
      const res = await fetchWalletBalances(apiKey);
      if (res.agentAddress) setResolvedAddress(res.agentAddress);
      if (res.agent) {
        setBalances({ eth: res.agent.eth, usdc: res.agent.usdc });
      }
    } catch {
      /* optional */
    } finally {
      setBalLoading(false);
    }
  }, [apiKey]);

  const walletAddress = status?.walletAddress ?? resolvedAddress;

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey]);

  useEffect(() => {
    if (status?.connected) void refreshBalances();
  }, [status?.connected, refreshBalances]);

  async function handleCreate() {
    setBusy(true);
    setError('');
    try {
      const { authUrl } = await connectBaseMcp(apiKey);
      window.location.href = authUrl;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  }

  async function handleRevoke() {
    if (
      !window.confirm(
        'Revoke Agent Wallet connection? Your ETH/USDC stay on Base — you can connect again with the same or a new Base Account.'
      )
    ) {
      return;
    }
    setBusy(true);
    setError('');
    try {
      await disconnectBaseMcp(apiKey);
      setStatus(null);
      setResolvedAddress(null);
      setBalances({ eth: '0', usdc: '0' });
      onStatusChange?.(false);
      await refreshAgentWallet();
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  function agentPrompt(action: 'deposit' | 'withdraw' | 'swap'): string {
    if (action === 'deposit') {
      return `How do I fund my Agent Wallet with ${depositToken} on Base?`;
    }
    if (action === 'withdraw') {
      return `Withdraw ${withdrawToken} from my Agent Wallet`;
    }
    return `Swap ${swapTokenIn} to ${swapTokenOut} on my Agent Wallet`;
  }

  async function copyAddress() {
    if (!walletAddress) return;
    await navigator.clipboard.writeText(walletAddress);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const connected = status?.connected ?? false;
  const reconnectRequired = status?.reconnectRequired ?? false;

  if (reconnectRequired && walletAddress) {
    if (variant === 'banner') return null;
    return (
      <div className="border border-amber-900/50 bg-amber-950/20 p-4">
        <div className="mb-2 flex items-center gap-2">
          <Shield className="h-4 w-4 text-amber-400" />
          <p className="font-mono text-[10px] uppercase text-amber-400">Agent Wallet · reconnect</p>
        </div>
        <p className="mb-2 break-all font-mono text-[11px] text-white">{walletAddress}</p>
        <p className="mb-4 text-[11px] leading-relaxed text-[#aaa]">
          Your wallet and funds are safe. Base MCP session expired — approve once to continue onchain tools.
        </p>
        {error && <p className="mb-3 text-xs text-red-400">{error}</p>}
        <div className="flex flex-col gap-2 sm:flex-row">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleCreate()}
            className="morv-btn-fill inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 text-[11px]"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Shield className="h-4 w-4" />}
            Reconnect Base Account
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRevoke()}
            className="morv-btn-ghost inline-flex min-h-[44px] items-center justify-center gap-2 px-4 text-[10px]"
          >
            <Unlink className="h-3.5 w-3.5" />
            Revoke
          </button>
        </div>
      </div>
    );
  }

  if (connected) {
    if (variant === 'banner') return null;
    return (
      <div className="border border-[#1a3d2e] bg-[#0a1a12] p-4">
        <div className="mb-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[#6ee7b7]" />
            <p className="font-mono text-[10px] uppercase text-[#6ee7b7]">Agent Wallet</p>
          </div>
          <button
            type="button"
            onClick={() => void refreshBalances()}
            disabled={balLoading}
            className="text-[#6ee7b7]/70 hover:text-[#6ee7b7]"
            aria-label="Refresh balances"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${balLoading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {walletAddress ? (
          <div className="mb-3 space-y-1 rounded border border-[#1a3d2e] bg-[#071510] p-3">
            <p className="font-mono text-[9px] uppercase tracking-wider text-[#6ee7b7]/80">Deposit address (Base)</p>
            <div className="flex items-start gap-2">
              <p className="break-all font-mono text-[11px] leading-relaxed text-white">{walletAddress}</p>
              <button
                type="button"
                onClick={() => void copyAddress()}
                className="shrink-0 text-[#6ee7b7] hover:text-white"
                aria-label="Copy address"
              >
                <Copy className="h-4 w-4" />
              </button>
            </div>
            {copied && <p className="font-mono text-[8px] text-[#6ee7b7]">Address copied</p>}
          </div>
        ) : (
          <p className="mb-3 text-[11px] text-[#888]">Loading wallet address… refresh in a moment.</p>
        )}

        <WalletBalances eth={balances.eth} usdc={balances.usdc} loading={balLoading} />

        <div className="mb-3 flex gap-1 border border-[#1a3d2e] p-0.5">
          {(['deposit', 'withdraw', 'swap'] as const).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex-1 px-2 py-1.5 font-mono text-[9px] uppercase ${
                tab === id ? 'bg-[#6ee7b7]/15 text-white' : 'text-[#666] hover:text-[#aaa]'
              }`}
            >
              {id}
            </button>
          ))}
        </div>

        {tab === 'deposit' && (
          <div className="space-y-2">
            <TokenSelect label="Token to fund" value={depositToken} onChange={setDepositToken} />
            <p className="text-[11px] leading-relaxed text-[#888]">
              Send <strong className="text-[#ccc]">{depositToken}</strong> on <strong className="text-[#ccc]">Base</strong>{' '}
              to the address above from your personal wallet, exchange, or Coinbase. You also need a little{' '}
              <strong className="text-[#ccc]">ETH</strong> for gas when running onchain tools.
            </p>
            <Link
              href={`/agents?q=${encodeURIComponent(agentPrompt('deposit'))}`}
              className="morv-btn-fill flex w-full min-h-[40px] items-center justify-center text-[10px]"
            >
              Continue in Agent
            </Link>
          </div>
        )}

        {tab === 'withdraw' && (
          <div className="space-y-2">
            <TokenSelect label="Token to withdraw" value={withdrawToken} onChange={setWithdrawToken} />
            <p className="text-[11px] text-[#888]">
              Agent Wallet moves need your approval in Base Account (keys.coinbase.com).
            </p>
            <Link
              href={`/agents?q=${encodeURIComponent(agentPrompt('withdraw'))}`}
              className="morv-btn-ghost flex w-full min-h-[40px] items-center justify-center text-[10px]"
            >
              Withdraw {withdrawToken} in Agent
            </Link>
          </div>
        )}

        {tab === 'swap' && (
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
            <Link
              href={`/agents?q=${encodeURIComponent(agentPrompt('swap'))}`}
              className="morv-btn-fill flex w-full min-h-[40px] items-center justify-center text-[10px]"
            >
              Swap {swapTokenIn} → {swapTokenOut} in Agent
            </Link>
          </div>
        )}

        <a
          href={
            walletAddress
              ? `https://basescan.org/address/${walletAddress}`
              : 'https://docs.base.org/ai-agents/quickstart'
          }
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-flex items-center gap-1 font-mono text-[9px] text-[#666] hover:text-[#6ee7b7]"
        >
          View on Basescan <ExternalLink className="h-3 w-3" />
        </a>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleRevoke()}
          className="mt-4 flex w-full min-h-[40px] items-center justify-center gap-2 border border-[#333] font-mono text-[10px] text-[#888] hover:border-red-900/50 hover:text-red-300"
        >
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Unlink className="h-3.5 w-3.5" />}
          Revoke Agent Wallet
        </button>
        <p className="mt-2 text-center font-mono text-[8px] text-[#555]">
          Clears Morv session — funds stay on Base. Connect again to fix stuck swaps.
        </p>
      </div>
    );
  }

  const inner = (
    <>
      <div className="mb-2 flex items-center gap-2">
        <Wallet className="h-5 w-5 text-[var(--morv-accent)]" />
        <p className="font-sans text-sm font-bold text-white">Create your Agent Wallet</p>
      </div>
      <p className="mb-4 font-mono text-[11px] leading-relaxed text-[#aaa]">
        Onchain tools use a separate <strong className="text-white">Agent Wallet</strong> on Base
      </p>
      {error && <p className="mb-3 text-xs text-red-400">{error}</p>}
      <button
        type="button"
        disabled={busy}
        onClick={() => void handleCreate()}
        className="morv-btn-fill inline-flex min-h-[44px] w-full items-center justify-center gap-2 text-[11px] sm:w-auto sm:px-8"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Shield className="h-4 w-4" />}
        Allow — Connect Base Account
      </button>
      <a
        href="https://docs.base.org/ai-agents/quickstart"
        target="_blank"
        rel="noopener noreferrer"
        className="mt-3 inline-flex items-center gap-1 font-mono text-[9px] text-[#666] hover:text-[var(--morv-accent)]"
      >
        What is Base Account? <ExternalLink className="h-3 w-3" />
      </a>
    </>
  );

  if (variant === 'banner') {
    return (
      <div className="border-2 border-[var(--morv-accent)]/40 bg-gradient-to-br from-[#1a1208] to-[#0a0a0a] p-6">
        {inner}
      </div>
    );
  }

  return <div className="border border-[#333] bg-[#0a0a0a] p-4">{inner}</div>;
}

/** @deprecated Use AgentWalletCard */
export { AgentWalletCard as ConnectBaseAccount };
