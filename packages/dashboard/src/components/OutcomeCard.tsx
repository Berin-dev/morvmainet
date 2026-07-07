'use client';

import { ExternalLink, CheckCircle2, Loader2, XCircle, Clock } from 'lucide-react';
import { AgentWalletApproveButton } from '@/components/AgentWalletApproveButton';
import { useAgentWalletApprovalPoll } from '@/hooks/useAgentWalletApprovalPoll';
import type { ActionOutcomeView } from '@/lib/morv-api';

type Props = {
  outcome: ActionOutcomeView;
  compact?: boolean;
  prominent?: boolean;
  apiKey?: string;
  onOutcomeUpdate?: (next: ActionOutcomeView) => void;
};

function StatusBanner({ outcome }: { outcome: ActionOutcomeView }) {
  const status = outcome.approvalStatus ?? 'pending';
  const msg = outcome.approvalStatusMessage;

  if (status === 'confirmed') {
    return (
      <div className="mb-3 flex items-start gap-2 rounded border border-[#1a4d3a] bg-[#0a2018] px-3 py-2 text-[11px] text-[#6ee7b7]">
        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{msg || 'Transaction confirmed on Base.'}</span>
      </div>
    );
  }
  if (status === 'failed') {
    return (
      <div className="mb-3 flex items-start gap-2 rounded border border-[#4d1a1a] bg-[#1a0a0a] px-3 py-2 text-[11px] text-[#f87171]">
        <XCircle className="mt-0.5 h-4 w-4 shrink-0" />
        <span>{msg || 'Transaction failed or was rejected.'}</span>
      </div>
    );
  }
  if (status === 'waiting_signature' || status === 'submitted') {
    return (
      <div className="mb-3 flex items-start gap-2 rounded border border-[#3d3520] bg-[#1a1608] px-3 py-2 text-[11px] text-[var(--morv-accent)]">
        <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin" />
        <span>{msg || 'Waiting for signature in Base Account…'}</span>
      </div>
    );
  }
  if (status === 'pending' && outcome.approvalUrl) {
    return (
      <div className="mb-3 flex items-start gap-2 text-[10px] text-[#888]">
        <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        <span>Step 1: tap Approve · Step 2: sign in Base Account · Step 3: status updates here</span>
      </div>
    );
  }
  return null;
}

export function OutcomeCard({ outcome, compact, prominent, apiKey, onOutcomeUpdate }: Props) {
  const showApprove = Boolean(outcome.approvalUrl);
  const secondaryLinks = outcome.links.filter((l) => l.url !== outcome.approvalUrl);

  const { onApproveOpened } = useAgentWalletApprovalPoll({
    apiKey,
    outcome,
    onOutcomeUpdate: onOutcomeUpdate ?? (() => {}),
  });

  if (!showApprove && !outcome.links.length && !outcome.imageUrl && !outcome.approvalStatusMessage) {
    if (outcome.approvalStatus !== 'confirmed' && outcome.approvalStatus !== 'failed') return null;
  }

  const approveFirst = showApprove && (prominent || compact !== false);

  if ((showApprove || outcome.approvalStatus) && (prominent || approveFirst)) {
    return (
      <div
        className={`border border-[#1a3d2e] bg-gradient-to-br from-[#0a1a12] to-[#071510] ${
          compact ? 'p-3' : 'p-4'
        }`}
      >
        <p className="mb-1 font-mono text-[10px] uppercase text-[#6ee7b7]">
          Agent Wallet
          {outcome.platform ? ` · ${outcome.platform}` : ''}
        </p>
        <StatusBanner outcome={outcome} />
        {!outcome.approvalStatusMessage && showApprove && (
          <p className="mb-3 text-[11px] leading-relaxed text-[#aaa]">
            {outcome.title || 'Onchain action ready'} — tap below to sign in Base Account.
          </p>
        )}
        {outcome.imageUrl && (
          <div className="relative mb-3 aspect-square max-h-36 w-full max-w-[140px] overflow-hidden border border-[#1a3d2e] bg-[#111]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={outcome.imageUrl} alt="" className="h-full w-full object-cover" />
          </div>
        )}
        {showApprove && (
          <AgentWalletApproveButton approvalUrl={outcome.approvalUrl!} onOpened={onApproveOpened} />
        )}
        {secondaryLinks.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2 border-t border-[#1a3d2e] pt-3">
            {secondaryLinks.map((link) => (
              <a
                key={link.url}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="morv-btn-ghost inline-flex items-center gap-1 px-3 py-1.5 text-[10px]"
              >
                {link.label} <ExternalLink className="h-3 w-3" />
              </a>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`border border-[var(--morv-accent)]/25 bg-[#0a0a0a] ${compact ? 'p-3' : 'p-4'}`}>
      <p className="mb-2 font-mono text-[10px] uppercase text-[var(--morv-accent)]">
        {outcome.title}
        {outcome.platform ? ` · ${outcome.platform}` : ''}
      </p>
      <StatusBanner outcome={outcome} />
      {outcome.imageUrl && (
        <div className="relative mb-3 aspect-square max-h-40 w-full max-w-[160px] overflow-hidden border border-[#333] bg-[#111]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={outcome.imageUrl} alt="" className="h-full w-full object-cover" />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {showApprove && (
          <AgentWalletApproveButton
            approvalUrl={outcome.approvalUrl!}
            onOpened={onApproveOpened}
            className="!w-auto"
          />
        )}
        {secondaryLinks.map((link) => (
          <a
            key={link.url}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            className="morv-btn-ghost inline-flex items-center gap-1 px-3 py-1.5 text-[10px]"
          >
            {link.label} <ExternalLink className="h-3 w-3" />
          </a>
        ))}
      </div>
    </div>
  );
}
