import { encodeFunctionData, parseUnits } from 'viem';

export const BASE_CHAIN_ID = 8453;

export const USDC_BASE = '0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913' as const;

export const erc20TransferAbi = [
  {
    name: 'transfer',
    type: 'function',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'amount', type: 'uint256' },
    ],
    outputs: [{ type: 'bool' }],
  },
] as const;

export function usdcTransferData(recipient: `0x${string}`, amountUsd: number): `0x${string}` {
  return encodeFunctionData({
    abi: erc20TransferAbi,
    functionName: 'transfer',
    args: [recipient, parseUnits(amountUsd.toFixed(6), 6)],
  });
}

export function basescanTxUrl(txHash: string): string {
  return `https://basescan.org/tx/${txHash}`;
}
