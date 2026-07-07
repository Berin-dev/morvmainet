'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Image from 'next/image';
import { useLoginWithOAuth, usePrivy } from '@privy-io/react-auth';
import { Loader2, Wallet, Twitter, RefreshCw } from 'lucide-react';
import { MorvNav } from '@/components/MorvNav';
import { TerminalFrame, TerminalStatusBar } from '@/components/terminal/TerminalFrame';
import { useMorvAuth } from '@/hooks/useMorvAuth';
import { NEW_USER_CREDIT_USD } from '@/lib/feature-flags';

export default function LoginPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { ready, login } = usePrivy();
  const { initOAuth, loading: oauthLoading } = useLoginWithOAuth();
  const { authenticated, syncing, syncError, apiKey, sync } = useMorvAuth();

  useEffect(() => {
    if (!ready || syncing) return;
    if (authenticated && apiKey) {
      const next = searchParams.get('next');
      router.replace(next?.startsWith('/') ? next : '/agents');
    }
  }, [authenticated, apiKey, ready, syncing, router, searchParams]);

  const privyConfigured = Boolean(process.env.NEXT_PUBLIC_PRIVY_APP_ID);

  return (
    <div className="min-h-screen bg-morv-bg text-white">
      <MorvNav minimal />
      <main className="mx-auto max-w-md px-6 pb-20 pt-28">
        <TerminalStatusBar items={['Sign in', 'Privy · Base', syncing ? 'Syncing…' : 'Ready']} />

        <div className="mb-8 flex items-center gap-3">
          <Image src="/logo.jpg" alt="Morv" width={40} height={40} className="rounded-sm border border-[#333]" />
          <div>
            <h1 className="font-sans text-xl font-black uppercase tracking-tight">Sign in to Morv</h1>
            <p className="font-mono text-[10px] uppercase tracking-wider text-[#666]">
              Wallet or X · ${NEW_USER_CREDIT_USD} free credit for new accounts
            </p>
          </div>
        </div>

        {!privyConfigured ? (
          <TerminalFrame title="CONFIG ERROR">
            <p className="text-sm text-[#888]">
              Set <code className="text-[var(--morv-accent)]">NEXT_PUBLIC_PRIVY_APP_ID</code> on morv-web.
            </p>
          </TerminalFrame>
        ) : (
          <TerminalFrame title="Morv login" meta="Privy">
            <p className="mb-4 border border-[var(--morv-accent)]/25 bg-[var(--morv-accent)]/5 px-3 py-2 font-mono text-[11px] leading-relaxed text-[#ccc]">
              New here? You get{' '}
              <span className="text-[var(--morv-accent)]">${NEW_USER_CREDIT_USD} free credit</span> when you sign in —
              enough to try Morv Agent and paid runs.
            </p>
            <div className="space-y-3">
              <button
                type="button"
                disabled={!ready || oauthLoading || syncing}
                onClick={() => login({ loginMethods: ['wallet'] })}
                className="morv-btn-fill flex w-full items-center justify-center gap-2 py-3"
              >
                {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wallet className="h-4 w-4" />}
                Connect wallet
              </button>

              <button
                type="button"
                disabled={!ready || oauthLoading || syncing}
                onClick={() => initOAuth({ provider: 'twitter' })}
                className="morv-btn-fill flex w-full items-center justify-center gap-2 py-3"
              >
                {oauthLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Twitter className="h-4 w-4" />}
                Login with X
              </button>

              {syncError && (
                <div className="space-y-2 border border-red-500/30 bg-red-500/5 p-3">
                  <p className="text-xs text-red-400">{syncError}</p>
                  {authenticated && (
                    <button
                      type="button"
                      onClick={() => void sync()}
                      disabled={syncing}
                      className="morv-btn-ghost flex w-full items-center justify-center gap-2 py-2 text-xs"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                      Retry sync
                    </button>
                  )}
                </div>
              )}
              {syncing && !syncError && (
                <p className="font-mono text-[10px] text-[#666]">▸ syncing morv.run account…</p>
              )}
            </div>
          </TerminalFrame>
        )}
      </main>
    </div>
  );
}
