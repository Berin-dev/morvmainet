/** Non-interactive B20 deploy via morv-b20 libs (no inquirer stdin). */

import { createRequire } from 'module';
import path from 'path';
import { pathToFileURL } from 'url';
import type { B20CliResult } from './b20-cli-runner';
import { prepareB20ServerHome } from './b20-cli-runner';
import { fetchServerWalletBalance } from './b20-server';

const require = createRequire(__filename);

export type B20DeployParams = {
  variant: 'asset' | 'stablecoin';
  name: string;
  symbol: string;
  decimals?: string;
  currency?: string;
  initialAdmin?: string;
  supplyCap?: string;
  minter?: string;
  salt: string;
};

export type B20DeployResult = B20CliResult & {
  token?: string;
  txHash?: string;
  error?: string;
};

const MIN_DEPLOY_ETH = 0.00005;

function morvB20Import<T>(subpath: string): Promise<T> {
  const pkgRoot = path.dirname(require.resolve('morv-b20/package.json'));
  return import(pathToFileURL(path.join(pkgRoot, subpath)).href) as Promise<T>;
}

function explorerTx(hash: string, chainId: number): string {
  const base = chainId === 8453 ? 'https://basescan.org' : 'https://sepolia.basescan.org';
  return `${base}/tx/${hash}`;
}

export async function runMorvB20Deploy(
  params: B20DeployParams,
  network: 'mainnet' | 'sepolia'
): Promise<B20DeployResult> {
  const command = `morv-b20 deploy # ${network}`;
  const lines: string[] = [];

  const b20Home = prepareB20ServerHome(network);

  try {
    const wallet = await fetchServerWalletBalance(network);
    if (!wallet.configured) {
      const msg = 'MORV_B20_PRIVATE_KEY not set on morv-api.';
      return { ok: false, exitCode: 1, stdout: '', stderr: msg, lines: [msg], command, error: msg };
    }

    const eth = Number(wallet.eth);
    if (!Number.isFinite(eth) || eth < MIN_DEPLOY_ETH) {
      const msg = `Server wallet ${wallet.address} has ${wallet.eth} ETH — need at least ~${MIN_DEPLOY_ETH} ETH on ${network} for deploy gas.`;
      lines.push(msg);
      return { ok: false, exitCode: 1, stdout: '', stderr: msg, lines, command, error: msg };
    }

    lines.push(`Deployer ${wallet.address} · ${wallet.eth} ETH · ${wallet.network}`);

    const { loadConfig, requireSigner } = await morvB20Import<typeof import('morv-b20/src/lib/config.js')>(
      'src/lib/config.js'
    );
    const { B20_VARIANT, MAX_SUPPLY_CAP } = await morvB20Import<
      typeof import('morv-b20/src/lib/constants.js')
    >('src/lib/constants.js');
    const { fetchStatus } = await morvB20Import<typeof import('morv-b20/src/commands/status.js')>(
      'src/commands/status.js'
    );
    const {
      buildRoleGrantInitCalls,
      encodeAssetCreateParams,
      encodeStablecoinCreateParams,
      encodeUpdateSupplyCap,
      parseSalt,
      parseSupplyCapInput,
    } = await morvB20Import<typeof import('morv-b20/src/lib/encoding.js')>('src/lib/encoding.js');
    const { getFactory, getProvider, getSigner, parseB20Created } = await morvB20Import<
      typeof import('morv-b20/src/lib/contracts.js')
    >('src/lib/contracts.js');
    const { ethers } = await import('ethers');

    const cfg = loadConfig();
    const net = requireSigner(cfg);

    const chainStatus = await fetchStatus(cfg);
    if (!chainStatus.berylLive) {
      const msg =
        'Beryl/B20 is not live on this network yet. Use Base Sepolia for testing, or wait for mainnet activation.';
      lines.push(msg);
      return { ok: false, exitCode: 1, stdout: lines.join('\n'), stderr: '', lines, command, error: msg };
    }

    const variantKey = params.variant === 'stablecoin' ? 'stablecoin' : 'asset';
    const name = params.name.trim();
    const symbol = params.symbol.trim();
    if (!name || !symbol) {
      const msg = 'Token name and symbol are required.';
      lines.push(msg);
      return { ok: false, exitCode: 1, stdout: '', stderr: msg, lines, command, error: msg };
    }

    let decimals = 18;
    let currency = 'USD';
    if (variantKey === 'asset') {
      decimals = Number(params.decimals?.trim() || '18');
      if (!Number.isInteger(decimals) || decimals < 6 || decimals > 18) {
        const msg = 'Asset decimals must be an integer from 6 to 18.';
        lines.push(msg);
        return { ok: false, exitCode: 1, stdout: '', stderr: msg, lines, command, error: msg };
      }
    } else {
      currency = (params.currency?.trim() || 'USD').toUpperCase();
      if (!/^[A-Z]+$/.test(currency)) {
        const msg = 'Stablecoin currency must be uppercase A–Z only (e.g. USD).';
        lines.push(msg);
        return { ok: false, exitCode: 1, stdout: '', stderr: msg, lines, command, error: msg };
      }
      decimals = 6;
    }

    const initialAdmin = params.initialAdmin?.trim()
      ? ethers.getAddress(params.initialAdmin.trim())
      : ethers.ZeroAddress;
    const salt = parseSalt(params.salt?.trim() || `morv-b20-${Date.now()}`);

    const variant = variantKey === 'asset' ? B20_VARIANT.ASSET : B20_VARIANT.STABLECOIN;
    const createParams =
      variantKey === 'asset'
        ? encodeAssetCreateParams(name, symbol, initialAdmin, decimals)
        : encodeStablecoinCreateParams(name, symbol, initialAdmin, currency);

    const initCalls: string[] = [];
    const cap = parseSupplyCapInput(params.supplyCap ?? '', decimals);
    if (cap !== MAX_SUPPLY_CAP) initCalls.push(encodeUpdateSupplyCap(cap));

    if (params.minter?.trim()) {
      initCalls.push(
        ...buildRoleGrantInitCalls({ MINT_ROLE: ethers.getAddress(params.minter.trim()) })
      );
    }

    const provider = getProvider(net.rpcUrl, net.chainId);
    const signer = getSigner(cfg.privateKey, provider);
    const factory = getFactory(signer);
    const deployer = await signer.getAddress();

    lines.push(`Variant ${variantKey} · ${name} (${symbol}) · ${initCalls.length} init call(s)`);

    let predicted: string;
    try {
      predicted = await factory.getB20Address(variant, deployer, salt);
      lines.push(`Predicted address: ${predicted}`);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'B20 factory unreachable. Run morv-b20 status to verify Beryl activation.';
      lines.push(`Address prediction failed: ${msg}`);
      return { ok: false, exitCode: 1, stdout: lines.join('\n'), stderr: '', lines, command, error: msg };
    }

    lines.push('Sending createB20 transaction…');
    const tx = await factory.createB20(variant, salt, createParams, initCalls);
    lines.push(`Tx submitted: ${tx.hash}`);
    lines.push('Waiting for confirmation…');

    const receipt = await tx.wait();
    const token = parseB20Created(receipt, factory) || predicted;
    const txHash = receipt?.hash ?? tx.hash;

    lines.push(`Deployed: ${token}`);
    lines.push(`Tx: ${explorerTx(txHash, net.chainId)}`);

    return {
      ok: true,
      exitCode: 0,
      stdout: lines.join('\n'),
      stderr: '',
      lines,
      command,
      token,
      txHash,
    };
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    const short =
      err && typeof err === 'object' && 'shortMessage' in err
        ? String((err as { shortMessage?: string }).shortMessage)
        : raw;
    const msg = short.includes('insufficient funds')
      ? `Deploy failed — server wallet needs more ETH on ${network} for gas.`
      : short.includes('Private key not configured')
        ? 'Deploy failed — server wallet key not loaded. Check MORV_B20_PRIVATE_KEY on morv-api and redeploy.'
        : `Deploy failed: ${short}`;
    lines.push(msg);
    return {
      ok: false,
      exitCode: 1,
      stdout: lines.join('\n'),
      stderr: short,
      lines,
      command,
      error: msg,
    };
  } finally {
    b20Home.restore();
  }
}

/** @deprecated stdin deploy — inquirer list prompts do not work in CI/pipe mode */
export function buildDeployStdin(params: B20DeployParams): string {
  const lines: string[] = [params.variant, params.name.trim(), params.symbol.trim()];
  if (params.variant === 'asset') {
    lines.push(params.decimals?.trim() || '18');
  } else {
    lines.push((params.currency?.trim() || 'USD').toUpperCase());
  }
  lines.push(params.initialAdmin?.trim() ?? '');
  lines.push(params.supplyCap?.trim() ?? '');
  lines.push(params.minter?.trim() ?? '');
  lines.push('n');
  lines.push(params.salt.trim() || `morv-b20-${Date.now()}`);
  lines.push('y');
  return `${lines.join('\n')}\n`;
}
