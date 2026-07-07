import { one } from '../db';
import { evaluateAgentGuard, getAgentGuardPolicy, type AgentGuardResult } from './agent-guard-eval';

/** Rolling 24h spend from usage_records (USD). */
export async function getAccountDailySpendUsd(accountId: string): Promise<number> {
  const since = Math.floor(Date.now() / 1000) - 24 * 3600;
  const row = await one<{ total: string }>(
    'SELECT COALESCE(SUM(amount_usd), 0)::text AS total FROM usage_records WHERE account_id = $1 AND timestamp >= $2',
    [accountId, since]
  );
  return parseFloat(row?.total ?? '0');
}

export async function assertAgentGuardForAccount(
  accountId: string,
  pendingCostsUsd: number[]
): Promise<AgentGuardResult> {
  const dailySpentUsd = await getAccountDailySpendUsd(accountId);
  const policy = getAgentGuardPolicy();
  const result = evaluateAgentGuard(pendingCostsUsd, policy, dailySpentUsd);

  if (result.status === 'blocked') {
    throw new Error(`AgentGuard blocked: ${result.blocks.join('; ')}`);
  }

  return result;
}
