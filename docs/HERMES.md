# Hermes + Morv developer path

Optional **local** agent runtime — not used by hosted morv.run.

## When to use Hermes

- Power users who want a CLI agent with terminal, skills hub, and MCP on their machine
- Testing Base MCP workflows before they appear in Morv Agent chat
- OpenAI-compatible API (`hermes gateway`) for custom frontends

Morv hosted product uses the **Node orchestrator** + **Base MCP OAuth** per user — no Hermes process on Railway.

## Quick setup

### 1. Install Hermes

```bash
curl -fsSL https://hermes-agent.nousresearch.com/install.sh | bash -s -- --skip-browser
hermes setup
```

### 2. Add Base MCP

Edit `~/.hermes/config.yaml`:

```yaml
mcp_servers:
  base-mcp:
    url: "https://mcp.base.org"
```

Or paste the quickstart prompt from [docs.base.org/ai-agents/quickstart](https://docs.base.org/ai-agents/quickstart).

Restart Hermes or run `/reload-mcp`.

### 3. Install Base MCP skill (optional)

```bash
hermes skills install github:base/skills/base-mcp
```

### 4. Morv API + credits (optional)

Use your Morv API key for AgentGuard audit and credit-backed marketplace tools:

```bash
export MORV_API_KEY=your_key
export MORV_API_BASE_URL=https://api.morv.run
```

Point custom scripts at `POST /agent/chat` or `POST /gateway/execute`.

## Try prompts

- Show me my wallets
- What's my USDC balance on Base?
- Send 1 USDC to jesse.base.eth
- Find the highest paying USDC yield on Base and deposit 100 USDC

Every write requires approval in Base Account.

## API server (advanced)

```bash
API_SERVER_ENABLED=true
API_SERVER_KEY=change-me
hermes gateway start
```

OpenAI-compatible endpoint: `http://127.0.0.1:8642/v1/chat/completions`

## See also

- [ADR-base-mcp.md](./ADR-base-mcp.md) — what Morv delegates to Base MCP
- [ARCHITECTURE.md](./ARCHITECTURE.md) — Morv control plane vs execution rails
