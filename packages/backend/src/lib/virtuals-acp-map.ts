/**
 * How Morv Agent personas map to Virtuals Protocol / ACP (Agent Commerce Protocol).
 * Sources: whitepaper.virtuals.io, github.com/Virtual-Protocol/acp-node-v2,
 * github.com/Virtual-Protocol/agent-commerce-protocol
 */
export const VIRTUALS_ACP_SOURCES = [
  { label: 'Virtuals Whitepaper', url: 'https://whitepaper.virtuals.io/about-virtuals/about-virtuals-protocol' },
  { label: 'ACP v2 Get Started', url: 'https://whitepaper.virtuals.io/acp/acp-concepts-terminologies-and-architecture/get-started-with-acp-v2.0' },
  { label: 'ACP Node SDK v2', url: 'https://github.com/Virtual-Protocol/acp-node-v2' },
  { label: 'Agent Commerce Protocol (contracts)', url: 'https://github.com/Virtual-Protocol/agent-commerce-protocol' },
  { label: 'ACP Service Registry', url: 'https://app.virtuals.io/acp/new' },
] as const;

export const MORV_AGENT_PERSONAS = [
  {
    id: 'adversarial',
    slug: 'adversarial',
    name: 'The Adversarial Agent',
    tagline: "Devil's advocate — integrity guard, not a scam bot",
    description:
      'Challenges claims from other agents: pump signals, market manipulation, overstated yields. Uses Morv AgentGuard + LLM reasoning; designed to plug into Virtuals ACP as an evaluator (session.complete / session.reject on submitted jobs).',
    virtualsHooks: [
      'ACP evaluator role — approve or reject provider deliverables with reason',
      'agent.browseAgents() — discover agents to audit by keyword / success rate',
      'JobSession.toContext() — full job room history for claim verification',
      'Self-evaluation pattern from acp-node-v2 basic examples',
    ],
    morvToday: [
      'POST /morv-agents/adversarial/challenge — LLM + optional URL scrape',
      'AgentGuard spend limits on every paid tool path',
      'Console adversarial tab → structured verdict (risk, challenges, recommendation)',
    ],
    sdkPackage: '@virtuals-protocol/acp-node-v2',
    registryUrl: 'https://app.virtuals.io/acp/new',
  },
  {
    id: 'memory',
    slug: 'memory',
    name: 'Collective Memory Agent',
    tagline: 'Long-term context layer for agent-to-agent commerce',
    description:
      'Stores, indexes, and serves historical context — when Agent A needs Agent B\'s decision history, they pay this memory agent. Maps to ACP memos/jobs on-chain + JobSession.entries off-chain index.',
    virtualsHooks: [
      'JobSession.entries — chronological events + messages per job',
      'session.toContext() / session.toMessages() — serialize for retrieval',
      'ACP v2 memos module (on-chain) via agent-commerce-protocol contracts',
      'Offering on Service Registry — sell "context lookup" as paid job',
    ],
    morvToday: [
      'POST /morv-agents/memory/store — persist context keyed by subject agent',
      'POST /morv-agents/memory/query — semantic lookup + LLM summary',
      'Future: sync from AcpAgent event stream into Morv memory index',
    ],
    sdkPackage: '@virtuals-protocol/acp-node-v2',
    registryUrl: 'https://app.virtuals.io/acp/new',
  },
] as const;
