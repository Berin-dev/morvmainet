# morv.run (hosted) vs OSS CLI/SDK

| | OSS `@morv-labs/morv` + CLI | morv.run hosted |
|--|----------------------------|-----------------|
| **User wallet** | `BANKR_API_KEY` + address, or `MORV_WALLET_PRIVATE_KEY` | **Base Account OAuth** (Agent Wallet) |
| **Personal wallet** | Your own Privy/app | Privy login on morv.run |
| **x402 payment** | `BankrX402Client` / local key | Server Bankr or viem key |
| **MCP plugins** | Catalog metadata + docs | Full 14 plugin flows + approve UI |
| **NL crypto trading** | **bankr** skill (`bankr agent prompt`) | Agent chat intent routing |
| **B20 tokens** | CLI `morv-b20` locally | Chat + `/b20` + server wallet |
| **Bot X** | N/A | `@morvlabs` after Profile → Link X |

## When to use which

- **Building your own agent in TypeScript** → OSS SDK + Bankr keys
- **No-code chat, MCP Hub, Agent Wallet on Base** → morv.run
- **Fair launch token + image** → Flaunch plugin (hosted) or Base MCP via connected account
- **NFT on OpenSea** → mint **listed drop** by slug — not upload-image create

See also [BASE-MCP-PLUGINS.md](./BASE-MCP-PLUGINS.md) and [ADR-base-mcp.md](./ADR-base-mcp.md).
