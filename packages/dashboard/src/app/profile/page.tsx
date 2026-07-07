'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { KeyRound, Link2, LogOut, User, Wallet } from 'lucide-react';
import { MorvNav } from '@/components/MorvNav';
import { ApiKeyCard } from '@/components/ApiKeyCard';
import { AgentWalletCard } from '@/components/AgentWalletCard';
import { PersonalWalletCard } from '@/components/PersonalWalletCard';
import { OnboardingChecklist } from '@/components/OnboardingChecklist';
import { useMorvAuth } from '@/hooks/useMorvAuth';
import { usePrivy } from '@privy-io/react-auth';
import { fetchXLinkStatus, linkXAccount } from '@/lib/morv-api';

function shortAddress(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-4)}`;
}

export default function ProfilePage() {
  const router = useRouter();
  const { ready, authenticated, syncing, apiKey, walletAddress, privyUser, logout } = useMorvAuth();
  const { getAccessToken } = usePrivy();
  const [xLinked, setXLinked] = useState(false);
  const [xBotUsername, setXBotUsername] = useState<string | null>(null);
  const [xLinkBusy, setXLinkBusy] = useState(false);
  const [xLinkError, setXLinkError] = useState('');

  const refreshXLink = useCallback(async () => {
    if (!apiKey) return;
    try {
      const status = await fetchXLinkStatus(apiKey);
      setXLinked(status.linked);
      setXBotUsername(status.username);
    } catch {
      setXLinked(false);
      setXBotUsername(null);
    }
  }, [apiKey]);

  useEffect(() => {
    if (!apiKey) return;
    void refreshXLink();
  }, [apiKey, refreshXLink]);

  async function handleLinkXBot() {
    if (!apiKey) return;
    setXLinkBusy(true);
    setXLinkError('');
    try {
      const token = await getAccessToken();
      if (!token) throw new Error('Sign in with Privy first');
      const res = await linkXAccount(apiKey, token);
      setXLinked(true);
      setXBotUsername(res.username);
    } catch (err) {
      setXLinkError(err instanceof Error ? err.message : 'Link failed');
    } finally {
      setXLinkBusy(false);
    }
  }

  useEffect(() => {
    if (!ready || syncing) return;
    if (!authenticated || !apiKey) router.replace('/login?next=/profile');
  }, [ready, syncing, authenticated, apiKey, router]);

  async function handleSignOut() {
    await logout();
    router.push('/login');
  }

  if (!ready || syncing || !apiKey) {
    return (
      <div className="min-h-screen bg-morv-bg text-white">
        <MorvNav />
      </div>
    );
  }

  const xUsername = privyUser?.twitter?.username ?? null;
  const avatarUrl = privyUser?.twitter?.profilePictureUrl ?? null;

  return (
    <div className="min-h-screen bg-morv-bg text-white">
      <MorvNav />

      <main className="mx-auto max-w-4xl px-5 pb-20 pt-24 md:px-8">
        <p className="morv-section-tag">Profile</p>
        <h1 className="font-sans text-[clamp(24px,3.5vw,36px)] font-black uppercase tracking-tight">Account & keys</h1>

        <section className="mt-6">
          <OnboardingChecklist
            privyOk={Boolean(privyUser ?? apiKey)}
            xLinked={xLinked}
            agentWalletOk={Boolean(walletAddress)}
            apiKeyOk={Boolean(apiKey)}
          />
        </section>

        <section className="mt-6 grid gap-4 md:grid-cols-[1fr_auto]">
          <div className="morv-card p-5">
            <div className="flex items-center gap-3">
              {avatarUrl ? (
                <img src={avatarUrl} alt="Profile" className="h-10 w-10 rounded-full border border-[#333] object-cover" />
              ) : (
                <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[#333]">
                  <User className="h-5 w-5 text-[#888]" />
                </span>
              )}
              <div>
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#666]">Login method</p>
                <p className="text-sm font-semibold text-white">
                  {xUsername ? `X @${xUsername}` : walletAddress ? 'Wallet address' : 'Account'}
                </p>
              </div>
            </div>
            <div className="mt-4 space-y-2 text-xs text-[#aaa]">
              {walletAddress && (
                <p className="flex items-center gap-2 font-mono">
                  <Wallet className="h-3.5 w-3.5 text-[var(--morv-accent)]" />
                  {shortAddress(walletAddress)}
                </p>
              )}
              <p className="flex items-center gap-2 font-mono">
                <KeyRound className="h-3.5 w-3.5 text-[var(--morv-accent)]" />
                One API key for Morv + MCP
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="morv-btn-ghost inline-flex h-fit items-center gap-2 px-4 py-2 text-[10px]"
          >
            <LogOut className="h-4 w-4" />
            Sign out
          </button>
        </section>

        <section className="mt-6 space-y-4">
          <p className="font-mono text-[10px] uppercase tracking-wider text-[#666]">Wallets</p>
          <div className="grid gap-4 md:grid-cols-2">
            <PersonalWalletCard />
            <AgentWalletCard apiKey={apiKey} />
          </div>
          <p className="text-xs leading-relaxed text-[#666]">
            <strong className="text-[#aaa]">Personal wallet</strong> (Privy) — deposit, withdraw, swap.{' '}
            <strong className="text-[#aaa]">Agent Wallet</strong> (Base) — onchain DeFi; connect once per Morv account.{' '}
            <Link href="https://docs.base.org/ai-agents/quickstart" className="text-[var(--morv-accent)] hover:underline">
              Base MCP docs
            </Link>
          </p>
        </section>

        <section className="mt-6">
          <p className="mb-3 font-mono text-[10px] uppercase tracking-wider text-[#666]">@morvlabs bot</p>
          <div className="morv-card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-semibold text-white">
                  {xLinked
                    ? `Linked as @${xBotUsername ?? xUsername ?? 'user'}`
                    : 'Link X to use @morvlabs onchain'}
                </p>
                <p className="mt-1 text-xs text-[#888]">
                  Login with X on morv.run links your account automatically. Mention @morvlabs to run Base tools.
                </p>
                {xLinkError && <p className="mt-2 text-xs text-red-400">{xLinkError}</p>}
              </div>
              {!xLinked && xUsername && (
                <button
                  type="button"
                  disabled={xLinkBusy}
                  onClick={() => void handleLinkXBot()}
                  className="morv-btn-primary inline-flex items-center gap-2 px-4 py-2 text-[10px] disabled:opacity-50"
                >
                  <Link2 className="h-4 w-4" />
                  {xLinkBusy ? 'Linking…' : 'Link @morvlabs'}
                </button>
              )}
              {!xUsername && (
                <p className="text-xs text-[#666]">
                  Sign in with X on{' '}
                  <Link href="/login" className="text-[var(--morv-accent)] hover:underline">
                    login
                  </Link>{' '}
                  first.
                </p>
              )}
            </div>
          </div>
        </section>

        <section className="mt-6">
          <p className="mb-3 font-mono text-[10px] uppercase tracking-wider text-[#666]">API keys</p>
          <ApiKeyCard
            apiKey={apiKey}
            title="Morv API key"
            description="One key for Morv Agent, MCP Hub, and CLI (morv login --key …)."
          />
        </section>
      </main>
    </div>
  );
}
