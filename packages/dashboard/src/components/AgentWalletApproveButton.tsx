'use client';

import { useState } from 'react';
import { Loader2, Shield } from 'lucide-react';

type Props = {
  approvalUrl: string;
  disabled?: boolean;
  className?: string;
  onOpened?: () => void;
};

export function AgentWalletApproveButton({ approvalUrl, disabled, className = '', onOpened }: Props) {
  const [opening, setOpening] = useState(false);

  function handleApprove() {
    setOpening(true);
    onOpened?.();
    window.open(
      approvalUrl,
      'morv_agent_wallet_approve',
      'width=440,height=720,menubar=no,toolbar=no,location=yes,status=no'
    );
    window.setTimeout(() => setOpening(false), 600);
  }

  const busy = opening || disabled;

  return (
    <button
      type="button"
      disabled={busy}
      onClick={handleApprove}
      className={`morv-btn-fill flex w-full min-h-[48px] flex-col items-center justify-center gap-0.5 px-4 py-3 text-[11px] leading-tight disabled:opacity-60 ${className}`}
    >
      <span className="flex items-center gap-2 font-mono uppercase tracking-wide">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Shield className="h-4 w-4" />}
        Approve · Agent Wallet
      </span>
      <span className="font-mono text-[9px] font-normal normal-case tracking-normal text-black/70">
        Sign once in Base Account
      </span>
    </button>
  );
}
