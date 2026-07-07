import { baseMcpLog, logPluginFlowEnd, logPluginFlowError, logPluginFlowStart } from './base-mcp-debug';
import {
  extractOpenSeaDropSlug,
  resolvePluginFlowKind,
  type PluginFlowResult,
} from './base-mcp-flow-utils';
import { runFlaunchImageLaunchFlow } from './base-mcp-flaunch-flow';
import { runBaseMcpSwapFlow } from './base-mcp-swap-flow';
import { runBaseMcpSendFlow } from './base-mcp-send-flow';
import { runOpenSeaPluginFlow } from './base-mcp-opensea-flow';
import {
  runKyberSwapFlow,
  runHydrexSwapFlow,
  runO1SwapFlow,
  runGmgnSwapFlow,
} from './base-mcp-trade-flows';
import {
  runPrintrLaunchFlow,
  runPrintrQuoteFlow,
  runClawnchListFlow,
  runClawnchDeployFlow,
  runClawnchBuyFlow,
} from './base-mcp-deploy-flows';
import {
  runHydrexPortfolioFlow,
  runHydrexPositionsFlow,
  runHydrexAddLiquidityFlow,
  runBalancerQuoteFlow,
  runYieldInfoFlow,
  runYieldDepositFlow,
} from './base-mcp-defi-flows';
import {
  runVeniceChatFlow,
  runVeniceBalanceFlow,
  runBitrefillSearchFlow,
  runBitrefillConnectFlow,
  runBrickkenPrepareFlow,
  runGmgnTrendingFlow,
} from './base-mcp-aux-flows';

export type { PluginFlowResult } from './base-mcp-flow-utils';
export { extractOpenSeaDropSlug, resolvePluginFlowKind } from './base-mcp-flow-utils';

type PluginFlowParams = {
  accountId: string;
  pluginId: string;
  message: string;
  mediaUrl?: string;
  dropSlug?: string;
  quantity?: number;
};

async function routeByPluginId(params: PluginFlowParams): Promise<PluginFlowResult | null> {
  const { pluginId, message, mediaUrl } = params;
  const lower = message.toLowerCase();

  switch (pluginId) {
    case 'flaunch': {
      const imageUrl = mediaUrl ?? message.match(/https?:\/\/\S+/i)?.[0];
      if (imageUrl) {
        return runFlaunchImageLaunchFlow({ accountId: params.accountId, message, imageUrl });
      }
      return {
        toolName: 'guide',
        output: { needsImage: true },
        rawText:
          '**Fair launch** on Flaunch needs an **image**. Attach a photo + "fair launch my token on flaunch", or paste an image URL in chat.',
        flow: 'flaunch_needs_image',
        steps: [],
      };
    }
    case 'opensea':
      return runOpenSeaPluginFlow({
        accountId: params.accountId,
        message,
        dropSlug: params.dropSlug,
        quantity: params.quantity,
      });
    case 'kyber':
      if (/\b(swap|trade)\b/i.test(lower)) {
        return runKyberSwapFlow({ accountId: params.accountId, message });
      }
      return null;
    case 'o1':
      if (/\b(swap|trade|buy|sell)\b/i.test(lower)) return runO1SwapFlow({ accountId: params.accountId, message });
      return runO1SwapFlow({ accountId: params.accountId, message: `buy ${message}` });
    case 'hydrex':
      if (/\b(swap|trade)\b/i.test(lower)) return runHydrexSwapFlow({ accountId: params.accountId, message });
      if (/\b(add|liquidity|lp)\b/i.test(lower)) return runHydrexAddLiquidityFlow({ accountId: params.accountId, message });
      if (/\bposition/i.test(lower)) return runHydrexPositionsFlow({ accountId: params.accountId, message });
      return runHydrexPortfolioFlow({ accountId: params.accountId, message });
    case 'balancer':
      return runBalancerQuoteFlow({ accountId: params.accountId, message });
    case 'yield':
      if (/\b(deposit|earn|supply)\b/i.test(lower)) return runYieldDepositFlow({ accountId: params.accountId, message });
      return runYieldInfoFlow({ accountId: params.accountId, message });
    case 'printr':
      if (/\b(quote|cost)\b/i.test(lower)) return runPrintrQuoteFlow({ accountId: params.accountId, message });
      if (mediaUrl || message.match(/https?:\/\/\S+/i)) {
        return runPrintrLaunchFlow({ accountId: params.accountId, message, mediaUrl });
      }
      return runPrintrQuoteFlow({ accountId: params.accountId, message });
    case 'clawnch':
      if (/\b(deploy|launch)\b/i.test(lower)) return runClawnchDeployFlow({ accountId: params.accountId, message });
      if (/\b(buy|swap)\b/i.test(lower)) return runClawnchBuyFlow({ accountId: params.accountId, message });
      return runClawnchListFlow({ accountId: params.accountId, message });
    case 'gmgn':
      if (/\b(swap|buy|snipe|trade)\b/i.test(lower)) return runGmgnSwapFlow({ accountId: params.accountId, message });
      return runGmgnTrendingFlow({ accountId: params.accountId, message });
    case 'askvenice':
      if (/\b(balance|x402|top.?up)\b/i.test(lower)) return runVeniceBalanceFlow({ accountId: params.accountId, message });
      return runVeniceChatFlow({ accountId: params.accountId, message });
    case 'bitrefill':
      if (/\b(connect|login)\b/i.test(lower)) return runBitrefillConnectFlow({ accountId: params.accountId, message });
      return runBitrefillSearchFlow({ accountId: params.accountId, message });
    case 'brickken':
      return runBrickkenPrepareFlow({ accountId: params.accountId, message });
    default:
      return null;
  }
}

export async function runBaseMcpPluginFlow(params: PluginFlowParams): Promise<PluginFlowResult> {
  const started = Date.now();
  logPluginFlowStart({
    accountId: params.accountId,
    pluginId: params.pluginId,
    messagePreview: params.message,
  });

  try {
    const imageUrl = params.mediaUrl ?? params.message.match(/https?:\/\/\S+/i)?.[0];

    if (/\b(send|transfer)\b/i.test(params.message) && /\b(to\s+0x|0x[a-fA-F0-9]{40})\b/i.test(params.message)) {
      const result = await runBaseMcpSendFlow({ accountId: params.accountId, message: params.message });
      logPluginFlowEnd({
        accountId: params.accountId,
        pluginId: params.pluginId,
        flow: result.flow,
        ok: true,
        approvalUrl: Boolean(result.approvalUrl),
        ms: Date.now() - started,
      });
      return result;
    }

    const byPlugin = await routeByPluginId(params);
    if (byPlugin) {
      logPluginFlowEnd({
        accountId: params.accountId,
        pluginId: params.pluginId,
        flow: byPlugin.flow,
        ok: true,
        approvalUrl: Boolean(byPlugin.approvalUrl),
        ms: Date.now() - started,
      });
      return byPlugin;
    }

    const kind = resolvePluginFlowKind({
      message: params.message,
      pluginId: params.pluginId,
      mediaUrl: imageUrl,
    });

    let result: PluginFlowResult;
    switch (kind) {
      case 'flaunch_image_launch':
        if (!imageUrl) throw new Error('IMAGE_URL_REQUIRED');
        result = await runFlaunchImageLaunchFlow({
          accountId: params.accountId,
          message: params.message,
          imageUrl,
        });
        break;
      case 'opensea_drop_mint':
      case 'opensea_list_drops':
      case 'opensea_swap':
        result = await runOpenSeaPluginFlow({
          accountId: params.accountId,
          message: params.message,
          dropSlug: params.dropSlug ?? extractOpenSeaDropSlug(params.message) ?? undefined,
          quantity: params.quantity,
        });
        break;
      case 'base_swap':
        result = await runBaseMcpSwapFlow({ accountId: params.accountId, message: params.message });
        break;
      default:
        throw new Error(`BASE_MCP_PLUGIN_FLOW_UNSUPPORTED:${params.pluginId}`);
    }

    logPluginFlowEnd({
      accountId: params.accountId,
      pluginId: params.pluginId,
      flow: result.flow,
      ok: true,
      approvalUrl: Boolean(result.approvalUrl),
      ms: Date.now() - started,
    });
    return result;
  } catch (err) {
    logPluginFlowError({
      accountId: params.accountId,
      pluginId: params.pluginId,
      step: 'runBaseMcpPluginFlow',
      err,
    });
    throw err;
  }
}
