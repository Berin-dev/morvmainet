import {
  assessProviderPayload,
  unwrapProviderPayload,
  type PayloadAssessment,
} from './agent-response-quality';
import {
  connectMcpServer,
  mcpEndpointCandidates,
  normalizeDiscoveryUrl,
  McpHttpClient,
  type McpToolDef,
} from './mcp-http-client';
import {
  argVariantsForTool,
  pickMcpToolWithLlm,
  rankTools,
} from './mcp-tool-picker';
import { planHttpInvocation, type HttpInvokePlan } from './provider-http-planner';
import { createX402PaidFetch } from './x402-paid-fetch';
import { previewResponse } from './agent-structured';

export type RemoteExecutionResult = {
  mode: 'mcp' | 'http';
  endpoint: string;
  serviceUrl: string;
  mcpTool?: string;
  mcpStrategy?: string;
  toolsListed: string[];
  httpStatus: number;
  paid: boolean;
  result: unknown;
  responsePreview: string;
  attempts: string[];
  payloadAssessment?: PayloadAssessment;
  httpPlanLabel?: string;
};

async function callToolWithRetries(
  client: McpHttpClient,
  tools: McpToolDef[],
  prompt: string
): Promise<{ toolName: string; result: unknown }> {
  const ranked = rankTools(tools, prompt);

  // LLM pick first
  try {
    const picked = await pickMcpToolWithLlm(ranked, prompt);
    for (const args of argVariantsForTool(
      ranked.find((t) => t.name === picked.toolName) ?? ranked[0],
      prompt
    )) {
      try {
        const result = await client.callTool(picked.toolName, args);
        return { toolName: picked.toolName, result };
      } catch (err) {
        /* try next args */
      }
    }
  } catch {
    /* fall through to brute force */
  }

  // Brute-force: top 8 tools × arg variants
  for (const tool of ranked.slice(0, 8)) {
    for (const args of argVariantsForTool(tool, prompt)) {
      try {
        const result = await client.callTool(tool.name, args);
        return { toolName: tool.name, result };
      } catch (err) {
        /* next */
      }
    }
  }

  throw new Error(`All ${Math.min(ranked.length, 8)} MCP tools failed for this server`);
}

async function executeHttpPlan(
  fetchFn: typeof fetch,
  plan: HttpInvokePlan
): Promise<{ status: number; body: unknown } | null> {
  try {
    const res = await fetchFn(plan.url, {
      method: plan.method,
      headers: {
        Accept: 'application/json, text/plain, text/event-stream, */*',
        'Content-Type': 'application/json',
      },
      body: plan.method === 'POST' ? JSON.stringify(plan.body ?? {}) : undefined,
      signal: AbortSignal.timeout(40_000),
    });

    if (res.status === 402 || res.status === 404) return null;

    const ct = res.headers.get('content-type') ?? '';
    const text = await res.text();
    if (!text.trim()) return null;

    let body: unknown = text;
    if (ct.includes('application/json') || text.startsWith('{') || text.startsWith('[')) {
      try {
        body = JSON.parse(text);
      } catch {
        body = text;
      }
    }

    if (res.ok || (res.status >= 200 && res.status < 500)) {
      return { status: res.status, body };
    }
  } catch {
    /* next */
  }
  return null;
}

async function tryHttpRest(
  fetchFn: typeof fetch,
  url: string,
  prompt: string,
  serviceType?: string
): Promise<{ status: number; body: unknown; planLabel: string; assessment: PayloadAssessment } | null> {
  const plans = await planHttpInvocation(url, prompt, serviceType);
  let best: { status: number; body: unknown; planLabel: string; assessment: PayloadAssessment } | null = null;

  for (const plan of plans) {
    const result = await executeHttpPlan(fetchFn, plan);
    if (!result) {
      continue;
    }
    const unwrapped = unwrapProviderPayload(result.body);
    const assessment = assessProviderPayload(unwrapped);
    const candidate = {
      status: result.status,
      body: unwrapped,
      planLabel: plan.label,
      assessment,
    };

    if (!assessment.thin) {
      return candidate;
    }

    if (!best || JSON.stringify(unwrapped).length > JSON.stringify(best.body).length) {
      best = candidate;
    }
  }

  return best;
}

export async function executeRemoteAgentService(params: {
  resourceUrl: string;
  prompt: string;
  listedPriceUsd: number;
  serviceType?: string;
}): Promise<RemoteExecutionResult> {
  const { resourceUrl, prompt, listedPriceUsd, serviceType } = params;
  const serviceUrl = normalizeDiscoveryUrl(resourceUrl);
  const priceUsd = Math.max(listedPriceUsd, 0.001);
  const { fetchFn: paidFetch, provider: x402Provider } = await createX402PaidFetch(priceUsd);
  const attempts: string[] = [];
  let saw402 = false;

  if (x402Provider === 'plain') {
    attempts.push('warning: configure BANKR_API_KEY+BANKR_AGENT_ADDRESS or MORV_X402_PRIVATE_KEY for x402 pay');
  } else {
    attempts.push(`x402 provider: ${x402Provider}`);
  }

  for (const endpoint of mcpEndpointCandidates(serviceUrl)) {
    const session = await connectMcpServer(endpoint, paidFetch);
    if (!session.connected) {
      if (session.lastStatus === 402) saw402 = true;
      const detail = session.lastStatus === 402 ? '402 payment required' : session.lastError ?? 'no session/tools';
      attempts.push(`mcp@${endpoint}: ${detail}`);
      continue;
    }

    try {
      const { toolName, result } = await callToolWithRetries(session.client, session.tools, prompt);
      const unwrapped = unwrapProviderPayload(result);
      const assessment = assessProviderPayload(unwrapped);
      attempts.push(`mcp@${endpoint}: ok via ${session.strategy} tool=${toolName}`);
      return {
        mode: 'mcp',
        endpoint,
        serviceUrl,
        mcpTool: toolName,
        mcpStrategy: session.strategy,
        toolsListed: session.tools.map((t) => t.name),
        httpStatus: 200,
        paid: x402Provider !== 'plain',
        result: unwrapped,
        responsePreview: previewResponse(unwrapped, 2500),
        attempts,
        payloadAssessment: assessment,
      };
    } catch (err) {
      attempts.push(`mcp@${endpoint}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const http = await tryHttpRest(paidFetch, serviceUrl, prompt, serviceType);
  if (http) {
    attempts.push(`http@${http.planLabel}: status ${http.status}${http.assessment.thin ? ' (thin payload)' : ''}`);
    return {
      mode: 'http',
      endpoint: serviceUrl,
      serviceUrl,
      toolsListed: [],
      httpStatus: http.status,
      paid: x402Provider !== 'plain',
      result: http.body,
      responsePreview: previewResponse(http.body, 2500),
      attempts,
      payloadAssessment: http.assessment,
      httpPlanLabel: http.planLabel,
    };
  }

  throw new Error(
    saw402 && x402Provider === 'plain'
      ? `This x402 endpoint requires on-chain USDC payment. Set BANKR_API_KEY+BANKR_AGENT_ADDRESS (X402_PROVIDER=bankr) or MORV_X402_PRIVATE_KEY on morv-api, then retry.`
      : saw402
        ? `x402 payment failed (402). Ensure Bankr wallet or server key has enough USDC on Base.`
        : `MCP Bazaar service failed after ${attempts.length} attempts.\n${attempts.slice(-10).join('\n')}`
  );
}
