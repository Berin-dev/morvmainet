import type { AgentStep } from '@/lib/morv-api';

/** Collapse duplicate step ids so live activity never shows stale spinners. */
export function normalizeTerminalSteps(steps: AgentStep[]): AgentStep[] {
  const out: AgentStep[] = [];
  const indexById = new Map<string, number>();
  for (const s of steps) {
    const i = indexById.get(s.id);
    if (i !== undefined) out[i] = s;
    else {
      indexById.set(s.id, out.length);
      out.push({ ...s });
    }
  }
  const last = out[out.length - 1];
  if (last && (last.status === 'done' || last.status === 'error')) {
    for (const s of out) {
      if (s.status === 'running') s.status = 'done';
    }
  }
  return out;
}
