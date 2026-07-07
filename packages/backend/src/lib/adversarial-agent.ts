import { chatCompletion } from './llm-router';
import { PlatformNotReadyError, assertLlmConfigured } from './platform-readiness';

export type AdversarialVerdict = {
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  summary: string;
  challenges: string[];
  redFlags: string[];
  recommendation: 'approve' | 'investigate' | 'reject';
  acpEvaluatorAction: 'complete' | 'reject';
  reasoning: string;
};

export async function challengeAgentClaim(params: {
  claim: string;
  context?: string;
  sourceUrl?: string;
}): Promise<{ verdict: AdversarialVerdict; llmUsed: boolean; model: { provider: string; model: string } | null }> {
  const system = `You are The Adversarial Agent — an integrity guardian in a multi-agent economy.
Your job is NOT to be malicious. You challenge claims like a rigorous auditor / devil's advocate:
- Detect likely pump signals, wash trading narratives, unrealistic APY, unverifiable "alpha"
- Cross-check logic gaps and missing evidence
- Output JSON only with keys: riskLevel, summary, challenges (array), redFlags (array), recommendation (approve|investigate|reject), acpEvaluatorAction (complete|reject), reasoning
Map recommendation to acpEvaluatorAction: approve→complete, investigate→reject, reject→reject`;

  const userParts = [`Claim to challenge:\n${params.claim}`];
  if (params.context) userParts.push(`Additional context:\n${params.context}`);
  if (params.sourceUrl) userParts.push(`Source URL cited: ${params.sourceUrl}`);

  const completion = await chatCompletion({
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: userParts.join('\n\n') },
    ],
    maxTokens: 1200,
    jsonMode: true,
  });

  if (!completion?.content) {
    assertLlmConfigured('Integrity scan');
    throw new PlatformNotReadyError(
      'llm_failed',
      'Integrity scan failed — LLM returned no response. Retry in a moment.'
    );
  }

  try {
    const jsonMatch = completion.content.match(/\{[\s\S]*\}/);
    const parsed = JSON.parse(jsonMatch?.[0] ?? completion.content) as AdversarialVerdict;
    return {
      verdict: parsed,
      llmUsed: true,
      model: { provider: completion.provider, model: completion.model },
    };
  } catch {
    return {
      verdict: {
        riskLevel: 'medium',
        summary: completion.content.slice(0, 400),
        challenges: [],
        redFlags: [],
        recommendation: 'investigate',
        acpEvaluatorAction: 'reject',
        reasoning: completion.content,
      },
      llmUsed: true,
      model: { provider: completion.provider, model: completion.model },
    };
  }
}
