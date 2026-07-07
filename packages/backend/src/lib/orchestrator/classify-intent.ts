/**
 * LLM intent classification for Morv Agent chat.
 */

import { chatCompletion } from '../llm-router';
import { baseMcpPluginRoutingHints } from '../base-mcp-plugin-router';
import {
  detectIntentFromRules,
  mergeClassifiedIntent,
  parseLlmRoutingJson,
} from '../agent-intent-router';
import { assertLlmConfigured } from '../platform-readiness';

const URL_RE = /https?:\/\/[^\s<>"']+/i;

export type ClassifiedIntent = ReturnType<typeof detectIntentFromRules> extends infer R
  ? R extends { intent: infer I }
    ? I
    : never
  : never;

export async function classifyAgentIntent(
  message: string,
  history: Array<{ role: 'user' | 'assistant'; content: string }>
): Promise<ClassifiedIntent | { kind: 'scrape'; url: string; question: string } | { kind: 'chat'; reply: string }> {
  const trimmed = message.trim();
  const urlMatch = trimmed.match(URL_RE);

  const ruleHit = detectIntentFromRules(trimmed, history);
  if (ruleHit && (ruleHit.confidence === 'high' || ruleHit.intent.kind === 'plugin_pick')) {
    return ruleHit.intent as ClassifiedIntent;
  }

  const pluginTable = baseMcpPluginRoutingHints();

  const llm = await chatCompletion({
    messages: [
      {
        role: 'system',
        content: `You are Morv Agent's routing brain. Understand natural language — never rely on specific keywords.
Return JSON only:
{
  "kind": "clarify|integrity|memory_query|memory_store|scrape|market|discovery|task|mcp|plugin_pick|onchain_read|onchain_write|privy_wallet|b20_deploy|b20_inspect|b20_command|chat",
  "question": "if clarify",
  "claim": "if integrity",
  "memoryQuery": "if memory_query",
  "subjectAgentId": "optional",
  "memoryKey": "if memory_store",
  "memoryContent": "if memory_store",
  "discoveryQuery": "if discovery/task",
  "taskPrompt": "user goal for task/mcp/onchain/plugin",
  "onchainAction": "transfer|swap|defi|mint|buy if onchain_write",
  "walletTarget": "agent|personal — agent=Morv Agent Wallet (Base MCP), personal=login/Privy wallet (reads only unless privy_wallet)",
  "pluginCategory": "defi|trade|nft|deploy|buy|ai|wallet if plugin_pick when user did not pick a specific plugin",
  "pluginId": "REQUIRED for plugin_pick — pick exactly one from the table below",
  "mediaUrl": "image URL if user wants NFT/mint from a picture",
  "b20Name": "if b20_deploy",
  "b20Symbol": "if b20_deploy",
  "b20Token": "0x address if b20_inspect",
  "b20Network": "mainnet|sepolia — REQUIRED for B20 writes; optional for reads (default sepolia)",
  "b20Variant": "asset|stablecoin if b20_deploy",
  "b20CommandId": "morv-b20 command id if b20_command — status|inspect|mint|transfer|burn|role-grant|policy-attach|…",
  "b20Args": "JSON object of CLI args if b20_command",
  "b20NeedsConfirm": "true for wallet writes",
  "mcpEndpoint": "optional MCP URL",
  "mcpToolName": "optional",
  "privyAction": "deposit|withdraw|swap|balance if privy_wallet",
  "chatReply": "if chat — short draft only"
}
Base MCP plugin routing (plugin_pick MUST set pluginId to one of these):
${pluginTable}

Routing rules:
- swap/trade on Agent Wallet → plugin_pick pluginId kyber (NOT opensea, NOT scrape)
- OpenSea NFT browse/floor/cheapest/mint/buy/create → plugin_pick pluginId opensea (NOT flaunch)
- Fair launch / memecoin / token deploy with image → plugin_pick pluginId flaunch (NOT opensea — Flaunch is tokens, not NFTs)
- Gift card / Bitrefill → plugin_pick pluginId bitrefill
- Venice AI / models → plugin_pick pluginId askvenice
- Yield / APY → plugin_pick pluginId yield
- NEVER use scrape/mcp/discovery for Base MCP plugin actions
- integrity, memory_query, memory_store (Morv native, free)
- scrape (URL in message), market (ETH price)
- onchain_read: agent wallet address or balance ONLY (explicit agent wallet or check token on base)
- If user says "wallet" / "balance" without agent/privy/b20 → kind clarify, ask agent vs privy vs b20
- privy_wallet: personal/login/Privy wallet — deposit, withdraw, swap, balance
- onchain_write: send USDC/ETH to 0x address only — NOT swap (use kyber) or NFT (use opensea)
- b20_deploy, b20_inspect, b20_command (B20/Beryl native tokens on Base mainnet or Sepolia)
- B20: if network unclear for writes, use clarify — ask mainnet vs sepolia
- B20 reads (status, inspect, balance, role-check): default sepolia when network omitted
- chat: general conversation only when no tool applies
NEVER route wallet balance/address to integrity, discovery, or task.`,
      },
      ...history.slice(-6).map((h) => ({ role: h.role as 'user' | 'assistant', content: h.content })),
      { role: 'user', content: trimmed },
    ],
    maxTokens: 400,
    temperature: 0.15,
    jsonMode: true,
    timeoutMs: 12_000,
  });

  if (llm?.content) {
    try {
      const j = JSON.parse(llm.content.match(/\{[\s\S]*\}/)?.[0] ?? llm.content) as Record<string, string>;
      const parsed = parseLlmRoutingJson(j, trimmed, urlMatch);
      if (parsed) return mergeClassifiedIntent(trimmed, parsed, history) as ClassifiedIntent;
    } catch {
      /* LLM parse failed */
    }
  }

  if (ruleHit) return ruleHit.intent as ClassifiedIntent;

  assertLlmConfigured('Morv Agent routing');
  if (urlMatch) {
    return { kind: 'scrape', url: urlMatch[0], question: trimmed };
  }
  return { kind: 'chat', reply: '' };
}
