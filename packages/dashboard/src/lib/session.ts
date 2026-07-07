const STORAGE_KEY = 'morv_api_key';
const ACCOUNT_KEY = 'morv_account_id';
const AGENT_WALLET_KEY = 'morv_agent_wallet';

export type StoredAgentWallet = {
  connected: boolean;
  walletAddress: string | null;
  reconnectRequired: boolean;
};

export function getStoredApiKey(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(STORAGE_KEY);
}

export function getStoredAccountId(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(ACCOUNT_KEY);
}

export function getStoredAgentWallet(): StoredAgentWallet | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(AGENT_WALLET_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredAgentWallet;
  } catch {
    return null;
  }
}

export function saveSession(apiKey: string, accountId?: string): void {
  localStorage.setItem(STORAGE_KEY, apiKey);
  if (accountId) localStorage.setItem(ACCOUNT_KEY, accountId);
}

export function saveAgentWalletSnapshot(wallet: StoredAgentWallet): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(AGENT_WALLET_KEY, JSON.stringify(wallet));
}

export function clearSession(): void {
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem(ACCOUNT_KEY);
  localStorage.removeItem(AGENT_WALLET_KEY);
}
