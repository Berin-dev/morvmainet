# Private vs Open Source

This monorepo contains **two products**:

| Path | Visibility | Contents |
|------|------------|----------|
| `morv/` | **GitHub public** | SDK + CLI only |
| `packages/backend/` | **Private** | Gateway, billing, onchain verify |
| `packages/dashboard/` | **Private** | Admin UI |
| `packages/morv/` | **Private dev** | Production SDK (synced to `morv/`) |
| `packages/cli/` | **Private dev** | Production CLI (synced to `morv/`) |

## Push to GitHub (open source only)

```bash
# 1. Sync latest SDK/CLI into morv/
node scripts/sync-opensource.mjs

# 2. Push ONLY morv/ folder
cd morv
git init
git remote add origin https://github.com/YOUR_USER/morv.git
git add .
git commit -m "feat: morv sdk + cli"
git push -u origin main
```

**Never push** `packages/backend`, `packages/dashboard`, `.env`, or production secrets.

## Production deploy (private)

```bash
cp .env.example .env   # fill MORV_TREASURY, keys
npm install
npm run build
NODE_ENV=production npm run start -w packages/backend
```

Base mainnet requires:
- `MORV_TREASURY` — receives MCP tool payments
- `MORV_WALLET_PRIVATE_KEY` — agent wallet for CLI/SDK
- Gateway verifies USDC transfers onchain before executing paid tools
