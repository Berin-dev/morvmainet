# Panduan Push Git — Morv Labs

Dua repository terpisah. Jangan campur.

---

## Ringkasan

| Repo | Isi | GitHub visibility | Folder |
|------|-----|-------------------|--------|
| **Private (production)** | Backend, dashboard, SDK dev, scripts | Private | Root `Morv Labs/` |
| **Open source** | SDK + CLI saja | Public | `morv/` |

---

## A. Push PRIVATE (Production) — Full Monorepo

### Repo GitHub (buat baru, **Private**)

Contoh: `https://github.com/7122burningsun-pixel/morv-labs-private`

### Langkah (PowerShell)

```powershell
cd "D:\coding\Morv Labs"

# 1. Pastikan build & test lulus
npm install
npm run build -w packages/morv
npm run build -w packages/cli
npm run build -w packages/backend
npm run test -w packages/morv

# 2. Sync open-source copy (tetap di folder morv/, ikut di private repo sebagai backup)
node scripts/sync-opensource.mjs

# 3. Git init (skip kalau sudah pernah)
git init
git branch -M main

# 4. PASTIKAN .env TIDAK ikut commit
#    (.gitignore sudah mengabaikan .env)
if (Test-Path .env) { Write-Host "OK: .env ada tapi di-ignore" }

# 5. Stage semua KECUALI node_modules (sudah di .gitignore)
git add .
git status   # cek: tidak ada .env, tidak ada node_modules

# 6. Commit
git commit -m "feat: Morv Labs production monorepo (backend, dashboard, SDK dev)"

# 7. Remote private (ganti URL repo kamu)
git remote add origin https://github.com/7122burningsun-pixel/morv-labs-private.git

# 8. Push
git push -u origin main
```

### Yang TIDAK boleh masuk private repo

- File `.env` (secrets)
- `MORV_WALLET_PRIVATE_KEY`
- `node_modules/`, `dist/`, `*.db`

### Yang MASUK private repo

```
Morv Labs/
├── packages/backend/      ← deploy Railway
├── packages/dashboard/
├── packages/morv/         ← dev SDK (source of truth)
├── packages/cli/
├── morv/                  ← copy OSS (optional, untuk sync)
├── scripts/
├── railway.toml
├── .env.example           ← template tanpa secret
└── PRIVATE.md
```

---

## B. Push OPEN SOURCE — Hanya folder `morv/`

### Repo GitHub (buat baru, **Public**)

Contoh: `https://github.com/7122burningsun-pixel/morv`

### Langkah (PowerShell)

```powershell
cd "D:\coding\Morv Labs"

# 1. Sync kode terbaru dari packages/morv → morv/packages/sdk
node scripts/sync-opensource.mjs

# 2. Build OSS repo
cd morv
npm install
npm run build

# 3. Git di dalam folder morv/ (repo TERPISAH dari private)
git init
git branch -M main
git add .
git status   # harusnya: packages/sdk, packages/cli, examples — TIDAK ada backend

# 4. Commit
git commit -m "feat: morv SDK + CLI — AgentGuard, MCP, x402, Base mainnet"

# 5. Remote public
git remote add origin https://github.com/7122burningsun-pixel/morv.git

# 6. Push
git push -u origin main
```

### Yang TIDAK boleh masuk open-source repo

- `packages/backend/`
- `packages/dashboard/`
- `railway.toml` (production deploy)
- `.env` dengan private keys
- Gateway/billing production logic

### Yang MASUK open-source repo

```
morv/
├── packages/sdk/     → npm package "morv"
├── packages/cli/     → bin "morv"
├── examples/
├── docs/
├── README.md
├── LICENSE
└── .env.example
```

---

## C. Update rutin (workflow harian)

### Setelah edit kode production:

```powershell
cd "D:\coding\Morv Labs"

# Edit di packages/morv atau packages/cli...

npm run build -w packages/morv
npm run test -w packages/morv
npm run build -w packages/cli

# Push private
git add .
git commit -m "fix: ..."
git push origin main

# Sync + push open source
node scripts/sync-opensource.mjs
cd morv
npm run build
git add .
git commit -m "sync: sdk update from private monorepo"
git push origin main
cd ..
```

---

## D. Deploy Railway (Private backend)

### 1. Buat project di [railway.app](https://railway.app)

- New Project → Deploy from GitHub → pilih repo **private**
- Root directory: `/` (monorepo root)
- Railway baca `railway.toml` otomatis

### 2. Environment Variables (Railway dashboard — service morv-api)

```
NODE_ENV=production
DATABASE_URL=          ← Reference dari PostgreSQL plugin
MORV_TREASURY=0xYourTreasuryOnBase
BASE_RPC_URL=https://mainnet.base.org
PRIVY_APP_ID=...
PRIVY_APP_SECRET=...
MORV_CORS_ORIGINS=https://morv.run,https://your-dashboard.up.railway.app
```

Lihat detail lengkap: [docs/DEPLOY-RAILWAY.md](DEPLOY-RAILWAY.md)

Jangan set `MORV_WALLET_PRIVATE_KEY`, `GROQ_API_KEY`, `BANKR_*` di Railway backend.

### 3. Verifikasi deploy

```powershell
curl https://YOUR-APP.up.railway.app/health
curl https://YOUR-APP.up.railway.app/ready
curl https://YOUR-APP.up.railway.app/marketplace/search
```

### 4. CLI/SDK arahkan ke Railway

```powershell
# .env lokal atau morv init
MORV_API_BASE_URL=https://YOUR-APP.up.railway.app
```

---

## E. Token GitHub (aman)

```powershell
# Jangan paste token di chat. Pakai Git Credential Manager:
git push
# → browser/login prompt
```

Atau Personal Access Token dengan scope `repo` saja, simpan di Credential Manager Windows.

---

## F. Checklist sebelum push

- [ ] `npm run build` semua packages lulus
- [ ] `npm run test -w packages/morv` lulus (11 tests)
- [ ] Tidak ada `.env` di `git status`
- [ ] `node scripts/sync-opensource.mjs` sebelum push OSS
- [ ] Private push → repo **Private**
- [ ] OSS push → hanya folder `morv/` → repo **Public**
