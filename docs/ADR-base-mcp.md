# ADR: Base MCP as Morv execution rail

**Status:** Accepted  
**Date:** 2026-06-17

## Context

Base MCP (`https://mcp.base.org`) is the official OAuth-connected remote MCP server for Base Account smart wallets. It replaces the archived `base-mcp` npm CLI (seed phrases in env). Morv previously implemented overlapping onchain/DeFi paths via Coinbase CDP handlers, AgentKit bridges, and generic MCP passthrough.

## Decision

1. **Delegate** user-wallet onchain actions (balance, transfer, swap, sign, x402 pay, DeFi plugins) to Base MCP.
2. **Keep** Morv-specific control plane: unified orchestrator, credits, AgentGuard, Integrity Guard, Collective Memory, B20 deploy/CLI proxy, ACP provider offerings, x402 discovery.
3. **Per-user OAuth** — tokens stored in `base_mcp_connections`; writes require Base Account approval (mapped to Morv Run cards).
4. **Hermes** — documented developer path only; not morv-api runtime.

## Tool mapping (Morv legacy → Base MCP)

| Morv route / tool | Base MCP replacement |
|-------------------|----------------------|
| `coinbase-balance`, `coinbase-trade`, `coinbase-market/*` | Base MCP wallet + swap tools |
| `base-onchain/execute` (AgentKit) | Base MCP `send_calls`, plugins |
| `agentic-wallet/execute` | Base MCP x402 + wallet |
| `mcp-passthrough` → agents.coinbase.com | Prefer `mcp.base.org` for user wallet |
| `base-eth-price`, `web-scraper` | Keep (read-only Morv marketplace) |
| `base-x402-discovery` | Keep (discovery); settlement via Base MCP x402 |
| B20 `/b20/*` | Keep (Beryl native tokens — Morv differentiator) |

## OAuth endpoints (discovered)

```
GET  https://mcp.base.org/.well-known/oauth-authorization-server
POST https://mcp.base.org/register          (dynamic client registration)
GET  https://mcp.base.org/authorize
POST https://mcp.base.org/token
MCP  https://mcp.base.org/mcp             (Bearer token)
```

Scopes: `agent_wallet:transact`, `agent_wallet:escalate`

## Plugin ecosystem (skills)

Yield, AskVenice, KyberNetwork, OpenSea, o1_exchange, Balancer, printr, bitrefill, flaunchgg, Clawnch_Bot, HydrexFi, Brickken, gmgnai — routed via Base MCP plugin tools, not Morv custom handlers.

## Consequences

- `MORV_LEGACY_COINBASE_TOOLS=true` retains old handlers during migration.
- Users must connect Base Account once for onchain reads/writes in chat.
- Server `MORV_B20_PRIVATE_KEY` remains for B20 deploy only (separate from user Base Account).
