const DEFAULT_LOCAL_API = 'http://localhost:3001';
const PRODUCTION_API = 'https://api.morv.run';

function isMorvProductionHost(hostname: string): boolean {
  return hostname === 'morv.run' || hostname === 'www.morv.run';
}

export function getApiBase(): string {
  const fromEnv = process.env.NEXT_PUBLIC_MORV_API_URL?.trim();
  if (fromEnv) return fromEnv.replace(/\/$/, '');

  if (typeof window !== 'undefined' && isMorvProductionHost(window.location.hostname)) {
    return PRODUCTION_API;
  }

  return DEFAULT_LOCAL_API;
}

export class MorvApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public data?: unknown
  ) {
    super(message);
    this.name = 'MorvApiError';
  }
}

export async function morvFetch<T>(
  path: string,
  options: RequestInit = {},
  apiKey?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

  const res = await fetch(`${getApiBase()}${path}`, { ...options, headers });
  const text = await res.text();
  let data: T = {} as T;
  if (text) {
    try {
      data = JSON.parse(text) as T;
    } catch {
      throw new MorvApiError(text.slice(0, 200) || 'Invalid API response', res.status);
    }
  }

  if (!res.ok) {
    throw new MorvApiError(
      (data as { error?: string }).error ?? res.statusText,
      res.status,
      data
    );
  }
  return data;
}

/** B20 CLI routes return structured output on 422 — do not throw away lines. */
async function morvFetchB20<T extends { ok: boolean; lines?: string[] }>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };

  const res = await fetch(`${getApiBase()}${path}`, { ...options, headers });
  const text = await res.text();
  let data = {} as T;
  if (text) {
    try {
      data = JSON.parse(text) as T;
    } catch {
      throw new MorvApiError(text.slice(0, 200) || 'Invalid API response', res.status);
    }
  }

  if (!res.ok) {
    const body = data as { lines?: string[]; error?: string };
    if ((res.status === 422 || res.status === 503) && Array.isArray(body.lines)) {
      return data;
    }
    throw new MorvApiError(body.error ?? res.statusText, res.status, data);
  }
  return data;
}

export interface RegisterResponse {
  accountId: string;
  apiKey: string;
  creditsUsd: number;
}

export interface CreditsBalance {
  accountId: string;
  balanceUsd: number;
  currency: string;
}

export interface MarketplaceTool {
  id: string;
  name: string;
  description: string;
  category: string;
  pricing: { type: string; pricePerRequestUsd?: number };
  verified: boolean;
}

export interface DemoToolCall {
  toolId: string;
  costUsd: number;
  durationMs: number;
  status: 'ok' | 'error';
  error?: string;
}

export interface DemoAgentGuard {
  status: 'approved' | 'blocked';
  policy: { dailyLimitUsd: number; perTxLimitUsd: number; autoPause: boolean };
  checksPassed: number;
  checksFailed: number;
  blocks: string[];
  estimatedSpendUsd: number;
  dailySpentUsd?: number;
  pendingUsd?: number;
}

export type DiscoveryStructured = {
  kind: 'discovery';
  query: string;
  count: number;
  services: Array<{ rank: number; resource: string; type: string; priceUsd: string | null }>;
  source: string;
};

export type MarketStructured = {
  kind: 'market';
  ethPrice: number;
  ethSource: string;
  currency: string;
  query: string;
  services: DiscoveryStructured['services'];
  source: string;
};

export type AgentTaskStructured = {
  kind: 'agent';
  prompt: string;
  serviceUrl: string;
  listedPriceUsd: string | null;
  chargedUsd: number;
  httpStatus: number;
  responsePreview: string;
  paidOnchain: boolean;
  mode?: 'mcp' | 'http';
  mcpTool?: string;
  mcpEndpoint?: string;
  toolsListed?: string[];
};

export type AgentStructured = DiscoveryStructured | MarketStructured | AgentTaskStructured;

export type AgentStepStatus = 'pending' | 'running' | 'done' | 'error' | 'skipped';

export type AgentStep = {
  id: string;
  label: string;
  status: AgentStepStatus;
  detail?: string;
};

export interface AgentRunResponse {
  answer: string;
  resultKind?: 'discovery' | 'market' | 'agent';
  structured?: AgentStructured;
  toolId: string;
  toolIds?: string[];
  toolCalls?: DemoToolCall[];
  toolOutput?: Record<string, unknown>;
  live?: boolean;
  billing?: 'free' | 'paid';
  costUsd: number;
  balanceUsd: number;
  agentId: string;
  agentGuard?: DemoAgentGuard;
  llmUsed?: boolean;
  scenarioLabel?: string;
  agentSteps?: AgentStep[];
  model?: { provider: string; model: string } | null;
  poweredBy: string;
}
export type DemoRunResponse = AgentRunResponse;

export interface AgentPreviewResponse {
  scenario: string;
  live: boolean;
  answer: string;
  toolIds: string[];
  toolCalls?: DemoToolCall[];
  billing?: 'free' | 'paid';
  costUsd?: number;
  agentGuard?: DemoAgentGuard;
  llmUsed?: boolean;
  poweredBy: string;
}

/** @deprecated */
export type ResearchPreviewResponse = AgentPreviewResponse;

export interface PrivySyncResponse {
  accountId: string;
  apiKey: string;
  creditsUsd: number;
  walletAddress: string | null;
  privyUserId: string;
  auth: string;
  xLinked?: boolean;
  xUsername?: string | null;
  twitterId?: string | null;
  agentWallet?: {
    connected: boolean;
    walletAddress: string | null;
    reconnectRequired?: boolean;
  };
}

export interface PurchaseResponse {
  accountId: string;
  balanceUsd: number;
  added: number;
  txHash: string;
  verified: boolean;
}

export function registerAccount(email?: string) {
  return morvFetch<RegisterResponse>('/billing/register', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function syncPrivyAccount(privyAccessToken: string, walletAddress?: string) {
  return morvFetch<PrivySyncResponse>(
    '/auth/privy',
    {
      method: 'POST',
      body: JSON.stringify({ walletAddress }),
    },
    privyAccessToken
  );
}

export function linkXAccount(apiKey: string, privyAccessToken: string) {
  return morvFetch<{ ok: boolean; twitterId: string; username: string | null }>(
    '/auth/x-link',
    { method: 'POST', body: JSON.stringify({ privyAccessToken }) },
    apiKey
  );
}

export function fetchXLinkStatus(apiKey: string) {
  return morvFetch<{ linked: boolean; username: string | null; twitterId: string | null }>(
    '/auth/x-link',
    {},
    apiKey
  );
}

export type WalletBalanceView = {
  address: string;
  eth: string;
  usdc: string;
};

export function fetchWalletBalances(apiKey: string) {
  return morvFetch<{
    personal: WalletBalanceView | null;
    agent: WalletBalanceView | null;
    personalAddress: string | null;
    agentAddress: string | null;
  }>('/auth/wallets/balances', {}, apiKey);
}

export function purchaseCredits(apiKey: string, txHash: string, amountUsd: number) {
  return morvFetch<PurchaseResponse>(
    '/credits/purchase',
    {
      method: 'POST',
      body: JSON.stringify({ txHash, amountUsd }),
    },
    apiKey
  );
}

export function fetchCredits(apiKey: string) {
  return morvFetch<CreditsBalance>('/credits/balance', {}, apiKey);
}

export function fetchMarketplace(limit = 50) {
  return morvFetch<{ tools: MarketplaceTool[]; total: number }>(
    `/marketplace/search?limit=${limit}&verified=true`
  );
}

export type BaseMcpPluginCategory =
  | 'wallet'
  | 'defi'
  | 'trade'
  | 'nft'
  | 'deploy'
  | 'buy'
  | 'ai'
  | 'payments';

export type BaseMcpPlugin = {
  id: string;
  label: string;
  handle: string;
  category: BaseMcpPluginCategory;
  description: string;
  examples: string[];
  requiresBaseAccount: boolean;
  notFor?: string[];
  needsInput?: string[];
};

export type MorvCatalogTool = {
  id: string;
  name: string;
  description: string;
  category: string;
  pricing: { type: string; pricePerRequestUsd?: number };
  verified: boolean;
  endpoint?: string;
};

export function fetchBaseMcpPlugins() {
  return morvFetch<{
    plugins: BaseMcpPlugin[];
    categories: Array<{ id: string; label: string }>;
    total: number;
  }>('/base-mcp/plugins');
}

export function fetchBaseMcpCatalog() {
  return morvFetch<{
    plugins: BaseMcpPlugin[];
    tools: MorvCatalogTool[];
    server: string;
    total: number;
  }>('/base-mcp/tools');
}

export type ActionOutcomeView = {
  kind: string;
  title: string;
  links: { label: string; url: string }[];
  imageUrl?: string;
  approvalUrl?: string;
  requestId?: string;
  approvalStatus?: 'pending' | 'waiting_signature' | 'submitted' | 'confirmed' | 'failed';
  approvalStatusMessage?: string;
  platform?: string;
  contractAddress?: string;
  txHash?: string;
};

export function pollAgentWalletRequestStatus(apiKey: string, requestId: string) {
  return morvFetch<{
    ok: boolean;
    requestId: string;
    status: string;
    approvalStatus: 'pending' | 'submitted' | 'confirmed' | 'failed';
    message: string;
    output?: unknown;
    error?: string;
  }>('/base-mcp/request-status', { method: 'POST', body: JSON.stringify({ requestId }) }, apiKey);
}

export function callBaseMcpPlugin(apiKey: string, pluginId: string, prompt: string) {
  return morvFetch<{
    ok: boolean;
    needsAgentWallet?: boolean;
    toolName: string;
    output: unknown;
    rawText?: string;
    friendlyMessage?: string;
    approvalUrl?: string;
    outcome?: ActionOutcomeView;
    error?: string;
  }>(
    `/base-mcp/plugin/${encodeURIComponent(pluginId)}/call`,
    { method: 'POST', body: JSON.stringify({ prompt }) },
    apiKey
  );
}

export function runAgent(
  apiKey: string,
  params: {
    action: 'discovery' | 'market' | 'task' | 'invoke' | 'passthrough' | 'coinbase';
    query?: string;
    prompt?: string;
    resourceUrl?: string;
    listedPriceUsd?: string | null;
    agentId?: string;
    mcpEndpoint?: string;
    mcpToolName?: string;
    mcpArgs?: Record<string, unknown>;
    productId?: string;
  }
) {
  return morvFetch<AgentRunResponse>(
    '/agent/run',
    {
      method: 'POST',
      body: JSON.stringify({
        action: params.action,
        query: params.query,
        prompt: params.prompt,
        resourceUrl: params.resourceUrl,
        listedPriceUsd: params.listedPriceUsd,
        agentId: params.agentId ?? 'web-agent',
        mcpEndpoint: params.mcpEndpoint,
        mcpToolName: params.mcpToolName,
        mcpArgs: params.mcpArgs,
        productId: params.productId,
      }),
    },
    apiKey
  );
}

export interface McpServerInfo {
  id: string;
  name: string;
  url: string;
  auth: string;
  category: string;
}

export function fetchMcpServers() {
  return morvFetch<{ servers: McpServerInfo[] }>('/mcp/servers');
}

export function listMcpToolsRemote(
  apiKey: string,
  params: { endpoint: string; priceUsd?: number }
) {
  return morvFetch<{ endpoint: string; tools: Array<{ name: string; description?: string }>; costUsd: number; balanceUsd: number }>(
    '/mcp/list-tools',
    { method: 'POST', body: JSON.stringify(params) },
    apiKey
  );
}

export function mcpPassthrough(
  apiKey: string,
  params: {
    endpoint: string;
    toolName?: string;
    args?: Record<string, unknown>;
    prompt?: string;
    priceUsd?: number;
    agentId?: string;
  }
) {
  return morvFetch<{
    status: string;
    output: unknown;
    endpoint: string;
    toolName: string;
    costUsd: number;
    balanceUsd: number;
  }>('/mcp/passthrough', { method: 'POST', body: JSON.stringify(params) }, apiKey);
}

/** @deprecated use runAgent */
export const runDemoAgent = runAgent;

export function fetchAgentPreview() {
  return morvFetch<AgentPreviewResponse>('/agent/preview/discovery');
}

/** @deprecated */
export const fetchResearchPreview = fetchAgentPreview;

export interface GatewayPaymentRequired {
  status: 'payment_required';
  requestId: string;
  toolId: string;
  amountUsd: number;
  platformFeeUsd: number;
  providerAmountUsd: number;
  currency: string;
  recipient: string;
  network: string;
  chainId: number;
  memo: string;
}

export interface GatewaySuccess {
  status: 'success';
  requestId: string;
  toolId: string;
  output: unknown;
  costUsd: number;
  platformFeeUsd: number;
  durationMs: number;
  network: string;
  paidVia?: 'credits' | 'onchain';
}

export type GatewayResponse = GatewayPaymentRequired | GatewaySuccess;

export interface GatewayExecuteParams {
  toolId: string;
  input: Record<string, unknown>;
  agentId: string;
  requestId: string;
  paymentTxHash?: string;
}

export async function executeGateway(apiKey: string, params: GatewayExecuteParams) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${apiKey}`,
  };

  const res = await fetch(`${getApiBase()}/gateway/execute`, {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });

  const text = await res.text();
  const data = text ? (JSON.parse(text) as GatewayResponse) : ({} as GatewayResponse);

  if (res.status === 402 && (data as GatewayPaymentRequired).status === 'payment_required') {
    return data as GatewayPaymentRequired;
  }

  if (!res.ok) {
    throw new MorvApiError(
      (data as { error?: string }).error ?? res.statusText,
      res.status,
      data
    );
  }

  return data as GatewaySuccess;
}

export function fetchB20Wallet(network: 'mainnet' | 'sepolia' = 'sepolia') {
  return morvFetch<{
    configured: boolean;
    network: string;
    beryl: string;
    wallet: { address: string; eth: string; chainId: number; network: string } | null;
  }>(`/b20/wallet?network=${network}`);
}

export type B20ArgDef = { name: string; label: string; placeholder?: string; required?: boolean };

export type B20CommandDef = {
  id: string;
  label: string;
  description: string;
  category?: string;
  argv: string[];
  args: B20ArgDef[];
  needsWallet?: boolean;
  interactive?: boolean;
};

export function fetchB20Networks() {
  return morvFetch<{
    default: 'mainnet' | 'sepolia';
    networks: Record<
      string,
      {
        label: string;
        berylStatus: string;
        note: string;
        launchpadDeployed?: boolean;
        launchpad?: Record<string, string> | null;
      }
    >;
    activation?: {
      mainnet: { berylLive: boolean; assetActivated: boolean; stablecoinActivated: boolean };
      sepolia: { berylLive: boolean; assetActivated: boolean; stablecoinActivated: boolean };
    };
  }>('/b20/networks');
}

export function fetchB20Launchpad(network: 'mainnet' | 'sepolia' = 'mainnet') {
  return morvFetch<{
    network: string;
    deployed: boolean;
    stack: Record<string, string> | null;
    factory: string | null;
  }>(`/b20/launchpad?network=${network}`);
}

export type B20TokenListItem = {
  address: string;
  name: string | null;
  symbol: string | null;
  image: string | null;
  context: string | null;
  createdAt: number;
  createdAgo: string;
  launcher: string;
  feeRecipient: string | null;
  txHash: string | null;
  market: {
    priceUsd: number | null;
    priceChange1h: number | null;
    priceChange6h: number | null;
    priceChange24h: number | null;
    volume24h: number | null;
    marketCap: number | null;
    txns24h: number | null;
    dexUrl: string | null;
    geckoUrl: string | null;
  } | null;
};

export type MorvAddressProfile = {
  address: string;
  label: string;
  twitterUsername: string | null;
  avatarUrl: string | null;
  morvLinked: boolean;
};

export type B20TokenDetailResponse = {
  network: string;
  found: boolean;
  token: {
    address: string;
    name?: string | null;
    symbol?: string | null;
    image?: string | null;
    metadata?: string | null;
    context?: string | null;
    createdAt?: number;
    createdAgo?: string;
    txHash?: string | null;
    factory?: string | null;
    poolHook?: string | null;
    pairedToken?: string | null;
  };
  launcher: { address: string | null; profile: MorvAddressProfile };
  feeRecipient: { address: string; profile: MorvAddressProfile };
  market: {
    priceUsd: number | null;
    priceChange: { h1: number | null; h6: number | null; h24: number | null };
    volume24h: number | null;
    marketCap: number | null;
    txns24h: number | null;
    pairAddress: string | null;
    dexUrl: string | null;
    geckoUrl: string | null;
    chartEmbedUrl: string | null;
    formatted?: {
      marketCap: string;
      volume24h: string;
      priceUsd: string;
      change1h: string;
      change6h: string;
      change24h: string;
    };
  } | null;
};

export function fetchB20TokenList(params?: {
  network?: 'mainnet' | 'sepolia';
  q?: string;
  sync?: boolean;
}) {
  const network = params?.network ?? 'mainnet';
  const qs = new URLSearchParams({ network });
  if (params?.q) qs.set('q', params.q);
  if (params?.sync) qs.set('sync', '1');
  return morvFetch<{ network: string; count: number; tokens: B20TokenListItem[] }>(
    `/b20/tokens?${qs.toString()}`
  );
}

export function fetchB20TokenDetail(address: string, network: 'mainnet' | 'sepolia' = 'mainnet') {
  return morvFetch<B20TokenDetailResponse>(`/b20/tokens/${address}?network=${network}`);
}

export function syncB20TokenIndex(network: 'mainnet' | 'sepolia' = 'mainnet') {
  return morvFetch<{ ok: boolean; indexed: number; factory: string | null }>('/b20/tokens/sync', {
    method: 'POST',
    body: JSON.stringify({ network }),
  });
}

export function fetchB20Commands() {
  return morvFetch<{
    cli: string;
    repo: string;
    categories?: Record<string, string>;
    commands: B20CommandDef[];
    defaultNetwork: 'mainnet' | 'sepolia';
  }>('/b20/commands');
}

export type B20CliResult = {
  ok: boolean;
  exitCode: number;
  command: string;
  lines: string[];
  stdout?: string;
  stderr?: string;
  network?: string;
  token?: string;
  txHash?: string;
  error?: string;
};

export function execB20Deploy(
  body: {
    variant: 'asset' | 'stablecoin';
    name: string;
    symbol: string;
    decimals?: string;
    currency?: string;
    initialAdmin?: string;
    supplyCap?: string;
    minter?: string;
    salt?: string;
  },
  network: 'mainnet' | 'sepolia' = 'mainnet'
) {
  return morvFetchB20<B20CliResult>('/b20/deploy', {
    method: 'POST',
    body: JSON.stringify({ ...body, network }),
  });
}

export function execB20LaunchpadDeploy(
  body: {
    name: string;
    symbol: string;
    decimals?: string;
    tokenAdmin?: string;
    salt?: string;
    metadata?: string;
    image?: string;
    marketCapEth?: string;
    devBuyEth?: string;
    launcherProfile?: {
      accountId?: string;
      twitterUsername?: string;
      twitterAvatarUrl?: string;
      walletAddress?: string;
    };
  },
  network: 'mainnet' | 'sepolia' = 'mainnet'
) {
  return morvFetchB20<B20CliResult>('/b20/launchpad-deploy', {
    method: 'POST',
    body: JSON.stringify({ ...body, network }),
  });
}

export function execB20Cli(
  commandId: string,
  args: Record<string, string>,
  network: 'mainnet' | 'sepolia' = 'sepolia'
) {
  return morvFetchB20<B20CliResult>('/b20/cli', {
    method: 'POST',
    body: JSON.stringify({ commandId, args, network }),
  });
}

export function execB20CliRaw(argv: string[], network: 'mainnet' | 'sepolia' = 'sepolia') {
  return morvFetchB20<B20CliResult>('/b20/cli', {
    method: 'POST',
    body: JSON.stringify({ argv, network }),
  });
}

export type GuidedField = {
  name: string;
  label: string;
  placeholder?: string;
  required?: boolean;
  type?: 'text' | 'address' | 'amount' | 'yesno' | 'select';
  options?: { value: string; label: string }[];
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
  interactiveOnly?: boolean;
};

export type GuidedCategory = { id: string; label: string; phase: 'view' | 'write' };

export function fetchB20Guided() {
  return morvFetch<{
    phases: { id: string; label: string; desc: string }[];
    categories: GuidedCategory[];
    actions: GuidedAction[];
    flow: string[];
  }>('/b20/guided');
}

/** Map guided action + form values → /b20/cli commandId + args (mirrors backend b20-guided.ts) */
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
      args: { tokenAddress: token, spender: values.spender ?? '', amount: values.amount ?? '', deadlineUnix },
    };
  }
  if (action.id === 'metadata') {
    const field = values.field ?? 'name';
    const map: Record<string, string> = { name: 'update-name', symbol: 'update-symbol', contractURI: 'update-contract-uri' };
    const commandId = map[field] ?? 'update-name';
    const argName = field === 'contractURI' ? 'uri' : field;
    return { commandId, args: { tokenAddress: token, [argName]: values.value ?? '' } };
  }
  if (!action.commandId) return null;
  return { commandId: action.commandId, args: buildGuidedCliArgs(action.commandId, values, sessionToken) };
}

export function buildGuidedCliArgs(
  actionId: string,
  values: Record<string, string>,
  sessionToken?: string
): Record<string, string> {
  const token = sessionToken?.trim() ?? '';
  switch (actionId) {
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

/** @deprecated use execB20Cli */
export function execB20Command(command: string, args: string[] = [], network: 'mainnet' | 'sepolia' = 'mainnet') {
  return morvFetch<{ ok: boolean; lines: string[]; txHash?: string; network: string }>('/b20/exec', {
    method: 'POST',
    body: JSON.stringify({ command, args, network }),
  });
}

export function fetchReady() {
  return morvFetch<{ ready: boolean; missing?: string[] }>('/ready');
}

export type AdversarialResponse = {
  friendlyMessage?: string;
  verdict: {
    riskLevel: string;
    summary: string;
    challenges: string[];
    redFlags: string[];
    recommendation: string;
    acpEvaluatorAction: string;
    reasoning: string;
  };
  agentSteps?: AgentStep[];
  llmUsed: boolean;
  model: { provider: string; model: string } | null;
};

export function challengeAdversarial(apiKey: string, body: { claim: string; context?: string; sourceUrl?: string }) {
  return morvFetch<AdversarialResponse>('/morv-agents/adversarial/challenge', { method: 'POST', body: JSON.stringify(body) }, apiKey);
}

export function storeAgentMemory(
  apiKey: string,
  body: { subjectAgentId: string; key: string; content: string }
) {
  return morvFetch<{ id: number; friendlyMessage?: string; agentSteps?: AgentStep[] }>(
    '/morv-agents/memory/store',
    { method: 'POST', body: JSON.stringify(body) },
    apiKey
  );
}

export function queryAgentMemory(
  apiKey: string,
  body: { query: string; subjectAgentId?: string }
) {
  return morvFetch<{ answer: string; entries: { key: string; content: string }[]; agentSteps?: AgentStep[]; llmUsed: boolean; friendlyMessage?: string }>(
    '/morv-agents/memory/query',
    { method: 'POST', body: JSON.stringify(body) },
    apiKey
  );
}

export type AgentChatProposalKind = 'x402' | 'scrape' | 'mcp' | 'base_mcp' | 'setup_agent_wallet' | 'privy_wallet' | 'b20';

export type AgentChatProposal = {
  id: string;
  kind: AgentChatProposalKind;
  resource: string;
  priceUsd: string | null;
  label: string;
  reason: string;
  meta?: {
    question?: string;
    mcpToolName?: string;
    baseMcpTool?: string;
    baseMcpArgs?: Record<string, unknown>;
    baseMcpPluginFlow?: boolean;
    baseMcpMediaUrl?: string;
    pluginId?: string;
    dropSlug?: string;
    serviceType?: string;
    internalRoute?: 'integrity' | 'memory_query';
    privyAction?: 'deposit' | 'withdraw' | 'swap' | 'balance';
    acpOffering?: string;
    providerAddress?: string;
    b20CommandId?: string;
    b20Args?: Record<string, string>;
    b20Network?: 'mainnet' | 'sepolia';
    b20DeployName?: string;
    b20DeploySymbol?: string;
    b20DeployVariant?: 'asset' | 'stablecoin';
  };
};

export type AgentChatResponse = {
  reply: string;
  terminalSteps: AgentStep[];
  proposals?: AgentChatProposal[];
  costUsd: number;
  balanceUsd: number;
  needsClarify?: boolean;
  llmUsed?: boolean;
  warnings?: string[];
  outcome?: ActionOutcomeView;
  platform?: {
    database: boolean;
    llm: boolean;
    llmProviders: string[];
    x402: boolean;
    x402Provider: string;
    bankr: boolean;
    viemKey: boolean;
  };
  agentId?: string;
  poweredBy?: string;
};

export function fetchPlatformHealth() {
  return morvFetch<{
    ready: boolean;
    database: boolean;
    llm: { groq: boolean; xai: boolean; bai: boolean };
    x402Wallet: boolean;
    x402Provider: string;
    bankr: boolean;
    acp: boolean;
  }>('/ready');
}

export function agentChat(
  apiKey: string,
  body: {
    message: string;
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
    confirmProposal?: {
      kind: AgentChatProposalKind;
      resourceUrl?: string;
      url?: string;
      mcpEndpoint?: string;
      priceUsd?: string | null;
      taskPrompt?: string;
      question?: string;
      mcpToolName?: string;
      baseMcpTool?: string;
      baseMcpArgs?: Record<string, unknown>;
      baseMcpPluginFlow?: boolean;
      baseMcpMediaUrl?: string;
      baseMcpPluginId?: string;
      baseMcpDropSlug?: string;
      serviceType?: string;
      b20CommandId?: string;
      b20Args?: Record<string, string>;
      b20Network?: 'mainnet' | 'sepolia';
      b20DeployName?: string;
      b20DeploySymbol?: string;
      b20DeployVariant?: 'asset' | 'stablecoin';
    };
    agentId?: string;
  }
) {
  return morvFetch<AgentChatResponse>(
    '/agent/chat',
    { method: 'POST', body: JSON.stringify(body) },
    apiKey
  );
}

export type BaseMcpStatus = {
  configured: boolean;
  connected: boolean;
  reconnectRequired?: boolean;
  server: string;
  walletAddress: string | null;
  scopes: string | null;
  connectedAt: number | null;
};

export function fetchBaseMcpStatus(apiKey: string) {
  return morvFetch<BaseMcpStatus>('/base-mcp/status', {}, apiKey);
}

export function connectBaseMcp(apiKey: string) {
  return morvFetch<{ authUrl: string; message: string }>('/base-mcp/connect', { method: 'POST' }, apiKey);
}

export function disconnectBaseMcp(apiKey: string) {
  return morvFetch<{ ok: boolean }>('/base-mcp/disconnect', { method: 'POST' }, apiKey);
}
