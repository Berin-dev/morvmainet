import { createPublicClient, createWalletClient, formatEther, http, type Address, type WalletClient } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { base, baseSepolia } from 'viem/chains';

export function getB20ServerAccount() {
  const raw = process.env.MORV_B20_PRIVATE_KEY?.trim();
  if (!raw) return null;
  const key = raw.startsWith('0x') ? raw : `0x${raw}`;
  return privateKeyToAccount(key as `0x${string}`);
}

export function getB20Rpc(network: 'mainnet' | 'sepolia' = 'mainnet') {
  const chain = network === 'mainnet' ? base : baseSepolia;
  const url =
    network === 'mainnet'
      ? process.env.MORV_B20_RPC_URL?.trim() || process.env.BASE_RPC_URL?.trim() || 'https://mainnet.base.org'
      : process.env.MORV_B20_SEPOLIA_RPC_URL?.trim() || 'https://sepolia.base.org';
  return { chain, url };
}

export async function fetchServerWalletBalance(network: 'mainnet' | 'sepolia' = 'mainnet') {
  const account = getB20ServerAccount();
  if (!account) {
    return { configured: false as const };
  }
  const { chain, url } = getB20Rpc(network);
  const client = createPublicClient({ chain, transport: http(url) });
  const wei = await client.getBalance({ address: account.address });
  return {
    configured: true as const,
    network: chain.name,
    chainId: chain.id,
    address: account.address,
    eth: formatEther(wei),
  };
}

export function getWalletClient(network: 'mainnet' | 'sepolia' = 'mainnet'): WalletClient | null {
  const account = getB20ServerAccount();
  if (!account) return null;
  const { chain, url } = getB20Rpc(network);
  return createWalletClient({
    account,
    chain,
    transport: http(url),
  });
}

export async function execB20WriteCommand(
  command: string,
  args: string[],
  network: 'mainnet' | 'sepolia'
): Promise<{ ok: true; lines: string[]; txHash?: string } | { ok: false; error: string }> {
  const account = getB20ServerAccount();
  if (!account) {
    return { ok: false, error: 'MORV_B20_PRIVATE_KEY not set on morv-api. Add it in Railway Variables.' };
  }

  const wallet = getWalletClient(network);
  if (!wallet) {
    return { ok: false, error: 'Wallet client unavailable' };
  }

  if (command === 'balance') {
    const bal = await fetchServerWalletBalance(network);
    if (!bal.configured) return { ok: false, error: 'Wallet not configured' };
    return {
      ok: true,
      lines: [
        `Server wallet ${bal.address}`,
        `Network  ${bal.network} (${bal.chainId})`,
        `Balance  ${bal.eth} ETH`,
      ],
    };
  }

  if (command === 'inspect' && args[0]) {
    const addr = args[0] as Address;
    const { chain, url } = getB20Rpc(network);
    const client = createPublicClient({ chain, transport: http(url) });
    const code = await client.getBytecode({ address: addr });
    return {
      ok: true,
      lines: [
        `Token    ${addr}`,
        `Network  ${chain.name}`,
        `Bytecode ${code && code !== '0x' ? `${code.length} bytes (precompile/contract)` : 'none (EOA or native B20)'}`,
        'Full inspect: use morv-b20 CLI locally with your wallet for policy + roles.',
      ],
    };
  }

  if (command === 'deploy' || command === 'mint') {
    return {
      ok: false,
      error: `${command} requires Beryl live + morv-b20 CLI on API host. Set MORV_B20_PRIVATE_KEY — full write rail coming next deploy.`,
    };
  }

  return { ok: false, error: `Unknown write command: ${command}` };
}
