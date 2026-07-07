/** morv-b20 CLI catalog — Morv-Labs/Morv-B20 v1.1.0 (full command surface) */

export type B20ArgDef = {
  name: string;
  label: string;
  placeholder?: string;
  required?: boolean;
};

export type B20CommandCategory = 'network' | 'read' | 'token' | 'policy' | 'role' | 'admin';

export type B20CommandDef = {
  id: string;
  label: string;
  description: string;
  category: B20CommandCategory;
  argv: string[];
  args: B20ArgDef[];
  needsWallet?: boolean;
  interactive?: boolean;
};

const token = (name: string, label = 'Token address') => ({
  name,
  label,
  placeholder: '0x…',
  required: true,
});

export const B20_COMMAND_CATEGORIES: Record<B20CommandCategory, string> = {
  network: 'Network',
  read: 'Read / inspect',
  token: 'Token ops',
  policy: 'Policy',
  role: 'Access control',
  admin: 'Admin / metadata',
};

export const B20_CLI_COMMANDS: B20CommandDef[] = [
  { id: 'status', label: 'status', category: 'network', description: 'Beryl activation check', argv: ['status'], args: [] },
  {
    id: 'address-decode',
    label: 'address-decode',
    category: 'read',
    description: 'Decode B20 address variant',
    argv: ['address-decode'],
    args: [token('tokenAddress', 'B20 address')],
  },
  {
    id: 'inspect',
    label: 'inspect',
    category: 'read',
    description: 'Roles, policy, supply',
    argv: ['inspect'],
    args: [token('tokenAddress')],
  },
  {
    id: 'balance',
    label: 'balance',
    category: 'read',
    description: 'Wallet token balance',
    argv: ['balance'],
    args: [token('tokenAddress'), token('walletAddress', 'Wallet address')],
  },
  {
    id: 'transfer',
    label: 'transfer',
    category: 'token',
    description: 'Transfer tokens',
    argv: ['transfer'],
    needsWallet: true,
    args: [token('tokenAddress'), token('to', 'Recipient'), { name: 'amount', label: 'Amount', required: true }],
  },
  {
    id: 'transfer-memo',
    label: 'transfer-memo',
    category: 'token',
    description: 'Transfer with memo',
    argv: ['transfer-memo'],
    needsWallet: true,
    args: [
      token('tokenAddress'),
      token('to', 'Recipient'),
      { name: 'amount', label: 'Amount', required: true },
      { name: 'memo', label: 'Memo', required: true },
    ],
  },
  {
    id: 'mint',
    label: 'mint',
    category: 'token',
    description: 'Mint to address',
    argv: ['mint'],
    needsWallet: true,
    args: [token('tokenAddress'), token('to', 'Recipient'), { name: 'amount', label: 'Amount', required: true }],
  },
  {
    id: 'mint-memo',
    label: 'mint-memo',
    category: 'token',
    description: 'Mint with memo',
    argv: ['mint-memo'],
    needsWallet: true,
    args: [
      token('tokenAddress'),
      token('to', 'Recipient'),
      { name: 'amount', label: 'Amount', required: true },
      { name: 'memo', label: 'Memo', required: true },
    ],
  },
  {
    id: 'burn-memo',
    label: 'burn-memo',
    category: 'token',
    description: 'Burn with memo',
    argv: ['burn-memo'],
    needsWallet: true,
    args: [token('tokenAddress'), { name: 'amount', label: 'Amount', required: true }, { name: 'memo', label: 'Memo', required: true }],
  },
  {
    id: 'burn',
    label: 'burn',
    category: 'token',
    description: 'Burn from server wallet',
    argv: ['burn'],
    needsWallet: true,
    args: [token('tokenAddress'), { name: 'amount', label: 'Amount', required: true }],
  },
  {
    id: 'approve',
    label: 'approve',
    category: 'token',
    description: 'ERC20-style approve',
    argv: ['approve'],
    needsWallet: true,
    args: [token('tokenAddress'), token('spender', 'Spender'), { name: 'amount', label: 'Amount', required: true }],
  },
  {
    id: 'pause',
    label: 'pause',
    category: 'admin',
    description: 'Pause TRANSFER,MINT,BURN',
    argv: ['pause'],
    needsWallet: true,
    args: [
      token('tokenAddress'),
      { name: 'features', label: 'Features (comma)', placeholder: 'TRANSFER,MINT', required: true },
    ],
  },
  {
    id: 'unpause',
    label: 'unpause',
    category: 'admin',
    description: 'Unpause features',
    argv: ['unpause'],
    needsWallet: true,
    args: [token('tokenAddress'), { name: 'features', label: 'Features', required: true }],
  },
  {
    id: 'policy-attach',
    label: 'policy attach',
    category: 'policy',
    description: 'Attach policy to token scope',
    argv: ['policy', 'attach'],
    needsWallet: true,
    args: [
      token('tokenAddress'),
      { name: 'scope', label: 'Scope (TRANSFER_SENDER, MINT_RECEIVER…)', required: true },
      { name: 'policyId', label: 'Policy ID', required: true },
    ],
  },
  {
    id: 'policy-check',
    label: 'policy check',
    category: 'policy',
    description: 'PolicyRegistry check',
    argv: ['policy', 'check'],
    args: [{ name: 'policyId', label: 'Policy ID', required: true }, token('account', 'Account')],
  },
  {
    id: 'role-check',
    label: 'role check',
    category: 'role',
    description: 'Check role on token',
    argv: ['role', 'check'],
    args: [
      token('tokenAddress'),
      { name: 'roleName', label: 'Role name', placeholder: 'MINTER', required: true },
      token('account', 'Account'),
    ],
  },
  {
    id: 'role-grant',
    label: 'role grant',
    category: 'role',
    description: 'Grant role',
    argv: ['role', 'grant'],
    needsWallet: true,
    args: [
      token('tokenAddress'),
      { name: 'roleName', label: 'Role', required: true },
      token('account', 'Account'),
    ],
  },
  {
    id: 'role-revoke',
    label: 'role revoke',
    category: 'role',
    description: 'Revoke role',
    argv: ['role', 'revoke'],
    needsWallet: true,
    args: [
      token('tokenAddress'),
      { name: 'roleName', label: 'Role name', placeholder: 'MINTER', required: true },
      token('account', 'Account'),
    ],
  },
  {
    id: 'permit',
    label: 'permit',
    category: 'token',
    description: 'EIP-2612 permit',
    argv: ['permit'],
    needsWallet: true,
    args: [
      token('tokenAddress'),
      token('spender', 'Spender'),
      { name: 'amount', label: 'Amount', required: true },
      { name: 'deadlineUnix', label: 'Deadline (unix seconds)', required: true },
    ],
  },
  {
    id: 'burn-blocked',
    label: 'burn-blocked',
    category: 'token',
    description: 'Burn blocked (freeze-seize)',
    argv: ['burn-blocked'],
    needsWallet: true,
    args: [token('tokenAddress'), token('from', 'Blocked account'), { name: 'amount', label: 'Amount', required: true }],
  },
  {
    id: 'batch-mint',
    label: 'batch-mint',
    category: 'token',
    description: 'Batch mint addr:amount pairs',
    argv: ['batch-mint'],
    needsWallet: true,
    args: [
      token('tokenAddress'),
      { name: 'pairs', label: 'Pairs addr:amount (comma-separated)', required: true },
    ],
  },
  {
    id: 'update-name',
    label: 'update-name',
    category: 'admin',
    description: 'Update token name',
    argv: ['update-name'],
    needsWallet: true,
    args: [token('tokenAddress'), { name: 'name', label: 'New name', required: true }],
  },
  {
    id: 'update-symbol',
    label: 'update-symbol',
    category: 'admin',
    description: 'Update token symbol',
    argv: ['update-symbol'],
    needsWallet: true,
    args: [token('tokenAddress'), { name: 'symbol', label: 'New symbol', required: true }],
  },
  {
    id: 'update-contract-uri',
    label: 'update-contract-uri',
    category: 'admin',
    description: 'Update contract URI',
    argv: ['update-contract-uri'],
    needsWallet: true,
    args: [token('tokenAddress'), { name: 'uri', label: 'Contract URI', required: true }],
  },
  {
    id: 'renounce-admin',
    label: 'renounce-admin',
    category: 'admin',
    description: 'Renounce DEFAULT_ADMIN (irreversible)',
    argv: ['renounce-admin'],
    needsWallet: true,
    args: [token('tokenAddress')],
  },
  {
    id: 'multiplier',
    label: 'multiplier',
    category: 'admin',
    description: 'Update multiplier (Asset only)',
    argv: ['multiplier'],
    needsWallet: true,
    args: [token('tokenAddress'), { name: 'wad', label: 'Multiplier WAD (e.g. 1.0)', required: true }],
  },
  {
    id: 'supply-cap',
    label: 'supply-cap',
    category: 'admin',
    description: 'Update supply cap',
    argv: ['supply-cap'],
    needsWallet: true,
    args: [token('tokenAddress'), { name: 'cap', label: 'Cap (empty = unlimited)', required: false }],
  },
  {
    id: 'deploy',
    label: 'deploy',
    category: 'admin',
    description: 'Interactive deploy wizard in CLI',
    argv: ['deploy'],
    needsWallet: true,
    args: [],
    interactive: true,
  },
  {
    id: 'config',
    label: 'config',
    category: 'network',
    description: 'Interactive RPC + key setup',
    argv: ['config'],
    args: [],
    interactive: true,
  },
];

export function findB20Command(id: string): B20CommandDef | undefined {
  return B20_CLI_COMMANDS.find((c) => c.id === id);
}

export function buildArgv(cmd: B20CommandDef, argValues: Record<string, string>): string[] {
  const positional = cmd.args.map((a) => argValues[a.name]?.trim() ?? '').filter((v, i) => v || !cmd.args[i]?.required);
  return [...cmd.argv, ...positional];
}

export function formatMorvB20Command(argv: string[], network: string): string {
  return `morv-b20 ${argv.join(' ')}`.trim() + `  # ${network}`;
}
