/** Morv B20 launchpad deploy — deployB20Token via on-chain Morv factory stack. */

import {
  createPublicClient,
  decodeEventLog,
  encodeAbiParameters,
  http,
  keccak256,
  parseAbiParameters,
  parseEther,
  toBytes,
  type Address,
  type Hex,
} from 'viem';
import type { B20CliResult } from './b20-cli-runner';
import { fetchBerylActivation } from './b20-activation';
import {
  getB20LaunchpadStack,
  launchpadStandardPositions,
  LAUNCHPAD_TICK_IF_TOKEN0_IS_B20,
  LAUNCHPAD_TICK_SPACING,
} from './b20-launchpad-config';
import type { B20NetworkId } from './b20-network';
import { fetchServerWalletBalance, getB20Rpc, getWalletClient } from './b20-server';

export type B20LaunchpadDeployParams = {
  name: string;
  symbol: string;
  decimals?: string;
  tokenAdmin?: string;
  salt?: string;
  metadata?: string;
  image?: string;
  marketCapEth?: string;
  devBuyEth?: string;
};

const MIN_DEPLOY_ETH = 0.002;

const launchpadAbi = [
  {
    name: 'deployB20Token',
    type: 'function',
    stateMutability: 'payable',
    inputs: [
      {
        name: 'deploymentConfig',
        type: 'tuple',
        components: [
          {
            name: 'tokenConfig',
            type: 'tuple',
            components: [
              { name: 'name', type: 'string' },
              { name: 'symbol', type: 'string' },
              { name: 'salt', type: 'bytes32' },
              { name: 'decimals', type: 'uint8' },
              { name: 'tokenAdmin', type: 'address' },
              { name: 'image', type: 'string' },
              { name: 'metadata', type: 'string' },
              { name: 'context', type: 'string' },
            ],
          },
          {
            name: 'poolConfig',
            type: 'tuple',
            components: [
              { name: 'hook', type: 'address' },
              { name: 'pairedToken', type: 'address' },
              { name: 'tickIfToken0IsB20', type: 'int24' },
              { name: 'tickSpacing', type: 'int24' },
              { name: 'poolData', type: 'bytes' },
            ],
          },
          {
            name: 'lockerConfig',
            type: 'tuple',
            components: [
              { name: 'locker', type: 'address' },
              { name: 'rewardAdmins', type: 'address[]' },
              { name: 'rewardRecipients', type: 'address[]' },
              { name: 'rewardBps', type: 'uint16[]' },
              { name: 'tickLower', type: 'int24[]' },
              { name: 'tickUpper', type: 'int24[]' },
              { name: 'positionBps', type: 'uint16[]' },
              { name: 'lockerData', type: 'bytes' },
            ],
          },
          {
            name: 'mevModuleConfig',
            type: 'tuple',
            components: [
              { name: 'mevModule', type: 'address' },
              { name: 'mevModuleData', type: 'bytes' },
            ],
          },
          {
            name: 'extensionConfigs',
            type: 'tuple[]',
            components: [
              { name: 'extension', type: 'address' },
              { name: 'msgValue', type: 'uint256' },
              { name: 'extensionBps', type: 'uint16' },
              { name: 'extensionData', type: 'bytes' },
            ],
          },
        ],
      },
    ],
    outputs: [{ name: 'tokenAddress', type: 'address' }],
  },
] as const;

const tokenCreatedAbi = [
  {
    type: 'event',
    name: 'TokenCreated',
    inputs: [
      { name: 'msgSender', type: 'address', indexed: true },
      { name: 'tokenAddress', type: 'address', indexed: true },
      { name: 'tokenAdmin', type: 'address', indexed: false },
    ],
  },
] as const;

function explorerTx(hash: string, chainId: number): string {
  const base = chainId === 8453 ? 'https://basescan.org' : 'https://sepolia.basescan.org';
  return `${base}/tx/${hash}`;
}

function parseSalt(input: string): Hex {
  const trimmed = input.trim();
  if (/^0x[0-9a-fA-F]{64}$/.test(trimmed)) return trimmed as Hex;
  return keccak256(toBytes(trimmed || `morv-launchpad-${Date.now()}`));
}

function marketCapToTick(eth: string): number {
  const n = Number(eth);
  if (n === 5) return -231_000;
  if (n === 20) return -229_800;
  if (n === 1) return -232_000;
  return LAUNCHPAD_TICK_IF_TOKEN0_IS_B20;
}

export async function runMorvB20LaunchpadDeploy(
  params: B20LaunchpadDeployParams,
  network: B20NetworkId
): Promise<B20CliResult & { token?: string; txHash?: string; error?: string }> {
  const command = `morv launchpad deploy # ${network}`;
  const lines: string[] = [];

  const stack = getB20LaunchpadStack(network);
  if (!stack) {
    const msg =
      network === 'mainnet'
        ? 'Launchpad stack not configured for mainnet.'
        : 'Launchpad not deployed on Sepolia — set MORV_B20_LAUNCHPAD_FACTORY_SEPOLIA (and hook/locker) or use simple morv-b20 deploy.';
    return { ok: false, exitCode: 1, stdout: '', stderr: msg, lines: [msg], command, error: msg };
  }

  try {
    const wallet = await fetchServerWalletBalance(network);
    if (!wallet.configured) {
      const msg = 'MORV_B20_PRIVATE_KEY not set on morv-api.';
      return { ok: false, exitCode: 1, stdout: '', stderr: msg, lines: [msg], command, error: msg };
    }

    const eth = Number(wallet.eth);
    if (!Number.isFinite(eth) || eth < MIN_DEPLOY_ETH) {
      const msg = `Server wallet needs at least ~${MIN_DEPLOY_ETH} ETH on ${network} for launchpad deploy gas.`;
      lines.push(`Wallet ${wallet.address} · ${wallet.eth} ETH`);
      return { ok: false, exitCode: 1, stdout: lines.join('\n'), stderr: msg, lines, command, error: msg };
    }

    const activation = await fetchBerylActivation(network);
    if (!activation.berylLive) {
      const msg =
        'Beryl/B20 is not live on this network yet. Wait for mainnet activation (July 8 2026 18:00 UTC) or use Sepolia.';
      lines.push(msg);
      return { ok: false, exitCode: 1, stdout: lines.join('\n'), stderr: '', lines, command, error: msg };
    }

    const name = params.name.trim();
    const symbol = params.symbol.trim();
    if (!name || !symbol) {
      const msg = 'Token name and symbol are required.';
      return { ok: false, exitCode: 1, stdout: '', stderr: msg, lines: [msg], command, error: msg };
    }

    const decimals = Number(params.decimals?.trim() || '18');
    if (!Number.isInteger(decimals) || decimals < 6 || decimals > 18) {
      const msg = 'Decimals must be an integer from 6 to 18.';
      return { ok: false, exitCode: 1, stdout: '', stderr: msg, lines: [msg], command, error: msg };
    }

    const deployer = wallet.address as Address;
    const tokenAdmin = (params.tokenAdmin?.trim() || deployer) as Address;
    const salt = parseSalt(params.salt ?? `morv-launchpad-${Date.now()}`);
    const tickIfToken0IsB20 = marketCapToTick(params.marketCapEth?.trim() || '10');
    const positions = launchpadStandardPositions();

    const devBuyEth = params.devBuyEth?.trim() ? params.devBuyEth.trim() : '';
    const devBuyWei = devBuyEth ? parseEther(devBuyEth) : 0n;

    const extensionConfigs: {
      extension: Address;
      msgValue: bigint;
      extensionBps: number;
      extensionData: Hex;
    }[] = [];

    if (devBuyWei > 0n) {
      const devBuyData = encodeAbiParameters(parseAbiParameters('uint256 minAmountOut, address recipient'), [
        0n,
        tokenAdmin,
      ]);
      extensionConfigs.push({
        extension: stack.devBuy,
        msgValue: devBuyWei,
        extensionBps: 500,
        extensionData: devBuyData as Hex,
      });
    }

    const deploymentConfig = {
      tokenConfig: {
        name,
        symbol,
        salt,
        decimals,
        tokenAdmin,
        image: params.image?.trim() ?? '',
        metadata: params.metadata?.trim() ?? '',
        context: 'morv-launchpad',
      },
      poolConfig: {
        hook: stack.hook,
        pairedToken: stack.weth,
        tickIfToken0IsB20,
        tickSpacing: LAUNCHPAD_TICK_SPACING,
        poolData: '0x' as Hex,
      },
      lockerConfig: {
        locker: stack.locker,
        rewardAdmins: [tokenAdmin],
        rewardRecipients: [tokenAdmin],
        rewardBps: [10_000],
        tickLower: positions.tickLower,
        tickUpper: positions.tickUpper,
        positionBps: [...positions.positionBps],
        lockerData: '0x' as Hex,
      },
      mevModuleConfig: {
        mevModule: stack.mevModule,
        mevModuleData: '0x' as Hex,
      },
      extensionConfigs,
    };

    const value = devBuyWei;

    lines.push(`Launchpad factory ${stack.factory}`);
    lines.push(`${name} (${symbol}) · admin ${tokenAdmin}`);
    lines.push(`Pool ~${params.marketCapEth?.trim() || '10'} ETH mcap · tick ${tickIfToken0IsB20}`);
    if (devBuyWei > 0n) lines.push(`Dev buy ${devBuyEth} ETH`);

    const walletClient = getWalletClient(network);
    if (!walletClient) {
      const msg = 'Wallet client unavailable.';
      return { ok: false, exitCode: 1, stdout: '', stderr: msg, lines: [msg], command, error: msg };
    }

    const { chain, url } = getB20Rpc(network);
    const publicClient = createPublicClient({ chain, transport: http(url) });

    const { request } = await publicClient.simulateContract({
      address: stack.factory,
      abi: launchpadAbi,
      functionName: 'deployB20Token',
      args: [deploymentConfig],
      account: deployer,
      value,
    });

    lines.push('Sending deployB20Token…');
    const txHash = await walletClient.writeContract(request);
    lines.push(`Tx submitted: ${txHash}`);

    const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash });
    let token: Address | undefined;

    for (const log of receipt.logs) {
      try {
        const decoded = decodeEventLog({ abi: tokenCreatedAbi, data: log.data, topics: log.topics });
        if (decoded.eventName === 'TokenCreated') {
          token = decoded.args.tokenAddress as Address;
          break;
        }
      } catch {
        // not our event
      }
    }

    if (!token) {
      const msg = 'Launchpad tx confirmed but TokenCreated event not found — check explorer.';
      lines.push(msg);
      lines.push(`Tx: ${explorerTx(txHash, chain.id)}`);
      return {
        ok: false,
        exitCode: 1,
        stdout: lines.join('\n'),
        stderr: msg,
        lines,
        command,
        txHash,
        error: msg,
      };
    }

    lines.push(`Token: ${token}`);
    lines.push(`Tx: ${explorerTx(txHash, chain.id)}`);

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
    const msg = short.includes('B20NotActivated')
      ? 'B20 not activated on this network yet.'
      : short.includes('insufficient funds')
        ? `Launchpad deploy failed — fund server wallet on ${network}.`
        : `Launchpad deploy failed: ${short}`;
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
  }
}
