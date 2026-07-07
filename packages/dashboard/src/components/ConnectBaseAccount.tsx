'use client';

import { useEffect, useState } from 'react';
import { ExternalLink, Link2, Loader2, Unlink } from 'lucide-react';
import {
  connectBaseMcp,
  disconnectBaseMcp,
  fetchBaseMcpStatus,
  type BaseMcpStatus,
} from '@/lib/morv-api';

type Props = {
  apiKey: string;
  onStatusChange?: (connected: boolean) => void;
};

export function ConnectBaseAccount({ apiKey, onStatusChange }: Props) {
  const [status, setStatus] = useState<BaseMcpStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function refresh() {
    try {
      const s = await fetchBaseMcpStatus(apiKey);
      setStatus(s);
      onStatusChange?.(s.connected);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  useEffect(() => {
    void refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiKey]);

  async function handleConnect() {
    setBusy(true);
    setError('');
    try {
      const { authUrl } = await connectBaseMcp(apiKey);
      window.open(authUrl, '_blank', 'noopener,noreferrer');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleDisconnect() {
    setBusy(true);
    setError('');
    try {
      await disconnectBaseMcp(apiKey);
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  const connected = status?.connected ?? false;

  return (
    <div className="border border-[#222] bg-[#0a0a0a] p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--morv-accent)]">
          Base Account
        </p>
        {connected ? (
          <span className="font-mono text-[9px] text-[#6ee7b7]">Connected</span>
        ) : (
          <span className="font-mono text-[9px] text-[#666]">Not connected</span>
        )}
      </div>
      <p className="mb-3 font-mono text-[11px] leading-relaxed text-[#888]">
        Link your Base Account for onchain reads, swaps, transfers, and DeFi. Every write action
        requires your approval in Base Account.
      </p>
      {status?.walletAddress && (
        <p className="mb-2 font-mono text-[10px] text-[#666]">
          Wallet {status.walletAddress.slice(0, 10)}…
        </p>
      )}
      {error && <p className="mb-2 text-xs text-red-400">{error}</p>}
      <div className="flex flex-wrap gap-2">
        {!connected ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleConnect()}
            className="morv-btn-fill inline-flex min-h-[40px] items-center gap-2 px-4 text-[10px]"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
            Connect Base Account
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDisconnect()}
            className="morv-btn-ghost inline-flex min-h-[40px] items-center gap-2 px-4 text-[10px]"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Unlink className="h-3.5 w-3.5" />}
            Disconnect
          </button>
        )}
        <a
          href="https://docs.base.org/ai-agents/quickstart"
          target="_blank"
          rel="noopener noreferrer"
          className="morv-btn-ghost inline-flex min-h-[40px] items-center gap-1 px-3 text-[10px]"
        >
          Docs <ExternalLink className="h-3 w-3" />
        </a>
      </div>
    </div>
  );
}
