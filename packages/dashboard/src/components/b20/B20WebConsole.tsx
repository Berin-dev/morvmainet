'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { TerminalFrame } from '@/components/terminal/TerminalFrame';
import { B20GuidedFlow } from '@/components/b20/B20GuidedFlow';
import {
  B20CommandDef,
  execB20Cli,
  fetchB20Commands,
  fetchB20Networks,
  fetchB20Wallet,
} from '@/lib/morv-api';

type LogLine = { type: 'in' | 'out' | 'ok' | 'err' | 'dim' | 'cmd'; text: string };

const CATEGORY_ORDER = ['network', 'read', 'token', 'policy', 'role', 'admin'];

export function B20WebConsole() {
  const [lines, setLines] = useState<LogLine[]>([
    { type: 'dim', text: 'Morv-B20 · Base native tokens (Beryl)' },
    { type: 'dim', text: 'Pick Guided for step-by-step · or All commands for full CLI' },
  ]);
  const [commands, setCommands] = useState<B20CommandDef[]>([]);
  const [categories, setCategories] = useState<Record<string, string>>({});
  const [cliVersion, setCliVersion] = useState('morv-b20');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<B20CommandDef | null>(null);
  const [argValues, setArgValues] = useState<Record<string, string>>({});
  const [network, setNetwork] = useState<'mainnet' | 'sepolia'>('mainnet');
  const [berylStatus, setBerylStatus] = useState<{ sepolia: string; mainnet: string }>({
    sepolia: 'live',
    mainnet: 'prepared',
  });
  const [launchpadDeployed, setLaunchpadDeployed] = useState<{ sepolia: boolean; mainnet: boolean }>({
    sepolia: false,
    mainnet: true,
  });
  const [walletConfigured, setWalletConfigured] = useState<boolean | null>(null);
  const [lastCommand, setLastCommand] = useState<string | null>(null);
  const [mode, setMode] = useState<'guided' | 'commands'>('guided');

  useEffect(() => {
    void fetchB20Networks().then((n) => {
      setNetwork(n.default);
      setBerylStatus({
        sepolia: n.networks.sepolia?.berylStatus ?? 'live',
        mainnet: n.networks.mainnet?.berylStatus ?? 'prepared',
      });
      setLaunchpadDeployed({
        sepolia: Boolean(n.networks.sepolia?.launchpadDeployed),
        mainnet: Boolean(n.networks.mainnet?.launchpadDeployed),
      });
      const act = n.activation;
      append({
        type: 'dim',
        text: `Networks · Mainnet Beryl ${act?.mainnet.berylLive ? 'live' : 'pending'} · Sepolia ${act?.sepolia.berylLive ? 'live' : 'off'} · default ${n.default}`,
      });
      if (n.networks.mainnet?.launchpadDeployed) {
        append({ type: 'dim', text: 'Morv launchpad stack deployed on mainnet' });
      }
    });
    void fetchB20Commands().then((r) => {
      setCommands(r.commands);
      setCategories(r.categories ?? {});
      setCliVersion(r.cli);
      append({ type: 'dim', text: `${r.commands.length} CLI commands loaded · tap to run` });
    });
  }, []);

  useEffect(() => {
    void fetchB20Wallet(network)
      .then((w) => {
        setWalletConfigured(w.configured);
        if (w.configured && w.wallet) {
          append({
            type: 'ok',
            text: `Server wallet ${w.wallet.address.slice(0, 10)}… · ${w.wallet.eth} ETH · deploy & write enabled`,
          });
        } else {
          append({
            type: 'dim',
            text: 'Read-only mode — set MORV_B20_PRIVATE_KEY on morv-api for deploy & write',
          });
        }
      })
      .catch(() => setWalletConfigured(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [network]);

  function append(...next: LogLine[]) {
    setLines((prev) => [...prev.slice(-100), ...next]);
  }

  const grouped = useMemo(() => {
    const map = new Map<string, B20CommandDef[]>();
    for (const cmd of commands) {
      const cat = cmd.category ?? 'read';
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(cmd);
    }
    return CATEGORY_ORDER.filter((c) => map.has(c)).map((c) => ({
      id: c,
      label: categories[c] ?? c,
      items: map.get(c)!,
    }));
  }, [commands, categories]);

  async function runCommand(cmd: B20CommandDef, values: Record<string, string>) {
    setBusy(true);
    try {
      const res = await execB20Cli(cmd.id, values, network);
      setLastCommand(res.command);

      append({ type: 'cmd', text: `$ ${res.command}` });
      append({ type: 'dim', text: `exit ${res.exitCode} · ${res.network}` });

      if (!res.lines?.length) {
        append({ type: 'out', text: res.stdout || res.stderr || '(no output)' });
      } else {
        for (const line of res.lines) {
          append({ type: res.ok ? 'ok' : 'err', text: line });
        }
      }
      if (!res.ok) {
        append({ type: 'err', text: res.error ?? res.lines?.at(-1) ?? 'Command failed.' });
      }
    } catch (e) {
      append({ type: 'err', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
      setPending(null);
      setArgValues({});
    }
  }

  function onCommandClick(cmd: B20CommandDef) {
    if (cmd.interactive) {
      append({
        type: 'dim',
        text: `"${cmd.label}" — switch to Guided → Write for step-by-step (mobile-friendly)`,
      });
      setMode('guided');
      return;
    }
    if (cmd.needsWallet && !walletConfigured) {
      append({ type: 'err', text: `${cmd.label} is not available yet — try read-only commands first` });
      return;
    }
    if (network === 'mainnet' && berylStatus.mainnet !== 'live') {
      append({
        type: 'dim',
        text: 'Mainnet Beryl not live yet — registry check failed; Sepolia works for testing',
      });
    }
    if (cmd.args.length > 0) {
      setPending(cmd);
      setArgValues({});
      return;
    }
    void runCommand(cmd, {});
  }

  return (
    <TerminalFrame
      title="MORV-B20 // TERMINAL"
      meta={
        busy
          ? lastCommand ?? 'RUNNING…'
          : `${cliVersion} · ${network.toUpperCase()} · BERYL ${berylStatus[network].toUpperCase()}${launchpadDeployed[network] ? ' · LP' : ''}`
      }
    >
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {(['sepolia', 'mainnet'] as const).map((n) => (
          <button
            key={n}
            type="button"
            disabled={busy}
            onClick={() => setNetwork(n)}
            className={`border px-2 py-1 font-mono text-[10px] uppercase ${
              network === n
                ? 'border-[var(--morv-accent)] text-[var(--morv-accent)]'
                : 'border-[#333] text-[#666] hover:text-[#aaa]'
            }`}
          >
            {n}
            <span className="ml-1 opacity-60">{berylStatus[n] === 'live' ? '● live' : '○ prep'}</span>
          </button>
        ))}
        {lastCommand && !busy && (
          <span className="font-mono text-[10px] text-[#555] truncate max-w-[280px]" title={lastCommand}>
            last: {lastCommand}
          </span>
        )}
      </div>

      {busy && lastCommand && (
        <div className="mb-3 border border-[var(--morv-accent)]/30 bg-[var(--morv-accent)]/5 px-3 py-2 font-mono text-xs text-[var(--morv-accent)]">
          $ {lastCommand}
        </div>
      )}

      <div className="mb-4 max-h-[300px] overflow-y-auto space-y-0.5 text-xs leading-relaxed font-mono">
        {lines.map((line, i) => (
          <p
            key={`${i}-${line.text.slice(0, 16)}`}
            className={
              line.type === 'cmd'
                ? 'text-[#fbbf24] font-semibold'
                : line.type === 'in'
                  ? 'text-[var(--morv-accent)]'
                  : line.type === 'err'
                    ? 'text-red-400'
                    : line.type === 'dim'
                      ? 'text-[#666]'
                      : line.type === 'ok'
                        ? 'text-[#9ef0c9]'
                        : 'text-[#ccc]'
            }
          >
            {line.text}
          </p>
        ))}
      </div>

      <div className="mb-4 flex gap-2 border-b border-[#222] pb-3">
        {(
          [
            ['guided', 'Guided'],
            ['commands', 'All commands'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            disabled={busy}
            onClick={() => setMode(id)}
            className={`min-h-[40px] flex-1 border px-3 py-2 font-mono text-[10px] uppercase sm:flex-none sm:px-5 ${
              mode === id
                ? 'border-[var(--morv-accent)] bg-[var(--morv-accent)]/10 text-[var(--morv-accent)]'
                : 'border-[#333] text-[#666]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {mode === 'guided' ? (
        <B20GuidedFlow
          network={network}
          walletConfigured={walletConfigured}
          busy={busy}
          setBusy={setBusy}
          onLog={(e) => {
            if (e.type === 'cmd') setLastCommand(e.text.replace(/^\$ /, ''));
            append(e);
          }}
        />
      ) : (
        <>
          <div className="space-y-4 max-h-[360px] overflow-y-auto">
            {grouped.map((group) => (
              <div key={group.id}>
                <p className="mb-2 font-mono text-[10px] uppercase text-[#555]">{group.label}</p>
                <div className="flex flex-wrap gap-1.5">
                  {group.items.map((cmd) => (
                    <button
                      key={cmd.id}
                      type="button"
                      disabled={busy}
                      title={cmd.description}
                      onClick={() => onCommandClick(cmd)}
                      className="border border-[#333] px-2.5 py-1 font-mono text-[9px] uppercase text-[#aaa] transition hover:border-[var(--morv-accent)] hover:text-[var(--morv-accent)] disabled:opacity-40"
                    >
                      {cmd.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {pending && (
            <form
              className="mt-4 space-y-3 border-t border-[#222] pt-4"
              onSubmit={(e) => {
                e.preventDefault();
                const preview = `morv-b20 ${[...pending.argv, ...pending.args.map((a) => argValues[a.name] ?? '?')].join(' ')}`;
                setLastCommand(`${preview}  # ${network}`);
                void runCommand(pending, argValues);
              }}
            >
              <p className="font-mono text-[10px] text-[var(--morv-accent)]">
                $ morv-b20 {[...pending.argv, ...pending.args.map((a) => argValues[a.name] || `<${a.name}>`)].join(' ')} # {network}
              </p>
              <p className="font-mono text-[10px] text-[#888]">{pending.description}</p>
              {pending.args.map((a) => (
                <label key={a.name} className="block">
                  <span className="mb-1 block font-mono text-[10px] text-[#666]">
                    {a.label}
                    {a.required ? ' *' : ''}
                  </span>
                  <input
                    value={argValues[a.name] ?? ''}
                    onChange={(e) => setArgValues((v) => ({ ...v, [a.name]: e.target.value }))}
                    required={a.required}
                    placeholder={a.placeholder ?? '0x…'}
                    className="w-full min-h-[44px] border border-[#333] bg-black px-3 py-2 font-mono text-xs text-white outline-none focus:border-[var(--morv-accent)]"
                  />
                </label>
              ))}
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={busy || pending.args.some((a) => a.required && !argValues[a.name]?.trim())}
                  className="morv-btn-fill min-h-[44px] px-4 py-2 text-[10px]"
                >
                  Run CLI
                </button>
                <button type="button" onClick={() => setPending(null)} className="morv-btn-ghost px-3 py-2 text-[10px]">
                  Cancel
                </button>
              </div>
            </form>
          )}
        </>
      )}

      {busy && <Loader2 className="mt-3 h-4 w-4 animate-spin text-[var(--morv-accent)]" />}
    </TerminalFrame>
  );
}
