import { chatCompletion } from './llm-router';

export type HttpInvokePlan = {
  method: 'GET' | 'POST';
  url: string;
  body?: Record<string, unknown>;
  label: string;
};

function basePaths(serviceUrl: string): string[] {
  const paths: string[] = [serviceUrl];
  const trimmed = serviceUrl.replace(/\/+$/, '');
  for (const suffix of ['/generate', '/run', '/query', '/report', '/invoke']) {
    if (!trimmed.endsWith(suffix)) paths.push(`${trimmed}${suffix}`);
  }
  try {
    const u = new URL(serviceUrl);
    if (!u.search) {
      paths.push(`${trimmed}?format=json`);
    }
  } catch {
    /* ignore */
  }
  return [...new Set(paths)];
}

export function defaultHttpPlans(serviceUrl: string, prompt: string): HttpInvokePlan[] {
  const plans: HttpInvokePlan[] = [];
  const bodies = [
    { query: prompt },
    { input: prompt },
    { prompt },
    { message: prompt },
    { request: prompt },
    { text: prompt },
  ];

  for (const url of basePaths(serviceUrl)) {
    for (const body of bodies) {
      plans.push({ method: 'POST', url, body, label: `POST ${url}` });
    }
    plans.push({
      method: 'GET',
      url: `${url}${url.includes('?') ? '&' : '?'}query=${encodeURIComponent(prompt)}`,
      label: `GET ${url}?query=…`,
    });
  }

  plans.push({ method: 'GET', url: serviceUrl, label: `GET ${serviceUrl}` });
  return plans;
}

export async function planHttpInvocation(
  serviceUrl: string,
  prompt: string,
  serviceType?: string
): Promise<HttpInvokePlan[]> {
  const defaults = defaultHttpPlans(serviceUrl, prompt);

  const llm = await chatCompletion({
    messages: [
      {
        role: 'system',
        content: `You plan HTTP calls to paid x402 agent APIs on Base.
Reply ONLY JSON: {"plans":[{"method":"GET"|"POST","url":"...","body":{...}|null,"label":"..."}]}
Prefer POST with JSON body matching the provider's likely API (report, query, agent, generate).
Include up to 4 plans, most likely first. Use the resource URL as base.`,
      },
      {
        role: 'user',
        content: `Resource: ${serviceUrl}
Type: ${serviceType ?? 'unknown'}
User task: ${prompt}`,
      },
    ],
    maxTokens: 600,
    temperature: 0.1,
    jsonMode: true,
    timeoutMs: 12_000,
  });

  if (!llm) return defaults.slice(0, 12);

  try {
    const parsed = JSON.parse(llm.content) as {
      plans?: Array<{ method?: string; url?: string; body?: Record<string, unknown> | null; label?: string }>;
    };
    const fromLlm: HttpInvokePlan[] = (parsed.plans ?? [])
      .filter((p) => p.url && (p.method === 'GET' || p.method === 'POST'))
      .map((p) => ({
        method: p.method as 'GET' | 'POST',
        url: p.url!,
        body: p.body && typeof p.body === 'object' ? p.body : undefined,
        label: p.label ?? `${p.method} ${p.url}`,
      }));

    const seen = new Set<string>();
    const merged: HttpInvokePlan[] = [];
    for (const p of [...fromLlm, ...defaults]) {
      const key = `${p.method}:${p.url}:${JSON.stringify(p.body ?? {})}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push(p);
      if (merged.length >= 16) break;
    }
    return merged;
  } catch {
    return defaults.slice(0, 12);
  }
}
