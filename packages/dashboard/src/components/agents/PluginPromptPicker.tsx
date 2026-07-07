'use client';

const PROMPTS: { label: string; prompt: string; plugin: string }[] = [
  { label: 'Swap', prompt: 'swap 0.01 ETH to USDC on my Agent Wallet', plugin: 'kyber' },
  { label: 'NFT browse', prompt: 'check nft termurah di opensea', plugin: 'opensea' },
  { label: 'Mint drop', prompt: 'mint drop YOUR-SLUG on opensea', plugin: 'opensea' },
  { label: 'Fair launch', prompt: 'fair launch my token on flaunch', plugin: 'flaunch' },
  { label: 'Gift card', prompt: 'buy Amazon gift card on bitrefill', plugin: 'bitrefill' },
  { label: 'B20 status', prompt: 'b20 status on sepolia', plugin: 'b20' },
];

export function PluginPromptPicker(props: { onPick: (prompt: string) => void; disabled?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2 border-t border-[#222] px-3 py-2">
      {PROMPTS.map((p) => (
        <button
          key={p.label}
          type="button"
          disabled={props.disabled}
          onClick={() => props.onPick(p.prompt)}
          title={`${p.plugin} — ${p.prompt}`}
          className="rounded border border-[#333] bg-[#111] px-2.5 py-1 font-mono text-[10px] uppercase tracking-wide text-[#aaa] transition hover:border-[var(--morv-accent)]/50 hover:text-[var(--morv-accent)] disabled:opacity-40"
        >
          {p.label}
        </button>
      ))}
    </div>
  );
}
