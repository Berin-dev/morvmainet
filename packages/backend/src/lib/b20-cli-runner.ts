import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawn } from 'child_process';
import { createRequire } from 'module';

const require = createRequire(__filename);

const B20_HOME = process.env.MORV_B20_HOME?.trim() || path.join(os.tmpdir(), 'morv-b20-server');

function stripAnsi(text: string): string {
  return text.replace(/\u001b\[[0-9;?]*[a-zA-Z]/g, '').replace(/\u001b\][^\u0007]*\u0007/g, '');
}

function resolveB20Bin(): { cmd: string; prefixArgs: string[] } {
  const explicit = process.env.MORV_B20_CLI_PATH?.trim();
  if (explicit) return { cmd: explicit, prefixArgs: [] };

  try {
    const pkgRoot = path.dirname(require.resolve('morv-b20/package.json'));
    return { cmd: process.execPath, prefixArgs: [path.join(pkgRoot, 'bin', 'b20.js')] };
  } catch {
    return { cmd: process.platform === 'win32' ? 'npx.cmd' : 'npx', prefixArgs: ['-y', 'github:Morv-Labs/Morv-B20'] };
  }
}

export function writeB20ServerConfig(network: 'mainnet' | 'sepolia'): { home: string; hasKey: boolean } {
  fs.mkdirSync(B20_HOME, { recursive: true, mode: 0o700 });

  const rawKey =
    process.env.MORV_B20_PRIVATE_KEY?.trim() || process.env.MORV_WALLET_PRIVATE_KEY?.trim();
  const privateKey = rawKey ? (rawKey.startsWith('0x') ? rawKey : `0x${rawKey}`) : undefined;

  const rpcMainnet =
    process.env.MORV_B20_RPC_URL?.trim() ||
    process.env.BASE_RPC_URL?.trim() ||
    'https://mainnet.base.org';
  const rpcSepolia =
    process.env.MORV_B20_SEPOLIA_RPC_URL?.trim() || 'https://sepolia.base.org';

  const cfg =
    network === 'sepolia'
      ? { network: 'sepolia', rpcUrl: rpcSepolia, chainId: 84532, ...(privateKey ? { privateKey } : {}) }
      : { network: 'mainnet', rpcUrl: rpcMainnet, chainId: 8453, ...(privateKey ? { privateKey } : {}) };

  fs.writeFileSync(path.join(B20_HOME, '.morv-b20rc.json'), JSON.stringify(cfg, null, 2), {
    mode: 0o600,
  });

  return { home: B20_HOME, hasKey: Boolean(privateKey) };
}

/** Point morv-b20 loadConfig() at the server-written .morv-b20rc.json (in-process, not spawned CLI). */
export function prepareB20ServerHome(network: 'mainnet' | 'sepolia'): {
  home: string;
  hasKey: boolean;
  restore: () => void;
} {
  const { home, hasKey } = writeB20ServerConfig(network);
  const prevHome = process.env.HOME;
  const prevUser = process.env.USERPROFILE;
  process.env.HOME = home;
  process.env.USERPROFILE = home;
  return {
    home,
    hasKey,
    restore: () => {
      if (prevHome === undefined) delete process.env.HOME;
      else process.env.HOME = prevHome;
      if (prevUser === undefined) delete process.env.USERPROFILE;
      else process.env.USERPROFILE = prevUser;
    },
  };
}

export type B20CliResult = {
  ok: boolean;
  exitCode: number;
  stdout: string;
  stderr: string;
  lines: string[];
  command: string;
};

export async function runMorvB20Cli(
  argv: string[],
  network: 'mainnet' | 'sepolia' = 'mainnet',
  options?: { timeoutMs?: number; stdin?: string }
): Promise<B20CliResult> {
  const { home, hasKey } = writeB20ServerConfig(network);
  const { cmd, prefixArgs } = resolveB20Bin();
  const fullArgv = [...prefixArgs, ...argv];
  const timeoutMs = options?.timeoutMs ?? 120_000;

  const env = {
    ...process.env,
    HOME: home,
    USERPROFILE: home,
    NO_COLOR: '1',
    FORCE_COLOR: '0',
    CI: '1',
    TERM: 'dumb',
  };

  return new Promise((resolve, reject) => {
    const child = spawn(cmd, fullArgv, {
      env,
      shell: false,
      windowsHide: true,
      stdio: options?.stdin ? ['pipe', 'pipe', 'pipe'] : ['ignore', 'pipe', 'pipe'],
    });

    if (options?.stdin && child.stdin) {
      child.stdin.write(options.stdin);
      child.stdin.end();
    }

    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGTERM');
    }, timeoutMs);

    child.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      const out = stripAnsi(stdout);
      const err = stripAnsi(stderr);
      const combined = [out, err].filter(Boolean).join('\n');
      const lines = combined
        .split(/\r?\n/)
        .map((l) => l.trimEnd())
        .filter((l) => l.length > 0);

      if (timedOut) {
        lines.unshift(`[error] Command timed out after ${Math.round(timeoutMs / 1000)}s`);
      }

      if (!hasKey && argv.some((a) => ['mint', 'transfer', 'deploy', 'burn'].some((w) => a.includes(w)))) {
        lines.unshift('[warn] MORV_B20_PRIVATE_KEY not set — wallet commands may fail');
      }

      resolve({
        ok: !timedOut && code === 0,
        exitCode: timedOut ? 124 : (code ?? 1),
        stdout: out,
        stderr: err,
        lines,
        command: `morv-b20 ${argv.join(' ')}`,
      });
    });
  });
}
