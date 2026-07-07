# AGENTS.md — Morv Labs

Entry point for AI agents working in this repository.

## What Morv is

Morv is an **onchain agent runtime** for **Base (8453)** — open SDK + CLI for agents that call tools, pay APIs, and settle USDC with spend guardrails:

- **AgentGuard** — spending policy before any payment
- **MCP** — tool install and execution
- **x402** — pay-per-request HTTP APIs
- **BYOM** — bring your own model (Groq, OpenAI, Anthropic, etc.)
- **Wallets** — USDC on Base via Bankr or direct key

This repo contains the **open-source SDK** (`@morv-labs/morv`) and **CLI** (`morv`). Hosted console, credits, and MCP gateway live at [morv.run](https://morv.run).

## Onboarding order

1. Read [QUICKSTART.md](QUICKSTART.md)
2. Read [README.md](README.md) system overview
3. Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for module boundaries
4. Run `examples/basic-usage.ts` or `examples/full-platform.ts`

## Environment manifest

| Variable | Required | Notes |
|----------|----------|-------|
| `GROQ_API_KEY` | For Groq BYOM | Free tier available |
| `OPENAI_API_KEY` | For OpenAI BYOM | |
| `BANKR_API_KEY` | Wallet path | Recommended on Base |
| `BANKR_AGENT_ADDRESS` | With Bankr | |
| `MORV_WALLET_PRIVATE_KEY` | Alt wallet | Direct USDC via viem |
| `BASE_RPC_URL` | Optional | Default mainnet.base.org |
| `X402_PROVIDER` | Optional | `bankr` (default) or `morv` |
| `MORV_API_BASE_URL` | Optional | Gateway at morv.run |
| `MORV_API_KEY` | Optional | From register / Privy sync |

**Never commit** `.env` files or private keys.

## Onchain constants

| Name | Value |
|------|-------|
| Chain | Base 8453 |
| USDC | `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913` |
| Decimals | 6 |

## Wallet lanes (read this before writing any onchain logic)

| Lane | When |
|------|------|
| **Agent Wallet** (Base MCP OAuth) | Plugin onchain actions: Kyber swap, OpenSea buy/mint, Flaunch/Printr, Bitrefill |
| **Privy personal wallet** | User's login wallet — deposit/withdraw/swap via Privy signature |
| **B20 server wallet** | `MORV_B20_PRIVATE_KEY` — Morv-B20 token deploy/inspect (read = auto, write = needs confirm) |
| **Bankr** | OSS CLI wallet path; hosted server x402 settlement. **Not** the hosted user onchain path. |

If a prompt says only "wallet balance" → clarify (agent / privy / b20).
If a prompt says "create nft" → clarify (mint OpenSea drop SLUG or fair-launch via Flaunch).

## MCP plugin truth (hosted only — full plugin metadata is in backend)

Plugin routing truth table lives in the hosted console and matches [docs/BASE-MCP-PLUGINS.md](docs/BASE-MCP-PLUGINS.md).
Short version:

| Plugin | Purpose | NOT for |
|--------|---------|---------|
| kyber | swap ETH/USDC | NFT, gift cards, deploy |
| opensea | NFT browse/buy/mint drop | token deploy, gift cards |
| flaunch | fair launch token (image OK) | NFT, swap, gift cards |
| printr | deploy memecoin/token | NFT |
| bitrefill | gift cards / top-ups | NFT, swap |
| yield / hydrex / balancer | DeFi | NFT, gift cards |
| askvenice | AI inference | swap, NFT, gift cards |

## Typical agent loop

```
prompt → model → (optional) MCP tool or x402 API
 → AgentGuard.check → wallet.pay → result → model → answer
```

Hosted console flow:
```
prompt → orchestrator.classifyIntent
 → plugin_pick | onchain_write | onchain_read | x402 | clarify
 → Base MCP plugin flow → Agent Wallet approval → outcome → reply
```

## Example prompts (good demos)

```
Scan Base pools and DCA $50 if ETH dips 3%
Aggregate DeFi TVL from all x402 sources
Summarize Base agent ecosystem news this week
Run swarm: researcher finds yield, trader allocates $80
```

Avoid generic "what is ETH price" demos — use agent patterns that show autonomy + payments.

## SDK entry points

```typescript
import {
  MorvClient,
  AgentGuard,
  createPlatformWalletFromEnv,
  PolicyViolationError,
} from '@morv-labs/morv';
```

## CLI entry points

```bash
morv init
morv agent create <id> --tools base-x402-discovery --daily 200 --per-tx 50
morv run "<prompt>"
morv guard status <id>
```

## Documentation map

| File | Use when |
|------|----------|
| README.md | Project-wide context |
| QUICKSTART.md | First run in 5 min |
| docs/ARCHITECTURE.md | Module design |
| docs/HOSTED-vs-OSS.md | Hosted console vs this OSS repo — wallets, plugins, NL trading |
| docs/BASE-MCP-PLUGINS.md | Plugin routing truth table (OpenSea vs Flaunch, etc.) |
| docs/PLUGIN-E2E.md | Manual E2E checklist per plugin |
| docs/DEPLOY.md | npm publish |
| docs/DEPLOY-CHECKLIST.md | Production deploy to Railway |
| SECURITY.md | Vulnerability report |
| CHANGELOG.md | Version changes |

## Links

- Website: https://morv.run
- npm: https://www.npmjs.com/package/@morv-labs/morv
- X: https://x.com/morvlabs
- GitHub: https://github.com/Morv-Labs/morv
