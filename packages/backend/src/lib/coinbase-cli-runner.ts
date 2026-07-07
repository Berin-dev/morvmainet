import { spawn } from 'child_process';
import { coinbaseCliEnv, isCoinbaseConfigured } from './coinbase-config';

function stripAnsi(text: string): string {
  return text.replace(/\u001b\[[0-9;?]*[a-zA-Z]/g, '').replace(/\u001b\][^\u0007]*\u0007/g, '');
}

function resolveCoinbaseBin(): { cmd: string; prefixArgs: string[] } {
  const explicit = process.env.COINBASE_CLI_PATH?.trim();
  if (explicit) return { cmd: explicit, prefixArgs: [] };
  return {
    cmd: process.platform === 'win32' ? 'npx.cmd' : 'npx',
    prefixArgs: ['-y', '@coinbase/coinbase-cli'],
  };
}

export type CoinbaseCliResult = {
  ok: boolean;
  exitCode: number;
  stdout: string;
  stderr: string;
  data: unknown;
  command: string;
};

function parseCliJson(stdout: string): unknown {
  const cleaned = stripAnsi(stdout).trim();
  if (!cleaned) return null;
  try {
    return JSON.parse(cleaned);
  } catch {
    const jsonMatch = cleaned.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
    if (jsonMatch) {
      try {
        return JSON.parse(jsonMatch[0]);
      } catch {
        return cleaned;
      }
    }
    return cleaned;
  }
}

export async function runCoinbaseCli(
  argv: string[],
  options?: { timeoutMs?: number; requireKey?: boolean }
): Promise<CoinbaseCliResult> {
  if (options?.requireKey !== false && !isCoinbaseConfigured()) {
    return {
      ok: false,
      exitCode: 1,
      stdout: '',
      stderr: 'CDP API key not configured',
      data: null,
      command: 'coinbase (no key)',
    };
  }

  const { cmd, prefixArgs } = resolveCoinbaseBin();
  const fullArgv = [...prefixArgs, ...argv, '--json'];
  const timeoutMs = options?.timeoutMs ?? 60_000;

  return new Promise((resolve) => {
    const child = spawn(cmd, fullArgv, {
      env: coinbaseCliEnv(),
      windowsHide: true,
    });

    let stdout = '';
    let stderr = '';
    let killed = false;

    const timer = setTimeout(() => {
      killed = true;
      child.kill('SIGTERM');
    }, timeoutMs);

    child.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });

    child.on('close', (code) => {
      clearTimeout(timer);
      const exitCode = killed ? 124 : (code ?? 1);
      const data = parseCliJson(stdout);
      resolve({
        ok: exitCode === 0,
        exitCode,
        stdout: stripAnsi(stdout),
        stderr: stripAnsi(stderr),
        data,
        command: [cmd, ...fullArgv].join(' '),
      });
    });

    child.on('error', (err) => {
      clearTimeout(timer);
      resolve({
        ok: false,
        exitCode: 1,
        stdout: '',
        stderr: err.message,
        data: null,
        command: [cmd, ...fullArgv].join(' '),
      });
    });
  });
}

export async function coinbaseTradeAction(
  action: string,
  args: Record<string, unknown>
): Promise<CoinbaseCliResult> {
  const argv: string[] = [];

  switch (action) {
    case 'orders_preview':
      argv.push('orders', 'preview', '--product-id', String(args.product_id ?? args.productId ?? 'BTC-USD'));
      if (args.side) argv.push('--side', String(args.side));
      if (args.size) argv.push('--size', String(args.size));
      if (args.funds) argv.push('--funds', String(args.funds));
      break;
    case 'orders_create':
      argv.push('orders', 'create', '--product-id', String(args.product_id ?? args.productId ?? 'BTC-USD'));
      if (args.side) argv.push('--side', String(args.side));
      if (args.size) argv.push('--size', String(args.size));
      if (args.funds) argv.push('--funds', String(args.funds));
      if (args.order_configuration) {
        argv.push('--order-configuration', JSON.stringify(args.order_configuration));
      }
      break;
    case 'orders_cancel':
      argv.push('orders', 'cancel', '--order-id', String(args.order_id ?? args.orderId));
      break;
    case 'convert_quote':
      argv.push('convert', 'quote', '--from', String(args.from ?? 'BTC'), '--to', String(args.to ?? 'USDC'));
      if (args.amount) argv.push('--amount', String(args.amount));
      break;
    case 'convert_execute':
      argv.push('convert', 'execute', '--quote-id', String(args.quote_id ?? args.quoteId));
      break;
    case 'transfer':
      argv.push('transfer', '--amount', String(args.amount), '--currency', String(args.currency ?? 'USDC'));
      if (args.to) argv.push('--to', String(args.to));
      break;
    case 'portfolios_list':
      argv.push('portfolios', 'list');
      break;
    case 'balance':
      argv.push('accounts', 'list');
      break;
    default:
      return {
        ok: false,
        exitCode: 1,
        stdout: '',
        stderr: `Unknown trade action: ${action}`,
        data: null,
        command: action,
      };
  }

  return runCoinbaseCli(argv, { requireKey: true, timeoutMs: 90_000 });
}
