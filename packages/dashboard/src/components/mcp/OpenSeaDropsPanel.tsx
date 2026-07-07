'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { fetchOpenSeaDropsPreview } from '@/lib/morv-api';

export function OpenSeaDropsPanel() {
  const [drops, setDrops] = useState<Array<{ slug: string; name: string }>>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    void fetchOpenSeaDropsPreview()
      .then((r) => setDrops(r.drops))
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  if (error) return null;
  if (!drops.length) return null;

  return (
    <div className="morv-card p-5">
      <p className="font-mono text-[10px] uppercase text-[var(--morv-accent)]">OpenSea · Base</p>
      <h3 className="mt-1 text-sm font-semibold text-white">Upcoming NFT drops</h3>
      <ul className="mt-3 max-h-40 space-y-1 overflow-y-auto font-mono text-[11px] text-[#aaa]">
        {drops.map((d) => (
          <li key={d.slug}>
            {d.name}{' '}
            <Link href={`/agents?q=${encodeURIComponent(`mint drop ${d.slug} on opensea`)}`} className="text-[var(--morv-accent)] hover:underline">
              mint
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
