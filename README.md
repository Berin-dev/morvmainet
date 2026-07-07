# Morv Labs

**Operating Layer for AI Agents + Pay-per-Use Tool Economy**

One SDK (`morv`) — not just AgentGuard. AgentGuard is the **security module** inside the full platform.

## Two products in one repo

| OSS (this repo) | Hosted ([morv.run](https://morv.run)) |
|-----------------|--------------------------------------|
| `morv` SDK + CLI | Console (Next.js), MCP gateway, credits |
| User brings wallet (Bankr / direct key) | User signs in with Privy; **Base Account** for onchain |
| MCP catalog = plugin metadata only | Full 14-plugin flows + Agent Wallet OAuth |
| BYOM (Groq / OpenAI / Anthropic) | BYOM still respected |
| NL trading via `bankr` skill | Agent chat routes Base MCP plugins + x402 |

See [docs/HOSTED-vs-OSS.md](docs/HOSTED-vs-OSS.md) for the full mental model.

## Platform Layers

| Layer | What it does |
|-------|-------------|
| **Morv SDK** | `npm install morv` — MCP, x402, BYOM, AgentGuard |
| **Morv CLI** | `npx morv` — init, run, add tools, monitor |
| **MCP Gateway** | Routes tool calls, handles pricing |
| **x402 Payments** | Auto pay-per-request USDC |
| **AgentGuard** | Spending limits, whitelist, anomaly detection |
| **Marketplace** | Discover & install MCP tools |
| **Billing** | Usage tracking + 10% platform fee |

## Vision

> Stripe + Docker Hub + App Store for AI Agents

Developer installs **one SDK** → uses MCP tools → pays automatically per request → AgentGuard protects the wallet.

## Quick Start

```bash
npm install
npm run build
npm run dev                    # backend :3001 + dashboard :3000

npx morv init
npx morv register
npx morv agent create demo --tools eth-price --daily 50 --per-tx 10
npx morv add web-scraper
npx morv run "What is the ETH price?"
npx morv guard status          # AgentGuard module
npx morv monitor               # live budget watch
```

## SDK — Full Platform Usage

```typescript
import { MorvClient, MockWallet } from 'morv';

const morv = new MorvClient({ apiBaseUrl: 'http://localhost:3001' });

// Optional: register for API key + billing
// await morv.register('you@email.com');

const agent = await morv.createAgent({
  id: 'my-agent',
  // BYOM — bring your own model
  model: { provider: 'openai', model: 'gpt-4o-mini', apiKey: process.env.OPENAI_API_KEY! },
  // AgentGuard — security layer (one module among many)
  policy: { dailyLimitUsd: 50, perTxLimitUsd: 10, autoPause: true },
  // MCP tools — auto-installed from marketplace
  tools: ['eth-price', 'web-scraper'],
}, new MockWallet({ balanceUsd: 100 }));

// Full agent loop: LLM → MCP tools → AgentGuard payment → result
const answer = await agent.run('Get current ETH price');

// Or call MCP tool directly
const price = await agent.useTool('eth-price', {});

// x402 paid API
const data = await agent.fetch('https://api.paid-service.com/data');

// AgentGuard status
console.log(agent.status());
```

## CLI Commands

| Command | Layer |
|---------|-------|
| `morv init` | Setup |
| `morv register` / `login` | Control plane |
| `morv add <tool>` | MCP marketplace |
| `morv run [prompt]` | BYOM + MCP runtime |
| `morv run -t eth-price` | Direct MCP call |
| `morv monitor` | Live status |
| `morv guard status` | AgentGuard |
| `morv guard pause/resume` | AgentGuard |
| `morv billing usage` | Analytics |
| `morv tools search` | Marketplace |

## Monorepo

```
packages/morv/       → SDK (open source core)
packages/cli/        → CLI
packages/backend/    → Gateway + billing + marketplace (private infra)
packages/dashboard/  → Web UI
```

## AgentGuard vs Morv

**AgentGuard** = CFO virtual — limits spending, detects anomalies, auto-pause.

**Morv** = full OS layer — AgentGuard + MCP + x402 + BYOM + marketplace + billing.

AgentGuard is **built into every payment path** (MCP calls, x402 requests, manual pay) — not a separate product.

## License

MIT — Morv Labs
