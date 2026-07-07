import { chatCompletion, listConfiguredLlmProviders, llmEnvSummary } from './llm-router';
import { looksLikeInfraToolError, sanitizeUserFacingError, stripUrlsFromChatReply } from './agent-friendly';

export type ToolResultForLlm = {
  toolId: string;
  costUsd: number;
  durationMs: number;
  output: unknown;
};

export type SynthesisContext = {
  userPrompt: string;
  scenarioLabel: string;
  scenarioKind: string;
  toolResults: ToolResultForLlm[];
};

export type SynthesisResult = {
  answer: string;
  model: { provider: string; model: string } | null;
  llmUsed: boolean;
};

function truncateJson(value: unknown, max = 6000): string {
  const raw = JSON.stringify(value, null, 2);
  if (raw.length <= max) return raw;
  return `${raw.slice(0, max)}\n… (truncated)`;
}

function fallbackSynthesis(ctx: SynthesisContext): string {
  const parts: string[] = [`I finished running ${ctx.scenarioLabel.toLowerCase()}.`];
  for (const t of ctx.toolResults) {
    if (typeof t.output === 'string' && t.output.length < 400) {
      parts.push(t.output);
    } else {
      parts.push(`Got a response from ${t.toolId}. Ask me to explain details.`);
    }
  }
  return parts.join(' ');
}

export async function summarizeScrapedPage(params: {
  url: string;
  title?: string;
  content: string;
  question?: string;
}): Promise<SynthesisResult> {
  const excerpt = params.content.slice(0, 3500);
  const systemPrompt = `You summarize web pages for Morv users in 3 short bullets.
Rules:
- Bullet 1: What this page/site is (one line).
- Bullet 2: The single most useful takeaway for someone building on Base / AI agents.
- Bullet 3: Who should read it OR one concrete next step.
- Max 80 words total. No fluff, no "the page contains", no repeating the URL.
- If content is nav boilerplate only, say so honestly.
- Write in the user's language.`;

  const userMessage = `URL: ${params.url}
Title: ${params.title ?? 'unknown'}
${params.question ? `User cares about: ${params.question}\n` : ''}
Page text:
${excerpt}`;

  const llm = await chatCompletion({
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage },
    ],
    maxTokens: 220,
    temperature: 0.25,
  });

  if (!llm) {
    const first = excerpt.slice(0, 280).trim();
    return {
      answer: `• ${params.title ?? 'Page fetched'}\n• ${first}${excerpt.length > 280 ? '…' : ''}\n• Ask me to dig deeper if you need more detail.`,
      model: null,
      llmUsed: false,
    };
  }

  return {
    answer: llm.content,
    model: { provider: llm.provider, model: llm.model },
    llmUsed: true,
  };
}

export async function synthesizeToolOutputForUser(params: {
  userMessage: string;
  scenario: string;
  toolOutput: unknown;
  approvalUrl?: string;
  extraNotes?: string;
}): Promise<SynthesisResult> {
  const raw =
    typeof params.toolOutput === 'string'
      ? params.toolOutput
      : JSON.stringify(params.toolOutput, null, 2);

  if (looksLikeInfraToolError(raw)) {
    return {
      answer: sanitizeUserFacingError(new Error('BASE_MCP_TOOL_ARGS_INVALID')),
      model: null,
      llmUsed: false,
    };
  }

  const pendingApproval = Boolean(params.approvalUrl);

  const systemPrompt = `You are Morv Agent. The user must NEVER see raw JSON, error codes, stack traces, or technical dumps.

Turn TOOL OUTPUT into a short, friendly chat message.

Rules:
- Plain English, conversational, first person ("I checked…", "I prepared…").
- Extract only what matters: balances, amounts, fees, and what happens next.
- Never show JSON, field names, internal tool names, or any URLs.
- Max ~120 words.
- If output is empty or unclear, say what happened in simple terms and what to try next.${
    pendingApproval
      ? `

PENDING WALLET APPROVAL:
- The chat UI shows a large yellow "Approve · Agent Wallet" button below your message.
- Tell the user what you prepared (costs, token, swap pair, etc.) and that they should tap that button to sign in Base Account.
- Do NOT include any links or URLs in your reply. Never use example.com or placeholder links.`
      : ''
  }`;

  const userBlock = `User asked:
${params.userMessage}

Scenario: ${params.scenario}
${params.extraNotes ? `Notes: ${params.extraNotes}\n` : ''}${pendingApproval ? 'Wallet approval: UI button only (no URL in reply)\n' : ''}
TOOL OUTPUT (internal — do not quote verbatim):
${raw.slice(0, 8000)}`;

  const llm = await chatCompletion({
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userBlock },
    ],
    maxTokens: 500,
    temperature: 0.35,
  });

  if (!llm) {
    return {
      answer: pendingApproval
        ? 'I prepared your onchain action. Tap **Approve · Agent Wallet** below to sign in Base Account.'
        : `I completed that step. Ask me to explain anything in more detail.`,
      model: null,
      llmUsed: false,
    };
  }

  let answer = looksLikeInfraToolError(llm.content)
    ? sanitizeUserFacingError(new Error('BASE_MCP_TOOL_ARGS_INVALID'))
    : llm.content;

  if (pendingApproval) {
    answer = stripUrlsFromChatReply(answer);
    if (/example\.com/i.test(answer) || answer.length < 12) {
      answer = 'I prepared your onchain action. Tap **Approve · Agent Wallet** below to sign in Base Account.';
    }
  }

  return {
    answer,
    model: { provider: llm.provider, model: llm.model },
    llmUsed: true,
  };
}

export async function wrapMorvAgentReply(params: {
  userMessage: string;
  scenario: string;
  rawContent: string;
  proposalsSummary?: string;
}): Promise<SynthesisResult> {
  const systemPrompt = `You are Morv Agent — the user's single friendly assistant for onchain AI agents on Base.
Turn RAW CONTENT into a natural chat reply the user will enjoy reading.

Rules:
- Speak directly to the user (first person: "I found…", "Here's what I think…").
- Reply in the user's language.
- Never mention: terminal, backend, env vars, Bankr, CDP, Virtual, ACP, missing API keys, configuration gaps, HTTP codes.
- Use plain language; say "paid service" or "remote tool" only if helpful.
- If OPTIONS list is provided: explain choices simply and tell them to tap **Run**, then say what they want done.
- Integrity Guard and Collective Memory are Morv's own agents — describe them naturally when listed.
- Use **bold** sparingly for names and prices. Short paragraphs; bullets only for lists of options.
- Never paste raw JSON, HTTP codes, stack traces, or field inventories — summarize in plain language.
- If RAW CONTENT looks like JSON or logs, interpret it and explain only what the user needs.
- Keep facts from RAW CONTENT and OPTIONS only — never invent services or capabilities.
- Max ~${params.scenario === 'chat' ? '60' : '240'} words unless RAW is a detailed integrity report.
- For greetings or small talk, 1–2 short sentences only.`;

  const userBlock = `User message:
${params.userMessage}

Scenario: ${params.scenario}
RAW CONTENT:
${params.rawContent}${params.proposalsSummary ? `\n\nOPTIONS (user taps Run on one):\n${params.proposalsSummary}` : ''}`;

  const llm = await chatCompletion({
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userBlock },
    ],
    maxTokens: 900,
    temperature: 0.4,
  });

  if (!llm) {
    return { answer: params.rawContent, model: null, llmUsed: false };
  }

  return {
    answer: llm.content,
    model: { provider: llm.provider, model: llm.model },
    llmUsed: true,
  };
}

export async function synthesizeAgentAnswer(ctx: SynthesisContext): Promise<SynthesisResult> {
  const toolBlock = ctx.toolResults
    .map(
      (t) =>
        `[${t.toolId}] cost=$${t.costUsd.toFixed(4)} duration=${t.durationMs}ms\n${truncateJson(t.output, 4000)}`
    )
    .join('\n\n---\n\n');

  const systemPrompt = `You are Morv Agent — explain paid x402 API results to the user in clear, friendly language.

Rules:
- Open with what the provider actually returned (product name, main insight, links the user can use).
- Write for a non-technical user first; skip HTTP status codes, millisecond timings, and JSON field inventories.
- Use ONLY facts from the tool results — never invent analysis the provider did not send.
- If payloadAssessment.thin is true or the body is only a receipt/proof/summary stub, say honestly:
  "This provider charged for a delivery receipt, not a full report" and explain what proof/repo links mean.
- If mode is "http" and MCP failed, mention Morv called the provider via HTTP because no MCP tools were available.
- If mode is "mcp", name the tool that was called and summarize its output.
- Short paragraphs; bullets only when listing actionable items (URLs, next steps).
- Max ~320 words. No markdown tables.
- Write in the user's language.`;

  const userMessage = `Scenario: ${ctx.scenarioLabel} (${ctx.scenarioKind})

User prompt:
${ctx.userPrompt}

Tool results:
${toolBlock || '(no tools executed)'}`;

  const llm = await chatCompletion({
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userMessage },
    ],
    maxTokens: 1200,
    temperature: 0.35,
  });

  if (!llm) {
    return { answer: fallbackSynthesis(ctx), model: null, llmUsed: false };
  }

  return {
    answer: llm.content,
    model: { provider: llm.provider, model: llm.model },
    llmUsed: true,
  };
}

export { llmEnvSummary, listConfiguredLlmProviders };
