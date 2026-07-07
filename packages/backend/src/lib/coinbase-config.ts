import fs from 'fs';
import os from 'os';
import path from 'path';

export type CoinbaseKeyConfig = {
  keyName: string;
  privateKey: string;
  keyFilePath: string;
};

const COINBASE_HOME =
  process.env.COINBASE_CLI_HOME?.trim() || path.join(os.tmpdir(), 'morv-coinbase-cli');

export function isCoinbaseConfigured(): boolean {
  return resolveCoinbaseKey() !== null;
}

export function resolveCoinbaseKey(): CoinbaseKeyConfig | null {
  const keyFile = process.env.CDP_API_KEY_FILE?.trim();
  if (keyFile && fs.existsSync(keyFile)) {
    try {
      const raw = JSON.parse(fs.readFileSync(keyFile, 'utf8')) as {
        name?: string;
        privateKey?: string;
      };
      if (raw.name && raw.privateKey) {
        return { keyName: raw.name, privateKey: raw.privateKey, keyFilePath: keyFile };
      }
    } catch {
      /* fall through */
    }
  }

  const keyName = process.env.CDP_API_KEY_NAME?.trim();
  const privateKey = process.env.CDP_API_KEY_PRIVATE_KEY?.trim();
  if (keyName && privateKey) {
    fs.mkdirSync(COINBASE_HOME, { recursive: true, mode: 0o700 });
    const keyFilePath = path.join(COINBASE_HOME, 'cdp_api_key.json');
    fs.writeFileSync(
      keyFilePath,
      JSON.stringify({ name: keyName, privateKey }, null, 2),
      { mode: 0o600 }
    );
    return { keyName, privateKey, keyFilePath };
  }

  return null;
}

export function coinbaseCliEnv(): NodeJS.ProcessEnv {
  const key = resolveCoinbaseKey();
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    NO_COLOR: '1',
    FORCE_COLOR: '0',
  };
  if (key) {
    env.CDP_API_KEY_FILE = key.keyFilePath;
    env.COINBASE_HOME = COINBASE_HOME;
  }
  return env;
}

/** Trading operations require explicit opt-in + stricter per-tx cap. */
export function getTradePerTxLimitUsd(): number {
  const raw = parseFloat(process.env.MORV_AGENTGUARD_TRADE_PER_TX_USD ?? '5');
  return Number.isFinite(raw) && raw > 0 ? raw : 5;
}

export const COINBASE_TRADE_ACTIONS = new Set([
  'orders_create',
  'orders_cancel',
  'convert_execute',
  'transfer',
]);
