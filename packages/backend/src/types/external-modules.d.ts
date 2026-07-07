/** Ambient types for morv-b20 deep imports and x402-fetch (no CJS .d.ts entry). */

declare module 'morv-b20/src/lib/config.js' {
  export function loadConfig(): { privateKey: string };
  export function requireSigner(cfg: { privateKey: string }): { rpcUrl: string; chainId: number };
}

declare module 'morv-b20/src/lib/constants.js' {
  export const B20_VARIANT: { ASSET: string; STABLECOIN: string };
  export const MAX_SUPPLY_CAP: bigint | string | number;
}

declare module 'morv-b20/src/commands/status.js' {
  export function fetchStatus(cfg: { privateKey: string }): Promise<{ berylLive: boolean }>;
}

declare module 'morv-b20/src/lib/encoding.js' {
  export function buildRoleGrantInitCalls(roles: Record<string, string>): string[];
  export function encodeAssetCreateParams(
    name: string,
    symbol: string,
    admin: string,
    decimals: number
  ): unknown;
  export function encodeStablecoinCreateParams(
    name: string,
    symbol: string,
    admin: string,
    currency: string
  ): unknown;
  export function encodeUpdateSupplyCap(cap: bigint | string | number): string;
  export function parseSalt(salt: string): string;
  export function parseSupplyCapInput(input: string, decimals: number): bigint | string | number;
}

declare module 'morv-b20/src/lib/contracts.js' {
  export function getProvider(rpcUrl: string, chainId: number): unknown;
  export function getSigner(
    privateKey: string,
    provider: unknown
  ): {
    getAddress(): Promise<string>;
  };
  export function getFactory(signer: {
    getAddress(): Promise<string>;
  }): {
    getB20Address(variant: string, deployer: string, salt: string): Promise<string>;
    createB20(
      variant: string,
      salt: string,
      createParams: unknown,
      initCalls: string[]
    ): Promise<{ hash: string; wait(): Promise<{ hash?: string } | null> }>;
  };
  export function parseB20Created(receipt: unknown, factory: unknown): string | null;
}

declare module 'x402-fetch' {
  import type { WalletClient } from 'viem';

  export function wrapFetchWithPayment(
    fetchFn: typeof fetch,
    walletClient: WalletClient,
    maxValue?: bigint
  ): typeof fetch;
}
