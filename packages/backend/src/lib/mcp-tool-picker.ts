import type { McpToolDef } from './mcp-http-client';
import { chatCompletion } from './llm-router';

export type ToolInvocation = { toolName: string; args: Record<string, unknown> };

function rankTools(tools: McpToolDef[], prompt: string): McpToolDef[] {
  const words = prompt
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length > 2);

  return [...tools].sort((a, b) => {
    const score = (t: McpToolDef) => {
      const hay = `${t.name} ${t.description ?? ''}`.toLowerCase();
      return words.filter((w) => hay.includes(w)).length;
    };
    return score(b) - score(a);
  });
}

function defaultArgsFromSchema(tool: McpToolDef, prompt: string): Record<string, unknown> {
  const props = tool.inputSchema?.properties ?? {};
  const required = tool.inputSchema?.required ?? [];
  const args: Record<string, unknown> = {};

  const promptKeys = ['query', 'q', 'text', 'input', 'prompt', 'message', 'url', 'topic', 'question', 'request'];
  for (const key of promptKeys) {
    if (key in props) {
      args[key] = key === 'url' && !prompt.startsWith('http') ? `https://${prompt}` : prompt;
      return args;
    }
  }

  for (const key of required) {
    if (props[key]?.type === 'string') args[key] = prompt;
    else if (props[key]?.type === 'number') args[key] = 1;
    else if (props[key]?.type === 'boolean') args[key] = true;
    else args[key] = prompt;
  }

  if (!Object.keys(args).length) args.input = prompt;
  return args;
}

export function argVariantsForTool(tool: McpToolDef, prompt: string): Record<string, unknown>[] {
  const base = defaultArgsFromSchema(tool, prompt);
  const variants: Record<string, unknown>[] = [base, {}, { input: prompt }, { query: prompt }, { text: prompt }];

  if (prompt.startsWith('http')) {
    variants.push({ url: prompt });
  }

  const seen = new Set<string>();
  return variants.filter((v) => {
    const k = JSON.stringify(v);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export function pickMcpToolHeuristic(tools: McpToolDef[], prompt: string): ToolInvocation {
  if (!tools.length) throw new Error('MCP server returned no tools');

  let best = tools[0];
  let bestScore = 0;
  const words = prompt
    .toLowerCase()
    .split(/\W+/)
    .filter((w) => w.length > 2);

  for (const t of tools) {
    const hay = `${t.name} ${t.description ?? ''}`.toLowerCase();
    const s = words.filter((w) => hay.includes(w)).length;
    if (s > bestScore) {
      bestScore = s;
      best = t;
    }
  }

  return {
    toolName: best.name,
    args: defaultArgsFromSchema(best, prompt),
  };
}

export async function pickMcpToolWithLlm(tools: McpToolDef[], prompt: string): Promise<ToolInvocation> {
  if (!tools.length) throw new Error('MCP server returned no tools');

  const catalog = tools
    .map(
      (t) =>
        `- ${t.name}: ${t.description ?? 'no description'} schema=${JSON.stringify(t.inputSchema?.properties ?? {})}`
    )
    .join('\n');

  const llm = await chatCompletion({
    messages: [
      {
        role: 'system',
        content:
          'Pick one MCP tool and JSON arguments for the user task. Reply ONLY with JSON: {"toolName":"...","args":{...}}',
      },
      { role: 'user', content: `Task: ${prompt}\n\nTools:\n${catalog}` },
    ],
    maxTokens: 500,
    temperature: 0.1,
    jsonMode: true,
    timeoutMs: 18_000,
  });

  if (llm) {
    try {
      const parsed = JSON.parse(llm.content) as { toolName?: string; args?: Record<string, unknown> };
      const match = tools.find((t) => t.name === parsed.toolName);
      if (match) {
        return {
          toolName: match.name,
          args:
            parsed.args && typeof parsed.args === 'object'
              ? parsed.args
              : defaultArgsFromSchema(match, prompt),
        };
      }
    } catch {
      /* heuristic fallback */
    }
  }

  return pickMcpToolHeuristic(tools, prompt);
}

export { rankTools, defaultArgsFromSchema };
