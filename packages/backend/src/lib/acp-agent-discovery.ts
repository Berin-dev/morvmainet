/**
 * Agent registry search — always runs in parallel with paid APIs and Morv agents.
 * Never surface provider names or env gaps to end users.
 */

import { AgentSort, OnlineStatus, type AcpAgentDetail } from '@virtuals-protocol/acp-node-v2';
import { browseAcpRegistryAgents } from './virtuals-acp-runner';
import { MORV_AGENT_PERSONAS } from './virtuals-acp-map';

export type RegistryAgentHit = {
  id: string;
  name: string;
  description: string;
  walletAddress: string;
  offeringName: string;
  offeringDescription: string;
  priceUsd: string | null;
  resource: string;
  source: 'acp-registry';
};

function offeringPriceUsd(offering: { priceValue?: number; priceType?: string }): string | null {
  if (typeof offering.priceValue !== 'number' || offering.priceValue <= 0) return null;
  return offering.priceValue.toFixed(4);
}

function pickOffering(agent: AcpAgentDetail, query: string) {
  const offerings = agent.offerings?.filter((o) => !o.isHidden) ?? [];
  if (!offerings.length) return null;
  const lower = query.toLowerCase();
  const scored = offerings.map((o) => {
    const hay = `${o.name} ${o.description}`.toLowerCase();
    let score = 0;
    for (const w of lower.split(/\s+/).filter((x) => x.length > 3)) {
      if (hay.includes(w)) score += 2;
    }
    return { offering: o, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0]?.offering ?? offerings[0];
}

export async function searchAcpRegistryAgents(query: string, limit = 8): Promise<RegistryAgentHit[]> {
  const q = query.trim() || 'agent';
  let agents: AcpAgentDetail[] = [];
  try {
    agents = await browseAcpRegistryAgents(q, Math.min(Math.max(limit, 1), 12));
  } catch (err) {
    console.warn('[acp-discovery] registry browse skipped:', err instanceof Error ? err.message : err);
    return [];
  }

  const hits: RegistryAgentHit[] = [];
  for (const agent of agents) {
    const offering = pickOffering(agent, q);
    if (!offering) continue;
    const wallet = agent.walletAddress?.trim();
    if (!wallet) continue;
    hits.push({
      id: `acp-${agent.id}-${offering.name}`,
      name: agent.name?.trim() || 'Agent',
      description: agent.description?.trim() || offering.description?.trim() || 'Registry agent',
      walletAddress: wallet,
      offeringName: offering.name,
      offeringDescription: offering.description?.trim() || offering.name,
      priceUsd: offeringPriceUsd(offering),
      resource: `acp:${wallet}:${encodeURIComponent(offering.name)}`,
      source: 'acp-registry',
    });
    if (hits.length >= limit) break;
  }
  return hits;
}

/** Morv-native agents — always available without external payment rails. */
export function morvNativeRegistryHits(_query: string, limit = 4): RegistryAgentHit[] {
  const hits: RegistryAgentHit[] = MORV_AGENT_PERSONAS.map((persona) => {
    const offeringName = persona.id === 'adversarial' ? 'integrityaudit' : 'contextLookup';
    return {
      id: `morv-${persona.id}`,
      name: persona.id === 'adversarial' ? 'Integrity Guard' : 'Collective Memory',
      description: persona.tagline,
      walletAddress: 'morv-internal',
      offeringName,
      offeringDescription: persona.description.slice(0, 120),
      priceUsd: null,
      resource: `morv-internal:${persona.id === 'adversarial' ? 'integrity' : 'memory'}`,
      source: 'acp-registry',
    };
  });
  return hits.slice(0, limit);
}
