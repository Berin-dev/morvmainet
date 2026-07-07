'use client';

import { useCallback, useState } from 'react';
import { useFundWallet, useSendTransaction, useWallets } from '@privy-io/react-auth';
import { parseUnits } from 'viem';
import { buildKyberSwapTx, type SwapTokenRef } from '@/lib/kyber-swap';
import { BASE_CHAIN_ID, USDC_BASE, usdcTransferData } from '@/lib/usdc';
import { basescanTxUrl } from '@/lib/usdc';
import type { WalletToken } from '@/lib/wallet-tokens';

export function usePrivyEmbeddedWallet() {
  const { wallets } = useWallets();
  return (
    wallets.find((w) => w.walletClientType === 'privy') ??
    wallets.find((w) => w.chainId === 'eip155:8453') ??
    wallets[0]
  );
}

export function usePrivyWalletActions() {
  const wallet = usePrivyEmbeddedWallet();
  const { fundWallet } = useFundWallet();
  const { sendTransaction } = useSendTransaction();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const ensureWallet = useCallback(() => {
    if (!wallet?.address) throw new Error('No Privy wallet — sign in with X or connect a wallet.');
    return wallet;
  }, [wallet]);

  const deposit = useCallback(
    async (token: WalletToken = 'USDC') => {
      const w = ensureWallet();
      setBusy(true);
      setError('');
      setStatus('Opening deposit — scan QR or copy address…');
      try {
        await w.switchChain(BASE_CHAIN_ID);
        await fundWallet(w.address, {
          chain: { id: BASE_CHAIN_ID },
          asset: token === 'USDC' ? 'USDC' : 'native-currency',
          defaultFundingMethod: 'manual',
          uiConfig: {
            receiveFundsTitle: `Deposit ${token} to your wallet`,
            receiveFundsSubtitle: `Send ${token} on Base to this address or scan the QR code.`,
          },
        });
        setStatus('Deposit flow opened in Privy.');
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (!msg.toLowerCase().includes('closed') && !msg.toLowerCase().includes('cancel')) {
          setError(msg);
        }
        setStatus('');
      } finally {
        setBusy(false);
      }
    },
    [ensureWallet, fundWallet]
  );

  const withdrawUsdc = useCallback(
    async (toAddress: string, amountUsd: number) => {
      const w = ensureWallet();
      if (!/^0x[a-fA-F0-9]{40}$/.test(toAddress.trim())) {
        throw new Error('Invalid recipient address');
      }
      if (amountUsd <= 0) throw new Error('Amount must be greater than zero');

      setBusy(true);
      setError('');
      setStatus('Confirm withdraw in Privy…');
      try {
        await w.switchChain(BASE_CHAIN_ID);
        const data = usdcTransferData(toAddress.trim() as `0x${string}`, amountUsd);
        const { hash } = await sendTransaction(
          { to: USDC_BASE, data, chainId: BASE_CHAIN_ID },
          { address: w.address }
        );
        setStatus(`Sent · ${basescanTxUrl(hash)}`);
        return hash;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        setStatus('');
        throw e;
      } finally {
        setBusy(false);
      }
    },
    [ensureWallet, sendTransaction]
  );

  const withdrawEth = useCallback(
    async (toAddress: string, amountEth: string) => {
      const w = ensureWallet();
      if (!/^0x[a-fA-F0-9]{40}$/.test(toAddress.trim())) {
        throw new Error('Invalid recipient address');
      }
      const value = parseUnits(amountEth, 18);
      if (value <= BigInt(0)) throw new Error('Amount must be greater than zero');

      setBusy(true);
      setError('');
      setStatus('Confirm withdraw in Privy…');
      try {
        await w.switchChain(BASE_CHAIN_ID);
        const { hash } = await sendTransaction(
          {
            to: toAddress.trim() as `0x${string}`,
            value,
            chainId: BASE_CHAIN_ID,
          },
          { address: w.address }
        );
        setStatus(`Sent · ${basescanTxUrl(hash)}`);
        return hash;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        setStatus('');
        throw e;
      } finally {
        setBusy(false);
      }
    },
    [ensureWallet, sendTransaction]
  );

  const withdraw = useCallback(
    async (token: WalletToken, toAddress: string, amount: string) => {
      if (token === 'USDC') {
        const amt = parseFloat(amount);
        if (!Number.isFinite(amt)) throw new Error('Invalid amount');
        return withdrawUsdc(toAddress, amt);
      }
      return withdrawEth(toAddress, amount);
    },
    [withdrawEth, withdrawUsdc]
  );

  const swap = useCallback(
    async (tokenIn: WalletToken, tokenOut: WalletToken, amountHuman: string) => {
      const w = ensureWallet();
      if (tokenIn === tokenOut) throw new Error('Pick two different tokens');
      if (!amountHuman || parseFloat(amountHuman) <= 0) throw new Error('Enter a valid amount');

      setBusy(true);
      setError('');
      setStatus('Getting swap quote…');
      try {
        await w.switchChain(BASE_CHAIN_ID);
        const tx = await buildKyberSwapTx({
          tokenIn,
          tokenOut,
          amountHuman,
          walletAddress: w.address,
        });
        setStatus('Confirm swap in Privy…');
        const { hash } = await sendTransaction(
          {
            to: tx.to,
            data: tx.data,
            value: tx.value,
            chainId: BASE_CHAIN_ID,
          },
          { address: w.address }
        );
        setStatus(`Swap submitted · ${basescanTxUrl(hash)}`);
        return hash;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        setStatus('');
        throw e;
      } finally {
        setBusy(false);
      }
    },
    [ensureWallet, sendTransaction]
  );

  const swapTokens = useCallback(
    async (params: {
      tokenIn: SwapTokenRef;
      tokenOut: SwapTokenRef;
      amountHuman: string;
      decimalsIn?: number;
      decimalsOut?: number;
    }) => {
      const w = ensureWallet();
      if (params.tokenIn === params.tokenOut) throw new Error('Pick two different tokens');
      if (!params.amountHuman || parseFloat(params.amountHuman) <= 0) throw new Error('Enter a valid amount');

      setBusy(true);
      setError('');
      setStatus('Getting swap quote…');
      try {
        await w.switchChain(BASE_CHAIN_ID);
        const tx = await buildKyberSwapTx({
          tokenIn: params.tokenIn,
          tokenOut: params.tokenOut,
          amountHuman: params.amountHuman,
          walletAddress: w.address,
          decimalsIn: params.decimalsIn,
          decimalsOut: params.decimalsOut,
        });
        setStatus('Confirm swap in Privy…');
        const { hash } = await sendTransaction(
          { to: tx.to, data: tx.data, value: tx.value, chainId: BASE_CHAIN_ID },
          { address: w.address }
        );
        setStatus(`Swap submitted · ${basescanTxUrl(hash)}`);
        return hash;
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        setError(msg);
        setStatus('');
        throw e;
      } finally {
        setBusy(false);
      }
    },
    [ensureWallet, sendTransaction]
  );

  return {
    wallet,
    walletAddress: wallet?.address ?? null,
    busy,
    status,
    error,
    setError,
    setStatus,
    deposit,
    withdraw,
    withdrawUsdc,
    withdrawEth,
    swap,
    swapTokens,
  };
}
