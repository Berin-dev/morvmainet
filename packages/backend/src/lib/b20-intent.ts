/**
 * B20 / Beryl intent detection for Morv Agent — maps chat to morv-b20 CLI commands.
 */

import { buildArgv, findB20Command, type B20CommandDef } from './b20-commands';
import { B20_NETWORKS, defaultB20Network, type B20NetworkId } from './b20-network';
import { runMorvB20Cli } from './b20-cli-runner';
import { runMorvB20Deploy } from './b20-deploy';

const ADDR_RE = /0x[a-fA-F0-9]{40}/g;

export type B20AgentIntent =
  | { kind: 'clarify'; question: string }
  | {
      kind: 'b20_deploy';
      name: string;
      symbol: string;
      network: B20NetworkId | null;
      variant: 'asset' | 'stablecoin';
    }
  | {
      kind: 'b20_command';
      commandId: string;
      args: Record<string, string>;
      network: B20NetworkId | null;
      needsConfirm: boolean;
      label: string;
    };

export function isB20Topic(message: string): boolean {
  const m = message.trim();
  if (/\b(b20|beryl|morv-b20)\b/i.test(m)) return true;
  const addrs = m.match(ADDR_RE) ?? [];
  return addrs.some((a) => a.toLowerCase().startsWith('0xb20'));
}

export function parseB20Network(message: string): B20NetworkId | null {
  const lower = message.toLowerCase();
  const hasSepolia = /\b(sepolia|testnet|test\s*net)\b/.test(lower);
  const hasMainnet = /\b(mainnet|base\s+mainnet|production)\b/.test(lower);
  if (hasSepolia && hasMainnet) return null;
  if (hasSepolia) return 'sepolia';
  if (hasMainnet) return 'mainnet';
  return null;
}

export function resolveB20Network(message: string, isWrite: boolean): B20NetworkId | 'ask' {
  const explicit = parseB20Network(message);
  if (explicit) return explicit;
  if (isWrite) return 'ask';
  return defaultB20Network();
}

function extractAddresses(message: string): string[] {
  return [...new Set((message.match(ADDR_RE) ?? []).map((a) => a.toLowerCase()))];
}

function extractAmount(message: string): string | undefined {
  const m = message.match(/\b(\d+(?:\.\d+)?)\b/);
  return m?.[1];
}

function networkClarify(commandLabel: string): string {
  return `Which network for **${commandLabel}**? Reply **mainnet** (Base) or **sepolia** (testnet). Beryl status is checked on-chain before deploy.`;
}

function missingArgsClarify(cmd: B20CommandDef, missing: string[]): string {
  return `For **${cmd.label}** I need: ${missing.join(', ')}. Example: \`b20 ${cmd.label} … on sepolia\`. Full catalog: morv.run/b20`;
}

function parseDeploy(message: string): { name: string; symbol: string; variant: 'asset' | 'stablecoin' } | null {
  const variant: 'asset' | 'stablecoin' = /\bstable(coin)?\b/i.test(message) ? 'stablecoin' : 'asset';
  const quoted = message.match(/["']([^"']+)["']\s+["']([A-Za-z0-9]{2,12})["']/);
  if (quoted) return { name: quoted[1]!, symbol: quoted[2]!.toUpperCase(), variant };

  const named = message.match(
    /\b(?:deploy|create|launch)\b[\s\S]*?\b(?:name|token)\s+["']?([^"'\n,]+)["']?\s+(?:symbol|ticker)\s+["']?([A-Za-z0-9]{2,12})["']?/i
  );
  if (named) return { name: named[1]!.trim(), symbol: named[2]!.toUpperCase(), variant };

  const compact = message.match(/\bdeploy\s+b20\s+(?:token\s+)?(\S+)\s+([A-Za-z0-9]{2,12})\b/i);
  if (compact && !compact[1]!.startsWith('0x')) {
    return { name: compact[1]!, symbol: compact[2]!.toUpperCase(), variant };
  }
  return null;
}

function matchCommand(message: string): { commandId: string; args: Record<string, string> } | null {
  const lower = message.toLowerCase();
  const addrs = extractAddresses(message);
  const amount = extractAmount(message);

  if (/\b(status|beryl)\b/i.test(message) && /\b(b20|beryl|active|activation)\b/i.test(lower)) {
    return { commandId: 'status', args: {} };
  }

  if (/\b(address[- ]?decode|decode\s+address)\b/i.test(lower) && addrs[0]) {
    return { commandId: 'address-decode', args: { tokenAddress: addrs[0] } };
  }

  if (/\binspect\b/i.test(lower) && addrs[0]) {
    return { commandId: 'inspect', args: { tokenAddress: addrs[0] } };
  }

  if (/\bbalance\b/i.test(lower) && addrs.length >= 2) {
    return { commandId: 'balance', args: { tokenAddress: addrs[0]!, walletAddress: addrs[1]! } };
  }

  if (/\btransfer[- ]?memo\b/i.test(lower) && addrs.length >= 2 && amount) {
    const memo = message.match(/\bmemo\s+["']?([^"'\n]+)["']?/i)?.[1] ?? 'memo';
    return {
      commandId: 'transfer-memo',
      args: { tokenAddress: addrs[0]!, to: addrs[1]!, amount, memo },
    };
  }

  if (/\btransfer\b/i.test(lower) && addrs.length >= 2 && amount) {
    return { commandId: 'transfer', args: { tokenAddress: addrs[0]!, to: addrs[1]!, amount } };
  }

  if (/\bmint[- ]?memo\b/i.test(lower) && addrs.length >= 1 && amount) {
    const memo = message.match(/\bmemo\s+["']?([^"'\n]+)["']?/i)?.[1] ?? 'memo';
    const to = addrs[1] ?? addrs[0]!;
    return {
      commandId: 'mint-memo',
      args: { tokenAddress: addrs[0]!, to, amount, memo },
    };
  }

  if (/\bmint\b/i.test(lower) && addrs.length >= 1 && amount) {
    const to = addrs[1] ?? addrs[0]!;
    return { commandId: 'mint', args: { tokenAddress: addrs[0]!, to, amount } };
  }

  if (/\bburn[- ]?memo\b/i.test(lower) && addrs[0] && amount) {
    const memo = message.match(/\bmemo\s+["']?([^"'\n]+)["']?/i)?.[1] ?? 'memo';
    return { commandId: 'burn-memo', args: { tokenAddress: addrs[0], amount, memo } };
  }

  if (/\bburn\b/i.test(lower) && addrs[0] && amount) {
    return { commandId: 'burn', args: { tokenAddress: addrs[0], amount } };
  }

  if (/\bapprove\b/i.test(lower) && addrs.length >= 2 && amount) {
    return { commandId: 'approve', args: { tokenAddress: addrs[0]!, spender: addrs[1]!, amount } };
  }

  if (/\bunpause\b/i.test(lower) && addrs[0]) {
    const features = message.match(/\b(TRANSFER|MINT|BURN)(?:\s*,\s*(TRANSFER|MINT|BURN))*/i)?.[0] ?? 'TRANSFER,MINT';
    return { commandId: 'unpause', args: { tokenAddress: addrs[0], features } };
  }

  if (/\bpause\b/i.test(lower) && addrs[0]) {
    const features = message.match(/\b(TRANSFER|MINT|BURN)(?:\s*,\s*(TRANSFER|MINT|BURN))*/i)?.[0] ?? 'TRANSFER,MINT';
    return { commandId: 'pause', args: { tokenAddress: addrs[0], features } };
  }

  if (/\brole\s+grant\b/i.test(lower) && addrs.length >= 2) {
    const roleName = message.match(/\b(MINTER|BURNER|PAUSER|DEFAULT_ADMIN|[A-Z_]{3,})\b/)?.[1] ?? 'MINTER';
    return {
      commandId: 'role-grant',
      args: { tokenAddress: addrs[0]!, roleName, account: addrs[1]! },
    };
  }

  if (/\brole\s+revoke\b/i.test(lower) && addrs.length >= 2) {
    const roleName = message.match(/\b(MINTER|BURNER|PAUSER|DEFAULT_ADMIN|[A-Z_]{3,})\b/)?.[1] ?? 'MINTER';
    return {
      commandId: 'role-revoke',
      args: { tokenAddress: addrs[0]!, roleName, account: addrs[1]! },
    };
  }

  if (/\brole\s+check\b/i.test(lower) && addrs.length >= 2) {
    const roleName = message.match(/\b(MINTER|BURNER|PAUSER|DEFAULT_ADMIN|[A-Z_]{3,})\b/)?.[1] ?? 'MINTER';
    return {
      commandId: 'role-check',
      args: { tokenAddress: addrs[0]!, roleName, account: addrs[1]! },
    };
  }

  if (/\bpolicy\s+attach\b/i.test(lower) && addrs[0]) {
    const scope = message.match(/\b(TRANSFER_SENDER|MINT_RECEIVER|BURN|[A-Z_]+)\b/)?.[1] ?? 'TRANSFER_SENDER';
    const policyId = message.match(/\bpolicy\s*(?:id)?\s*["']?([a-zA-Z0-9_-]+)["']?/i)?.[1] ?? '';
    if (!policyId) return null;
    return { commandId: 'policy-attach', args: { tokenAddress: addrs[0], scope, policyId } };
  }

  if (/\bpolicy\s+check\b/i.test(lower)) {
    const policyId = message.match(/\bpolicy\s*(?:id)?\s*["']?([a-zA-Z0-9_-]+)["']?/i)?.[1];
    const account = addrs[0];
    if (!policyId || !account) return null;
    return { commandId: 'policy-check', args: { policyId, account } };
  }

  if (/\bbatch[- ]?mint\b/i.test(lower) && addrs[0]) {
    const pairs = message.match(/\b\d+:\d+(?:\.\d+)?(?:\s*,\s*0x[a-fA-F0-9]{40}:\d+(?:\.\d+)?)*/)?.[0];
    if (!pairs) return null;
    return { commandId: 'batch-mint', args: { tokenAddress: addrs[0], pairs } };
  }

  if (/\bupdate[- ]?name\b/i.test(lower) && addrs[0]) {
    const name = message.match(/\bname\s+["']([^"']+)["']/i)?.[1];
    if (!name) return null;
    return { commandId: 'update-name', args: { tokenAddress: addrs[0], name } };
  }

  if (/\bupdate[- ]?symbol\b/i.test(lower) && addrs[0]) {
    const symbol = message.match(/\bsymbol\s+["']?([A-Za-z0-9]{2,12})["']?/i)?.[1];
    if (!symbol) return null;
    return { commandId: 'update-symbol', args: { tokenAddress: addrs[0], symbol } };
  }

  if (/\bsupply[- ]?cap\b/i.test(lower) && addrs[0]) {
    const cap = message.match(/\bcap\s+(\d+)/i)?.[1] ?? '';
    return { commandId: 'supply-cap', args: { tokenAddress: addrs[0], cap } };
  }

  if (/\brenounce[- ]?admin\b/i.test(lower) && addrs[0]) {
    return { commandId: 'renounce-admin', args: { tokenAddress: addrs[0] } };
  }

  return null;
}

export function detectB20IntentFromRules(message: string): {
  confidence: 'high' | 'medium';
  reason: string;
  intent: B20AgentIntent;
} | null {
  const trimmed = message.trim();
  if (!isB20Topic(trimmed)) return null;

  if (/\b(deploy|create|launch)\b/i.test(trimmed) && /\b(b20|beryl|token)\b/i.test(trimmed)) {
    const parsed = parseDeploy(trimmed);
    if (!parsed) {
      return {
        confidence: 'high',
        reason: 'b20_deploy_clarify',
        intent: {
          kind: 'clarify',
          question:
            'To deploy a B20 token I need **name** and **symbol** — e.g. `deploy B20 token "My Token" MB20 on sepolia`. Asset or stablecoin?',
        },
      };
    }
    const network = resolveB20Network(trimmed, true);
    if (network === 'ask') {
      return {
        confidence: 'high',
        reason: 'b20_network',
        intent: { kind: 'clarify', question: networkClarify(`deploy ${parsed.symbol}`) },
      };
    }
    return {
      confidence: 'high',
      reason: 'b20_deploy',
      intent: { kind: 'b20_deploy', ...parsed, network },
    };
  }

  const matched = matchCommand(trimmed);
  if (!matched) {
    if (/\b(b20|beryl)\b/i.test(trimmed) && /\b(help|commands|what can)\b/i.test(trimmed.toLowerCase())) {
      return {
        confidence: 'high',
        reason: 'b20_help',
        intent: {
          kind: 'clarify',
          question:
            'B20 commands: **status**, **inspect 0x…**, **mint/transfer/burn**, **role grant/revoke**, **policy attach**, **deploy token**. Say the action + addresses + **mainnet** or **sepolia**. Full UI: morv.run/b20',
        },
      };
    }
    return null;
  }

  const cmd = findB20Command(matched.commandId);
  if (!cmd) return null;

  const missing: string[] = [];
  for (const a of cmd.args) {
    if (a.required && !matched.args[a.name]?.trim()) missing.push(a.label);
  }
  if (missing.length) {
    return {
      confidence: 'high',
      reason: 'b20_args',
      intent: { kind: 'clarify', question: missingArgsClarify(cmd, missing) },
    };
  }

  const needsConfirm = Boolean(cmd.needsWallet);
  const network = resolveB20Network(trimmed, needsConfirm);
  if (network === 'ask') {
    return {
      confidence: 'high',
      reason: 'b20_network',
      intent: { kind: 'clarify', question: networkClarify(cmd.label) },
    };
  }

  return {
    confidence: 'high',
    reason: `b20_${matched.commandId}`,
    intent: {
      kind: 'b20_command',
      commandId: matched.commandId,
      args: matched.args,
      network,
      needsConfirm,
      label: cmd.label,
    },
  };
}

export async function executeB20Command(params: {
  commandId: string;
  args: Record<string, string>;
  network: B20NetworkId;
}): Promise<{ ok: boolean; lines: string[]; stdout?: string; stderr?: string; error?: string }> {
  const def = findB20Command(params.commandId);
  if (!def) return { ok: false, lines: [`Unknown B20 command: ${params.commandId}`] };
  if (def.interactive) {
    return { ok: false, lines: [`${def.label} needs the interactive B20 console at morv.run/b20`] };
  }
  const argv = buildArgv(def, params.args);
  const result = await runMorvB20Cli(argv, params.network);
  return {
    ok: result.ok,
    lines: result.lines,
    stdout: result.stdout,
    stderr: result.stderr,
    error: result.ok ? undefined : result.lines.at(-1),
  };
}

export async function executeB20Deploy(params: {
  name: string;
  symbol: string;
  network: B20NetworkId;
  variant?: 'asset' | 'stablecoin';
}): Promise<Awaited<ReturnType<typeof runMorvB20Deploy>>> {
  return runMorvB20Deploy(
    {
      variant: params.variant ?? 'asset',
      name: params.name,
      symbol: params.symbol,
      decimals: '18',
      salt: `morv-b20-${Date.now().toString(36)}`,
    },
    params.network
  );
}

export function b20NetworkNote(network: B20NetworkId): string {
  const n = B20_NETWORKS[network];
  return `${n.label} (chain ${n.chainId}) — Beryl ${n.berylStatus}`;
}
