# Base MCP plugins — what each one does

Source of truth in code: [`packages/backend/src/lib/base-mcp-plugin-catalog.ts`](../packages/backend/src/lib/base-mcp-plugin-catalog.ts).

| Plugin | For | NOT for |
|--------|-----|---------|
| **opensea** | NFT browse, buy, mint **OpenSea drops** | Token deploy, gift cards, upload-image NFT |
| **flaunch** | Fair-launch **token/memecoin** + image | NFT create/mint |
| **printr** | Memecoin launch via Printr | NFT |
| **kyber** | Swap ETH ↔ USDC on Agent Wallet | NFT, gift cards |
| **bitrefill** | Gift cards / top-ups | NFT buy |
| **gmgn** | Memecoin trending / snipe | OpenSea NFT |
| **yield** | Yield / APY on Base | Swap, NFT |
| **hydrex** | Hydrex portfolio, swap, LP | NFT |
| **balancer** | Balancer pool quote/swap | NFT |
| **o1** | O1 spot trade | Generic Kyber swap unless user says O1 |
| **askvenice** | AI inference (Venice) | Onchain actions |
| **clawnch** | Agent token deploy/list on Clawnch | NFT |
| **brickken** | RWA tokenization | NFT, memecoin snipe |

Gas on Base = **ETH**. Agent Wallet holds ETH/USDC for plugins.

## Example prompts

```
swap 0.01 ETH to USDC on my Agent Wallet
check nft termurah di opensea
mint drop YOUR-SLUG on opensea
fair launch my token on flaunch (+ image)
buy Amazon gift card on bitrefill
b20 status on sepolia
```

Manual E2E checklist: [PLUGIN-E2E.md](./PLUGIN-E2E.md).
