import { Router, Request, Response } from 'express';
import { fetchBerylActivation, resolveDefaultB20Network } from '../lib/b20-activation';
import { fetchServerWalletBalance } from '../lib/b20-server';
import {
  B20_CLI_COMMANDS,
  B20_COMMAND_CATEGORIES,
  buildArgv,
  findB20Command,
  formatMorvB20Command,
} from '../lib/b20-commands';
import { B20_NETWORKS, defaultB20Network, enrichB20Networks } from '../lib/b20-network';
import { getB20LaunchpadStack } from '../lib/b20-launchpad-config';
import { B20_GUIDED_ACTIONS, B20_GUIDED_CATEGORIES, B20_GUIDED_PHASES } from '../lib/b20-guided';
import { runMorvB20Cli } from '../lib/b20-cli-runner';
import type { B20DeployParams } from '../lib/b20-deploy';
import type { B20LaunchpadDeployParams } from '../lib/b20-launchpad-deploy';
import { listB20Launches, getB20Launch, upsertB20Launch } from '../lib/b20-launch-store';
import { syncB20LaunchesFromChain } from '../lib/b20-launch-indexer';
import { resolveAddressProfile } from '../lib/b20-identity';
import { fetchTokenMarketStats, formatUsd, formatPct, timeAgo } from '../lib/b20-market';

const router = Router();

function parseNetwork(
  raw: unknown,
  fallback?: 'mainnet' | 'sepolia'
): 'mainnet' | 'sepolia' {
  if (raw === 'mainnet') return 'mainnet';
  if (raw === 'sepolia') return 'sepolia';
  return fallback ?? defaultB20Network();
}

router.get('/networks', async (_req: Request, res: Response) => {
  try {
    const [mainnetLive, sepoliaLive, defaultNet] = await Promise.all([
      fetchBerylActivation('mainnet'),
      fetchBerylActivation('sepolia'),
      resolveDefaultB20Network(),
    ]);

    res.json({
      default: defaultNet,
      networks: enrichB20Networks({
        mainnet: mainnetLive,
        sepolia: sepoliaLive,
        default: defaultNet,
      }),
      activation: {
        mainnet: mainnetLive,
        sepolia: sepoliaLive,
      },
      repo: 'https://github.com/Morv-Labs/Morv-B20',
      launchpadRepo: 'https://github.com/Morv-Labs/morv/tree/main/contracts',
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.get('/launchpad', (req: Request, res: Response) => {
  const net = parseNetwork(req.query.network);
  const stack = getB20LaunchpadStack(net);
  res.json({
    network: net,
    deployed: stack !== null,
    stack,
    factory: stack?.factory ?? null,
  });
});

router.post('/tokens/sync', async (req: Request, res: Response) => {
  const net = parseNetwork(req.body?.network ?? req.query.network);
  try {
    const result = await syncB20LaunchesFromChain(net);
    res.json({ ok: true, network: net, ...result });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.get('/tokens', async (req: Request, res: Response) => {
  const net = parseNetwork(req.query.network);
  const q = typeof req.query.q === 'string' ? req.query.q : undefined;
  const limit = req.query.limit ? Number(req.query.limit) : 50;
  const offset = req.query.offset ? Number(req.query.offset) : 0;
  const sync = req.query.sync === '1' || req.query.sync === 'true';

  try {
    if (sync) await syncB20LaunchesFromChain(net);
    const rows = await listB20Launches({ network: net, q, limit, offset });

    const tokens = await Promise.all(
      rows.map(async (row) => {
        const market = await fetchTokenMarketStats(row.token_address);
        return {
          address: row.token_address,
          name: row.token_name,
          symbol: row.token_symbol,
          image: row.token_image,
          context: row.token_context,
          createdAt: row.created_at,
          createdAgo: timeAgo(row.created_at),
          launcher: row.launcher_address,
          feeRecipient: row.fee_recipient ?? row.token_admin,
          txHash: row.tx_hash,
          market: market
            ? {
                priceUsd: market.priceUsd,
                priceChange1h: market.priceChange.h1,
                priceChange6h: market.priceChange.h6,
                priceChange24h: market.priceChange.h24,
                volume24h: market.volume24h,
                marketCap: market.marketCap,
                txns24h: market.txns24h,
                dexUrl: market.dexUrl,
                geckoUrl: market.geckoUrl,
              }
            : null,
        };
      })
    );

    res.json({ network: net, count: tokens.length, tokens });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.get('/tokens/:address', async (req: Request, res: Response) => {
  const net = parseNetwork(req.query.network);
  const address = String(req.params.address ?? '').trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
    res.status(400).json({ error: 'Invalid token address' });
    return;
  }

  try {
    let row = await getB20Launch(address);
    if (!row) {
      await syncB20LaunchesFromChain(net);
      row = await getB20Launch(address);
    }

    const market = await fetchTokenMarketStats(address);
    const launcherProfile = await resolveAddressProfile(
      row?.launcher_address ?? address,
      row,
      'launcher'
    );
    const feeAddress = row?.fee_recipient ?? row?.token_admin ?? row?.launcher_address ?? address;
    const feeProfile = await resolveAddressProfile(feeAddress, row, 'fee');

    res.json({
      network: net,
      found: Boolean(row),
      token: row
        ? {
            address: row.token_address,
            name: row.token_name,
            symbol: row.token_symbol,
            image: row.token_image,
            metadata: row.token_metadata,
            context: row.token_context,
            createdAt: row.created_at,
            createdAgo: timeAgo(row.created_at),
            txHash: row.tx_hash,
            factory: row.factory_address,
            poolHook: row.pool_hook,
            pairedToken: row.paired_token,
          }
        : { address: address.toLowerCase() },
      launcher: {
        address: row?.launcher_address ?? null,
        profile: launcherProfile,
      },
      feeRecipient: {
        address: feeAddress,
        profile: feeProfile,
      },
      market: market
        ? {
            ...market,
            formatted: {
              marketCap: formatUsd(market.marketCap),
              volume24h: formatUsd(market.volume24h),
              priceUsd: market.priceUsd != null ? formatUsd(market.priceUsd) : '—',
              change1h: formatPct(market.priceChange.h1),
              change6h: formatPct(market.priceChange.h6),
              change24h: formatPct(market.priceChange.h24),
            },
          }
        : null,
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.get('/commands', (_req: Request, res: Response) => {
  res.json({
    cli: 'morv-b20@1.1.0',
    repo: 'https://github.com/Morv-Labs/Morv-B20',
    categories: B20_COMMAND_CATEGORIES,
    commands: B20_CLI_COMMANDS,
    defaultNetwork: defaultB20Network(),
  });
});

router.get('/wallet', async (req: Request, res: Response) => {
  const net = parseNetwork(req.query.network);
  const [wallet, activation] = await Promise.all([fetchServerWalletBalance(net), fetchBerylActivation(net)]);
  res.json({
    configured: wallet.configured,
    network: net,
    beryl: activation.berylLive ? 'live' : B20_NETWORKS[net].berylStatus,
    berylLive: activation.berylLive,
    wallet: wallet.configured
      ? { address: wallet.address, eth: wallet.eth, chainId: wallet.chainId, network: wallet.network }
      : null,
  });
});

router.get('/guided', (_req: Request, res: Response) => {
  res.json({
    phases: B20_GUIDED_PHASES,
    categories: B20_GUIDED_CATEGORIES,
    actions: B20_GUIDED_ACTIONS,
    flow: [
      'Pick View or Write',
      'Pick a category (Network, Token, Launchpad, …)',
      'Tap an action — fill form if prompted',
      'Confirm on write ops · output in terminal',
    ],
  });
});

router.post('/deploy', async (req: Request, res: Response) => {
  const { network, ...body } = req.body as B20DeployParams & {
    network?: 'mainnet' | 'sepolia';
  };
  const net = network ? parseNetwork(network) : await resolveDefaultB20Network();

  const { getB20ServerAccount } = await import('../lib/b20-server');
  if (!getB20ServerAccount()) {
    res.status(503).json({
      error: 'MORV_B20_PRIVATE_KEY not set on morv-api. Add it to .env (local) or Railway Variables (production).',
    });
    return;
  }

  if (!body.name?.trim() || !body.symbol?.trim()) {
    res.status(400).json({ error: 'name and symbol required' });
    return;
  }

  const variant = body.variant === 'stablecoin' ? 'stablecoin' : 'asset';

  try {
    const { runMorvB20Deploy } = await import('../lib/b20-deploy');
    const result = await runMorvB20Deploy(
      {
        variant,
        name: body.name.trim(),
        symbol: body.symbol.trim(),
        decimals: body.decimals,
        currency: body.currency,
        initialAdmin: body.initialAdmin,
        supplyCap: body.supplyCap,
        minter: body.minter,
        salt: body.salt?.trim() || `morv-b20-${Date.now().toString(36)}`,
      },
      net
    );

    res.status(result.ok ? 200 : 422).json({
      ok: result.ok,
      exitCode: result.exitCode,
      command: `morv-b20 deploy # ${net}`,
      lines: result.lines,
      network: net,
      token: result.token,
      txHash: result.txHash,
      error: result.error ?? (result.ok ? undefined : result.lines.at(-1)),
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.post('/launchpad-deploy', async (req: Request, res: Response) => {
  const { network, launcherProfile, ...body } = req.body as B20LaunchpadDeployParams & {
    network?: 'mainnet' | 'sepolia';
    launcherProfile?: {
      accountId?: string;
      twitterUsername?: string;
      twitterAvatarUrl?: string;
      walletAddress?: string;
    };
  };
  const net = network ? parseNetwork(network) : await resolveDefaultB20Network();

  const { getB20ServerAccount } = await import('../lib/b20-server');
  if (!getB20ServerAccount()) {
    res.status(503).json({
      error: 'MORV_B20_PRIVATE_KEY not set on morv-api.',
    });
    return;
  }

  if (!body.name?.trim() || !body.symbol?.trim()) {
    res.status(400).json({ error: 'name and symbol required' });
    return;
  }

  try {
    const { runMorvB20LaunchpadDeploy } = await import('../lib/b20-launchpad-deploy');
    const result = await runMorvB20LaunchpadDeploy(
      {
        name: body.name.trim(),
        symbol: body.symbol.trim(),
        decimals: body.decimals,
        tokenAdmin: body.tokenAdmin,
        salt: body.salt?.trim(),
        metadata: body.metadata,
        image: body.image,
        marketCapEth: body.marketCapEth,
        devBuyEth: body.devBuyEth,
      },
      net
    );

    if (result.ok && result.token) {
      const stack = getB20LaunchpadStack(net);
      const { fetchServerWalletBalance } = await import('../lib/b20-server');
      const wallet = await fetchServerWalletBalance(net);
      if (wallet.address) {
        const tokenAdmin = (body.tokenAdmin?.trim() || wallet.address).toLowerCase();
        const twitterUser = launcherProfile?.twitterUsername?.replace(/^@/, '') ?? null;

        await upsertB20Launch({
          tokenAddress: result.token,
          network: net,
          factoryAddress: stack?.factory ?? '',
          launcherAddress: wallet.address.toLowerCase(),
          tokenAdmin,
          feeRecipient: tokenAdmin,
          tokenName: body.name.trim(),
          tokenSymbol: body.symbol.trim(),
          tokenImage: body.image?.trim() ?? null,
          tokenMetadata: body.metadata?.trim() ?? null,
          tokenContext: 'morv-launchpad',
          txHash: result.txHash ?? null,
          accountId: launcherProfile?.accountId ?? null,
          launcherTwitterUsername: twitterUser,
          launcherTwitterAvatar: launcherProfile?.twitterAvatarUrl ?? null,
          feeTwitterUsername: twitterUser,
          feeTwitterAvatar: launcherProfile?.twitterAvatarUrl ?? null,
          poolHook: stack?.hook ?? null,
          pairedToken: stack?.weth ?? null,
        });
      }
    }

    res.status(result.ok ? 200 : 422).json({
      ok: result.ok,
      exitCode: result.exitCode,
      command: result.command,
      lines: result.lines,
      network: net,
      token: result.token,
      txHash: result.txHash,
      error: result.error ?? (result.ok ? undefined : result.lines.at(-1)),
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

router.post('/cli', async (req: Request, res: Response) => {
  const { commandId, args = {}, network, argv: rawArgv } = req.body as {
    commandId?: string;
    args?: Record<string, string>;
    network?: 'mainnet' | 'sepolia';
    argv?: string[];
  };

  const net = parseNetwork(network);

  let argv: string[];
  if (Array.isArray(rawArgv) && rawArgv.length > 0) {
    argv = rawArgv.map(String);
  } else if (commandId) {
    const def = findB20Command(commandId);
    if (!def) {
      res.status(400).json({ error: `Unknown command: ${commandId}` });
      return;
    }
    if (def.interactive) {
      res.status(400).json({
        error: `${def.label} uses interactive prompts in CLI. Use guided Write flow or subcommands with args.`,
      });
      return;
    }
    for (const a of def.args) {
      if (a.required && !args[a.name]?.trim()) {
        res.status(400).json({ error: `Missing required arg: ${a.label}` });
        return;
      }
    }
    argv = buildArgv(def, args);
  } else {
    res.status(400).json({ error: 'commandId or argv required' });
    return;
  }

  try {
    const result = await runMorvB20Cli(argv, net);
    const fullCommand = formatMorvB20Command(argv, net);
    res.status(result.ok ? 200 : 422).json({
      ok: result.ok,
      exitCode: result.exitCode,
      command: fullCommand,
      argv,
      lines: result.lines,
      stdout: result.stdout,
      stderr: result.stderr,
      network: net,
      error: result.ok ? undefined : result.lines.at(-1),
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

/** @deprecated use POST /b20/cli */
router.post('/exec', async (req: Request, res: Response) => {
  const { command, args = [], network = 'mainnet' } = req.body as {
    command?: string;
    args?: string[];
    network?: 'mainnet' | 'sepolia';
  };

  if (!command?.trim()) {
    res.status(400).json({ error: 'command required' });
    return;
  }

  const net = parseNetwork(network);
  const argv = [command.trim(), ...args.map(String)];

  try {
    const result = await runMorvB20Cli(argv, net);
    if (!result.ok) {
      res.status(422).json({ error: result.lines.join('\n') || result.stderr, ...result });
      return;
    }
    res.json({ ok: true, lines: result.lines, txHash: undefined, network: net });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

export default router;
