import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { MorvNav, MorvFooter } from '@/components/MorvNav';

type Props = {
  tag: string;
  title: string;
  description?: string;
  children: React.ReactNode;
};

export function B20PageShell({ tag, title, description, children }: Props) {
  return (
    <div className="min-h-screen bg-morv-bg text-white">
      <MorvNav />
      <main className="mx-auto max-w-3xl px-5 pb-24 pt-[72px] md:px-8">
        <Link
          href="/b20"
          className="mb-6 inline-flex items-center gap-1 font-mono text-[10px] uppercase text-[#666] transition hover:text-[var(--morv-accent)]"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
          B20 hub
        </Link>
        <p className="morv-section-tag">{tag}</p>
        <h1 className="font-sans text-[clamp(24px,3.5vw,36px)] font-black uppercase text-white">{title}</h1>
        {description && (
          <p className="mt-3 max-w-xl font-mono text-xs leading-relaxed text-[#888]">{description}</p>
        )}
        <div className="mt-8">{children}</div>
      </main>
      <MorvFooter />
    </div>
  );
}
