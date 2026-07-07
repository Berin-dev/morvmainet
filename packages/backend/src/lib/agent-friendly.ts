import type { AdversarialVerdict } from './adversarial-agent';

export function formatIntegrityFriendly(verdict: AdversarialVerdict): string {
  const riskLabel =
    verdict.riskLevel === 'low'
      ? 'looks okay'
      : verdict.riskLevel === 'medium'
        ? 'needs more proof'
        : verdict.riskLevel === 'high'
          ? 'pretty risky'
          : 'critical — do not trust';

  const acpLine =
    verdict.acpEvaluatorAction === 'complete'
      ? '**Recommendation:** looks reasonable — I would not block this claim without more context.'
      : '**Recommendation:** do not act on this claim until there is real evidence.';

  const lines = [
    `I read the claim. Risk level: **${riskLabel}**.`,
    '',
    verdict.summary,
    '',
    acpLine,
  ];

  if (verdict.challenges.length) {
    lines.push('', 'Questions I would ask:', ...verdict.challenges.map((c) => `• ${c}`));
  }
  if (verdict.redFlags.length) {
    lines.push('', 'Red flags:', ...verdict.redFlags.map((f) => `• ${f}`));
  }

  return lines.join('\n');
}

export function integrityAgentSteps(verdict: AdversarialVerdict) {
  const approve = verdict.acpEvaluatorAction === 'complete';
  return [
    { id: 'read', label: 'Integrity Guard — reading claim', status: 'done' as const },
    { id: 'scan', label: 'Integrity Guard — scanning risk signals', status: 'done' as const },
    {
      id: 'verdict',
      label: approve ? 'Integrity Guard — looks reasonable' : 'Integrity Guard — flagged as risky',
      status: 'done' as const,
    },
  ];
}

export function formatMemoryFriendly(answer: string, entryCount: number): string {
  if (entryCount === 0) {
    return "I don't have any stored context yet. Use **Store** first, then ask me again.";
  }
  return `Here's what I found in memory (${entryCount} snippet${entryCount === 1 ? '' : 's'}):\n\n${answer}`;
}

export function memoryAgentSteps(phase: 'store' | 'query', entryCount?: number) {
  if (phase === 'store') {
    return [
      { id: 'write', label: 'Collective Memory — writing index', status: 'done' as const },
      { id: 'ok', label: 'Collective Memory — saved for other agents', status: 'done' as const },
    ];
  }
  return [
    { id: 'fetch', label: 'Collective Memory — fetching snippets', status: 'done' as const },
    {
      id: 'summarize',
      label: `Collective Memory — summarizing ${entryCount ?? 0} snippet${entryCount === 1 ? '' : 's'}`,
      status: 'done' as const,
    },
  ];
}

/** Strip infra/env/provider names from errors shown in chat. */
export function looksLikeInfraToolError(text: string): boolean {
  if (!text.trim()) return false;
  const lower = text.toLowerCase();
  return (
    /method ["']post["'] is not allowed/i.test(text) ||
    /allowed methods:\s*eth_/i.test(text) ||
    (lower.includes('eth_blocknumber') && lower.includes('allowed methods')) ||
    (lower.includes('jsonrpc') && lower.includes('error')) ||
    lower.includes('method must be get or post')
  );
}

export function sanitizePublicAgentReply(text: string): string {
  if (looksLikeInfraToolError(text)) {
    return "I couldn't complete that onchain action. Reconnect Agent Wallet at morv.run/profile, then try @morvlabs create nft with the image on your tweet.";
  }
  return decodeHtmlEntities(sanitizeUserFacingError(text));
}

export function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export function sanitizeUserFacingError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const lower = raw.toLowerCase();

  if (lower.includes('insufficient credits') || lower.includes('need $')) {
    return 'Your credit balance is too low for this action. Try a free agent first, or come back when you have more balance.';
  }

  if (
    lower.includes('chain') &&
    lower.includes('not supported') &&
    lower.includes('supported chains')
  ) {
    return "I couldn't read that wallet on the chain you asked for. Morv Agent Wallet runs on **Base** — ask for your agent wallet address or balance and I'll show it.";
  }

  if (raw === 'OPENSEA_API_KEY_FAILED' || raw.startsWith('OPENSEA_AUTH_KEYS_HTTP_')) {
    return "OpenSea lookup failed temporarily — try again in a minute. Your Agent Wallet can stay connected; this is an OpenSea API issue, not a disconnect.";
  }

  if (raw === 'OPENSEA_BROWSE_EMPTY') {
    return 'No OpenSea collections found on Base right now. Try again in a minute or name a collection: **floor price for <slug>**.';
  }

  if (raw === 'AGENT_WALLET_RECONNECT_REQUIRED') {
    return 'Your Agent Wallet session expired. Reconnect once at morv.run/profile → **Allow — Connect Base Account**. Your ETH/USDC on Base stay in the wallet.';
  }

  if (raw === 'KYBER_SWAP_PARSE_FAILED') {
    return 'I need an amount for the swap — e.g. **swap 0.01 ETH to USDC** or **swap 10 USDC to ETH** on my Agent Wallet.';
  }

  if (raw === 'KYBER_INSUFFICIENT_BALANCE') {
    return 'Your Agent Wallet does not have enough balance for that swap on Base. Send more ETH or USDC to your agent wallet, then try again.';
  }

  if (raw === 'KYBER_GAS_RESERVE') {
    return 'That swap needs a bit more ETH left for gas on Base. Try a smaller amount or add ~0.0001 ETH to your Agent Wallet.';
  }

  if (raw === 'KYBER_ROUTES_FAILED' || raw === 'KYBER_BUILD_FAILED') {
    return "Kyber couldn't find a route for that swap — check your Agent Wallet has enough balance on Base, then try a clear amount like swap 0.01 ETH to USDC.";
  }

  if (raw.startsWith('KYBER_') || raw.startsWith('HYDREX_SWAP')) {
    return "Swap failed on Base — try a specific amount (e.g. swap 0.01 ETH to USDC on my Agent Wallet). If it keeps failing, Revoke → reconnect on Profile.";
  }

  if (raw === 'BASE_MCP_WEB_REQUEST_FAILED' || raw.startsWith('WEB_REQUEST_HTTP_')) {
    return "Couldn't reach the swap API — your Agent Wallet may still be connected. Try again in a minute, or Revoke → reconnect on Profile.";
  }

  if (
    lower.includes('validating "arguments"') ||
    lower.includes('unexpected additional properties') ||
    lower.includes('validation failed')
  ) {
    return "That tool call didn't match the expected format. Try a simpler prompt in Agent chat, or pick the tool again from MCP Hub.";
  }

  if (raw === 'BASE_MCP_USE_PLUGIN_FLOW') {
    return 'I can read your Agent Wallet balance and address directly — try **check my agent wallet balance** or **what is my wallet address on Base?** For swaps/NFTs, say e.g. **swap 0.01 ETH to USDC** or name the collection.';
  }

  if (
    raw === 'BASE_MCP_LEGACY_TOOL_REMOVED' ||
    raw.startsWith('BASE_MCP_UNKNOWN_TOOL:') ||
    raw.startsWith('FLAUNCH_') ||
    raw === 'IMAGE_FETCH_FAILED'
  ) {
    return 'That action needs a Base MCP plugin flow. **NFT** (browse/buy/mint drop) → OpenSea. **Token fair launch** → Flaunch + image. **Swap** → Kyber with amount.';
  }

  if (
    raw === 'BASE_MCP_TOOL_ARGS_INVALID' ||
    raw === 'BASE_MCP_TOOL_BLOCKED' ||
    lower.includes('method must be get or post')
  ) {
    return "I couldn't run that onchain action with those parameters. For NFT mints, reconnect Agent Wallet at morv.run/profile if needed, then try: @morvlabs create nft (with image on the tweet).";
  }

  if (
    raw === 'AGENT_WALLET_RECONNECT_REQUIRED' ||
    lower.includes('invalid_grant') ||
    lower.includes('refresh_token invalid') ||
    lower.includes('token refresh failed') ||
    lower.includes('base mcp token')
  ) {
    return 'Your Agent Wallet session expired — not a balance issue. Reconnect once at morv.run/profile → **Allow Base Account**. Your ETH/USDC on Base stays in the wallet.';
  }

  if (lower.includes('base account not connected') || lower.includes('connect your wallet')) {
    return 'Connect your Agent Wallet first at morv.run/profile → **Allow — Connect Base Account**.';
  }

  if (
    lower.includes('bankr') ||
    lower.includes('virtual') ||
    lower.includes('virtuals') ||
    lower.includes(' acp') ||
    lower.includes('acp ') ||
    lower.includes('x402') ||
    lower.includes('morv_') ||
    lower.includes('database_url') ||
    lower.includes('groq') ||
    lower.includes('xai_api') ||
    lower.includes('bai_api') ||
    lower.includes('llm_missing') ||
    lower.includes('not configured') ||
    lower.includes('bazaar')
  ) {
    return "I couldn't complete that request right now. Try again in a moment, or tell me another way I can help.";
  }

  if (raw.length > 320) return `${raw.slice(0, 320)}…`;
  if (looksLikeInfraToolError(raw)) {
    return "I couldn't complete that onchain action. Reconnect Agent Wallet at morv.run/profile if needed, then try again.";
  }
  return raw;
}

const CHAT_URL_RE = /https?:\/\/[^\s<>"')\]]+/gi;

/** Remove raw URLs from chat when the UI shows an Approve button instead. */
export function stripUrlsFromChatReply(text: string): string {
  return text
    .replace(CHAT_URL_RE, '')
    .replace(/\bApprove:\s*/gi, '')
    .replace(/tap the (approval )?link[^\n.]*/gi, '')
    .replace(/please tap the approval link[^\n.]*/gi, '')
    .replace(/open (your )?agent wallet[^\n.]*/gi, '')
    .replace(/include the link once at the end[^\n.]*/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Chat copy when OutcomeCard shows the Approve CTA — no URLs in prose. */
export function finalizeOnchainChatReply(
  reply: string,
  outcome?: { approvalUrl?: string | null }
): string {
  if (!outcome?.approvalUrl) return reply;

  let text = stripUrlsFromChatReply(reply);
  if (!text || text.length < 12) {
    text = 'I prepared your onchain action.';
  }
  if (!/approve|button below|tombol/i.test(text)) {
    text = `${text}\n\nTap **Approve · Agent Wallet** below to sign in Base Account.`;
  }
  return text;
}
