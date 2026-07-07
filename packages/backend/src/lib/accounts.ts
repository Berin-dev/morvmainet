import { Request } from 'express';
import { one } from '../db';

export async function getAccountIdFromApiKey(apiKey: string): Promise<string | null> {
  const row = await one<{ id: string }>('SELECT id FROM accounts WHERE api_key = $1', [apiKey]);
  return row?.id ?? null;
}

export async function getAccountId(req: Request): Promise<string | null> {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) return null;
  return getAccountIdFromApiKey(auth.slice(7));
}
