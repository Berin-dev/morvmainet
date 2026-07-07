'use client';

import { useState } from 'react';
import { Check, Copy, Key } from 'lucide-react';

function maskKey(key: string): string {
  if (key.length <= 12) return key;
  return `${key.slice(0, 6)}…${key.slice(-4)}`;
}

type Props = {
  apiKey: string;
  title?: string;
  description?: string;
};

export function ApiKeyCard({ apiKey, title = 'CLI API key', description }: Props) {
  const [copied, setCopied] = useState(false);

  async function copyKey() {
    await navigator.clipboard.writeText(apiKey);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="morv-card p-5">
      <p className="mb-3 flex items-center gap-2 text-sm font-semibold text-white">
        <Key className="h-4 w-4 text-morv-orange" />
        {title}
      </p>
      <p className="mb-3 text-xs text-morv-muted">
        {description ?? (
          <>
            Use this key with the Morv CLI: <code className="text-morv-orange">morv login --key …</code>
          </>
        )}
      </p>
      <div className="flex items-center gap-2 rounded-sm border border-[#3b2a0d] bg-[#080706] px-3 py-2">
        <code className="flex-1 truncate font-mono text-[11px] text-[#f8e5c3]">{maskKey(apiKey)}</code>
        <button
          type="button"
          onClick={() => void copyKey()}
          className="flex items-center gap-1 rounded-sm border border-[#5a3b08] px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-[#d4b178] transition hover:border-morv-orange hover:text-morv-orange"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3" />
              Copied
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              Copy
            </>
          )}
        </button>
      </div>
    </div>
  );
}
