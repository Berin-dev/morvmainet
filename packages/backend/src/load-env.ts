/**
 * Load repo-root .env for local dev (Railway injects vars directly in production).
 */
import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';

function parseEnvFile(content: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

const candidates = [
  resolve(process.cwd(), '.env'),
  resolve(process.cwd(), '../../.env'),
  resolve(__dirname, '../../../.env'),
];

for (const file of candidates) {
  if (!existsSync(file)) continue;
  const vars = parseEnvFile(readFileSync(file, 'utf8'));
  for (const [key, val] of Object.entries(vars)) {
    if (process.env[key] === undefined) process.env[key] = val;
  }
  console.log(`[Morv Backend] loaded env from ${file}`);
  break;
}
