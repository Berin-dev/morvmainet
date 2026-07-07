import { Router, Request, Response } from 'express';
import { one, run } from '../db';
import { getAccountId } from '../lib/accounts';
import { executeMarketplaceTool, getToolById } from '../lib/execute-tool';
import { evaluateAgentGuard } from '../lib/agent-guard-eval';
import { assertAgentGuardForAccount } from '../lib/agent-guard-spend';
import { buildStructuredResult, buildSummaryText, buildMarketBrief, type StructuredAgentResult } from '../lib/agent-structured';
import { deductCredits, getCreditBalance } from '../lib/account-credits';
import { executeRemoteAgentService, pickServiceForPrompt } from '../lib/x402-client';
import { synthesizeAgentAnswer } from '../lib/web-llm';
import { executeMcpPassthrough } from '../lib/mcp-passthrough';
import { handleAgentChat, normalizeTerminalSteps, type ConfirmProposal, type ChatProposalKind } from '../lib/agent-orchestrator';
import { sanitizeUserFacingError } from '../lib/agent-friendly';
import {
  stepsForDiscovery,
  stepsForInvoke,
  stepsForMarket,
  stepsForTask,
  type AgentStep,
} from '../lib/agent-steps';

/** Prefer POST /agent/chat — POST /agent/run is legacy structured API. */

type ActionKind = 'discovery' | 'market' | 'task' | 'invoke' | 'passthrough' | 'coinbase';

type ToolStep = { toolId: string; input: Record<string, unknown> };

type ToolCallRecord = {
  toolId: string;
  costUsd: number;
  durationMs: number;
  output: unknown;
  status: 'ok' | 'error';
  error?: string;
};

async function toolCostUsd(toolId: string): Promise<number> {
  const tool = await getToolById(toolId);
  if (tool?.pricing.type === 'per_request' && tool.pricing.pricePerRequestUsd) {
    return tool.pricing.pricePerRequestUsd;
  }
  return 0;
}

async function runTool(toolId: string, input: Record<string, unknown>): Promise<ToolCallRecord> {
  const start = Date.now();
  const costUsd = await toolCostUsd(toolId);
  try {
    const output = await executeMarketplaceTool(toolId, input);
    return { toolId, output, costUsd, durationMs: Date.now() - start, status: 'ok' };
  } catch (err) {
    return {
      toolId,
      output: null,
      costUsd,
      durationMs: Date.now() - start,
      status: 'error',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

function stepsForAction(
  action: 'discovery' | 'market',
  query?: string
): { kind: 'discovery' | 'market'; label: string; steps: ToolStep[] } {
  if (action === 'market') {
    return {
      kind: 'market',
      label: 'Market scan',
      steps: [
        { toolId: 'base-eth-price', input: {} },
        { toolId: 'base-x402-discovery', input: { query: 'base agent mcp', limit: 8 } },
      ],
    };
  }
  return {
    kind: 'discovery',
    label: 'x402 discovery',
    steps: [
      {
        toolId: 'base-x402-discovery',
        input: { query: query?.trim() || 'base agent mcp', limit: 12 },
      },
    ],
  };
}

async function executeSteps(steps: ToolStep[]): Promise<ToolCallRecord[]> {
  const results = await Promise.all(steps.map((s) => runTool(s.toolId, s.input)));
  const failed = results.find((t) => t.status === 'error');
  if (failed) {
    throw new Error(`MCP tool ${failed.toolId} failed: ${failed.error}`);
  }
  return results;
}

async function runFreeAction(action: 'discovery' | 'market', query: string | undefined, accountId: string | null) {
  const { kind, label, steps } = stepsForAction(action, query);
  const toolCalls = await executeSteps(steps);

  const agentGuard =
    accountId != null
      ? await assertAgentGuardForAccount(
          accountId,
          toolCalls.map((t) => t.costUsd)
        )
      : evaluateAgentGuard(toolCalls.map((t) => t.costUsd));

  const chargeUsd = toolCalls.reduce((s, t) => s + t.costUsd, 0);
  if (chargeUsd > 0) {
    throw new Error(`Paid tools not allowed on free tier ($${chargeUsd.toFixed(4)})`);
  }

  const toolOutput: Record<string, unknown> = {};
  for (const t of toolCalls) {
    toolOutput[t.toolId] = t.output;
  }

  const structured = buildStructuredResult(kind, toolOutput);

  let answer = buildSummaryText(structured);
  let llmUsed = false;
  let model: { provider: string; model: string } | null = null;

  if (kind === 'market') {
    answer = buildMarketBrief(structured as Extract<StructuredAgentResult, { kind: 'market' }>);
  }

  return {
    answer,
    resultKind: structured.kind,
    structured,
    toolIds: toolCalls.map((t) => t.toolId),
    toolId: toolCalls[0]?.toolId ?? 'agent',
    toolCalls: toolCalls.map(({ toolId, costUsd, durationMs, status, error }) => ({
      toolId,
      costUsd,
      durationMs,
      status,
      error,
    })),
    toolOutput,
    live: true,
    billing: 'free' as const,
    costUsd: 0,
    agentGuard,
    llmUsed,
    model,
    scenarioLabel: label,
    agentSteps: kind === 'market' ? stepsForMarket() : stepsForDiscovery(),
  };
}

async function runPaidInvoke(params: {
  accountId: string;
  agentId: string;
  prompt: string;
  resourceUrl: string;
  listedPriceUsd: string | null;
  discoveryQuery?: string;
  serviceType?: string;
}) {
  const { accountId, agentId, prompt, resourceUrl, listedPriceUsd, discoveryQuery, serviceType } = params;
  const priceUsd = parseFloat(listedPriceUsd ?? '0.01') || 0.01;

  const agentGuard = await assertAgentGuardForAccount(accountId, [priceUsd]);

  const balanceBefore = await getCreditBalance(accountId);
  if (balanceBefore < priceUsd) {
    throw new Error(
      `Insufficient credits — need ~$${priceUsd.toFixed(4)} to call this x402 API. Top up credits first.`
    );
  }

  const start = Date.now();
  const exec = await executeRemoteAgentService({
    resourceUrl,
    prompt,
    listedPriceUsd: priceUsd,
    serviceType,
  });
  const durationMs = Date.now() - start;
  const chargedUsd = priceUsd;

  const balanceUsd = await deductCredits({
    accountId,
    amountUsd: chargedUsd,
    agentId,
    memo: `x402-mcp: ${exec.mcpTool ?? exec.mode} @ ${resourceUrl.slice(0, 60)}`,
  });

  await run(
    'INSERT INTO usage_records (account_id, agent_id, tool_id, amount_usd, category, timestamp) VALUES ($1, $2, $3, $4, $5, $6)',
    [accountId, agentId, exec.mode === 'mcp' ? 'mcp-x402' : 'x402-invoke', chargedUsd, 'x402', Date.now() / 1000]
  );

  const responsePreview = exec.responsePreview;
  const invokeOutput = {
    prompt,
    serviceUrl: resourceUrl,
    listedPriceUsd,
    chargedUsd,
    httpStatus: exec.httpStatus,
    responsePreview,
    paidOnchain: exec.paid,
    mcpStrategy: exec.mcpStrategy,
    discoveryQuery,
    mode: exec.mode,
    mcpEndpoint: exec.endpoint,
    mcpTool: exec.mcpTool,
    toolsListed: exec.toolsListed,
    rawBody: exec.result,
    attempts: exec.attempts,
    payloadAssessment: exec.payloadAssessment,
    httpPlanLabel: exec.httpPlanLabel,
  };

  const toolResults: Array<{
    toolId: string;
    costUsd: number;
    durationMs: number;
    output: unknown;
  }> = [
    {
      toolId: exec.mode === 'mcp' ? 'mcp-x402' : 'x402-invoke',
      costUsd: chargedUsd,
      durationMs,
      output: invokeOutput,
    },
  ];

  if (discoveryQuery) {
    const discoveryCall = await runTool('base-x402-discovery', {
      query: discoveryQuery,
      limit: 12,
    });
    toolResults.unshift({
      toolId: 'base-x402-discovery',
      costUsd: 0,
      durationMs: discoveryCall.durationMs,
      output: discoveryCall.output,
    });
  }

  const synthesis = await synthesizeAgentAnswer({
    userPrompt: prompt,
    scenarioLabel: exec.mode === 'mcp' ? 'Agent task · MCP x402' : 'Agent task · x402 HTTP',
    scenarioKind: 'agent',
    toolResults,
  });

  const toolOutput: Record<string, unknown> = { 'x402-invoke': invokeOutput };
  const structured = buildStructuredResult('agent', toolOutput);

  return {
    answer: synthesis.answer,
    resultKind: 'agent' as const,
    structured: { ...structured, responsePreview: exec.responsePreview },
    toolIds: toolResults.map((t) => t.toolId),
    toolId: exec.mode === 'mcp' ? 'mcp-x402' : 'x402-invoke',
    toolCalls: toolResults.map(({ toolId, costUsd, durationMs }) => ({
      toolId,
      costUsd,
      durationMs,
      status: 'ok' as const,
    })),
    toolOutput,
    live: true,
    billing: 'paid' as const,
    costUsd: chargedUsd,
    balanceUsd,
    agentGuard,
    llmUsed: synthesis.llmUsed,
    scenarioLabel: 'Agent task',
    model: synthesis.model,
    agentSteps: discoveryQuery
      ? stepsForTask({
          discoveryQuery,
          serviceUrl: resourceUrl,
          mcpTool: exec.mcpTool,
          mode: exec.mode,
          chargedUsd,
          llmUsed: synthesis.llmUsed,
        })
      : stepsForInvoke({
          serviceUrl: resourceUrl,
          mcpTool: exec.mcpTool,
          mode: exec.mode,
          chargedUsd,
          llmUsed: synthesis.llmUsed,
          hadDiscovery: false,
        }),
  };
}

async function runTaskAction(accountId: string, agentId: string, prompt: string) {
  const query = prompt.trim() || 'base agent mcp';
  const discoveryCall = await runTool('base-x402-discovery', { query, limit: 12 });
  if (discoveryCall.status === 'error') {
    throw new Error(`Discovery failed: ${discoveryCall.error}`);
  }

  const discovery = discoveryCall.output as {
    services?: Array<{ rank: number; resource: string; priceUsd: string | null; type: string }>;
  };
  const services = discovery?.services ?? [];
  const picked = pickServiceForPrompt(services, prompt);
  if (!picked) {
    throw new Error('No x402 services found for this query — try different keywords.');
  }

  return runPaidInvoke({
    accountId,
    agentId,
    prompt,
    resourceUrl: picked.resource,
    listedPriceUsd: picked.priceUsd,
    discoveryQuery: query,
    serviceType: picked.type,
  });
}

async function runInvokeAction(
  accountId: string,
  agentId: string,
  params: { resourceUrl: string; listedPriceUsd?: string | null; prompt?: string }
) {
  const prompt = params.prompt?.trim() || `Call x402 API and summarize the response: ${params.resourceUrl}`;
  return runPaidInvoke({
    accountId,
    agentId,
    prompt,
    resourceUrl: params.resourceUrl,
    listedPriceUsd: params.listedPriceUsd ?? null,
  });
}

const PASSTHROUGH_PRICE = parseFloat(process.env.MORV_MCP_PASSTHROUGH_PRICE_USD ?? '0.02');

async function runPassthroughAction(
  accountId: string,
  params: {
    endpoint: string;
    toolName?: string;
    args?: Record<string, unknown>;
    prompt?: string;
    priceUsd?: number;
  }
) {
  const cost = params.priceUsd ?? PASSTHROUGH_PRICE;
  const agentGuard = await assertAgentGuardForAccount(accountId, [cost]);
  const balanceBefore = await getCreditBalance(accountId);
  if (balanceBefore < cost) {
    throw new Error(`Insufficient credits ($${balanceBefore.toFixed(4)} < $${cost.toFixed(4)})`);
  }

  const start = Date.now();
  const result = await executeMcpPassthrough({
    endpoint: params.endpoint,
    toolName: params.toolName,
    args: params.args,
    prompt: params.prompt,
    priceUsd: cost,
  });

  await deductCredits({
    accountId,
    amountUsd: cost,
    agentId: 'web-agent',
    memo: `mcp-passthrough: ${result.toolName}`,
  });
  const balanceUsd = await getCreditBalance(accountId);

  await run(
    'INSERT INTO usage_records (account_id, agent_id, tool_id, amount_usd, category, timestamp) VALUES ($1, $2, $3, $4, $5, $6)',
    [accountId, 'web-agent', 'mcp-passthrough', cost, 'mcp', Date.now() / 1000]
  );

  const synthesis = await synthesizeAgentAnswer({
    userPrompt: params.prompt ?? `MCP ${result.toolName} on ${params.endpoint}`,
    scenarioLabel: 'MCP passthrough',
    scenarioKind: 'agent',
    toolResults: [
      {
        toolId: 'mcp-passthrough',
        costUsd: cost,
        durationMs: Date.now() - start,
        output: result,
      },
    ],
  });

  return {
    answer: synthesis.answer,
    resultKind: 'agent' as const,
    structured: {
      kind: 'agent' as const,
      prompt: params.prompt ?? '',
      serviceUrl: result.endpoint,
      listedPriceUsd: String(cost),
      chargedUsd: cost,
      httpStatus: 200,
      responsePreview: JSON.stringify(result.output).slice(0, 500),
      paidOnchain: false,
      mode: 'mcp' as const,
      mcpTool: result.toolName,
      mcpEndpoint: result.endpoint,
    },
    toolIds: ['mcp-passthrough'],
    toolId: 'mcp-passthrough',
    toolCalls: [{ toolId: 'mcp-passthrough', costUsd: cost, durationMs: Date.now() - start, status: 'ok' as const }],
    toolOutput: { 'mcp-passthrough': result },
    live: true,
    billing: 'paid' as const,
    costUsd: cost,
    balanceUsd,
    agentGuard,
    llmUsed: synthesis.llmUsed,
    model: synthesis.model,
    scenarioLabel: 'MCP passthrough',
    agentSteps: stepsForInvoke({
      serviceUrl: result.endpoint,
      mcpTool: result.toolName,
      mode: 'mcp',
      chargedUsd: cost,
      llmUsed: synthesis.llmUsed,
      hadDiscovery: false,
    }),
  };
}

async function runCoinbaseAction(
  accountId: string,
  params: { productId?: string; action?: string }
) {
  const productId = params.productId?.trim() || 'BTC-USD';
  const steps: ToolStep[] = [
    { toolId: 'coinbase-products-get', input: { product_id: productId } },
    { toolId: 'coinbase-products-ticker', input: { product_id: productId } },
    { toolId: 'base-eth-price', input: {} },
  ];

  const toolCalls = await executeSteps(steps);
  const agentGuard = await assertAgentGuardForAccount(
    accountId,
    toolCalls.map((t) => t.costUsd)
  );

  const toolOutput: Record<string, unknown> = {};
  for (const t of toolCalls) toolOutput[t.toolId] = t.output;

  const structured = buildStructuredResult('market', toolOutput);
  const synthesis = await synthesizeAgentAnswer({
    userPrompt: `Coinbase market data for ${productId}`,
    scenarioLabel: 'Coinbase market',
    scenarioKind: 'market',
    toolResults: toolCalls.map((t) => ({
      toolId: t.toolId,
      costUsd: t.costUsd,
      durationMs: t.durationMs,
      output: t.output,
    })),
  });

  return {
    answer: synthesis.answer,
    resultKind: structured.kind,
    structured,
    toolIds: toolCalls.map((t) => t.toolId),
    toolId: toolCalls[0]?.toolId ?? 'coinbase-products-get',
    toolCalls: toolCalls.map(({ toolId, costUsd, durationMs, status, error }) => ({
      toolId,
      costUsd,
      durationMs,
      status,
      error,
    })),
    toolOutput,
    live: true,
    billing: 'free' as const,
    costUsd: 0,
    agentGuard,
    llmUsed: synthesis.llmUsed,
    model: synthesis.model,
    scenarioLabel: 'Coinbase market',
    agentSteps: stepsForMarket(),
  };
}

const router = Router();

router.post('/chat', async (req: Request, res: Response) => {
  const accountId = await getAccountId(req);
  if (!accountId) {
    res.status(401).json({ error: 'Unauthorized — sign in for an API key' });
    return;
  }

  const { message, history, confirmProposal, agentId = 'morv-agent' } = req.body as {
    message?: string;
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
    confirmProposal?: {
      kind?: ChatProposalKind;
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
    };
    agentId?: string;
  };

  if (!message?.trim() && !confirmProposal) {
    res.status(400).json({ error: 'message or confirmProposal required' });
    return;
  }

  try {
    const result = await handleAgentChat({
      accountId,
      agentId,
      message: message?.trim() ?? '',
      history,
      confirmProposal: confirmProposal as ConfirmProposal | undefined,
    });
    res.json({
      ...result,
      terminalSteps: normalizeTerminalSteps(result.terminalSteps),
      agentId,
      poweredBy: 'Morv Labs',
    });
  } catch (err) {
    res.status(502).json({ error: sanitizeUserFacingError(err) });
  }
});

router.post('/run', async (req: Request, res: Response) => {
  const accountId = await getAccountId(req);
  if (!accountId) {
    res.status(401).json({ error: 'Unauthorized — sign in for an API key' });
    return;
  }

  const { action, query, prompt, resourceUrl, listedPriceUsd, agentId = 'web-agent', mcpEndpoint, mcpToolName, mcpArgs, productId } = req.body as {
    action?: ActionKind;
    query?: string;
    prompt?: string;
    resourceUrl?: string;
    listedPriceUsd?: string | null;
    agentId?: string;
    mcpEndpoint?: string;
    mcpToolName?: string;
    mcpArgs?: Record<string, unknown>;
    productId?: string;
  };

  const validActions: ActionKind[] = ['discovery', 'market', 'task', 'invoke', 'passthrough', 'coinbase'];
  if (!action || !validActions.includes(action)) {
    res.status(400).json({
      error: 'action required: "discovery" | "market" | "task" | "invoke" | "passthrough" | "coinbase"',
    });
    return;
  }

  let runResult;
  try {
    if (action === 'task') {
      if (!prompt?.trim()) {
        res.status(400).json({ error: 'prompt required for task action' });
        return;
      }
      runResult = await runTaskAction(accountId, agentId, prompt);
    } else if (action === 'invoke') {
      if (!resourceUrl?.trim()) {
        res.status(400).json({ error: 'resourceUrl required for invoke action' });
        return;
      }
      runResult = await runInvokeAction(accountId, agentId, {
        resourceUrl,
        listedPriceUsd,
        prompt: prompt ?? query,
      });
    } else if (action === 'passthrough') {
      if (!mcpEndpoint?.trim()) {
        res.status(400).json({ error: 'mcpEndpoint required for passthrough action' });
        return;
      }
      if (!mcpToolName?.trim() && !prompt?.trim()) {
        res.status(400).json({ error: 'mcpToolName or prompt required for passthrough' });
        return;
      }
      runResult = await runPassthroughAction(accountId, {
        endpoint: mcpEndpoint,
        toolName: mcpToolName,
        args: mcpArgs,
        prompt,
      });
    } else if (action === 'coinbase') {
      runResult = await runCoinbaseAction(accountId, { productId, action: query });
    } else {
      runResult = await runFreeAction(action, query, accountId);
    }
  } catch (err) {
    res.status(err instanceof Error && err.message.includes('Insufficient') ? 402 : 502).json({
      error: String(err),
    });
    return;
  }

  const balanceUsd =
    'balanceUsd' in runResult && typeof runResult.balanceUsd === 'number'
      ? runResult.balanceUsd
      : await getCreditBalance(accountId);

  if (runResult.billing === 'free') {
    for (const tc of runResult.toolCalls) {
      await run(
        'INSERT INTO usage_records (account_id, agent_id, tool_id, amount_usd, category, timestamp) VALUES ($1, $2, $3, $4, $5, $6)',
        [accountId, agentId, tc.toolId, 0, 'mcp', Date.now() / 1000]
      );
    }
  }

  res.json({
    ...runResult,
    balanceUsd,
    agentId,
    poweredBy: 'Morv Labs',
  });
});

export default router;
