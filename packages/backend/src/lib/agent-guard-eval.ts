export type AgentGuardPolicy = {
  dailyLimitUsd: number;
  perTxLimitUsd: number;
  autoPause: boolean;
};

export type AgentGuardResult = {
  status: 'approved' | 'blocked';
  policy: AgentGuardPolicy;
  checksPassed: number;
  checksFailed: number;
  blocks: string[];
  estimatedSpendUsd: number;
  dailySpentUsd: number;
  pendingUsd: number;
};

export function getAgentGuardPolicy(): AgentGuardPolicy {
  const daily = parseFloat(process.env.MORV_AGENTGUARD_DAILY_USD ?? '50');
  const perTx = parseFloat(process.env.MORV_AGENTGUARD_PER_TX_USD ?? '10');
  return {
    dailyLimitUsd: Number.isFinite(daily) && daily > 0 ? daily : 50,
    perTxLimitUsd: Number.isFinite(perTx) && perTx > 0 ? perTx : 10,
    autoPause: process.env.MORV_AGENTGUARD_AUTO_PAUSE !== 'false',
  };
}

export function evaluateAgentGuard(
  toolCostsUsd: number[],
  policy: AgentGuardPolicy = getAgentGuardPolicy(),
  dailySpentUsd = 0
): AgentGuardResult {
  const blocks: string[] = [];
  let checksPassed = 0;
  let checksFailed = 0;
  const pendingUsd = parseFloat(toolCostsUsd.reduce((a, b) => a + b, 0).toFixed(4));
  const estimatedSpendUsd = parseFloat((dailySpentUsd + pendingUsd).toFixed(4));

  for (const cost of toolCostsUsd) {
    if (cost > policy.perTxLimitUsd) {
      checksFailed += 1;
      blocks.push(`Per-tx limit $${policy.perTxLimitUsd} exceeded ($${cost.toFixed(4)} tool call)`);
    } else {
      checksPassed += 1;
    }
  }

  if (estimatedSpendUsd > policy.dailyLimitUsd) {
    checksFailed += 1;
    blocks.push(
      `Daily limit $${policy.dailyLimitUsd} exceeded ($${estimatedSpendUsd.toFixed(4)} incl. $${dailySpentUsd.toFixed(4)} spent last 24h)`
    );
  } else {
    checksPassed += 1;
  }

  return {
    status: blocks.length ? 'blocked' : 'approved',
    policy,
    checksPassed,
    checksFailed,
    blocks,
    estimatedSpendUsd,
    dailySpentUsd: parseFloat(dailySpentUsd.toFixed(4)),
    pendingUsd,
  };
}
