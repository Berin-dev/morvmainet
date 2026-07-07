/**
 * Web guided session — mirrors morv-b20 `run` (VIEW + WRITE menus).
 * Field labels match CLI inquirer prompts in Morv-B20 src/commands/run.js
 */

export type GuidedField = {
  name: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  type?: 'text' | 'address' | 'amount' | 'yesno' | 'select';
  options?: { value: string; label: string }[];
  /** Shown under input — same as CLI prompt hint */
  cliHint?: string;
};

export type GuidedAction = {
  id: string;
  label: string;
  hint?: string;
  phase: 'view' | 'write';
  category: string;
  commandId?: string;
  fields: GuidedField[];
  needsToken?: boolean;
  needsWallet?: boolean;
  confirm?: boolean;
  confirmLabel?: string;
  sessionOnly?: boolean;
  autoStatus?: boolean;
  interactiveOnly?: boolean;
};

export type GuidedCategory = {
  id: string;
  label: string;
  phase: 'view' | 'write';
};

export const B20_GUIDED_PHASES = [
  { id: 'view', label: 'View', desc: 'Read-only — network, token, policy, roles' },
  { id: 'write', label: 'Write', desc: 'On-chain txs — confirm before send' },
] as const;

export const B20_GUIDED_CATEGORIES: GuidedCategory[] = [
  { id: 'network', label: 'Network', phase: 'view' },
  { id: 'token-view', label: 'Token', phase: 'view' },
  { id: 'policy-view', label: 'Policy', phase: 'view' },
  { id: 'roles-view', label: 'Roles', phase: 'view' },
  { id: 'launchpad-write', label: 'Launchpad', phase: 'write' },
  { id: 'token-write', label: 'Token', phase: 'write' },
  { id: 'policy-write', label: 'Policy', phase: 'write' },
  { id: 'roles-write', label: 'Roles', phase: 'write' },
  { id: 'transfers', label: 'Transfers', phase: 'write' },
  { id: 'admin', label: 'Admin', phase: 'write' },
];

export const B20_GUIDED_ACTIONS: GuidedAction[] = [
  {
    id: 'refresh-status',
    label: 'Refresh network status',
    category: 'network',
    phase: 'view',
    commandId: 'status',
    fields: [],
    autoStatus: true,
    hint: 'Same as morv-b20 status',
  },
  {
    id: 'set-token',
    label: 'Set token address',
    hint: 'CLI: B20 token address — required before inspect / balance / writes',
    category: 'token-view',
    phase: 'view',
    sessionOnly: true,
    fields: [
      {
        name: 'tokenAddress',
        label: 'B20 token address',
        type: 'address',
        required: true,
        cliHint: 'CLI: B20 token address:',
      },
    ],
  },
  {
    id: 'decode-address',
    label: 'Decode B20 address (offline)',
    category: 'token-view',
    phase: 'view',
    commandId: 'address-decode',
    fields: [
      {
        name: 'tokenAddress',
        label: 'B20 address to decode',
        type: 'address',
        required: true,
        cliHint: 'CLI: B20 address to decode:',
      },
    ],
  },
  {
    id: 'inspect',
    label: 'Inspect token',
    category: 'token-view',
    phase: 'view',
    commandId: 'inspect',
    needsToken: true,
    fields: [],
    hint: 'Uses active token — roles, policy, supply',
  },
  {
    id: 'balance',
    label: 'Check wallet balance',
    category: 'token-view',
    phase: 'view',
    commandId: 'balance',
    needsToken: true,
    fields: [
      {
        name: 'walletAddress',
        label: 'Wallet',
        type: 'address',
        required: true,
        cliHint: 'CLI: Wallet:',
      },
    ],
  },
  {
    id: 'policy-check',
    label: 'Check policy authorization',
    category: 'policy-view',
    phase: 'view',
    commandId: 'policy-check',
    fields: [
      { name: 'policyId', label: 'Policy ID', required: true, cliHint: 'CLI: policy ID prompt' },
      { name: 'account', label: 'Account', type: 'address', required: true, cliHint: 'CLI: Account:' },
    ],
  },
  {
    id: 'role-check',
    label: 'Check role on token',
    category: 'roles-view',
    phase: 'view',
    commandId: 'role-check',
    needsToken: true,
    fields: [
      { name: 'roleName', label: 'Role', placeholder: 'MINTER', required: true, cliHint: 'CLI: role prompt' },
      { name: 'account', label: 'Account', type: 'address', required: true, cliHint: 'CLI: Account:' },
    ],
  },
  {
    id: 'launchpad-deploy',
    label: 'Launchpad deploy (pool + LP lock)',
    category: 'launchpad-write',
    phase: 'write',
    needsWallet: true,
    confirm: true,
    confirmLabel: 'Launch via Morv factory — B20 + Uniswap v4 pool + MEV guard',
    hint: 'Full Morv launchpad on Base mainnet. Creates B20, seeds v4 pool, locks LP. Requires Beryl live + ~0.002 ETH gas.',
    fields: [
      { name: 'name', label: 'Token name', required: true, placeholder: 'Morv Agent Token', cliHint: 'Launchpad token name' },
      { name: 'symbol', label: 'Token symbol', required: true, placeholder: 'MAT', cliHint: 'Launchpad symbol' },
      { name: 'decimals', label: 'Decimals (6–18)', placeholder: '18' },
      { name: 'tokenAdmin', label: 'Token admin (blank = server wallet)', type: 'address' },
      {
        name: 'marketCapEth',
        label: 'Starting market cap (ETH)',
        placeholder: '10',
        cliHint: '10 = default · 5 · 20 · 1 supported',
      },
      { name: 'devBuyEth', label: 'Dev buy ETH (blank = skip)', placeholder: '0.01' },
      { name: 'metadata', label: 'Contract URI / metadata (optional)' },
      { name: 'image', label: 'Image URL (optional)' },
      { name: 'salt', label: 'Deployment salt', placeholder: 'morv-launchpad-…' },
    ],
  },
  {
    id: 'deploy',
    label: 'Token only — no pool (createB20)',
    category: 'token-write',
    phase: 'write',
    needsWallet: true,
    confirm: true,
    confirmLabel: 'Deploy on Base using server wallet (MORV_B20_PRIVATE_KEY)',
    hint: 'Direct B20 precompile createB20 — no launchpad pool. Requires ETH on the selected network.',
    fields: [
      {
        name: 'variant',
        label: 'Token variant',
        type: 'select',
        required: true,
        options: [
          { value: 'asset', label: 'Asset (6–18 decimals)' },
          { value: 'stablecoin', label: 'Stablecoin (6 decimals, currency code)' },
        ],
        cliHint: 'CLI: Token variant',
      },
      { name: 'name', label: 'Token name', required: true, placeholder: 'My B20 Token', cliHint: 'CLI: Token name:' },
      { name: 'symbol', label: 'Token symbol', required: true, placeholder: 'MB20', cliHint: 'CLI: Token symbol:' },
      {
        name: 'decimals',
        label: 'Decimals (6–18)',
        placeholder: '18',
        cliHint: 'CLI: Decimals — Asset only',
      },
      {
        name: 'currency',
        label: 'Currency code (e.g. USD)',
        placeholder: 'USD',
        cliHint: 'CLI: Currency — Stablecoin only',
      },
      {
        name: 'initialAdmin',
        label: 'Initial admin (blank = admin-less)',
        type: 'address',
        cliHint: 'CLI: Initial admin',
      },
      {
        name: 'supplyCap',
        label: 'Supply cap in token units (blank = no cap)',
        cliHint: 'CLI: Supply cap',
      },
      {
        name: 'minter',
        label: 'Grant MINT_ROLE to (blank = skip)',
        type: 'address',
        cliHint: 'CLI: Grant MINT_ROLE to',
      },
      {
        name: 'salt',
        label: 'Deployment salt',
        placeholder: 'morv-b20-…',
        cliHint: 'CLI: Deployment salt',
      },
    ],
  },
  {
    id: 'set-token-write',
    label: 'Set active token address',
    category: 'token-write',
    phase: 'write',
    sessionOnly: true,
    fields: [
      {
        name: 'tokenAddress',
        label: 'B20 token address',
        type: 'address',
        required: true,
        cliHint: 'CLI: B20 token address:',
      },
    ],
  },
  {
    id: 'policy-create',
    label: 'Create policy (registry)',
    category: 'policy-write',
    phase: 'write',
    needsWallet: true,
    interactiveOnly: true,
    fields: [],
    hint: 'Interactive in CLI — run: npx morv-b20 policy create',
  },
  {
    id: 'attach-policy',
    label: 'Attach policy to token',
    category: 'policy-write',
    phase: 'write',
    commandId: 'policy-attach',
    needsToken: true,
    needsWallet: true,
    confirm: true,
    fields: [
      { name: 'scope', label: 'Policy scope', placeholder: 'TRANSFER_SENDER', required: true, cliHint: 'CLI: scope' },
      { name: 'policyId', label: 'Policy ID', required: true, cliHint: 'CLI: policy ID' },
    ],
  },
  {
    id: 'grant-role',
    label: 'Grant role',
    category: 'roles-write',
    phase: 'write',
    commandId: 'role-grant',
    needsToken: true,
    needsWallet: true,
    confirm: true,
    fields: [
      { name: 'roleName', label: 'Role', placeholder: 'MINTER', required: true, cliHint: 'CLI: role' },
      { name: 'account', label: 'Grant to', type: 'address', required: true, cliHint: 'CLI: Grant to:' },
    ],
  },
  {
    id: 'revoke-role',
    label: 'Revoke role',
    category: 'roles-write',
    phase: 'write',
    commandId: 'role-revoke',
    needsToken: true,
    needsWallet: true,
    confirm: true,
    fields: [
      { name: 'roleName', label: 'Role', required: true, cliHint: 'CLI: role' },
      { name: 'account', label: 'Revoke from', type: 'address', required: true, cliHint: 'CLI: Revoke from:' },
    ],
  },
  {
    id: 'mint',
    label: 'Mint',
    category: 'transfers',
    phase: 'write',
    commandId: 'mint',
    needsToken: true,
    needsWallet: true,
    confirm: true,
    fields: [
      { name: 'to', label: 'Mint to', type: 'address', required: true, cliHint: 'CLI: Mint to:' },
      { name: 'amount', label: 'Amount', type: 'amount', required: true, cliHint: 'CLI: amount' },
      { name: 'memo', label: 'Memo (optional — CLI asks Include memo?)', cliHint: 'CLI: optional memo' },
    ],
  },
  {
    id: 'transfer',
    label: 'Transfer',
    category: 'transfers',
    phase: 'write',
    commandId: 'transfer',
    needsToken: true,
    needsWallet: true,
    confirm: true,
    fields: [
      { name: 'to', label: 'Transfer to', type: 'address', required: true, cliHint: 'CLI: Transfer to:' },
      { name: 'amount', label: 'Amount', type: 'amount', required: true },
      { name: 'memo', label: 'Memo (optional)', cliHint: 'CLI: Include memo?' },
    ],
  },
  {
    id: 'approve',
    label: 'Approve',
    category: 'transfers',
    phase: 'write',
    commandId: 'approve',
    needsToken: true,
    needsWallet: true,
    confirm: true,
    fields: [
      { name: 'spender', label: 'Spender', type: 'address', required: true, cliHint: 'CLI: Spender:' },
      { name: 'amount', label: 'Amount', type: 'amount', required: true },
    ],
  },
  {
    id: 'permit',
    label: 'Permit (EIP-2612)',
    category: 'transfers',
    phase: 'write',
    commandId: 'permit',
    needsToken: true,
    needsWallet: true,
    confirm: true,
    fields: [
      { name: 'spender', label: 'Spender', type: 'address', required: true },
      { name: 'amount', label: 'Amount', type: 'amount', required: true },
      {
        name: 'hours',
        label: 'Valid for (hours)',
        placeholder: '1',
        required: true,
        cliHint: 'CLI: Valid for (hours) — converted to deadline',
      },
    ],
  },
  {
    id: 'burn',
    label: 'Burn',
    category: 'transfers',
    phase: 'write',
    commandId: 'burn',
    needsToken: true,
    needsWallet: true,
    confirm: true,
    fields: [
      { name: 'amount', label: 'Burn amount', type: 'amount', required: true, cliHint: 'CLI: Burn amount:' },
      { name: 'memo', label: 'Memo (optional)', cliHint: 'CLI: Include memo?' },
    ],
  },
  {
    id: 'burn-blocked',
    label: 'Burn blocked (freeze-seize)',
    category: 'transfers',
    phase: 'write',
    commandId: 'burn-blocked',
    needsToken: true,
    needsWallet: true,
    confirm: true,
    fields: [
      { name: 'from', label: 'Blocked account', type: 'address', required: true, cliHint: 'CLI: Blocked account:' },
      { name: 'amount', label: 'Amount', type: 'amount', required: true },
    ],
  },
  {
    id: 'batch-mint',
    label: 'Batch mint (Asset only)',
    category: 'transfers',
    phase: 'write',
    commandId: 'batch-mint',
    needsToken: true,
    needsWallet: true,
    confirm: true,
    fields: [
      {
        name: 'pairs',
        label: 'Pairs addr:amount (comma-separated)',
        placeholder: '0xabc…:100,0xdef…:50',
        required: true,
        cliHint: 'CLI: Pairs addr:amount',
      },
    ],
  },
  {
    id: 'pause',
    label: 'Pause features',
    category: 'admin',
    phase: 'write',
    commandId: 'pause',
    needsToken: true,
    needsWallet: true,
    confirm: true,
    fields: [
      {
        name: 'features',
        label: 'Pause features',
        placeholder: 'TRANSFER,MINT,BURN',
        required: true,
        cliHint: 'CLI: Pause features:',
      },
    ],
  },
  {
    id: 'unpause',
    label: 'Unpause features',
    category: 'admin',
    phase: 'write',
    commandId: 'unpause',
    needsToken: true,
    needsWallet: true,
    confirm: true,
    fields: [
      { name: 'features', label: 'Unpause features', placeholder: 'TRANSFER', required: true, cliHint: 'CLI: Unpause features:' },
    ],
  },
  {
    id: 'supply-cap',
    label: 'Update supply cap',
    category: 'admin',
    phase: 'write',
    commandId: 'supply-cap',
    needsToken: true,
    needsWallet: true,
    confirm: true,
    fields: [
      {
        name: 'cap',
        label: 'Cap (blank = unlimited)',
        required: false,
        cliHint: 'CLI: Cap (blank = unlimited):',
      },
    ],
  },
  {
    id: 'metadata',
    label: 'Update metadata (name / symbol / URI)',
    category: 'admin',
    phase: 'write',
    needsToken: true,
    needsWallet: true,
    confirm: true,
    fields: [
      {
        name: 'field',
        label: 'Field to update',
        type: 'select',
        required: true,
        options: [
          { value: 'name', label: 'name' },
          { value: 'symbol', label: 'symbol' },
          { value: 'contractURI', label: 'contractURI' },
        ],
        cliHint: 'CLI: list name / symbol / contractURI',
      },
      { name: 'value', label: 'New value', required: true, cliHint: 'CLI: New {field}:' },
    ],
  },
  {
    id: 'multiplier',
    label: 'Update multiplier (Asset only)',
    category: 'admin',
    phase: 'write',
    commandId: 'multiplier',
    needsToken: true,
    needsWallet: true,
    confirm: true,
    fields: [
      { name: 'wad', label: 'Multiplier WAD (e.g. 1.0)', placeholder: '1.0', required: true, cliHint: 'CLI: Multiplier WAD' },
    ],
  },
  {
    id: 'renounce-admin',
    label: 'Renounce last admin',
    category: 'admin',
    phase: 'write',
    commandId: 'renounce-admin',
    needsToken: true,
    needsWallet: true,
    confirm: true,
    confirmLabel: 'Permanently renounce DEFAULT_ADMIN? Cannot be undone.',
    fields: [],
  },
];

export function findGuidedAction(id: string): GuidedAction | undefined {
  return B20_GUIDED_ACTIONS.find((a) => a.id === id);
}

export function guidedActionsForCategory(categoryId: string): GuidedAction[] {
  return B20_GUIDED_ACTIONS.filter((a) => a.category === categoryId);
}

/** Resolve CLI command + args from guided form (matches morv-b20 subcommands). */
export function resolveGuidedCommand(
  action: GuidedAction,
  values: Record<string, string>,
  sessionToken?: string
): { commandId: string; args: Record<string, string> } | null {
  const token = sessionToken?.trim() ?? '';

  if (action.interactiveOnly) return null;

  if (action.id === 'mint' && values.memo?.trim()) {
    return {
      commandId: 'mint-memo',
      args: { tokenAddress: token, to: values.to ?? '', amount: values.amount ?? '', memo: values.memo.trim() },
    };
  }
  if (action.id === 'transfer' && values.memo?.trim()) {
    return {
      commandId: 'transfer-memo',
      args: { tokenAddress: token, to: values.to ?? '', amount: values.amount ?? '', memo: values.memo.trim() },
    };
  }
  if (action.id === 'burn' && values.memo?.trim()) {
    return {
      commandId: 'burn-memo',
      args: { tokenAddress: token, amount: values.amount ?? '', memo: values.memo.trim() },
    };
  }
  if (action.id === 'permit') {
    const hours = parseFloat(values.hours ?? '1') || 1;
    const deadlineUnix = String(Math.floor(Date.now() / 1000) + hours * 3600);
    return {
      commandId: 'permit',
      args: {
        tokenAddress: token,
        spender: values.spender ?? '',
        amount: values.amount ?? '',
        deadlineUnix,
      },
    };
  }
  if (action.id === 'metadata') {
    const field = values.field ?? 'name';
    const map: Record<string, string> = {
      name: 'update-name',
      symbol: 'update-symbol',
      contractURI: 'update-contract-uri',
    };
    const commandId = map[field] ?? 'update-name';
    const argName = field === 'contractURI' ? 'uri' : field;
    return {
      commandId,
      args: { tokenAddress: token, [argName]: values.value ?? '' },
    };
  }

  if (!action.commandId) return null;
  return { commandId: action.commandId, args: buildGuidedCliArgs(action, values, sessionToken) };
}

export function buildGuidedCliArgs(
  action: GuidedAction,
  values: Record<string, string>,
  sessionToken?: string
): Record<string, string> {
  const token = sessionToken?.trim() ?? '';
  switch (action.commandId) {
    case 'inspect':
    case 'burn':
    case 'renounce-admin':
      return { tokenAddress: token, ...values };
    case 'balance':
      return { tokenAddress: token, walletAddress: values.walletAddress ?? '' };
    case 'mint':
    case 'transfer':
      return { tokenAddress: token, to: values.to ?? '', amount: values.amount ?? '' };
    case 'approve':
      return { tokenAddress: token, spender: values.spender ?? '', amount: values.amount ?? '' };
    case 'role-check':
    case 'role-grant':
    case 'role-revoke':
      return { tokenAddress: token, roleName: values.roleName ?? '', account: values.account ?? '' };
    case 'pause':
    case 'unpause':
      return { tokenAddress: token, features: values.features ?? '' };
    case 'supply-cap':
      return { tokenAddress: token, cap: values.cap ?? '' };
    case 'address-decode':
      return { tokenAddress: values.tokenAddress ?? '' };
    case 'policy-check':
      return { policyId: values.policyId ?? '', account: values.account ?? '' };
    case 'policy-attach':
      return { tokenAddress: token, scope: values.scope ?? '', policyId: values.policyId ?? '' };
    case 'burn-blocked':
      return { tokenAddress: token, from: values.from ?? '', amount: values.amount ?? '' };
    case 'batch-mint':
      return { tokenAddress: token, pairs: values.pairs ?? '' };
    case 'multiplier':
      return { tokenAddress: token, wad: values.wad ?? '' };
    default:
      return values;
  }
}

export function guidedRawArgv(actionId: string): string[] | null {
  if (actionId === 'deploy') return ['deploy'];
  return null;
}
