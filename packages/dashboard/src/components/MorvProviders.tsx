'use client';

import { PrivyProvider } from '@privy-io/react-auth';
import { MorvAuthProvider, MorvAuthStubProvider } from '@/context/MorvAuthContext';
import { baseChain } from '@/lib/chains';

const appId = process.env.NEXT_PUBLIC_PRIVY_APP_ID ?? '';

export function MorvProviders({ children }: { children: React.ReactNode }) {
  if (!appId) {
    return <MorvAuthStubProvider>{children}</MorvAuthStubProvider>;
  }

  return (
    <PrivyProvider
      appId={appId}
      config={{
        loginMethods: ['wallet', 'twitter'],
        appearance: {
          theme: 'dark',
          accentColor: '#ffb020',
          logo: '/logo.jpg',
        },
        embeddedWallets: {
          ethereum: {
            createOnLogin: 'users-without-wallets',
          },
        },
        defaultChain: baseChain,
        supportedChains: [baseChain],
      }}
    >
      <MorvAuthProvider>{children}</MorvAuthProvider>
    </PrivyProvider>
  );
}
