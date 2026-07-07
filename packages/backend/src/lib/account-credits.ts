import { one, run } from '../db';

export async function getCreditBalance(accountId: string): Promise<number> {
  const row = await one<{ credit_balance_usd: number }>(
    'SELECT credit_balance_usd FROM accounts WHERE id = $1',
    [accountId]
  );
  return row?.credit_balance_usd ?? 0;
}

export async function deductCredits(params: {
  accountId: string;
  amountUsd: number;
  agentId: string;
  memo: string;
}): Promise<number> {
  const { accountId, amountUsd, agentId, memo } = params;
  if (amountUsd <= 0) return getCreditBalance(accountId);

  const account = await one<{ credit_balance_usd: number }>(
    'SELECT credit_balance_usd FROM accounts WHERE id = $1',
    [accountId]
  );
  if (!account || account.credit_balance_usd < amountUsd) {
    throw new Error(
      `Insufficient credits — need $${amountUsd.toFixed(4)}, balance $${(account?.credit_balance_usd ?? 0).toFixed(2)}`
    );
  }

  const newBalance = parseFloat((account.credit_balance_usd - amountUsd).toFixed(6));
  await run('UPDATE accounts SET credit_balance_usd = $1 WHERE id = $2', [newBalance, accountId]);
  await run(
    `INSERT INTO credit_transactions (account_id, agent_id, amount_usd, type, memo, category, timestamp)
     VALUES ($1, $2, $3, 'deduct', $4, 'x402', $5)`,
    [accountId, agentId, amountUsd, memo, Date.now() / 1000]
  );
  return newBalance;
}
