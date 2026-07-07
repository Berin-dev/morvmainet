import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { MorvProviders } from '@/components/MorvProviders';
import './globals.css';

const inter = Inter({ subsets: ['latin'], variable: '--font-inter' });
const mono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono' });

export const metadata: Metadata = {
  metadataBase: new URL('https://morv.run'),
  title: 'Morv — Build AI Agents on Base',
  description:
    'Infrastructure for autonomous AI agents on Base. MCP tools, x402 payments, AgentGuard spending policies. Open-source SDK.',
  openGraph: {
    title: 'Morv Labs',
    description: 'Build agents that move money — safely.',
    url: 'https://morv.run',
    siteName: 'Morv Labs',
    type: 'website',
    locale: 'en_US',
    images: [
      {
        url: '/icon.jpg',
        width: 1200,
        height: 1200,
        alt: 'Morv Labs — AI agent infrastructure on Base',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Morv Labs',
    description: 'Build agents that move money — safely.',
    images: ['/icon.jpg'],
  },
  icons: { icon: '/logo.jpg', apple: '/logo.jpg' },
  other: {
    google: 'notranslate',
    'base:app_id': '6a3d39acf2523513587e2c7b',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" translate="no" className={`${inter.variable} ${mono.variable} scroll-smooth`}>
      <head>
        <meta name="base:app_id" content="6a3d39acf2523513587e2c7b" />
      </head>
      <body className="font-sans antialiased" style={{ fontFamily: 'var(--font-inter), system-ui, sans-serif' }}>
        <MorvProviders>{children}</MorvProviders>
      </body>
    </html>
  );
}
