'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Menu, User, X } from 'lucide-react';
import { useMorvAuth } from '@/hooks/useMorvAuth';
import { getStoredApiKey } from '@/lib/session';

const GITHUB = 'https://github.com/Morv-Labs/morv';
const DOCS = `${GITHUB}/blob/main/docs/ARCHITECTURE.md`;
const NPM = 'https://www.npmjs.com/package/@morv-labs/morv';
const HAS_PRIVY = Boolean(process.env.NEXT_PUBLIC_PRIVY_APP_ID);

const PUBLIC_NAV = [
  { href: '/b20', label: 'B20' },
  { href: '/#platform', label: 'Platform' },
  { href: '/agents', label: 'Agent' },
] as const;

const LOGGED_IN_NAV = [
  { href: '/mcp', label: 'MCP Hub' },
  { href: '/agents', label: 'Agent' },
  { href: '/b20', label: 'B20' },
] as const;

function XLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function BrandTitle({ size = 'nav' }: { size?: 'nav' | 'footer' }) {
  const textSize = size === 'footer' ? 'text-[10px]' : 'text-sm';
  return (
    <span className={`font-mono font-bold uppercase tracking-[0.14em] ${textSize}`}>
      <span className="text-[var(--morv-accent)]">MORV</span>
      <span className="text-white"> LABS</span>
    </span>
  );
}

function NavLinks({
  loggedIn,
  profileHref,
  avatarUrl,
  mobile = false,
  onNavigate,
}: {
  loggedIn: boolean;
  profileHref: string;
  avatarUrl?: string | null;
  mobile?: boolean;
  onNavigate?: () => void;
}) {
  const links = loggedIn ? LOGGED_IN_NAV : PUBLIC_NAV;

  if (mobile) {
    return (
      <div className="flex flex-col">
        {links.map((item) =>
          'external' in item && item.external ? (
            <a
              key={item.label}
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              className="block border-b border-[#222] py-3 font-mono text-sm uppercase tracking-wider text-[#ccc]"
              onClick={onNavigate}
            >
              {item.label}
            </a>
          ) : (
            <Link
              key={item.label}
              href={item.href}
              className="block border-b border-[#222] py-3 font-mono text-sm uppercase tracking-wider text-[#ccc]"
              onClick={onNavigate}
            >
              {item.label}
            </Link>
          )
        )}
        {loggedIn ? (
          <Link
            href={profileHref}
            className="mt-4 inline-flex items-center gap-2 border border-[#333] px-3 py-2 font-mono text-xs uppercase tracking-wider text-[#ccc]"
            onClick={onNavigate}
          >
            {avatarUrl ? (
              <Image src={avatarUrl} alt="Profile" width={20} height={20} className="h-5 w-5 rounded-full object-cover" />
            ) : (
              <span className="flex h-5 w-5 items-center justify-center rounded-full border border-[#444]">
                <User className="h-3.5 w-3.5 text-[#aaa]" />
              </span>
            )}
            Profile
          </Link>
        ) : (
          <Link href="/login" className="morv-btn-fill mt-4 block py-3 text-center" onClick={onNavigate}>
            Launch console
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="hidden items-center gap-3 md:flex md:gap-5">
      {links.map((item) =>
        'external' in item && item.external ? (
          <a key={item.label} href={item.href} target="_blank" rel="noopener noreferrer" className="morv-nav-link">
            {item.label}
          </a>
        ) : (
          <Link key={item.label} href={item.href} className="morv-nav-link">
            {item.label}
          </Link>
        )
      )}
      {loggedIn ? (
        <Link href={profileHref} className="morv-btn-ghost inline-flex items-center gap-2 py-2 text-[10px]">
          {avatarUrl ? (
            <Image src={avatarUrl} alt="Profile" width={20} height={20} className="h-5 w-5 rounded-full object-cover" />
          ) : (
            <span className="flex h-5 w-5 items-center justify-center rounded-full border border-[#444]">
              <User className="h-3.5 w-3.5 text-[#aaa]" />
            </span>
          )}
          Profile
        </Link>
      ) : (
        <Link href="/login" className="morv-btn-fill py-2">
          Launch console
        </Link>
      )}
    </div>
  );
}

function NavShell({
  loggedIn,
  profileHref,
  avatarUrl,
  minimal,
}: {
  loggedIn: boolean;
  profileHref: string;
  avatarUrl?: string | null;
  minimal?: boolean;
}) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  if (minimal) {
    return (
      <nav className="fixed inset-x-0 top-0 z-[999] flex h-[58px] items-center border-b border-[#222] bg-[rgba(10,10,10,0.92)] px-5 backdrop-blur-xl md:px-12">
        <Link href="/" className="flex items-center gap-2.5 no-underline">
          <Image src="/logo.jpg" alt="Morv Labs" width={26} height={26} className="rounded-sm" />
          <BrandTitle />
        </Link>
      </nav>
    );
  }

  return (
    <>
      <nav className="fixed inset-x-0 top-0 z-[999] flex h-[58px] items-center justify-between border-b border-[#222] bg-[rgba(10,10,10,0.92)] px-5 backdrop-blur-xl md:px-12">
        <Link href="/" className="flex items-center gap-2.5 no-underline">
          <Image src="/logo.jpg" alt="Morv Labs" width={26} height={26} className="rounded-sm" />
          <BrandTitle />
        </Link>
        <NavLinks loggedIn={loggedIn} profileHref={profileHref} avatarUrl={avatarUrl} />
        <button
          type="button"
          aria-label="Menu"
          className="flex h-10 w-10 items-center justify-center border border-[#333] md:hidden"
          onClick={() => setMenuOpen((o) => !o)}
        >
          {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </nav>
      {menuOpen && (
        <div className="fixed inset-0 top-[58px] z-[998] bg-black/95 px-5 py-6 md:hidden">
          <NavLinks
            loggedIn={loggedIn}
            profileHref={profileHref}
            avatarUrl={avatarUrl}
            mobile
            onNavigate={() => setMenuOpen(false)}
          />
        </div>
      )}
    </>
  );
}

function MorvNavPrivy({ minimal }: { minimal?: boolean }) {
  const { authenticated, privyUser } = useMorvAuth();
  const avatarUrl = privyUser?.twitter?.profilePictureUrl ?? null;

  return (
    <NavShell loggedIn={authenticated} profileHref="/profile" avatarUrl={avatarUrl} minimal={minimal} />
  );
}

function MorvNavLegacy({ minimal }: { minimal?: boolean }) {
  const pathname = usePathname();
  const [loggedIn, setLoggedIn] = useState(false);

  useEffect(() => {
    setLoggedIn(Boolean(getStoredApiKey()));
  }, [pathname]);

  return <NavShell loggedIn={loggedIn} profileHref="/profile" minimal={minimal} />;
}

export function MorvNav({ minimal = false }: { minimal?: boolean }) {
  if (HAS_PRIVY) return <MorvNavPrivy minimal={minimal} />;
  return <MorvNavLegacy minimal={minimal} />;
}

export function MorvFooter() {
  const X_URL = 'https://x.com/morvlabs';

  return (
    <footer className="flex flex-wrap items-center justify-between gap-4 border-t border-[#222] bg-black px-5 py-7 md:px-12">
      <Link href="/" className="flex items-center gap-2 no-underline">
        <Image src="/logo.jpg" alt="Morv Labs" width={20} height={20} className="rounded-sm" />
        <BrandTitle size="footer" />
      </Link>
      <div className="flex flex-wrap items-center gap-3 md:gap-4">
        <a
          href={NPM}
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono text-[10px] uppercase tracking-wider text-[#666] transition hover:text-[var(--morv-accent)]"
        >
          SDK
        </a>
        <a
          href={DOCS}
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono text-[10px] uppercase tracking-wider text-[#666] transition hover:text-[var(--morv-accent)]"
        >
          Docs
        </a>
        <a
          href={X_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Morv Labs on X"
          className="flex h-10 w-10 items-center justify-center border border-[#333] text-[#888] transition hover:border-[var(--morv-accent)] hover:text-[var(--morv-accent)]"
        >
          <XLogo className="h-4 w-4" />
        </a>
      </div>
      <span className="font-mono text-[10px] text-[#444]">© 2026 MORV LABS</span>
    </footer>
  );
}
