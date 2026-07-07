/**
 * Onchain USDC payment verification — Base Mainnet production.
 */

import {
  createPublicClient,
  http,
  decodeEventLog,
  parseUnits,
  erc20Abi,
  type Hex,
} from 'viem';
import { base } from 'viem/chains';
import { USDC_BASE_MAINNET, USDC_DECIMALS, DEFAULT_BASE_RPC } from './constants';

export interface VerifyPaymentResult {
  valid: boolean;
  reason?: string;
  from?: string;
  to?: string;
  amountRaw?: bigint;
}

export async function verifyUsdcPayment(params: {
  txHash: string;
  expectedRecipient: string;
  expectedAmountUsd: number;
  rpcUrl?: string;
}): Promise<VerifyPaymentResult> {
  const { txHash, expectedRecipient, expectedAmountUsd } = params;

  if (!/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
    return { valid: false, reason: 'Invalid transaction hash format' };
  }

  const client = createPublicClient({
    chain: base,
    transport: http(params.rpcUrl ?? DEFAULT_BASE_RPC),
  });

  let receipt;
  try {
    receipt = await client.getTransactionReceipt({ hash: txHash as Hex });
  } catch {
    return { valid: false, reason: 'Transaction not found on Base mainnet' };
  }

  if (receipt.status !== 'success') {
    return { valid: false, reason: 'Transaction reverted onchain' };
  }

  const expectedAmount = parseUnits(
    expectedAmountUsd.toFixed(USDC_DECIMALS),
    USDC_DECIMALS
  );
  const recipientLower = expectedRecipient.toLowerCase();

  for (const log of receipt.logs) {
    if (log.address.toLowerCase() !== USDC_BASE_MAINNET.toLowerCase()) continue;
    try {
      const decoded = decodeEventLog({
        abi: erc20Abi,
        data: log.data,
        topics: log.topics,
      });
      if (decoded.eventName !== 'Transfer') continue;

      const { from, to, value } = decoded.args as {
        from: string;
        to: string;
        value: bigint;
      };

      if (to.toLowerCase() === recipientLower && value >= expectedAmount) {
        return { valid: true, from, to, amountRaw: value };
      }
    } catch {
      // skip non-transfer logs
    }
  }

  return {
    valid: false,
    reason: `No USDC transfer of >= $${expectedAmountUsd} to ${expectedRecipient} in tx`,
  };
}
