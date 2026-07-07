import { createPublicClient, http, parseAbiItem, type Address } from 'viem';
import { base } from 'viem/chains';
import { getB20LaunchpadStack } from './b20-launchpad-config';
import type { B20NetworkId } from './b20-network';
import { getB20Rpc } from './b20-server';
import { upsertB20Launch } from './b20-launch-store';

const tokenCreatedEvent = parseAbiItem(
  'event TokenCreated(address indexed msgSender, address indexed tokenAddress, address tokenAdmin, string tokenMetadata, string tokenImage, string tokenName, string tokenSymbol, string tokenContext, address poolHook, bytes32 poolId, int24 startingTick, address pairedToken, address locker, address mevModule, uint256 extensionsSupply, address[] extensions)'
);

function deployFromBlock(): bigint {
  const raw = process.env.MORV_B20_LAUNCHPAD_DEPLOY_BLOCK?.trim();
  if (raw && /^\d+$/.test(raw)) return BigInt(raw);
  return 33_500_000n;
}

export async function syncB20LaunchesFromChain(network: B20NetworkId = 'mainnet'): Promise<{
  indexed: number;
  factory: string | null;
}> {
  const stack = getB20LaunchpadStack(network);
  if (!stack) return { indexed: 0, factory: null };

  const { chain, url } = getB20Rpc(network);
  const client = createPublicClient({ chain, transport: http(url) });
  const factory = stack.factory as Address;
  const fromBlock = deployFromBlock();

  const logs = await client.getLogs({
    address: factory,
    event: tokenCreatedEvent,
    fromBlock,
    toBlock: 'latest',
  });

  let indexed = 0;
  for (const log of logs) {
    const args = log.args;
    if (!args.tokenAddress) continue;

    const block = await client.getBlock({ blockNumber: log.blockNumber });
    const feeRecipient = args.tokenAdmin ?? args.msgSender;

    await upsertB20Launch({
      tokenAddress: args.tokenAddress,
      network,
      factoryAddress: factory,
      launcherAddress: args.msgSender ?? '0x0000000000000000000000000000000000000000',
      tokenAdmin: args.tokenAdmin ?? null,
      feeRecipient: feeRecipient ?? null,
      tokenName: args.tokenName ?? null,
      tokenSymbol: args.tokenSymbol ?? null,
      tokenImage: args.tokenImage ?? null,
      tokenMetadata: args.tokenMetadata ?? null,
      tokenContext: args.tokenContext ?? null,
      txHash: log.transactionHash,
      blockNumber: Number(log.blockNumber),
      createdAt: Number(block.timestamp),
      poolHook: args.poolHook ?? null,
      pairedToken: args.pairedToken ?? null,
    });
    indexed += 1;
  }

  return { indexed, factory };
}
