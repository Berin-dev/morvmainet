/**
 * Rule-based intent detection — runs before / after LLM routing so Morv picks the right tool lane.
 */

import {
  detectPluginCategory,
  detectPluginId,
  getPluginById,
  type BaseMcpPluginCategory,
} from './base-mcp-plugins';
import { extractOpenSeaDropSlug } from './base-mcp-flow-utils';
import { resolveBaseMcpPlugin } from './base-mcp-plugin-router';
import { detectPluginInputGap } from './base-mcp-plugin-input';
import { detectB20IntentFromRules } from './b20-intent';
import { detectPluginMisroute } from './base-mcp-plugin-catalog';
import type { B20NetworkId } from './b20-network';
import {
  buildWalletLaneClarifyQuestion,
  isAmbiguousWalletIntent,
  isExplicitAgentWalletIntent,
  isPersonalWalletIntent,
  resolveWalletLaneFollowUp,
} from './wallet-lane';

export type AgentIntent =
  | { kind: 'clarify'; question: string }
  | { kind: 'integrity'; claim: string }
  | { kind: 'memory_query'; query: string; subjectAgentId?: string }
  | { kind: 'memory_store'; subjectAgentId: string; key: string; content: string }
  | { kind: 'scrape'; url: string; question?: string }
  | { kind: 'market' }
  | { kind: 'discovery'; query: string }
  | { kind: 'task'; prompt: string }
  | { kind: 'mcp'; endpoint?: string; prompt: string; toolName?: string }
  | { kind: 'onchain_read'; prompt: string; walletTarget?: 'agent' | 'personal' }
  | { kind: 'onchain_write'; prompt: string; action: string; pluginId?: string; walletTarget?: 'agent' | 'personal' }
  | { kind: 'privy_wallet'; action: 'deposit' | 'withdraw' | 'swap' | 'balance'; prompt: string }
  | { kind: 'plugin_pick'; category: BaseMcpPluginCategory; prompt: string; pluginId?: string; mediaUrl?: string }
  | { kind: 'b20_deploy'; name: string; symbol: string; network?: B20NetworkId; variant?: 'asset' | 'stablecoin' }
  | { kind: 'b20_inspect'; tokenAddress: string; network?: B20NetworkId }
  | {
      kind: 'b20_command';
      commandId: string;
      args: Record<string, string>;
      network?: B20NetworkId;
      needsConfirm: boolean;
      label: string;
    }
  | { kind: 'chat'; reply: string };

export type RuleIntentResult = {
  intent: AgentIntent;
  confidence: 'high' | 'medium';
  reason: string;
};

const URL_RE = /https?:\/\/[^\s<>"']+/i;
const IMAGE_URL_RE = /https?:\/\/[^\s"'<>]+\.(?:png|jpe?g|gif|webp|bmp)/i;

export function extractMediaUrl(message: string): string | undefined {
  const explicit = message.match(IMAGE_URL_RE)?.[0];
  if (explicit) return explicit;
  if (isNftMintIntent(message)) {
    return message.match(URL_RE)?.[0];
  }
  return undefined;
}

export function isNftMintIntent(message: string): boolean {
  const m = message.trim();
  const lower = m.toLowerCase();

  if (
    /\b(opensea|@opensea)\b/i.test(m) &&
    /\b(termurah|cheapest|murah|floor|stats|search|check|cek|lihat|browse|show)\b/i.test(lower) &&
    !/\b(mint|drop|buy|purchase)\b/i.test(lower)
  ) {
    return false;
  }

  if (/\b(opensea|@opensea)\b/i.test(m) && /\b(mint|drop)\b/i.test(lower)) {
    return true;
  }

  return (
    (/\b(nft|collectible|pfp|ntf)\b/i.test(m) &&
      /\b(mint|create|buat|launch|drop|buy|purchase|termurah|murah|cheapest|floor|cari|browse)\b/i.test(lower)) ||
    (/\bbuy\b/i.test(lower) && /\b(nft|ntf|this)\b/i.test(m) && !/\b(gift|card|bitrefill|top.?up)\b/i.test(lower)) ||
    /\bmint\s+this\b/i.test(m)
  );
}

export function isAgentWalletReadIntent(message: string): boolean {
  return isExplicitAgentWalletIntent(message);
}

export { isPersonalWalletIntent } from './wallet-lane';

export function isOnchainActionIntent(message: string): boolean {
  const m = message.toLowerCase();
  return (
    isNftMintIntent(message) ||
    /\b(swap|trade|send|transfer|deploy|launch|yield|apy|lend|borrow|buy|nft|mint|defi|plugin)\b/i.test(m)
  );
}

function intentFromWalletLaneFollowUp(
  followUp: NonNullable<ReturnType<typeof resolveWalletLaneFollowUp>>
): AgentIntent {
  switch (followUp.lane) {
    case 'agent':
      return {
        kind: 'onchain_read',
        prompt: followUp.prompt,
        walletTarget: 'agent',
      };
    case 'privy':
      return {
        kind: 'privy_wallet',
        action: followUp.privyAction ?? 'balance',
        prompt: followUp.prompt,
      };
    case 'b20': {
      const combined = `${followUp.prompt} b20`.trim();
      const b20Hit = detectB20IntentFromRules(combined);
      if (b20Hit && b20Hit.intent.kind !== 'clarify') {
        return b20Hit.intent as AgentIntent;
      }
      return {
        kind: 'clarify',
        question:
          'For **B20/Beryl**, what do you want to do?\n\n' +
          'Examples: **b20 status**, **inspect 0x…**, **mint**, **transfer** (add **mainnet** or **sepolia** for writes).',
      };
    }
  }
}

/** Deterministic routing — high confidence patterns skip LLM guessing. */
export function detectIntentFromRules(
  message: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }> = [],
  mediaUrlOverride?: string
): RuleIntentResult | null {
  const trimmed = message.trim();
  const lower = trimmed.toLowerCase();
  const mediaUrl = mediaUrlOverride ?? extractMediaUrl(trimmed);

  const walletFollowUp = resolveWalletLaneFollowUp(trimmed, history);
  if (walletFollowUp) {
    return {
      confidence: 'high',
      reason: `wallet_lane_${walletFollowUp.lane}`,
      intent: intentFromWalletLaneFollowUp(walletFollowUp),
    };
  }

  if (isExplicitAgentWalletIntent(trimmed) && !isPersonalWalletIntent(trimmed)) {
    return {
      confidence: 'high',
      reason: 'agent_wallet_read',
      intent: {
        kind: 'onchain_read',
        prompt: trimmed,
        walletTarget: 'agent',
      },
    };
  }

  if (isPersonalWalletIntent(trimmed)) {
    let action: 'deposit' | 'withdraw' | 'swap' | 'balance' = 'balance';
    if (/\bdeposit|fund|top.?up|qr\b/i.test(lower)) action = 'deposit';
    else if (/\bwithdraw|send\s+out\b/i.test(lower)) action = 'withdraw';
    else if (/\bswap\b/i.test(lower)) action = 'swap';
    return {
      confidence: 'high',
      reason: 'personal_wallet',
      intent: { kind: 'privy_wallet', action, prompt: trimmed },
    };
  }

  const b20Hit = detectB20IntentFromRules(trimmed);
  if (b20Hit) {
    return { confidence: b20Hit.confidence, reason: b20Hit.reason, intent: b20Hit.intent as AgentIntent };
  }

  const pluginRoute = resolveBaseMcpPlugin(trimmed, mediaUrl);
  if (pluginRoute) {
    const misroute = detectPluginMisroute(trimmed, pluginRoute.pluginId);
    if (misroute) {
      return {
        confidence: 'high',
        reason: 'plugin_misroute',
        intent: { kind: 'clarify', question: misroute },
      };
    }
    const gapQuestion = detectPluginInputGap(
      trimmed,
      pluginRoute.pluginId,
      pluginRoute.mediaUrl ?? mediaUrl
    );
    if (gapQuestion) {
      return {
        confidence: 'high',
        reason: 'plugin_input_gap',
        intent: { kind: 'clarify', question: gapQuestion },
      };
    }
    return {
      confidence: pluginRoute.confidence,
      reason: pluginRoute.reason,
      intent: {
        kind: 'plugin_pick',
        category: pluginRoute.category,
        prompt: trimmed,
        pluginId: pluginRoute.pluginId,
        mediaUrl: pluginRoute.mediaUrl ?? mediaUrl,
      },
    };
  }

  if (/\b(send|transfer)\b/i.test(trimmed) && /\b(usdc|eth|to\s+0x|wallet)\b/i.test(lower)) {
    return {
      confidence: 'high',
      reason: 'send_transfer',
      intent: {
        kind: 'onchain_write',
        prompt: trimmed,
        action: 'transfer',
        walletTarget: 'agent',
      },
    };
  }

  if (isAmbiguousWalletIntent(trimmed)) {
    return {
      confidence: 'high',
      reason: 'wallet_lane_ambiguous',
      intent: { kind: 'clarify', question: buildWalletLaneClarifyQuestion() },
    };
  }

  if (/\b(eth|ethereum)\s+price\b/i.test(trimmed) || /\bprice\s+of\s+eth\b/i.test(trimmed)) {
    return { confidence: 'high', reason: 'eth_price', intent: { kind: 'market' } };
  }

  const urlOnly = trimmed.match(URL_RE);
  if (urlOnly && !isOnchainActionIntent(trimmed) && !isNftMintIntent(trimmed)) {
    return {
      confidence: 'medium',
      reason: 'url_scrape',
      intent: { kind: 'scrape', url: urlOnly[0], question: trimmed },
    };
  }

  return null;
}

function defaultPluginForCategory(category: BaseMcpPluginCategory): string | undefined {
  switch (category) {
    case 'nft':
      return 'opensea';
    case 'trade':
      return 'kyber';
    case 'deploy':
      return 'flaunch';
    case 'defi':
      return 'yield';
    case 'buy':
      return 'bitrefill';
    case 'ai':
      return 'askvenice';
    default:
      return undefined;
  }
}

/** Correct common LLM misroutes using rules. */
export function mergeClassifiedIntent(
  message: string,
  llmIntent: AgentIntent,
  history: Array<{ role: 'user' | 'assistant'; content: string }> = []
): AgentIntent {
  const rules = detectIntentFromRules(message, history);
  if (!rules) return llmIntent;

  const llmWrongForPlugin =
    rules.intent.kind === 'plugin_pick' &&
    (llmIntent.kind === 'scrape' ||
      llmIntent.kind === 'mcp' ||
      llmIntent.kind === 'discovery' ||
      llmIntent.kind === 'task' ||
      llmIntent.kind === 'onchain_write' ||
      llmIntent.kind === 'onchain_read' ||
      llmIntent.kind === 'chat');

  if (rules.confidence === 'high' && llmWrongForPlugin) {
    return rules.intent;
  }

  if (
    rules.confidence === 'high' &&
    rules.intent.kind === 'plugin_pick' &&
    (llmIntent.kind === 'scrape' || llmIntent.kind === 'mcp' || llmIntent.kind === 'discovery' || llmIntent.kind === 'task' || llmIntent.kind === 'chat')
  ) {
    return rules.intent;
  }

  if (rules.confidence === 'high') {
    if (rules.reason === 'wallet_lane_ambiguous' || rules.reason.startsWith('wallet_lane_')) {
      return rules.intent;
    }
    if (rules.reason.startsWith('b20_')) {
      return rules.intent;
    }
    if (rules.reason === 'agent_wallet_read' && llmIntent.kind !== 'onchain_read' && llmIntent.kind !== 'privy_wallet') {
      return rules.intent;
    }
    if (rules.reason === 'personal_wallet' && llmIntent.kind !== 'privy_wallet') {
      return rules.intent;
    }
    if (rules.reason === 'send_transfer' && llmIntent.kind !== 'onchain_write') {
      return rules.intent;
    }
    if (
      rules.intent.kind === 'plugin_pick' &&
      llmIntent.kind === 'plugin_pick' &&
      rules.intent.pluginId &&
      llmIntent.pluginId !== rules.intent.pluginId
    ) {
      return rules.intent;
    }
    if (rules.intent.kind === 'plugin_pick' && llmIntent.kind !== 'plugin_pick' && llmWrongForPlugin) {
      return rules.intent;
    }
  }

  if (rules.confidence === 'medium') {
    if (llmIntent.kind === 'discovery' || llmIntent.kind === 'task' || llmIntent.kind === 'mcp' || llmIntent.kind === 'chat') {
      return rules.intent;
    }
    if (
      rules.intent.kind === 'plugin_pick' &&
      llmIntent.kind === 'plugin_pick' &&
      rules.intent.pluginId &&
      !llmIntent.pluginId
    ) {
      return rules.intent;
    }
  }

  return llmIntent;
}

export function parseLlmRoutingJson(
  j: Record<string, string>,
  trimmed: string,
  urlMatch: RegExpMatchArray | null
): AgentIntent | null {
  switch (j.kind) {
    case 'clarify':
      return { kind: 'clarify', question: j.question || 'Could you tell me more about what you need?' };
    case 'integrity':
      return { kind: 'integrity', claim: j.claim || trimmed };
    case 'memory_query':
      return {
        kind: 'memory_query',
        query: j.memoryQuery || trimmed,
        subjectAgentId: j.subjectAgentId,
      };
    case 'memory_store':
      if (j.memoryContent && j.subjectAgentId && j.memoryKey) {
        return {
          kind: 'memory_store',
          subjectAgentId: j.subjectAgentId,
          key: j.memoryKey,
          content: j.memoryContent,
        };
      }
      return null;
    case 'scrape':
      return {
        kind: 'scrape',
        url: urlMatch?.[0] ?? j.discoveryQuery ?? '',
        question: trimmed,
      };
    case 'market':
      return { kind: 'market' };
    case 'discovery':
      return { kind: 'discovery', query: j.discoveryQuery || trimmed };
    case 'task':
      return { kind: 'task', prompt: j.taskPrompt || trimmed };
    case 'mcp':
      return {
        kind: 'mcp',
        endpoint: j.mcpEndpoint || urlMatch?.[0],
        prompt: j.taskPrompt || trimmed,
        toolName: j.mcpToolName,
      };
    case 'onchain_read':
      return {
        kind: 'onchain_read',
        prompt: j.taskPrompt || trimmed,
        walletTarget: j.walletTarget === 'personal' ? 'personal' : 'agent',
      };
    case 'onchain_write':
      if (j.walletTarget === 'personal') {
        const act =
          j.onchainAction === 'swap' ? 'swap' : j.onchainAction === 'transfer' ? 'withdraw' : 'withdraw';
        return { kind: 'privy_wallet', action: act, prompt: j.taskPrompt || trimmed };
      }
      if (j.onchainAction === 'mint' || isNftMintIntent(trimmed)) {
        return {
          kind: 'plugin_pick',
          category: 'nft',
          prompt: j.taskPrompt || trimmed,
          pluginId: j.pluginId || 'opensea',
          mediaUrl: extractMediaUrl(trimmed),
        };
      }
      if (j.onchainAction === 'swap' || /\b(swap|trade)\b/i.test(trimmed)) {
        return {
          kind: 'plugin_pick',
          category: 'trade',
          prompt: j.taskPrompt || trimmed,
          pluginId: j.pluginId || 'kyber',
        };
      }
      return {
        kind: 'onchain_write',
        prompt: j.taskPrompt || trimmed,
        action: j.onchainAction || 'transfer',
        pluginId: j.pluginId,
        walletTarget: 'agent',
      };
    case 'privy_wallet': {
      const act = j.privyAction as 'deposit' | 'withdraw' | 'swap' | 'balance';
      const action =
        act === 'deposit' || act === 'withdraw' || act === 'swap' || act === 'balance' ? act : 'balance';
      return { kind: 'privy_wallet', action, prompt: j.taskPrompt || trimmed };
    }
    case 'plugin_pick': {
      const cat = (j.pluginCategory || 'defi') as BaseMcpPluginCategory;
      const media = j.mediaUrl || extractMediaUrl(trimmed);
      const nftish = /\b(nft|mint|pfp|opensea|ntf)\b/i.test(trimmed);
      const tokenLaunch =
        /\b(flaunch|fair\s*launch|memecoin|token\s+biral)\b/i.test(trimmed) &&
        !/\b(nft|collectible|pfp)\b/i.test(trimmed);
      return {
        kind: 'plugin_pick',
        category: nftish ? 'nft' : tokenLaunch ? 'deploy' : cat,
        prompt: j.taskPrompt || trimmed,
        pluginId:
          j.pluginId ||
          (nftish ? 'opensea' : tokenLaunch ? 'flaunch' : defaultPluginForCategory(cat)),
        mediaUrl: media,
      };
    }
    case 'b20_deploy':
      return {
        kind: 'b20_deploy',
        name: j.b20Name || 'My B20 Token',
        symbol: j.b20Symbol || 'MB20',
        network: j.b20Network === 'mainnet' ? 'mainnet' : j.b20Network === 'sepolia' ? 'sepolia' : undefined,
        variant: j.b20Variant === 'stablecoin' ? 'stablecoin' : 'asset',
      };
    case 'b20_inspect':
      return {
        kind: 'b20_inspect',
        tokenAddress: j.b20Token || urlMatch?.[0] || '',
        network: j.b20Network === 'mainnet' ? 'mainnet' : j.b20Network === 'sepolia' ? 'sepolia' : undefined,
      };
    case 'b20_command':
      if (!j.b20CommandId?.trim()) return null;
      try {
        const args = j.b20Args ? (JSON.parse(j.b20Args) as Record<string, string>) : {};
        return {
          kind: 'b20_command',
          commandId: j.b20CommandId.trim(),
          args,
          network: j.b20Network === 'mainnet' ? 'mainnet' : j.b20Network === 'sepolia' ? 'sepolia' : undefined,
          needsConfirm: j.b20NeedsConfirm !== 'false',
          label: j.b20CommandId.trim(),
        };
      } catch {
        return null;
      }
    case 'chat':
      return { kind: 'chat', reply: j.chatReply || '' };
    default:
      return null;
  }
}
