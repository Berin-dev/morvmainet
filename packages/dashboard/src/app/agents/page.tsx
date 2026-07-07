'use client';

import { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import MorvAgentsPageInner from './AgentsPageInner';

export default function MorvAgentsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-morv-bg">
          <Loader2 className="h-8 w-8 animate-spin text-[var(--morv-accent)]" />
        </div>
      }
    >
      <MorvAgentsPageInner />
    </Suspense>
  );
}
