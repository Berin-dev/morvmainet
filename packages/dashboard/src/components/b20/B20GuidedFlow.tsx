'use client';

import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, Loader2 } from 'lucide-react';
import {
  execB20Cli,
  execB20Deploy,
  execB20LaunchpadDeploy,
  fetchB20Guided,
  fetchB20Wallet,
  resolveGuidedCommand,
  type GuidedAction,
  type GuidedCategory,
} from '@/lib/morv-api';

type WizardStep = 'phase' | 'category' | 'action' | 'form' | 'confirm';

type Props = {
  network: 'mainnet' | 'sepolia';
  walletConfigured: boolean | null;
  busy: boolean;
  setBusy: (v: boolean) => void;
  onLog: (entry: { type: 'cmd' | 'ok' | 'err' | 'dim'; text: string }) => void;
};

export function B20GuidedFlow({ network, walletConfigured, busy, setBusy, onLog }: Props) {
  const [loaded, setLoaded] = useState(false);
  const [categories, setCategories] = useState<GuidedCategory[]>([]);
  const [actions, setActions] = useState<GuidedAction[]>([]);
  const [step, setStep] = useState<WizardStep>('phase');
  const [phase, setPhase] = useState<'view' | 'write'>('view');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [selected, setSelected] = useState<GuidedAction | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});

  useEffect(() => {
    void fetchB20Guided().then((g) => {
      setCategories(g.categories);
      setActions(g.actions);
      setLoaded(true);
    });
  }, []);

  const phaseCategories = useMemo(
    () => categories.filter((c) => c.phase === phase),
    [categories, phase]
  );

  const categoryActions = useMemo(
    () => (categoryId ? actions.filter((a) => a.category === categoryId) : []),
    [actions, categoryId]
  );

  function resetToPhase() {
    setStep('phase');
    setCategoryId(null);
    setSelected(null);
    setValues({});
  }

  function pickPhase(p: 'view' | 'write') {
    setPhase(p);
    setStep('category');
    onLog({ type: 'dim', text: `Guided · ${p === 'view' ? 'View (read-only)' : 'Write (transactions)'}` });
    if (p === 'view') {
      void runStatus();
    }
  }

  async function runStatus() {
    setBusy(true);
    try {
      const res = await execB20Cli('status', {}, network);
      onLog({ type: 'cmd', text: `$ ${res.command}` });
      for (const line of res.lines) onLog({ type: res.ok ? 'ok' : 'err', text: line });
    } catch (e) {
      onLog({ type: 'err', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  function pickAction(action: GuidedAction) {
    setSelected(action);
    if (action.id === 'deploy' || action.id === 'launchpad-deploy') {
      setValues(
        action.id === 'launchpad-deploy'
          ? {
              name: 'Morv Agent Token',
              symbol: 'MAT',
              decimals: '18',
              tokenAdmin: '',
              marketCapEth: '10',
              devBuyEth: '',
              metadata: '',
              image: '',
              salt: `morv-launchpad-${Date.now().toString(36)}`,
            }
          : {
              variant: 'asset',
              name: 'My B20 Token',
              symbol: 'MB20',
              decimals: '18',
              currency: 'USD',
              initialAdmin: '',
              supplyCap: '',
              minter: '',
              salt: `morv-b20-${Date.now().toString(36)}`,
            }
      );
    } else {
      setValues({});
    }
    if (action.interactiveOnly && action.id !== 'deploy' && action.id !== 'launchpad-deploy') {
      onLog({
        type: 'err',
        text: action.hint ?? `Interactive only — run locally: npx morv-b20 ${action.id === 'policy-create' ? 'policy create' : action.id}`,
      });
      return;
    }
    if (action.needsToken && !sessionToken) {
      onLog({ type: 'err', text: 'Set active token first → View → Token → Set token address' });
      return;
    }
    if (action.needsWallet && !walletConfigured) {
      onLog({ type: 'err', text: 'Write actions need server wallet — set MORV_B20_PRIVATE_KEY on morv-api' });
      return;
    }
    if (action.sessionOnly || action.fields.length > 0) {
      setStep('form');
    } else if (action.confirm) {
      setStep('confirm');
    } else {
      void executeAction(action, {});
    }
  }

  async function executeAction(action: GuidedAction, fieldValues: Record<string, string>) {
    setBusy(true);
    try {
      if (action.sessionOnly) {
        const tok = fieldValues.tokenAddress?.trim();
        if (!tok) return;
        setSessionToken(tok);
        onLog({ type: 'ok', text: `Active token set: ${tok.slice(0, 12)}…` });
        resetToPhase();
        return;
      }

      if (action.id === 'launchpad-deploy') {
        if (!walletConfigured) {
          onLog({ type: 'err', text: 'Set MORV_B20_PRIVATE_KEY on morv-api for launchpad deploy.' });
          return;
        }

        const wallet = await fetchB20Wallet(network);
        if (!wallet.configured || !wallet.wallet) {
          onLog({ type: 'err', text: 'Server wallet not configured.' });
          return;
        }
        const eth = Number(wallet.wallet.eth);
        if (!Number.isFinite(eth) || eth < 0.002) {
          onLog({
            type: 'err',
            text: `Need ~0.002+ ETH on ${network} for launchpad deploy (wallet has ${wallet.wallet.eth}).`,
          });
          return;
        }

        onLog({ type: 'cmd', text: `$ morv launchpad deploy # ${network}` });
        onLog({ type: 'dim', text: 'Launchpad deploy — B20 + v4 pool + LP lock (may take 1–3 min)…' });

        const res = await execB20LaunchpadDeploy(
          {
            name: fieldValues.name ?? '',
            symbol: fieldValues.symbol ?? '',
            decimals: fieldValues.decimals,
            tokenAdmin: fieldValues.tokenAdmin,
            marketCapEth: fieldValues.marketCapEth,
            devBuyEth: fieldValues.devBuyEth,
            metadata: fieldValues.metadata,
            image: fieldValues.image,
            salt: fieldValues.salt,
          },
          network
        );

        for (const line of res.lines ?? []) onLog({ type: res.ok ? 'ok' : 'err', text: line });
        if (res.ok && res.token) {
          setSessionToken(res.token);
          onLog({ type: 'ok', text: `Active token set: ${res.token}` });
          resetToPhase();
          return;
        }
        if (!res.ok) {
          onLog({ type: 'err', text: res.error ?? res.lines?.at(-1) ?? 'Launchpad deploy failed.' });
          return;
        }
        resetToPhase();
        return;
      }

      if (action.id === 'deploy') {
        if (!walletConfigured) {
          onLog({
            type: 'err',
            text: 'Set MORV_B20_PRIVATE_KEY on morv-api (.env local or Railway). Wallet endpoint must show configured: true.',
          });
          return;
        }

        const wallet = await fetchB20Wallet(network);
        if (!wallet.configured || !wallet.wallet) {
          onLog({ type: 'err', text: 'Server wallet not configured — cannot deploy.' });
          return;
        }
        const eth = Number(wallet.wallet.eth);
        if (!Number.isFinite(eth) || eth < 0.00005) {
          onLog({
            type: 'err',
            text: `Server wallet ${wallet.wallet.address.slice(0, 10)}… has ${wallet.wallet.eth} ETH — fund it on ${network} for gas (need ~0.00005+ ETH).`,
          });
          return;
        }

        const variant = (fieldValues.variant === 'stablecoin' ? 'stablecoin' : 'asset') as 'asset' | 'stablecoin';
        onLog({ type: 'cmd', text: `$ morv-b20 deploy # ${network}` });
        onLog({
          type: 'dim',
          text: `Deploying ${fieldValues.symbol ?? 'token'} on ${network}… waiting for on-chain confirmation (up to 3 min).`,
        });

        const res = await execB20Deploy(
          {
            variant,
            name: fieldValues.name ?? '',
            symbol: fieldValues.symbol ?? '',
            decimals: fieldValues.decimals,
            currency: fieldValues.currency,
            initialAdmin: fieldValues.initialAdmin,
            supplyCap: fieldValues.supplyCap,
            minter: fieldValues.minter,
            salt: fieldValues.salt,
          },
          network
        );

        for (const line of res.lines ?? []) {
          onLog({ type: res.ok ? 'ok' : 'err', text: line });
        }

        if (res.ok && res.token) {
          setSessionToken(res.token);
          onLog({ type: 'ok', text: `Active token set: ${res.token}` });
          resetToPhase();
          return;
        }

        if (!res.ok) {
          onLog({
            type: 'err',
            text: res.error ?? res.lines?.at(-1) ?? 'Deploy failed — see lines above.',
          });
          onLog({
            type: 'dim',
            text: 'Still on confirm — fix the issue above and tap Deploy again, or Cancel to edit fields.',
          });
          return;
        }

        resetToPhase();
        return;
      }

      const resolved = resolveGuidedCommand(action, fieldValues, sessionToken ?? undefined);
      if (!resolved) {
        onLog({ type: 'err', text: 'Could not map to CLI command — check required fields.' });
        return;
      }

      const res = await execB20Cli(resolved.commandId, resolved.args, network);
      onLog({ type: 'cmd', text: `$ ${res.command}` });
      for (const line of res.lines ?? []) onLog({ type: res.ok ? 'ok' : 'err', text: line });
      if (!res.ok) {
        onLog({ type: 'err', text: res.error ?? res.lines?.at(-1) ?? 'Command failed.' });
        return;
      }
      resetToPhase();
    } catch (e) {
      onLog({ type: 'err', text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  if (!loaded) {
    return <p className="font-mono text-[10px] text-[#666]">Loading guided menu…</p>;
  }

  const tap =
    'min-h-[44px] w-full border border-[#333] px-4 py-3 text-left font-mono text-xs uppercase text-[#ccc] transition active:scale-[0.99] hover:border-[var(--morv-accent)] hover:text-[var(--morv-accent)] disabled:opacity-40';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] text-[#666]">
        {sessionToken ? (
          <span className="text-[var(--morv-accent)]">Token {sessionToken.slice(0, 10)}…</span>
        ) : (
          <span>No active token</span>
        )}
        <span>·</span>
        <span>{network}</span>
        {step !== 'phase' && (
          <button
            type="button"
            className="inline-flex items-center gap-1 text-[#888] hover:text-white"
            onClick={() => {
              if (step === 'form' || step === 'confirm') setStep('action');
              else if (step === 'action') setStep('category');
              else resetToPhase();
            }}
          >
            <ChevronLeft className="h-3 w-3" /> Back
          </button>
        )}
      </div>

      {step === 'phase' && (
        <div className="grid gap-2 sm:grid-cols-2">
          <button type="button" disabled={busy} className={tap} onClick={() => pickPhase('view')}>
            <span className="block text-[var(--morv-accent)]">① View</span>
            <span className="mt-1 block text-[10px] normal-case text-[#666]">
              Status, decode, inspect, balance — no transactions
            </span>
          </button>
          <button type="button" disabled={busy} className={tap} onClick={() => pickPhase('write')}>
            <span className="block text-morv-orange">② Write</span>
            <span className="mt-1 block text-[10px] normal-case text-[#666]">
              Mint, transfer, pause — confirm before send
            </span>
          </button>
        </div>
      )}

      {step === 'category' && (
        <div className="grid gap-2 sm:grid-cols-2">
          {phaseCategories.map((c) => (
            <button
              key={c.id}
              type="button"
              disabled={busy}
              className={tap}
              onClick={() => {
                setCategoryId(c.id);
                setStep('action');
              }}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}

      {step === 'action' && (
        <div className="grid gap-2">
          {categoryActions.map((a) => (
            <button
              key={a.id}
              type="button"
              disabled={busy}
              className={tap}
              onClick={() => pickAction(a)}
            >
              <span>{a.label}</span>
              {a.hint && <span className="mt-1 block text-[10px] normal-case text-[#555]">{a.hint}</span>}
            </button>
          ))}
        </div>
      )}

      {step === 'form' && selected && (
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (selected.confirm) setStep('confirm');
            else void executeAction(selected, values);
          }}
        >
          {selected.hint && (
            <p className="font-mono text-[10px] leading-relaxed text-[#666]">{selected.hint}</p>
          )}
          {selected.fields.map((f) => (
            <label key={f.name} className="block">
              <span className="mb-1 block font-mono text-[10px] text-[#666]">
                {f.label}
                {f.required ? ' *' : ''}
              </span>
              {f.type === 'select' && f.options ? (
                <select
                  value={values[f.name] ?? f.options[0]?.value ?? ''}
                  onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
                  required={f.required}
                  className="w-full min-h-[44px] border border-[#333] bg-black px-3 py-2 font-mono text-sm text-white outline-none focus:border-[var(--morv-accent)]"
                >
                  {f.options.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  value={values[f.name] ?? ''}
                  onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
                  required={f.required}
                  placeholder={f.placeholder ?? (f.type === 'address' ? '0x…' : undefined)}
                  className="w-full min-h-[44px] border border-[#333] bg-black px-3 py-2 font-mono text-sm text-white outline-none focus:border-[var(--morv-accent)]"
                />
              )}
              {f.cliHint && (
                <span className="mt-1 block font-mono text-[9px] text-[#555]">{f.cliHint}</span>
              )}
            </label>
          ))}
            <button
              type="submit"
              disabled={busy || selected.fields.some((f) => f.required && !values[f.name]?.trim())}
              className="morv-btn-fill w-full min-h-[44px] text-xs"
            >
              {selected.confirm
                ? selected.id === 'deploy'
                  ? walletConfigured
                    ? 'Review & deploy'
                    : 'Continue (needs server wallet)'
                  : 'Continue'
                : 'Run'}
            </button>
        </form>
      )}

      {step === 'confirm' && selected && (
        <div className="space-y-3">
          <p className="font-mono text-xs text-[#aaa]">
            {selected.confirmLabel ?? `Send transaction: ${selected.label}?`}
          </p>
          {Object.entries(values).filter(([, v]) => v.trim()).length > 0 && (
            <pre className="overflow-x-auto rounded border border-[#222] bg-black p-3 font-mono text-[10px] text-[#888]">
              {Object.entries(values)
                .filter(([, v]) => v.trim())
                .map(([k, v]) => `${k}: ${v}`)
                .join('\n')}
            </pre>
          )}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={busy}
              className="morv-btn-fill min-h-[48px] text-xs"
              onClick={() => void executeAction(selected, values)}
            >
              {busy ? (
                <Loader2 className="mx-auto h-4 w-4 animate-spin" />
              ) : selected.id === 'deploy' ? (
                walletConfigured ? 'Deploy on-chain' : 'Need MORV_B20_PRIVATE_KEY'
              ) : (
                'Yes, send'
              )}
            </button>
            <button
              type="button"
              disabled={busy}
              className="morv-btn-ghost min-h-[48px] text-xs"
              onClick={() => setStep('form')}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
