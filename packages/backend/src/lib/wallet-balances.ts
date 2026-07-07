import { createPublicClient, formatEther, formatUnits, http } from 'viem';
import { base } from 'viem/chains';
import { DEFAULT_BASE_RPC } from '../chain/constants';

export const USDC_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' as const;

const erc20BalanceOfAbi = [
  {
    name: 'balanceOf',
    type: 'function',
    stateMutability: 'view',
    inputs: [{ name: 'account', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
] as const;

export type WalletTokenBalances = {
  address: string;
  eth: string;
  usdc: string;
};

export async function readWalletTokenBalances(address: string): Promise<WalletTokenBalances> {
  const rpc = process.env.BASE_RPC_URL?.trim() || DEFAULT_BASE_RPC;
  const client = createPublicClient({ chain: base, transport: http(rpc) });
  const addr = address as `0x${string}`;

  const [ethWei, usdcRaw] = await Promise.all([
    client.getBalance({ address: addr }),
    client
      .readContract({
        address: USDC_BASE,
        abi: erc20BalanceOfAbi,
        functionName: 'balanceOf',
        args: [addr],
      })
      .catch(() => 0n),
  ]);

  return {
    address,
    eth: formatEther(ethWei),
    usdc: formatUnits(usdcRaw, 6),
  };
}
