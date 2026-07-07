'use client';

import { CheckCircle2, Circle } from 'lucide-react';
import Link from 'next/link';

type Step = {
  id: string;
  label: string;
  done: boolean;
  hint?: string;
  href?: string;
};

export function OnboardingChecklist(props: {
  privyOk: boolean;
  xLinked: boolean;
  agentWalletOk: boolean;
  apiKeyOk: boolean;
}) {
  const steps: Step[] = [
    {
      id: 'privy',
      label: 'Sign in with Privy',
      done: props.privyOk,
      hint: 'Wallet or X login',
    },
    {
      id: 'x',
      label: 'Link X for @morvlabs bot',
      done: props.xLinked,
      hint: 'Required for Bot X replies',
    },
    {
      id: 'agent',
      label: 'Connect Base Account (Agent Wallet)',
      done: props.agentWalletOk,
      hint: 'Swap, NFT, plugins on Base',
    },
    {
      id: 'api',
      label: 'Copy API key',
      done: props.apiKeyOk,
      hint: 'SDK + MCP gateway',
    },
  ];

  const doneCount = steps.filter((s) => s.done).length;

  return (
    <div className="morv-card p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="font-mono text-[10px] uppercase tracking-wider text-[var(--morv-accent)]">Getting started</p>
          <h2 className="mt-1 font-sans text-lg font-bold text-white">Onboarding checklist</h2>
        </div>
        <span className="font-mono text-xs text-[#888]">
          {doneCount}/{steps.length}
        </span>
      </div>
      <ul className="mt-4 space-y-3">
        {steps.map((step) => (
          <li key={step.id} className="flex items-start gap-3 text-sm">
            {step.done ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--morv-accent)]" />
            ) : (
              <Circle className="mt-0.5 h-4 w-4 shrink-0 text-[#555]" />
            )}
            <div>
              <p className={step.done ? 'text-[#ccc]' : 'font-medium text-white'}>{step.label}</p>
              {step.hint && <p className="font-mono text-[10px] text-[#666]">{step.hint}</p>}
            </div>
          </li>
        ))}
      </ul>
      {doneCount < steps.length && (
        <p className="mt-4 font-mono text-[11px] leading-relaxed text-[#888]">
          Complete all steps for smooth Agent Wallet + Bot X.{' '}
          <Link href="/agents" className="text-[var(--morv-accent)] underline-offset-2 hover:underline">
            Open Morv Agent
          </Link>
        </p>
      )}
    </div>
  );
}
