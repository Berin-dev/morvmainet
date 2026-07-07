# Plugin E2E checklist (Agent Wallet connected)

Run on morv.run after deploy. Each row: prompt → expected plugin → expected UX.

| # | Prompt | Plugin | Expected |
|---|--------|--------|----------|
| 1 | `what is my agent wallet balance` | read | ETH/USDC balance, no reconnect error |
| 2 | `wallet balance` | clarify | agent / privy / b20 |
| 3 | `swap 0.01 ETH to USDC` | kyber | Approve card → success poll |
| 4 | `create nft` | clarify | OpenSea vs Flaunch explanation |
| 5 | `check nft termurah di opensea` | opensea | browse floors |
| 6 | `mint drop SLUG on opensea` | opensea | Approve mint |
| 7 | `fair launch my token` (+ image) | flaunch | clarify image or Approve |
| 8 | `buy gift card bitrefill` | bitrefill | product clarify or flow |
| 9 | `b20 status` | b20 | Sepolia status text |
| 10 | `compare yield on USDC` | yield | yield info / deposit proposal |

## Bot X (@morvlabs)

| # | Condition | Expected |
|---|-----------|----------|
| 1 | Unlinked X user | Onboarding tweet with morv.run/profile |
| 2 | Linked + `create nft` + image | Compact clarify, no list-drops |
| 3 | Linked + swap with amount | Reply + Approve link if onchain |

## Regression

```bash
cd packages/backend && npm test
```

102+ unit tests must pass before deploy.
