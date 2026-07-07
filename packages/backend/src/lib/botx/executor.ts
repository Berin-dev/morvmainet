import { handleAgentChat, type ChatProposal, type ConfirmProposal } from '../agent-orchestrator';
import { runBaseMcpPluginFlow } from '../base-mcp-plugin-flows';
import { extractOpenSeaDropSlug } from '../base-mcp-flow-utils';
import { resolveBaseMcpPlugin } from '../base-mcp-plugin-router';
import { detectPluginInputGap } from '../base-mcp-plugin-input';
import { detectIntentFromRules, extractMediaUrl } from '../agent-intent-router';
import { synthesizeToolOutputForUser } from '../web-llm';
import { parseActionOutcome } from '../action-outcome';
import type { ActionOutcome } from '../action-outcome';
import { sanitizePublicAgentReply } from '../agent-friendly';
import { isNftMintIntent as isNftFromMedia } from './mention-media';

function proposalToConfirm(p: ChatProposal, taskPrompt: string): ConfirmProposal {
  const base: ConfirmProposal = {
    kind: p.kind,
    resourceUrl: p.resource,
    priceUsd: p.priceUsd,
    taskPrompt,
  };
  if (p.kind === 'scrape') {
    return { ...base, url: p.resource, question: p.meta?.question };
  }
  if (p.kind === 'mcp') {
    return {
      ...base,
      mcpEndpoint: p.resource,
      mcpToolName: p.meta?.mcpToolName,
      serviceType: p.meta?.serviceType,
    };
  }
  if (p.kind === 'base_mcp') {
    return {
      ...base,
      baseMcpTool: p.meta?.baseMcpTool,
      baseMcpArgs: p.meta?.baseMcpArgs,
      baseMcpPluginFlow: p.meta?.baseMcpPluginFlow,
      baseMcpMediaUrl: typeof p.meta?.baseMcpMediaUrl === 'string' ? p.meta.baseMcpMediaUrl : undefined,
      baseMcpPluginId: typeof p.meta?.pluginId === 'string' ? p.meta.pluginId : undefined,
      baseMcpDropSlug: typeof p.meta?.dropSlug === 'string' ? p.meta.dropSlug : undefined,
    };
  }
  if (p.kind === 'b20') {
    return {
      kind: 'b20',
      taskPrompt,
      b20CommandId: p.meta?.b20CommandId,
      b20Args: p.meta?.b20Args,
      b20Network: p.meta?.b20Network,
      b20DeployName: p.meta?.b20DeployName,
      b20DeploySymbol: p.meta?.b20DeploySymbol,
      b20DeployVariant: p.meta?.b20DeployVariant,
    };
  }
  return base;
}

function pickRunnableProposal(proposals: ChatProposal[] | undefined, mediaUrl?: string, text?: string): ChatProposal | undefined {
  if (!proposals?.length) return undefined;
  const lower = (text ?? '').toLowerCase();
  if (/\b(b20|beryl)\b/i.test(lower) && /\b(status|inspect)\b/i.test(lower)) {
    const b20 = proposals.find((p) => p.kind === 'b20');
    if (b20) return b20;
  }
  if (text && isNftFromMedia(text)) {
    const flow = proposals.find((p) => p.kind === 'base_mcp' && p.meta?.baseMcpPluginFlow);
    if (flow) return flow;
  }
  const plugin = proposals.find((p) => p.kind === 'base_mcp' && p.meta?.baseMcpPluginFlow);
  if (plugin) return plugin;
  return proposals.find((p) => p.kind === 'base_mcp' || p.kind === 'scrape' || p.kind === 'mcp');
}

function buildBotMessage(text: string, mediaUrl?: string): string {
  if (!mediaUrl) return text;
  return `${text}\nImage URL: ${mediaUrl}`;
}

export async function executeMentionForAccount(params: {
  accountId: string;
  text: string;
  mediaUrl?: string;
}): Promise<{ reply: string; outcome?: ActionOutcome; pluginId?: string }> {
  const imageUrl = params.mediaUrl ?? extractMediaUrl(params.text);
  const message = buildBotMessage(params.text, params.mediaUrl);

  const rule = detectIntentFromRules(params.text, [], imageUrl);
  if (rule?.intent.kind === 'clarify') {
    return { reply: sanitizePublicAgentReply(rule.intent.question) };
  }

  const route =
    rule?.intent.kind === 'plugin_pick'
      ? {
          pluginId: rule.intent.pluginId!,
          mediaUrl: rule.intent.mediaUrl ?? imageUrl,
        }
      : resolveBaseMcpPlugin(message, imageUrl);

  if (route) {
    const gap = detectPluginInputGap(params.text, route.pluginId, route.mediaUrl ?? imageUrl);
    if (gap) {
      return { reply: sanitizePublicAgentReply(gap), pluginId: route.pluginId };
    }
    try {
      const flow = await runBaseMcpPluginFlow({
        accountId: params.accountId,
        pluginId: route.pluginId,
        message,
        mediaUrl: route.mediaUrl,
        dropSlug: extractOpenSeaDropSlug(message) ?? undefined,
      });
      const syn = await synthesizeToolOutputForUser({
        userMessage: message,
        scenario: 'onchain_write',
        toolOutput: flow.output ?? flow.rawText,
        approvalUrl: flow.approvalUrl,
      });
      const outcome = parseActionOutcome({
        toolOutput: flow.output ?? flow.rawText,
        approvalUrl: flow.approvalUrl,
        pluginId: route.pluginId,
      });
      return { reply: sanitizePublicAgentReply(syn.answer), outcome, pluginId: route.pluginId };
    } catch (err) {
      return { reply: sanitizePublicAgentReply(err instanceof Error ? err.message : String(err)) };
    }
  }

  let result = await handleAgentChat({
    accountId: params.accountId,
    agentId: 'morv-x-bot',
    message,
    history: [],
  });

  const runnable = pickRunnableProposal(result.proposals, params.mediaUrl, params.text);
  if (runnable) {
    result = await handleAgentChat({
      accountId: params.accountId,
      agentId: 'morv-x-bot',
      message,
      history: [],
      confirmProposal: proposalToConfirm(runnable, message),
    });
  }

  return { reply: sanitizePublicAgentReply(result.reply), outcome: result.outcome };
}
