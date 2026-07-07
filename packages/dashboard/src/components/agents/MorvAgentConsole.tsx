'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Bot, Loader2, Shield, Database, Sparkles } from 'lucide-react';
import { TerminalFrame } from '@/components/terminal/TerminalFrame';
import { AgentActivityTimeline } from '@/components/AgentActivityTimeline';
import {
  challengeAdversarial,
  queryAgentMemory,
  storeAgentMemory,
  type AgentStep,
  type AdversarialResponse,
} from '@/lib/morv-api';

type Capability = 'integrity' | 'memory';

type ChatMsg = {
  id: string;
  role: 'user' | 'agent' | 'system';
  text: string;
  steps?: AgentStep[];
};

const INTEGRITY_EXAMPLES = [
  'This token will 100x this week — guaranteed alpha.',
  'APY 420% on Base — fully audited, zero risk.',
  'Agent says buy now before the pump at 3pm UTC.',
];

function renderAgentText(text: string) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={i} className="font-semibold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={i}>{part}</span>;
  });
}

export function MorvAgentConsole({ apiKey, authenticated }: { apiKey: string | null; authenticated: boolean }) {
  const [capability, setCapability] = useState<Capability>('integrity');
  const [busy, setBusy] = useState(false);
  const [liveSteps, setLiveSteps] = useState<AgentStep[] | null>(null);
  const [messages, setMessages] = useState<ChatMsg[]>([
    {
      id: 'welcome',
      role: 'agent',
      text: "I'm **Morv Agent** — two modes:\n\n• **Integrity** — challenge risky or manipulative claims\n• **Memory** — store and recall context for other agents\n\nPick a mode below and talk to me.",
    },
  ]);

  const [claim, setClaim] = useState('');
  const [subjectId, setSubjectId] = useState('agent-b-trader');
  const [memKey, setMemKey] = useState('decision-2026-06');
  const [memContent, setMemContent] = useState('');
  const [memQuery, setMemQuery] = useState('');

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, liveSteps]);

  function pushMsg(msg: Omit<ChatMsg, 'id'>) {
    setMessages((m) => [...m, { ...msg, id: `${Date.now()}-${Math.random()}` }]);
  }

  async function runIntegrity(text: string) {
    if (!apiKey || !text.trim()) return;
    pushMsg({ role: 'user', text: text.trim() });
    setClaim('');
    setBusy(true);
    setLiveSteps([
      { id: '1', label: 'Reading what you sent…', status: 'running' },
      { id: '2', label: 'Scanning for pump / manipulation patterns', status: 'pending' },
      { id: '3', label: 'Preparing verdict', status: 'pending' },
    ]);

    try {
      await new Promise((r) => setTimeout(r, 400));
      setLiveSteps([
        { id: '1', label: 'Reading what you sent…', status: 'done' },
        { id: '2', label: 'Scanning for pump / manipulation patterns', status: 'running' },
        { id: '3', label: 'Preparing verdict', status: 'pending' },
      ]);

      const res: AdversarialResponse = await challengeAdversarial(apiKey, { claim: text.trim() });

      setLiveSteps(null);
      pushMsg({
        role: 'agent',
        text: res.friendlyMessage ?? res.verdict.summary,
        steps: res.agentSteps,
      });
    } catch (e) {
      setLiveSteps(null);
      pushMsg({ role: 'agent', text: e instanceof Error ? e.message : 'Something went wrong — try again.' });
    } finally {
      setBusy(false);
    }
  }

  async function runMemoryStore() {
    if (!apiKey || !memContent.trim()) return;
    pushMsg({ role: 'user', text: `Store for ${subjectId}: ${memContent.trim().slice(0, 120)}…` });
    setBusy(true);
    setLiveSteps([
      { id: '1', label: 'Writing to memory index…', status: 'running' },
      { id: '2', label: 'Confirming save', status: 'pending' },
    ]);
    try {
      const res = await storeAgentMemory(apiKey, {
        subjectAgentId: subjectId.trim(),
        key: memKey.trim(),
        content: memContent.trim(),
      });
      setLiveSteps(null);
      pushMsg({
        role: 'agent',
        text: res.friendlyMessage ?? 'Saved.',
        steps: res.agentSteps,
      });
      setMemContent('');
    } catch (e) {
      setLiveSteps(null);
      pushMsg({ role: 'agent', text: e instanceof Error ? e.message : 'Could not save.' });
    } finally {
      setBusy(false);
    }
  }

  async function runMemoryQuery() {
    if (!apiKey || !memQuery.trim()) return;
    const q = memQuery.trim();
    pushMsg({ role: 'user', text: q });
    setMemQuery('');
    setBusy(true);
    setLiveSteps([
      { id: '1', label: 'Fetching relevant memories…', status: 'running' },
      { id: '2', label: 'Summarizing for you', status: 'pending' },
    ]);
    try {
      const res = await queryAgentMemory(apiKey, {
        query: q,
        subjectAgentId: subjectId.trim() || undefined,
      });
      setLiveSteps(null);
      pushMsg({
        role: 'agent',
        text: res.friendlyMessage ?? res.answer,
        steps: res.agentSteps,
      });
    } catch (e) {
      setLiveSteps(null);
      pushMsg({ role: 'agent', text: e instanceof Error ? e.message : 'Could not query memory.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center border border-[var(--morv-accent)]/40 bg-[var(--morv-accent)]/10">
            <Bot className="h-6 w-6 text-[var(--morv-accent)]" />
          </div>
          <div>
            <p className="font-sans text-sm font-bold uppercase text-white">Morv Agent</p>
            <p className="font-mono text-[10px] text-[#666]">integrity + memory</p>
          </div>
        </div>
      </div>

      <div className="flex gap-2">
        {(
          [
            ['integrity', 'Integrity check', Shield],
            ['memory', 'Memory', Database],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            disabled={busy}
            onClick={() => setCapability(id)}
            className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 border px-3 py-2 font-mono text-[10px] uppercase sm:flex-none sm:px-4 ${
              capability === id
                ? 'border-[var(--morv-accent)] bg-[var(--morv-accent)]/10 text-[var(--morv-accent)]'
                : 'border-[#333] text-[#888]'
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      <TerminalFrame title="MORV AGENT // SESSION" meta={busy ? 'THINKING…' : capability.toUpperCase()}>
        <div ref={scrollRef} className="mb-4 max-h-[320px] space-y-3 overflow-y-auto pr-1">
          {messages.map((m) => (
            <div key={m.id} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
              <div
                className={`max-w-[92%] rounded px-3 py-2 text-sm leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-[var(--morv-accent)]/15 text-[#ddd] border border-[var(--morv-accent)]/30'
                    : m.role === 'system'
                      ? 'text-[#666] text-xs'
                      : 'bg-[#111] text-[#ccc] border border-[#222]'
                }`}
              >
                {m.role === 'agent' && (
                  <p className="mb-1 flex items-center gap-1 font-mono text-[9px] uppercase text-[var(--morv-accent)]">
                    <Sparkles className="h-3 w-3" /> Morv Agent
                  </p>
                )}
                <p className="whitespace-pre-wrap">{renderAgentText(m.text)}</p>
                {m.steps && m.steps.length > 0 && (
                  <div className="mt-3 border-t border-[#222] pt-2">
                    <AgentActivityTimeline steps={m.steps} title="What I did" compact />
                  </div>
                )}
              </div>
            </div>
          ))}

          {liveSteps && (
            <div className="rounded border border-[#222] bg-black/40 p-3">
              <AgentActivityTimeline steps={liveSteps} title="Working on it…" compact />
            </div>
          )}
        </div>

        {!authenticated && (
          <p className="mb-4 font-mono text-xs text-[#888]">
            <Link href="/login" className="text-[var(--morv-accent)] hover:underline">
              Sign in
            </Link>{' '}
            to chat with Morv Agent.
          </p>
        )}

        {capability === 'integrity' && (
          <div className="space-y-3 border-t border-[#222] pt-4">
            <p className="font-mono text-[10px] text-[#666]">Try an example or paste a claim:</p>
            <div className="flex flex-wrap gap-2">
              {INTEGRITY_EXAMPLES.map((ex) => (
                <button
                  key={ex}
                  type="button"
                  disabled={busy || !apiKey}
                  onClick={() => void runIntegrity(ex)}
                  className="min-h-[40px] border border-[#333] px-3 py-2 text-left font-mono text-[10px] text-[#aaa] hover:border-[var(--morv-accent)] hover:text-[var(--morv-accent)] disabled:opacity-40"
                >
                  {ex}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={claim}
                onChange={(e) => setClaim(e.target.value)}
                placeholder="Paste a claim from another agent…"
                disabled={!apiKey || busy}
                className="min-h-[44px] flex-1 border border-[#333] bg-black px-3 font-mono text-sm outline-none focus:border-[var(--morv-accent)]"
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void runIntegrity(claim);
                  }
                }}
              />
              <button
                type="button"
                disabled={!apiKey || busy || !claim.trim()}
                onClick={() => void runIntegrity(claim)}
                className="morv-btn-fill min-h-[44px] px-4 text-[10px]"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Ask'}
              </button>
            </div>
          </div>
        )}

        {capability === 'memory' && (
          <div className="space-y-3 border-t border-[#222] pt-4">
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                placeholder="Subject agent ID"
                className="min-h-[44px] border border-[#333] bg-black px-3 font-mono text-xs"
              />
              <input
                value={memKey}
                onChange={(e) => setMemKey(e.target.value)}
                placeholder="Memory key"
                className="min-h-[44px] border border-[#333] bg-black px-3 font-mono text-xs"
              />
            </div>
            <textarea
              value={memContent}
              onChange={(e) => setMemContent(e.target.value)}
              placeholder="Context to remember (decisions, trades, job output)…"
              rows={2}
              className="w-full border border-[#333] bg-black px-3 py-2 font-mono text-xs"
            />
            <button
              type="button"
              disabled={!apiKey || busy || !memContent.trim()}
              onClick={() => void runMemoryStore()}
              className="morv-btn-ghost min-h-[44px] w-full text-[10px] sm:w-auto sm:px-6"
            >
              Store memory
            </button>
            <div className="flex gap-2">
              <input
                value={memQuery}
                onChange={(e) => setMemQuery(e.target.value)}
                placeholder="Ask about past context…"
                disabled={!apiKey || busy}
                className="min-h-[44px] flex-1 border border-[#333] bg-black px-3 font-mono text-sm"
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void runMemoryQuery();
                }}
              />
              <button
                type="button"
                disabled={!apiKey || busy || !memQuery.trim()}
                onClick={() => void runMemoryQuery()}
                className="morv-btn-fill min-h-[44px] px-4 text-[10px]"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Ask'}
              </button>
            </div>
          </div>
        )}
      </TerminalFrame>
    </div>
  );
}
