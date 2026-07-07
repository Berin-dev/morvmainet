# Architecture

## Overview

Morv is a single SDK (`morv`) and CLI (`npx morv`) that combines five layers for autonomous agents on Base:

| Layer | Module | Role |
|-------|--------|------|
| Security | `AgentGuard` | Enforces spending policy before any payment |
| Execution | `McpRegistry` / `McpGateway` | Installs and runs MCP tools |
| Payment | `X402Client` / `BankrX402Client` | Handles HTTP 402 pay-per-request flows |
| AI | `createModelRunner` | BYOM — bring your own model provider |
| Billing | `CreditClient` / `BillingClient` | Optional integration with hosted Morv API |

## Payment flow (hosted mode)

```
User agent (SDK/CLI)
  → CreditWallet deducts Morv credits
  → AgentGuard validates policy
  → Platform wallet (Bankr / Base) settles onchain
  → MCP tool or x402 API responds
```

Users interact with credits only. The platform operator configures the onchain wallet in environment variables.

## AgentGuard integration

AgentGuard is a security module inside Morv, not a standalone product. Every payment route passes through it:

```
MCP call  → quote price → AgentGuard.pay() → execute tool
x402 API  → 402 response → AgentGuard.pay() → retry with payment header
```

## Open source vs hosted (summary)

See [HOSTED-vs-OSS.md](HOSTED-vs-OSS.md) for the full mental model and [BASE-MCP-PLUGINS.md](BASE-MCP-PLUGINS.md) for the plugin routing truth table.

| | OSS (this repo) | Hosted (morv.run) |
|--|-----------------|-------------------|
| User wallet | Bankr keys / direct viem key | **Base Account** (Privy OAuth) — also `Agent Wallet` (Base MCP) for plugins |
| x402 settle | `BankrX402Client` or viem direct | Server wallet (Bankr or viem) — user approves each write |
| MCP plugins | Catalog metadata (`@morv-labs/morv`) | Full 14-plugin flows in MCP Hub |
| NL trading | `bankr` skill (natural language → trades) | Agent chat → plugin routing → Base MCP |
| UI | none | Next.js dashboard, `/agents`, `/mcp`, `/profile`, `/status` |

Connect to hosted services via `MORV_API_BASE_URL` and `MORV_API_KEY`.

## Plugin routing (hosted)

Orchestrator: [`packages/backend/src/lib/orchestrator/classify-intent.ts`](packages/backend/src/lib/orchestrator/classify-intent.ts) →
plugin capability table: [`packages/backend/src/lib/base-mcp-plugin-catalog.ts`](packages/backend/src/lib/base-mcp-plugin-catalog.ts).

```
prompt
  → classify-intent (rule-first, LLM-fallback)
  → plugin_pick { category, pluginId, mediaUrl }
  → buildPluginProposals → ConfirmProposal → user taps Run
  → runBaseMcpPluginFlow → send_calls → Agent Wallet approval
  → outcome → friendly reply
```

Wallet lanes: [`packages/backend/src/lib/wallet-lane.ts`](packages/backend/src/lib/wallet-lane.ts) — agent / privy / b20.

## Typical workflow

```
1. morv init
2. morv register                 → API key + starter credits
3. morv agent create demo        → agent with AgentGuard policy
4. morv add base-eth-price       → install MCP tool
5. morv run "ETH price?"         → BYOM + MCP + AgentGuard
6. morv guard status             → check budget
7. morv billing usage            → usage summary (hosted API)
```

## x402 providers

Set `X402_PROVIDER=bankr` (default) or `morv`:

- **bankr** — uses `x402-fetch` on Base; compatible with the Bankr x402 ecosystem
- **morv** — native HTTP 402 header flow with AgentGuard

Both paths enforce AgentGuard policy before settlement.
