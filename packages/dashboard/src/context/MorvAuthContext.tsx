'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { usePrivy, useWallets } from '@privy-io/react-auth';
import { fetchBaseMcpStatus, getApiBase, MorvApiError, syncPrivyAccount } from '@/lib/morv-api';
import {
  clearSession,
  getStoredAgentWallet,
  getStoredApiKey,
  saveAgentWalletSnapshot,
  saveSession,
  type StoredAgentWallet,
} from '@/lib/session';

type MorvAuthContextValue = {
  ready: boolean;
  authenticated: boolean;
  syncing: boolean;
  syncError: string;
  apiKey: string | null;
  agentWallet: StoredAgentWallet | null;
  wallet: ReturnType<typeof useWallets>['wallets'][number] | undefined;
  walletAddress: string | null;
  privyUser: ReturnType<typeof usePrivy>['user'];
  sync: () => Promise<unknown>;
  refreshAgentWallet: () => Promise<void>;
  logout: () => Promise<void>;
};

const MorvAuthContext = createContext<MorvAuthContextValue | null>(null);

const stubAuthValue: MorvAuthContextValue = {
  ready: false,
  authenticated: false,
  syncing: false,
  syncError: '',
  apiKey: null,
  agentWallet: null,
  wallet: undefined,
  walletAddress: null,
  privyUser: null,
  sync: async () => null,
  refreshAgentWallet: async () => {},
  logout: async () => {},
};

export function MorvAuthStubProvider({ children }: { children: ReactNode }) {
  return <MorvAuthContext.Provider value={stubAuthValue}>{children}</MorvAuthContext.Provider>;
}

function privySyncErrorMessage(err: unknown): string {
  if (err instanceof MorvApiError) {
    if (err.status === 401) {
      return (
        'Sign-in token rejected by api.morv.run. ' +
        'On Railway morv-api, set PRIVY_APP_ID and PRIVY_APP_SECRET to the same Privy app as NEXT_PUBLIC_PRIVY_APP_ID on morv-web, then redeploy both services.'
      );
    }
    if (err.status === 503) {
      return 'Morv API has Privy disabled. Set PRIVY_APP_ID and PRIVY_APP_SECRET on Railway (morv-api).';
    }
    return err.message;
  }
  const raw = err instanceof Error ? err.message : String(err);
  if (
    raw.includes('NetworkError') ||
    raw.includes('Failed to fetch') ||
    raw.includes('Load failed')
  ) {
    return `Cannot reach Morv API at ${getApiBase()}. Set NEXT_PUBLIC_MORV_API_URL=https://api.morv.run on Railway (morv-web) and redeploy.`;
  }
  return raw;
}

async function fetchPrivyToken(getAccessToken: () => Promise<string | null>): Promise<string> {
  for (let attempt = 0; attempt < 3; attempt++) {
    const token = await getAccessToken();
    if (token) return token;
    await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
  }
  throw new Error('No Privy access token — try signing in again.');
}

function snapshotFromSync(res: Awaited<ReturnType<typeof syncPrivyAccount>>): StoredAgentWallet | null {
  if (!res.agentWallet) return null;
  return {
    connected: res.agentWallet.connected,
    walletAddress: res.agentWallet.walletAddress,
    reconnectRequired: Boolean(res.agentWallet.reconnectRequired),
  };
}

function snapshotFromStatus(status: Awaited<ReturnType<typeof fetchBaseMcpStatus>>): StoredAgentWallet {
  return {
    connected: status.connected,
    walletAddress: status.walletAddress ?? null,
    reconnectRequired: Boolean(status.reconnectRequired),
  };
}

export function MorvAuthProvider({ children }: { children: ReactNode }) {
  const { ready, authenticated, getAccessToken, logout: privyLogout, user } = usePrivy();
  const { wallets } = useWallets();
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState('');
  const [apiKey, setApiKey] = useState<string | null>(() => getStoredApiKey());
  const [agentWallet, setAgentWallet] = useState<StoredAgentWallet | null>(() => getStoredAgentWallet());
  const syncInFlight = useRef(false);
  const wasAuthenticated = useRef(false);

  const wallet =
    wallets.find((w) => w.walletClientType === 'privy') ??
    wallets.find((w) => w.chainId === 'eip155:8453') ??
    wallets[0];

  const applyAgentWallet = useCallback((snapshot: StoredAgentWallet | null) => {
    if (!snapshot) return;
    saveAgentWalletSnapshot(snapshot);
    setAgentWallet(snapshot);
  }, []);

  const refreshAgentWallet = useCallback(async () => {
    const key = apiKey ?? getStoredApiKey();
    if (!key) return;
    try {
      const status = await fetchBaseMcpStatus(key);
      applyAgentWallet(snapshotFromStatus(status));
    } catch {
      /* keep cached snapshot */
    }
  }, [apiKey, applyAgentWallet]);

  const sync = useCallback(async () => {
    if (!authenticated || !user?.id || syncInFlight.current) return null;
    syncInFlight.current = true;
    setSyncing(true);
    setSyncError('');

    const walletAddress = wallet?.address;

    try {
      let token = await fetchPrivyToken(getAccessToken);

      try {
        const res = await syncPrivyAccount(token, walletAddress);
        saveSession(res.apiKey, res.accountId);
        setApiKey(res.apiKey);
        const aw = snapshotFromSync(res);
        if (aw) applyAgentWallet(aw);
        else await refreshAgentWallet();
        return res;
      } catch (firstErr) {
        if (!(firstErr instanceof MorvApiError) || firstErr.status !== 401) {
          throw firstErr;
        }
        token = await fetchPrivyToken(getAccessToken);
        const res = await syncPrivyAccount(token, walletAddress);
        saveSession(res.apiKey, res.accountId);
        setApiKey(res.apiKey);
        const aw = snapshotFromSync(res);
        if (aw) applyAgentWallet(aw);
        else await refreshAgentWallet();
        return res;
      }
    } catch (err) {
      setSyncError(privySyncErrorMessage(err));
      return null;
    } finally {
      syncInFlight.current = false;
      setSyncing(false);
    }
  }, [authenticated, getAccessToken, user?.id, wallet?.address, applyAgentWallet, refreshAgentWallet]);

  useEffect(() => {
    if (!ready) return;

    if (authenticated) {
      wasAuthenticated.current = true;
      if (!user?.id) return;

      const stored = getStoredApiKey();
      if (stored && stored !== apiKey) setApiKey(stored);

      if (stored) {
        void refreshAgentWallet();
        if (!syncInFlight.current) void sync();
        return;
      }

      if (!apiKey && !syncError) void sync();
      return;
    }

    if (wasAuthenticated.current) {
      clearSession();
      setApiKey(null);
      setAgentWallet(null);
      setSyncError('');
      wasAuthenticated.current = false;
    }
  }, [ready, authenticated, user?.id, apiKey, syncError, sync, refreshAgentWallet]);

  async function logout() {
    clearSession();
    setApiKey(null);
    setAgentWallet(null);
    setSyncError('');
    wasAuthenticated.current = false;
    await privyLogout();
  }

  return (
    <MorvAuthContext.Provider
      value={{
        ready,
        authenticated,
        syncing,
        syncError,
        apiKey,
        agentWallet,
        wallet,
        walletAddress: wallet?.address ?? null,
        privyUser: user,
        sync,
        refreshAgentWallet,
        logout,
      }}
    >
      {children}
    </MorvAuthContext.Provider>
  );
}

export function useMorvAuth(): MorvAuthContextValue {
  const ctx = useContext(MorvAuthContext);
  if (!ctx) {
    throw new Error('useMorvAuth must be used within MorvAuthProvider');
  }
  return ctx;
}
