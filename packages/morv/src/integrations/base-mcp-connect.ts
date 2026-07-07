/**
 * Hosted Morv: link a user's Base Account via OAuth (server-side token store).
 * Self-hosted dev path: see docs/HERMES.md in the Morv Labs repo.
 */

export type ConnectBaseMcpInfo = {
  docs: string;
  skill: string;
  server: string;
  connectUrl: string;
  statusUrl: string;
  dashboardPath: string;
};

/** API paths for Base Account OAuth on a Morv API deployment. */
export function connectBaseMcp(apiBaseUrl = 'https://api.morv.run'): ConnectBaseMcpInfo {
  const base = apiBaseUrl.replace(/\/$/, '');
  return {
    docs: 'https://docs.base.org/ai-agents/quickstart',
    skill: 'https://docs.base.org/agents/skills/SKILL.md',
    server: 'https://mcp.base.org',
    connectUrl: `${base}/base-mcp/connect`,
    statusUrl: `${base}/base-mcp/status`,
    dashboardPath: '/mcp',
  };
}
