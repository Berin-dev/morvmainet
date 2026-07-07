'use client';

import { useState } from 'react';
import { useSendTransaction, useWallets } from '@privy-io/react-auth';
import { encodeFunctionData, parseUnits } from 'viem';
import { Loader2, Wallet } from 'lucide-react';
import { purchaseCredits, MorvApiError } from '@/lib/morv-api';
import { getStoredApiKey } from '@/lib/session';
import { USDC_BASE, erc20TransferAbi, BASE_CHAIN_ID } from '@/lib/usdc';

const TREASURY = process.env.NEXT_PUBLIC_MORV_TREASURY ?? '';
const PACKS = [5, 10, 25, 50];

export function BuyCredits({ onSuccess }: { onSuccess?: (balance: number) => void }) {
  const { wallets } = useWallets();
  const { sendTransaction } = useSendTransaction();
  const [amount, setAmount] = useState(10);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  const wallet =
    wallets.find((w) => w.walletClientType === 'privy') ??
    wallets.find((w) => w.chainId === 'eip155:8453') ??
    wallets[0];

  async function handleBuy() {
    const apiKey = getStoredApiKey();
    if (!apiKey) {
      setError('Session expired — sign in again');
      return;
    }
    if (!wallet) {
      setError('No wallet connected via Privy');
      return;
    }
    if (!TREASURY) {
      setError('Treasury not configured (NEXT_PUBLIC_MORV_TREASURY)');
      return;
    }

    setLoading(true);
    setError('');
    setStatus('Preparing USDC transfer on Base...');

    try {
      await wallet.switchChain(BASE_CHAIN_ID);

      const data = encodeFunctionData({
        abi: erc20TransferAbi,
        functionName: 'transfer',
        args: [TREASURY as `0x${string}`, parseUnits(String(amount), 6)],
      });

      setStatus('Confirm in Privy wallet...');
      const { hash } = await sendTransaction(
        {
          to: USDC_BASE,
          data,
          chainId: BASE_CHAIN_ID,
        },
        { address: wallet.address }
      );

      setStatus('Verifying payment onchain...');
      const res = await purchaseCredits(apiKey, hash, amount);
      setStatus(`Added $${amount} credits`);
      onSuccess?.(res.balanceUsd);
    } catch (err) {
      setError(err instanceof MorvApiError ? err.message : err instanceof Error ? err.message : String(err));
      setStatus('');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="morv-card p-5">
      <div className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
        <Wallet className="h-4 w-4 text-morv-orange" />
        Buy credits
      </div>
      <p className="mb-4 text-xs leading-relaxed text-morv-muted">
        Pay USDC from your Privy wallet (embedded or connected). Works with X login + auto wallet.
      </p>

      <div className="mb-4 flex flex-wrap gap-2">
        {PACKS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setAmount(p)}
            className={`rounded-lg border px-3 py-1.5 font-mono text-xs transition ${
              amount === p
                ? 'border-morv-orange/50 bg-morv-orange/10 text-morv-orange'
                : 'border-[#333333] text-morv-muted hover:border-[#555555] hover:text-white'
            }`}
          >
            ${p}
          </button>
        ))}
      </div>

      {wallet && (
        <p className="mb-3 truncate font-mono text-[10px] text-morv-dim">
          {wallet.walletClientType === 'privy' ? 'embed' : 'wallet'} · {wallet.address.slice(0, 6)}…
          {wallet.address.slice(-4)}
        </p>
      )}

      {error && <p className="mb-2 text-xs text-red-400">{error}</p>}
      {status && !error && <p className="mb-2 text-xs text-emerald-400">{status}</p>}

      <button type="button" onClick={handleBuy} disabled={loading || !wallet} className="morv-btn-fill w-full py-2.5">
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : `Pay $${amount} USDC`}
      </button>
    </div>
  );
}
