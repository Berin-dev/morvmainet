export type AcpConfig = {
  agentId?: string;
  walletAddress: `0x${string}`;
  walletId: string;
  signerPrivateKey: string;
  builderCode?: string;
  chainName: 'base' | 'baseSepolia';
  memoryAccountId: string;
  offeringPriceUsd: number;
};

export function getAcpConfig(): AcpConfig | null {
  const walletAddress = process.env.ACP_AGENT_WALLET?.trim();
  const walletId = process.env.ACP_WALLET_ID?.trim();
  const signerPrivateKey = process.env.ACP_SIGNER_PRIVATE_KEY?.trim();

  if (!walletAddress || !walletId || !signerPrivateKey) return null;
  if (!walletAddress.startsWith('0x')) return null;

  const chainRaw = (process.env.ACP_CHAIN ?? 'base').trim();
  const chainName = chainRaw === 'baseSepolia' ? 'baseSepolia' : 'base';
  const priceRaw = parseFloat(process.env.ACP_OFFERING_PRICE_USD ?? '0.01');

  return {
    agentId: process.env.ACP_AGENT_ID?.trim(),
    walletAddress: walletAddress as `0x${string}`,
    walletId,
    signerPrivateKey,
    builderCode: process.env.ACP_BUILDER_CODE?.trim(),
    chainName,
    memoryAccountId: process.env.ACP_MEMORY_ACCOUNT_ID?.trim() ?? 'virtuals-acp',
    offeringPriceUsd: Number.isFinite(priceRaw) && priceRaw > 0 ? priceRaw : 0.01,
  };
}

export function isAcpConfigured(): boolean {
  return getAcpConfig() !== null;
}
