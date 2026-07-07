/**
 * Parse deploy / NFT / onchain tool output into links + image for UI and X replies.
 */

import { extractRequestIdFromToolOutput } from './base-mcp-request-status';

export type ActionOutcome = {
  kind: 'token' | 'nft' | 'tx' | 'approval' | 'text';
  title: string;
  links: { label: string; url: string }[];
  imageUrl?: string;
  approvalUrl?: string;
  /** Base MCP send_calls request id — poll after user signs */
  requestId?: string;
  approvalStatus?: 'pending' | 'waiting_signature' | 'submitted' | 'confirmed' | 'failed';
  approvalStatusMessage?: string;
  platform?: 'b20' | 'printr' | 'flaunch' | 'opensea' | 'basescan' | 'clawnch' | 'kyber';
  contractAddress?: string;
  txHash?: string;
};

const ADDR_RE = /0x[a-fA-F0-9]{40}/g;
const URL_RE = /https?:\/\/[^\s"'<>]+/g;

function explorerToken(addr: string, chainId = 84532): string {
  const base = chainId === 8453 ? 'https://basescan.org' : 'https://sepolia.basescan.org';
  return `${base}/token/${addr}`;
}

function explorerTx(hash: string, chainId = 84532): string {
  const base = chainId === 8453 ? 'https://basescan.org' : 'https://sepolia.basescan.org';
  return `${base}/tx/${hash}`;
}

function openseaAsset(addr: string, tokenId?: string): string {
  if (tokenId) return `https://opensea.io/assets/base/${addr}/${tokenId}`;
  return `https://opensea.io/assets/base/${addr}`;
}

function detectPlatform(text: string): ActionOutcome['platform'] | undefined {
  const lower = text.toLowerCase();
  if (lower.includes('flaunch')) return 'flaunch';
  if (lower.includes('printr')) return 'printr';
  if (lower.includes('opensea')) return 'opensea';
  if (lower.includes('clawnch')) return 'clawnch';
  if (lower.includes('b20') || lower.includes('beryl')) return 'b20';
  return undefined;
}

function extractImageUrl(text: string, obj?: Record<string, unknown>): string | undefined {
  if (obj) {
    for (const k of ['image', 'imageUrl', 'image_url', 'thumbnail']) {
      const v = obj[k];
      if (typeof v === 'string' && v.startsWith('http')) return v;
    }
  }
  const ipfs = text.match(/https?:\/\/[^\s"'<>]+\.(?:png|jpg|jpeg|gif|webp)/i);
  if (ipfs) return ipfs[0];
  const ipfsUri = text.match(/ipfs:\/\/[a-zA-Z0-9]+/);
  if (ipfsUri) return `https://ipfs.io/ipfs/${ipfsUri[0].replace('ipfs://', '')}`;
  return undefined;
}

export function parseB20DeployOutcome(params: {
  token?: string;
  txHash?: string;
  name?: string;
  symbol?: string;
  network?: 'mainnet' | 'sepolia';
}): ActionOutcome {
  const chainId = params.network === 'mainnet' ? 8453 : 84532;
  const links: ActionOutcome['links'] = [];
  if (params.token) {
    links.push({ label: 'Basescan token', url: explorerToken(params.token, chainId) });
  }
  if (params.txHash) {
    links.push({ label: 'Transaction', url: explorerTx(params.txHash, chainId) });
  }
  return {
    kind: 'token',
    title: params.symbol ? `$${params.symbol} on B20` : 'B20 token deployed',
    links,
    platform: 'b20',
    contractAddress: params.token,
    txHash: params.txHash,
  };
}

export function parseActionOutcome(params: {
  toolOutput: unknown;
  approvalUrl?: string;
  scenario?: string;
  pluginId?: string;
}): ActionOutcome {
  const text =
    typeof params.toolOutput === 'string'
      ? params.toolOutput
      : JSON.stringify(params.toolOutput ?? '');
  const obj =
    params.toolOutput && typeof params.toolOutput === 'object'
      ? (params.toolOutput as Record<string, unknown>)
      : undefined;

  if (params.approvalUrl) {
    const requestId = extractRequestIdFromToolOutput(params.toolOutput);
    return {
      kind: 'approval',
      title: 'Onchain action ready',
      links: [],
      approvalUrl: params.approvalUrl,
      requestId: requestId ?? undefined,
      approvalStatus: 'pending',
      platform: detectPlatform(text) ?? (params.pluginId as ActionOutcome['platform']),
    };
  }

  const urls = [...text.matchAll(URL_RE)].map((m) => m[0]);
  const addrs = [...text.matchAll(ADDR_RE)].map((m) => m[0]);
  const platform = detectPlatform(text) ?? (params.pluginId as ActionOutcome['platform']);
  const links: ActionOutcome['links'] = [];

  for (const u of urls.slice(0, 4)) {
    let label = 'Link';
    if (u.includes('opensea')) label = 'OpenSea';
    else if (u.includes('flaunch')) label = 'Flaunch';
    else if (u.includes('printr')) label = 'Printr';
    else if (u.includes('basescan')) label = 'Basescan';
    links.push({ label, url: u });
  }

  const contract = addrs[0];
  const txHash = typeof obj?.txHash === 'string' ? obj.txHash : addrs.find((a) => text.includes('tx'));

  if (contract && !links.some((l) => l.url.includes(contract))) {
    links.push({ label: 'Basescan', url: explorerToken(contract) });
  }
  if (txHash && !links.some((l) => l.url.includes(txHash))) {
    links.push({ label: 'Transaction', url: explorerTx(txHash) });
  }

  const isNft = /\bnft\b|opensea|mint|pfp|collectible/i.test(text) || params.pluginId === 'opensea';
  const imageUrl = extractImageUrl(text, obj);

  if (isNft && contract) {
    links.unshift({ label: 'OpenSea', url: openseaAsset(contract) });
    return {
      kind: 'nft',
      title: 'NFT action',
      links,
      imageUrl,
      platform: 'opensea',
      contractAddress: contract,
      txHash,
    };
  }

  if (contract || platform === 'b20' || platform === 'printr' || platform === 'flaunch') {
    return {
      kind: 'token',
      title: platform ? `${platform} result` : 'Onchain result',
      links,
      imageUrl,
      platform,
      contractAddress: contract,
      txHash,
    };
  }

  if (txHash) {
    return {
      kind: 'tx',
      title: 'Transaction prepared',
      links: links.length ? links : [{ label: 'Basescan', url: explorerTx(txHash) }],
      txHash,
    };
  }

  return {
    kind: 'text',
    title: 'Result',
    links,
    imageUrl,
  };
}

export async function enrichOutcomeImage(outcome: ActionOutcome): Promise<ActionOutcome> {
  if (outcome.imageUrl || outcome.kind !== 'nft' || !outcome.contractAddress) return outcome;
  return outcome;
}
