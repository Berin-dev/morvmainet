'use client';

import { useEffect, useState } from 'react';
import { B20PageShell } from '@/components/b20/B20PageShell';
import { B20ResultPanel } from '@/components/b20/B20ResultPanel';
import { execB20Cli, fetchB20Launchpad, fetchB20Networks, fetchB20Wallet } from '@/lib/morv-api';

const NETWORK = 'mainnet' as const;

export function B20StatusPanel() {
  const [lines, setLines] = useState<{ type: 'ok' | 'err' | 'dim'; text: string }[]>([]);
  const [busy, setBusy] = useState(true);
  const [factoryAddr, setFactoryAddr] = useState<string | null>(null);

  async function refresh() {
    setBusy(true);
    const out: { type: 'ok' | 'err' | 'dim'; text: string }[] = [];
    try {
      const [nets, wallet, launchpad, cli] = await Promise.all([
        fetchB20Networks(),
        fetchB20Wallet(NETWORK),
        fetchB20Launchpad(NETWORK),
        execB20Cli('status', {}, NETWORK),
      ]);

      const m = nets.activation?.mainnet;
      out.push({ type: 'dim', text: '── Base mainnet (8453) ──' });
      out.push({
        type: m?.berylLive ? 'ok' : 'err',
        text: `Beryl: ${m?.berylLive ? 'LIVE' : 'NOT ACTIVE'} · asset ${m?.assetActivated ? 'on' : 'off'} · stable ${m?.stablecoinActivated ? 'on' : 'off'}`,
      });
      out.push({ type: 'dim', text: nets.networks.mainnet?.note ?? '' });
      out.push({
        type: wallet.configured ? 'ok' : 'dim',
        text: wallet.configured
          ? `Server wallet ${wallet.wallet?.address} · ${wallet.wallet?.eth} ETH`
          : 'Server wallet not configured (read-only)',
      });
      out.push({
        type: launchpad.deployed ? 'ok' : 'err',
        text: launchpad.deployed
          ? `Launchpad factory ${launchpad.factory}`
          : 'Launchpad not configured — set MORV_B20_LAUNCHPAD_* after redeploy',
      });
      setFactoryAddr(launchpad.factory);
      for (const line of cli.lines ?? []) {
        out.push({ type: cli.ok ? 'ok' : 'err', text: line });
      }
    } catch (e) {
      out.push({ type: 'err', text: e instanceof Error ? e.message : String(e) });
    }
    setLines(out);
    setBusy(false);
  }

  useEffect(() => {
    void refresh();
  }, []);

  return (
    <B20PageShell
      tag="B20 · Status"
      title="Network status"
      description="Live checks against Base mainnet activation registry and morv-api wallet."
    >
      <button
        type="button"
        disabled={busy}
        onClick={() => void refresh()}
        className="morv-btn-fill px-4 py-2 text-[10px] disabled:opacity-50"
      >
        Refresh
      </button>
      <p className="mt-4 font-mono text-[10px] text-[#555]">
        Morv factory: {factoryAddr ?? 'not configured'}
      </p>
      <B20ResultPanel lines={lines} busy={busy} />
    </B20PageShell>
  );
}
