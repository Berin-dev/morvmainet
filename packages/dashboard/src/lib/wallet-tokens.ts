export type WalletToken = 'ETH' | 'USDC';

export const WALLET_TOKENS: WalletToken[] = ['ETH', 'USDC'];

export function formatBalanceAmount(value: string, token: WalletToken): string {
  const n = parseFloat(value);
  if (!Number.isFinite(n)) return '0';
  const digits = token === 'ETH' ? 4 : 2;
  return n.toLocaleString(undefined, { maximumFractionDigits: digits });
}

export function otherToken(token: WalletToken): WalletToken {
  return token === 'ETH' ? 'USDC' : 'ETH';
}
