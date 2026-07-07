/** Read-only personal wallet (Privy) balances for Morv Agent. */

import { one } from '../db';
import { readWalletTokenBalances } from './wallet-balances';

export async function getAccountPersonalWalletAddress(accountId: string): Promise<string | null> {
  const row = await one<{ wallet_address: string | null }>(
    'SELECT wallet_address FROM accounts WHERE id = $1',
    [accountId]
  );
  return row?.wallet_address ?? null;
}

export async function readPersonalWalletFacts(accountId: string): Promise<string> {
  const address = await getAccountPersonalWalletAddress(accountId);
  if (!address) {
    return 'Personal wallet: not linked. User signed in without an onchain wallet — suggest wallet or X login with embedded wallet.';
  }

  const bal = await readWalletTokenBalances(address);

  return [
    'Wallet type: personal (Privy login wallet)',
    `Address: ${address}`,
    `ETH balance: ${bal.eth} ETH`,
    `USDC balance: ${bal.usdc} USDC`,
  ].join('\n');
}
