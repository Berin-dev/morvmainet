'use client';

import { useCallback, useEffect, useRef } from 'react';
import { pollAgentWalletRequestStatus, type ActionOutcomeView } from '@/lib/morv-api';

const TERMINAL = new Set(['confirmed', 'failed']);

export function useAgentWalletApprovalPoll(params: {
  apiKey?: string;
  outcome: ActionOutcomeView;
  onOutcomeUpdate: (next: ActionOutcomeView) => void;
}) {
  const { apiKey, outcome, onOutcomeUpdate } = params;
  const pollingRef = useRef(false);
  const outcomeRef = useRef(outcome);
  outcomeRef.current = outcome;

  const pollOnce = useCallback(async (): Promise<boolean> => {
    const current = outcomeRef.current;
    if (!apiKey || !current.requestId) return false;
    if (TERMINAL.has(current.approvalStatus ?? '')) return true;

    try {
      const res = await pollAgentWalletRequestStatus(apiKey, current.requestId);
      if (!res.ok) return false;

      const next: ActionOutcomeView = {
        ...current,
        approvalStatus:
          res.approvalStatus === 'pending' && current.approvalStatus === 'waiting_signature'
            ? 'waiting_signature'
            : res.approvalStatus,
        approvalStatusMessage: res.message,
      };

      if (res.approvalStatus === 'confirmed') {
        next.approvalStatus = 'confirmed';
        next.approvalUrl = undefined;
        next.title = 'Transaction confirmed';
      }
      if (res.approvalStatus === 'failed') {
        next.approvalStatus = 'failed';
        next.title = 'Transaction failed';
      }

      onOutcomeUpdate(next);
      return TERMINAL.has(next.approvalStatus ?? '');
    } catch {
      return false;
    }
  }, [apiKey, onOutcomeUpdate]);

  const pollLoop = useCallback(async () => {
    if (pollingRef.current) return;
    pollingRef.current = true;
    try {
      for (let i = 0; i < 40; i++) {
        const done = await pollOnce();
        if (done) break;
        await new Promise((r) => setTimeout(r, 3000));
      }
    } finally {
      pollingRef.current = false;
    }
  }, [pollOnce]);

  const onApproveOpened = useCallback(() => {
    const current = outcomeRef.current;
    onOutcomeUpdate({
      ...current,
      approvalStatus: 'waiting_signature',
      approvalStatusMessage: 'Complete signing in the Base Account window, then return here.',
    });
    void pollLoop();
  }, [onOutcomeUpdate, pollLoop]);

  useEffect(() => {
    function onReturn() {
      const current = outcomeRef.current;
      if (!current.approvalUrl && !current.requestId) return;
      if (TERMINAL.has(current.approvalStatus ?? '')) return;
      void pollOnce();
    }
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') onReturn();
    });
    return () => {
      window.removeEventListener('focus', onReturn);
    };
  }, [pollOnce]);

  return { onApproveOpened, pollOnce };
}
