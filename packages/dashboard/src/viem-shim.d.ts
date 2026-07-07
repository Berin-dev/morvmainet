declare module 'viem' {
  export type Address = `0x${string}`;

  export function encodeFunctionData(args: unknown): `0x${string}`;
  export function parseUnits(value: string, decimals: number): bigint;

  export function createPublicClient(args: {
    chain: { id: number; name: string };
    transport: unknown;
  }): {
    readContract(args: {
      address: Address;
      abi: readonly unknown[];
      functionName: string;
      args?: unknown[];
    }): Promise<unknown>;
  };

  export function http(url?: string): unknown;
}

declare module 'viem/chains' {
  export const base: { id: number; name: string };
  export const baseSepolia: { id: number; name: string };
}
