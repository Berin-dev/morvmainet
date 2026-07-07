# Morv production deploy checklist

## Railway services

| Service | Root | Build |
|---------|------|-------|
| api.morv.run | `packages/backend` | `npm run build` |
| morv.run | `packages/dashboard` | `npm run build` |

## Required env (api)

- `DATABASE_URL` — PostgreSQL
- `GROQ_API_KEY` or `XAI_API_KEY` or `BAI_API_KEY`
- `BASE_MCP_SERVER_URL` — default `https://mcp.base.org`
- `BASE_MCP_OAUTH_REDIRECT_URI` — `https://api.morv.run/base-mcp/callback`
- `BANKR_API_KEY` + `BANKR_AGENT_ADDRESS` **or** `MORV_X402_PRIVATE_KEY` (x402 settlement)
- Bot X (optional): `MORV_BOTX_ENABLED=true`, `X_*`, `X_WEBHOOK_ID`

## Post-deploy smoke

```bash
curl https://api.morv.run/health
curl https://api.morv.run/ready
curl https://api.morv.run/status
curl https://api.morv.run/botx/health
curl https://api.morv.run/botx/e2e
```

## Dashboard

- `NEXT_PUBLIC_PRIVY_APP_ID`
- `NEXT_PUBLIC_MORV_API_URL=https://api.morv.run`

## Verify in UI

1. Login → `/agents` — swap 0.01 ETH → Approve card updates
2. Profile — onboarding checklist all green
3. MCP Hub — plugin tooltips visible
4. X: unlinked mention gets onboarding tweet; linked gets compact reply
