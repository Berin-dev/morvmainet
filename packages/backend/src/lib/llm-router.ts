/**
 * Server-side LLM router — Groq, xAI (Grok), B.AI.
 * Set MORV_LLM_PROVIDER=auto|groq|xai|bai (default: auto = first configured).
 */

export type LlmProviderId = 'groq' | 'xai' | 'bai';

export type LlmProviderConfig = {
  id: LlmProviderId;
  apiKey: string;
  baseUrl: string;
  model: string;
};

const PROVIDER_DEFS: Record<
  LlmProviderId,
  { envKey: string; baseUrl: string; defaultModel: string; modelEnv: string }
> = {
  groq: {
    envKey: 'GROQ_API_KEY',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    modelEnv: 'GROQ_MODEL',
  },
  xai: {
    envKey: 'XAI_API_KEY',
    baseUrl: 'https://api.x.ai/v1',
    defaultModel: 'grok-3-mini',
    modelEnv: 'XAI_MODEL',
  },
  bai: {
    envKey: 'BAI_API_KEY',
    baseUrl: process.env.BAI_BASE_URL?.trim() || 'https://api.b.ai/v1',
    defaultModel: 'gpt-4o-mini',
    modelEnv: 'BAI_MODEL',
  },
};

function readProvider(id: LlmProviderId): LlmProviderConfig | null {
  const def = PROVIDER_DEFS[id];
  let apiKey = process.env[def.envKey]?.trim();
  if (!apiKey && id === 'xai') apiKey = process.env.GROK_API_KEY?.trim();
  if (!apiKey) return null;
  return {
    id,
    apiKey,
    baseUrl: def.baseUrl,
    model: process.env[def.modelEnv]?.trim() || def.defaultModel,
  };
}

export function listConfiguredLlmProviders(): LlmProviderConfig[] {
  const order: LlmProviderId[] = ['groq', 'xai', 'bai'];
  return order.map(readProvider).filter((p): p is LlmProviderConfig => p !== null);
}

export function resolveLlmProviderOrder(): LlmProviderConfig[] {
  const configured = listConfiguredLlmProviders();
  const pref = (process.env.MORV_LLM_PROVIDER?.trim().toLowerCase() || 'auto') as
    | LlmProviderId
    | 'auto';

  if (pref === 'auto') return configured;

  const chosen = readProvider(pref);
  if (!chosen) return configured;

  const rest = configured.filter((p) => p.id !== pref);
  return [chosen, ...rest];
}

export type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

export type ChatCompletionOptions = {
  messages: ChatMessage[];
  maxTokens?: number;
  temperature?: number;
  jsonMode?: boolean;
  timeoutMs?: number;
};

export type ChatCompletionResult = {
  content: string;
  provider: LlmProviderId;
  model: string;
};

export async function chatCompletion(opts: ChatCompletionOptions): Promise<ChatCompletionResult | null> {
  const providers = resolveLlmProviderOrder();
  if (!providers.length) return null;

  for (const provider of providers) {
    try {
      const body: Record<string, unknown> = {
        model: provider.model,
        messages: opts.messages,
        max_tokens: opts.maxTokens ?? 1200,
        temperature: opts.temperature ?? 0.35,
      };
      if (opts.jsonMode) body.response_format = { type: 'json_object' };

      const res = await fetch(`${provider.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${provider.apiKey}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(opts.timeoutMs ?? 30_000),
      });

      if (!res.ok) {
        console.warn(`[llm-router] ${provider.id} ${res.status}:`, (await res.text()).slice(0, 200));
        continue;
      }

      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const content = data.choices?.[0]?.message?.content?.trim();
      if (!content) continue;

      return { content, provider: provider.id, model: provider.model };
    } catch (err) {
      console.warn(`[llm-router] ${provider.id} failed:`, err);
    }
  }

  return null;
}

export function llmEnvSummary(): Record<string, boolean> {
  return {
    groq: Boolean(process.env.GROQ_API_KEY?.trim()),
    xai: Boolean(process.env.XAI_API_KEY?.trim() || process.env.GROK_API_KEY?.trim()),
    bai: Boolean(process.env.BAI_API_KEY?.trim()),
  };
}
