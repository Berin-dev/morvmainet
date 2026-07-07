'use client';

import Link from 'next/link';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-morv-bg px-6 text-white">
      <div className="max-w-md border border-[#222] bg-[#0d0d0d] p-6">
        <p className="font-mono text-[10px] uppercase tracking-wider text-red-400">Error</p>
        <h1 className="mt-2 font-sans text-xl font-bold">Something went wrong</h1>
        <p className="mt-2 font-mono text-xs leading-relaxed text-[#888]">
          {error.message || 'Unexpected error'}
        </p>
        {error.digest && (
          <p className="mt-1 font-mono text-[10px] text-[#555]">digest: {error.digest}</p>
        )}
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={reset}
            className="morv-btn-fill px-4 py-2 text-[10px]"
          >
            Try again
          </button>
          <Link href="/" className="morv-btn-ghost px-4 py-2 text-[10px]">
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}