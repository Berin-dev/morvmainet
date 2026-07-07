'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bot, ChevronDown, ChevronUp, Loader2, Play, Sparkles } from 'lucide-react';
import { TerminalFrame } from '@/components/terminal/TerminalFrame';
import { AgentActivityTimeline } from '@/components/AgentActivityTimeline';
import { PluginPromptPicker } from '@/components/agents/PluginPromptPicker';
import { usePrivyWalletActions } from '@/hooks/usePrivyWalletActions';
import { useMorvAuth } from '@/hooks/useMorvAuth';
import { agentChat, connectBaseMcp, type AgentChatProposal, type AgentChatResponse, type AgentStep, type ActionOutcomeView } from '@/lib/morv-api';
import { normalizeTerminalSteps } from '@/lib/normalize-terminal-steps';
import { formatAgentReplyForDisplay } from '@/lib/format-agent-reply';
import { OutcomeCard } from '@/components/OutcomeCard';

type ChatMsg = {
  id: string;
  role: 'user' | 'agent';
  text: string;
  proposals?: AgentChatProposal[];
  outcome?: ActionOutcomeView;
};

const SKILLS = [
  { title: 'Personal wallet', desc: 'Deposit QR, withdraw & swap via Privy' },
  { title: 'Agent Wallet', desc: 'DeFi tools — approve in Base Account' },
  { title: 'Trade & DeFi', desc: 'Kyber, Balancer, Yield, Hydrex tools' },
  { title: 'Deploy & Buy', desc: 'Printr, Flaunch, OpenSea, Bitrefill, GMGN' },
  { title: 'B20 tokens', desc: 'Deploy native B20 on Sepolia' },
  { title: 'Integrity Guard', desc: 'Free — parallel claim checks' },
  { title: 'Collective Memory', desc: 'Free — store & recall context' },
];

function isFreeAutoRunProposal(p: AgentChatProposal): boolean {
  if (p.kind === 'setup_agent_wallet' || p.kind === 'privy_wallet') return false;
  const price = p.priceUsd ? parseFloat(p.priceUsd) : 0;
  if (Number.isFinite(price) && price > 0) return false;
  return p.kind === 'base_mcp' || p.kind === 'scrape';
}

function shouldShowProposalCards(proposals: AgentChatProposal[]): boolean {
  if (proposals.length === 0) return false;
  if (proposals.length > 1) return true;
  return !isFreeAutoRunProposal(proposals[0]!);
}

function proposalKindLabel(p: AgentChatProposal) {
  if (p.meta?.internalRoute === 'integrity') return 'GUARD';
  if (p.meta?.internalRoute === 'memory_query') return 'MEMORY';
  if (p.meta?.serviceType === 'registry' || p.resource.startsWith('acp:')) return 'AGENT';
  switch (p.kind) {
    case 'scrape':
      return 'READ';
    case 'mcp':
      return 'TOOL';
    case 'base_mcp':
      return 'ONCHAIN';
    case 'setup_agent_wallet':
      return 'WALLET';
    case 'privy_wallet':
      return 'PRIVY';
    case 'b20':
      return 'B20';
    default:
      return 'API';
  }
}

function buildConfirmPayload(
  p: AgentChatProposal,
  taskPrompt: string
): NonNullable<Parameters<typeof agentChat>[1]['confirmProposal']> {
  const base = {
    kind: p.kind,
    priceUsd: p.priceUsd,
    taskPrompt,
  };
  if (p.kind === 'scrape') {
    return { ...base, url: p.resource, question: p.meta?.question ?? taskPrompt };
  }
  if (p.kind === 'mcp') {
    return { ...base, mcpEndpoint: p.resource, mcpToolName: p.meta?.mcpToolName };
  }
  if (p.kind === 'base_mcp') {
    return {
      ...base,
      baseMcpTool: p.meta?.baseMcpTool,
      baseMcpArgs: p.meta?.baseMcpArgs,
      baseMcpPluginFlow: p.meta?.baseMcpPluginFlow,
      baseMcpMediaUrl: p.meta?.baseMcpMediaUrl,
      baseMcpPluginId: p.meta?.pluginId,
      baseMcpDropSlug: p.meta?.dropSlug,
    };
  }
  if (p.kind === 'b20') {
    return {
      ...base,
      b20CommandId: p.meta?.b20CommandId,
      b20Args: p.meta?.b20Args,
      b20Network: p.meta?.b20Network,
      b20DeployName: p.meta?.b20DeployName,
      b20DeploySymbol: p.meta?.b20DeploySymbol,
      b20DeployVariant: p.meta?.b20DeployVariant,
    };
  }
  return { ...base, resourceUrl: p.resource, serviceType: p.meta?.serviceType };
}

function renderText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? (
      <strong key={i} className="font-semibold text-white">
        {part.slice(2, -2)}
      </strong>
    ) : (
      <span key={i}>{part}</span>
    )
  );
}

type Props = {
  apiKey: string;
  balance: number | null;
  onBalanceChange: (b: number) => void;
  initialPrompt?: string;
};

export function MorvUnifiedAgent({ apiKey, balance, onBalanceChange, initialPrompt = '' }: Props) {
  const { agentWallet, refreshAgentWallet } = useMorvAuth();
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 'welcome',
      role: 'agent',
      text: "Hi — I'm **Morv Agent**. Ask me about Base tools, DeFi, B20, or anything onchain.\n\nWallets & API keys are on your **Profile** page.",
    },
  ]);
  const [input, setInput] = useState(initialPrompt);
  const [busy, setBusy] = useState(false);
  const [activitySteps, setActivitySteps] = useState<AgentStep[] | null>(null);
  const [skillsOpen, setSkillsOpen] = useState(false);
  const [walletSetupBusy, setWalletSetupBusy] = useState(false);
  const [pendingRun, setPendingRun] = useState<{ proposal: AgentChatProposal; prompt: string } | null>(null);
  const [privyWithdrawOpen, setPrivyWithdrawOpen] = useState(false);
  const [privySwapOpen, setPrivySwapOpen] = useState(false);
  const [withdrawTo, setWithdrawTo] = useState('');
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [swapAmount, setSwapAmount] = useState('');
  const privyWallet = usePrivyWalletActions();
  const chatRef = useRef<HTMLDivElement>(null);
  const activityRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    void refreshAgentWallet();
  }, [apiKey, refreshAgentWallet]);

  useEffect(() => {
    chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (activitySteps?.length) {
      activityRef.current?.scrollTo({ top: activityRef.current.scrollHeight, behavior: 'smooth' });
    }
  }, [activitySteps]);

  function historyForApi(): Array<{ role: 'user' | 'assistant'; content: string }> {
    return messages
      .filter((m) => m.id !== 'welcome')
      .slice(-10)
      .map((m) => ({
        role: m.role === 'user' ? ('user' as const) : ('assistant' as const),
        content: m.text,
      }));
  }

  async function sendChat(params: {
    text: string;
    confirmProposal?: AgentChatProposal;
    taskPrompt?: string;
  }) {
    const text = params.text.trim();
    if (!params.confirmProposal && !text) return;

    if (!params.confirmProposal) {
      setMessages((m) => [...m, { id: `u-${Date.now()}`, role: 'user', text }]);
      setInput('');
    }

    setBusy(true);
    setActivitySteps([{ id: 'read', label: 'Reading your message…', status: 'running' }]);
    setPendingRun(null);

    try {
      const res: AgentChatResponse = await agentChat(apiKey, {
        message: params.taskPrompt?.trim() || text,
        history: historyForApi(),
        confirmProposal: params.confirmProposal
          ? buildConfirmPayload(params.confirmProposal, params.taskPrompt || text)
          : undefined,
      });

      onBalanceChange(res.balanceUsd);
      setActivitySteps(
        res.terminalSteps.length ? normalizeTerminalSteps(res.terminalSteps) : null
      );

      const loneFree =
        res.proposals?.length === 1 && isFreeAutoRunProposal(res.proposals[0]!)
          ? res.proposals[0]
          : null;
      if (loneFree) {
        await sendChat({
          text: params.taskPrompt?.trim() || text,
          confirmProposal: loneFree,
          taskPrompt: params.taskPrompt?.trim() || text,
        });
        return;
      }

      setMessages((m) => [
        ...m,
        {
          id: `a-${Date.now()}`,
          role: 'agent',
          text: res.reply,
          proposals: res.proposals,
          outcome: res.outcome,
        },
      ]);
    } catch (e) {
      setActivitySteps([{ id: 'err', label: e instanceof Error ? e.message : 'Something went wrong', status: 'error' }]);
      setMessages((m) => [
        ...m,
        { id: `e-${Date.now()}`, role: 'agent', text: e instanceof Error ? e.message : 'Something went wrong.' },
      ]);
    } finally {
      setBusy(false);
    }
  }

  async function startAgentWalletSetup() {
    setWalletSetupBusy(true);
    try {
      const { authUrl } = await connectBaseMcp(apiKey);
      window.location.href = authUrl;
    } catch (e) {
      setMessages((m) => [
        ...m,
        {
          id: `e-${Date.now()}`,
          role: 'agent',
          text: e instanceof Error ? e.message : 'Could not start Agent Wallet setup.',
        },
      ]);
      setWalletSetupBusy(false);
    }
  }

  function onProposalClick(p: AgentChatProposal) {
    if (p.kind === 'setup_agent_wallet') {
      void startAgentWalletSetup();
      return;
    }
    if (p.kind === 'privy_wallet') {
      const action = p.meta?.privyAction ?? 'deposit';
      if (action === 'deposit') {
        void privyWallet.deposit();
        return;
      }
      if (action === 'withdraw') {
        setPrivyWithdrawOpen(true);
        setPrivySwapOpen(false);
        return;
      }
      if (action === 'swap') {
        setPrivySwapOpen(true);
        setPrivyWithdrawOpen(false);
        return;
      }
      return;
    }
    const defaultPrompt =
      p.kind === 'scrape'
        ? p.meta?.question ?? `Summarize this page for me: ${p.label}`
        : p.kind === 'mcp'
          ? `Use this tool and answer: ${p.label}`
          : `Call this and summarize for me: ${p.label}`;
    setPendingRun({ proposal: p, prompt: defaultPrompt });
  }

  return (
    <div className="space-y-4">
      {agentWallet?.reconnectRequired && (
        <div className="border border-amber-900/50 bg-amber-950/20 px-4 py-3">
          <p className="font-mono text-[10px] uppercase text-amber-400">Agent Wallet session expired</p>
          <p className="mt-1 text-[11px] leading-relaxed text-[#aaa]">
            Reconnect once on{' '}
            <Link href="/profile" className="text-[var(--morv-accent)] hover:underline">
              Profile
            </Link>{' '}
            — your funds stay in the same wallet.
          </p>
        </div>
      )}
      {!agentWallet?.connected && !agentWallet?.reconnectRequired && agentWallet != null && (
        <div className="border border-[#333] bg-[#111] px-4 py-3">
          <p className="font-mono text-[10px] uppercase text-[#888]">Agent Wallet not connected</p>
          <p className="mt-1 text-[11px] leading-relaxed text-[#aaa]">
            Connect on{' '}
            <Link href="/profile" className="text-[var(--morv-accent)] hover:underline">
              Profile
            </Link>{' '}
            before onchain tools (swap, NFT, DeFi).
          </p>
        </div>
      )}
      <TerminalFrame title="LIVE ACTIVITY" meta={busy ? 'WORKING…' : 'READY'}>
        <div ref={activityRef} className="max-h-[220px] min-h-[88px] overflow-y-auto">
          {activitySteps?.length ? (
            <AgentActivityTimeline steps={activitySteps} compact hideTitle />
          ) : (
            <p className="font-mono text-[10px] text-[#555]">Steps appear here while I work on your request.</p>
          )}
        </div>
      </TerminalFrame>

      <TerminalFrame title="CHAT" meta={balance != null ? `$${balance.toFixed(2)} credits` : '—'}>
        <div ref={chatRef} className="mb-4 max-h-[360px] space-y-3 overflow-y-auto overflow-x-hidden scroll-pt-2 px-0.5">
          {messages.map((m) => (
            <div key={m.id} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
              <div
                className={`max-w-[min(92%,20rem)] overflow-hidden break-words rounded px-3 py-2 text-sm leading-relaxed sm:max-w-[85%] ${
                  m.role === 'user'
                    ? 'border border-[var(--morv-accent)]/30 bg-[var(--morv-accent)]/15 text-[#ddd]'
                    : 'border border-[#222] bg-[#111] text-[#ccc]'
                }`}
              >
                {m.role === 'agent' && (
                  <p className="mb-1 flex items-center gap-1 font-mono text-[9px] uppercase text-[var(--morv-accent)]">
                    <Sparkles className="h-3 w-3" /> Morv Agent
                  </p>
                )}
                {m.outcome &&
                  (m.outcome.approvalUrl ||
                    m.outcome.approvalStatus ||
                    m.outcome.links.length > 0 ||
                    m.outcome.imageUrl) && (
                  <div className="mb-3">
                    <OutcomeCard
                      outcome={m.outcome}
                      prominent={Boolean(m.outcome.approvalUrl || m.outcome.approvalStatus)}
                      compact={!m.outcome.approvalUrl && !m.outcome.approvalStatus}
                      apiKey={apiKey}
                      onOutcomeUpdate={(next) =>
                        setMessages((prev) =>
                          prev.map((row) => (row.id === m.id ? { ...row, outcome: next } : row))
                        )
                      }
                    />
                  </div>
                )}
                <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                  {renderText(formatAgentReplyForDisplay(m.text, m.outcome))}
                </p>
                {m.proposals && shouldShowProposalCards(m.proposals) && (
                  <div className="mt-3 space-y-2 border-t border-[#222] pt-2">
                    {m.proposals.map((p) =>
                      p.kind === 'setup_agent_wallet' ? (
                        <button
                          key={p.id}
                          type="button"
                          disabled={busy || walletSetupBusy}
                          onClick={() => void startAgentWalletSetup()}
                          className="morv-btn-fill flex w-full min-h-[44px] items-center justify-center gap-2 text-[10px]"
                        >
                          {walletSetupBusy ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Play className="h-3 w-3" />
                          )}
                          Allow — Connect Base Account
                        </button>
                      ) : p.kind === 'privy_wallet' && p.meta?.privyAction === 'deposit' ? (
                        <button
                          key={p.id}
                          type="button"
                          disabled={busy || privyWallet.busy}
                          onClick={() => void privyWallet.deposit()}
                          className="morv-btn-fill flex w-full min-h-[44px] items-center justify-center gap-2 text-[10px]"
                        >
                          {privyWallet.busy ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Play className="h-3 w-3" />
                          )}
                          Deposit · show QR
                        </button>
                      ) : (
                        <button
                          key={p.id}
                          type="button"
                          disabled={busy}
                          onClick={() => onProposalClick(p)}
                          className="flex w-full items-center justify-between gap-2 border border-[#333] px-3 py-2 text-left font-mono text-[10px] hover:border-[var(--morv-accent)] disabled:opacity-50"
                        >
                          <span className="text-[#ccc]">
                            <span className="mr-2 rounded bg-[#222] px-1 py-0.5 text-[8px] text-[#888]">
                              {proposalKindLabel(p)}
                            </span>
                            {p.label}{' '}
                            <span className="text-[var(--morv-accent)]">free</span>
                          </span>
                          <Play className="h-3 w-3 shrink-0 text-[var(--morv-accent)]" />
                        </button>
                      )
                    )}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>

        {(privyWithdrawOpen || privySwapOpen) && (
          <div className="mb-4 space-y-2 rounded border border-[var(--morv-accent)]/30 bg-[#0a0a0a] p-3">
            <p className="font-mono text-[10px] uppercase text-[var(--morv-accent)]">
              {privyWithdrawOpen ? 'Withdraw · Privy wallet' : 'Swap · Privy wallet'}
            </p>
            {privyWithdrawOpen && (
              <>
                <input
                  type="text"
                  placeholder="Recipient 0x…"
                  value={withdrawTo}
                  onChange={(e) => setWithdrawTo(e.target.value)}
                  className="w-full border border-[#333] bg-black px-3 py-2 font-mono text-xs text-white outline-none focus:border-[var(--morv-accent)]"
                />
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="USDC amount"
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  className="w-full border border-[#333] bg-black px-3 py-2 font-mono text-xs text-white outline-none focus:border-[var(--morv-accent)]"
                />
                <button
                  type="button"
                  disabled={privyWallet.busy}
                  onClick={() =>
                    void privyWallet.withdrawUsdc(withdrawTo, parseFloat(withdrawAmount)).then(() => {
                      setPrivyWithdrawOpen(false);
                    })
                  }
                  className="morv-btn-fill w-full min-h-[40px] text-[10px]"
                >
                  Confirm withdraw
                </button>
              </>
            )}
            {privySwapOpen && (
              <>
                <input
                  type="text"
                  inputMode="decimal"
                  placeholder="Amount"
                  value={swapAmount}
                  onChange={(e) => setSwapAmount(e.target.value)}
                  className="w-full border border-[#333] bg-black px-3 py-2 font-mono text-xs text-white outline-none focus:border-[var(--morv-accent)]"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={privyWallet.busy}
                    onClick={() =>
                      void privyWallet.swap('ETH', 'USDC', swapAmount).then(() => setPrivySwapOpen(false))
                    }
                    className="morv-btn-fill flex-1 min-h-[40px] text-[10px]"
                  >
                    ETH → USDC
                  </button>
                  <button
                    type="button"
                    disabled={privyWallet.busy}
                    onClick={() =>
                      void privyWallet.swap('USDC', 'ETH', swapAmount).then(() => setPrivySwapOpen(false))
                    }
                    className="morv-btn-ghost flex-1 min-h-[40px] text-[10px]"
                  >
                    USDC → ETH
                  </button>
                </div>
              </>
            )}
            {(privyWallet.error || privyWallet.status) && (
              <p className={`text-xs ${privyWallet.error ? 'text-red-400' : 'text-emerald-400'}`}>
                {privyWallet.error || privyWallet.status}
              </p>
            )}
            <button
              type="button"
              onClick={() => {
                setPrivyWithdrawOpen(false);
                setPrivySwapOpen(false);
              }}
              className="morv-btn-ghost w-full min-h-[36px] text-[10px]"
            >
              Close
            </button>
          </div>
        )}

        {pendingRun && (
          <div className="mb-4 space-y-2 rounded border border-morv-orange/30 bg-morv-orange/5 p-3">
            <p className="font-mono text-[10px] uppercase text-morv-orange">Confirm before I run</p>
            <p className="text-xs text-[#aaa]">
              [{proposalKindLabel(pendingRun.proposal)}] {pendingRun.proposal.label} ·{' '}
              {pendingRun.proposal.priceUsd ? `$${pendingRun.proposal.priceUsd}` : 'free'} — what should I
              {pendingRun.proposal.kind === 'scrape'
                ? ' get from this page?'
                : pendingRun.proposal.kind === 'base_mcp'
                  ? ' do onchain?'
                  : pendingRun.proposal.kind === 'b20'
                    ? ' run B20 command?'
                    : ' ask or do?'}
            </p>
            <textarea
              value={pendingRun.prompt}
              onChange={(e) => setPendingRun({ ...pendingRun, prompt: e.target.value })}
              rows={2}
              className="w-full border border-[#333] bg-black px-3 py-2 font-mono text-xs text-white outline-none focus:border-[var(--morv-accent)]"
            />
            <div className="flex gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void sendChat({
                    text: pendingRun.prompt,
                    confirmProposal: pendingRun.proposal,
                    taskPrompt: pendingRun.prompt,
                  })
                }
                className="morv-btn-fill min-h-[40px] flex-1 text-[10px]"
              >
                Run
              </button>
              <button
                type="button"
                onClick={() => setPendingRun(null)}
                className="morv-btn-ghost min-h-[40px] px-4 text-[10px]"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        <PluginPromptPicker onPick={(prompt) => setInput(prompt)} disabled={busy} />

        <div className="flex gap-2 border-t border-[#222] pt-4">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={busy}
            placeholder="Ask anything…"
            className="min-h-[48px] flex-1 border border-[#333] bg-black px-3 font-mono text-sm text-white outline-none focus:border-[var(--morv-accent)]"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void sendChat({ text: input });
              }
            }}
          />
          <button
            type="button"
            disabled={busy || !input.trim()}
            onClick={() => void sendChat({ text: input })}
            className="morv-btn-fill min-h-[48px] px-5"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Send'}
          </button>
        </div>
      </TerminalFrame>

      <div className="rounded border border-[#222] bg-[#0a0a0a]">
        <button
          type="button"
          onClick={() => setSkillsOpen((o) => !o)}
          className="flex w-full items-center justify-between px-4 py-3 font-mono text-[10px] uppercase text-[#888] hover:text-white"
        >
          <span className="flex items-center gap-2">
            <Bot className="h-3.5 w-3.5" /> What I can do
          </span>
          {skillsOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        {skillsOpen && (
          <ul className="space-y-2 border-t border-[#222] px-4 py-3 text-xs text-[#888]">
            {SKILLS.map((s) => (
              <li key={s.title}>
                <span className="text-[#ccc]">{s.title}</span> — {s.desc}
              </li>
            ))}
            <li className="pt-2 font-mono text-[10px] text-[#555]">
              B20 tokens: <Link href="/b20" className="text-[var(--morv-accent)] hover:underline">/b20</Link>
            </li>
          </ul>
        )}
      </div>
    </div>
  );
}
