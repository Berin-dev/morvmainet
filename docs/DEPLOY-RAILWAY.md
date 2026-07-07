# Deploy — Railway (private monorepo)

Backend + dashboard + PostgreSQL. SDK/CLI publish follows [morv/docs/DEPLOY.md](../morv/docs/DEPLOY.md) (public repo).

---

## Pre-deploy checklist (sesuai PUSH-GUIDE.md)

```powershell
cd "D:\coding\Morv Labs"
npm install
npm run build -w packages/morv
npm run test -w packages/morv
npm run build -w packages/dashboard
node scripts/sync-opensource.mjs
cd morv && npm install && npm run build
```

Pastikan **tidak ada** `.env` di commit. Secrets hanya di Railway Variables.

---

## Railway — 3 services

### 1. PostgreSQL

Railway project → **New** → **Database** → **PostgreSQL**

### 2. morv-api (backend)

| Setting | Value |
|---------|--------|
| Root directory | `/` (repo root — **kosongkan** field) |
| **Railway config file** | `railway.toml` (repo root) |
| Builder | Nixpacks (`nixpacks.toml` di root via `nixpacksConfigPath`) |
| Healthcheck | `/health` |
| Custom domain | `api.morv.run` — **bukan** `morv.run` |

**Variables** (service morv-api → Variables → Add Reference untuk Postgres):

```
NODE_ENV=production
DATABASE_URL          ← Reference dari Postgres
BASE_RPC_URL=https://mainnet.base.org
MORV_TREASURY=0x...
PRIVY_APP_ID=...
PRIVY_APP_SECRET=...
MORV_CORS_ORIGINS=https://morv.run,https://YOUR-DASHBOARD.up.railway.app
```

**Jangan** set API keys model (GROQ, OPENAI, BANKR) di service ini — itu untuk CLI lokal saja.

Verify:

- `GET /health` → `{ "status": "ok" }`
- `GET /ready` → `{ "ready": true }` (butuh env + DB)

### 3. morv-web (dashboard)

| Setting | Value |
|---------|--------|
| Root directory | `/` (repo root — **jangan** `packages/dashboard`, monorepo butuh root `package.json`) |
| **Railway config file** | `packages/dashboard/railway.toml` (**wajib** — kalau kosong, Railway pakai root `railway.toml` = backend) |
| Watch paths | `packages/dashboard/**` (sudah di `railway.toml` sebagai `watchPatterns`) |
| Healthcheck | `/` |
| Custom domain | `morv.run` — **hapus** dari service morv-api |

```
NEXT_PUBLIC_MORV_API_URL=https://api.morv.run
NEXT_PUBLIC_PRIVY_APP_ID=...
NEXT_PUBLIC_MORV_TREASURY=0x...   # sama dengan MORV_TREASURY
```

Custom domain: pasang `morv.run` di service **morv-web**. API bisa `api.morv.run` di service morv-api.

---

## Connect CLI ke hosted API (public QUICKSTART)

Setelah deploy, di mesin lokal (`.env`):

```env
MORV_API_BASE_URL=https://morv-api.up.railway.app
MORV_API_KEY=mv_...    # dari morv.run login / register
GROQ_API_KEY=gsk_...
```

Atau pakai domain production:

```env
MORV_API_BASE_URL=https://api.morv.run
```

---

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| `morv.run` → `{"error":"Not found"}` | Service salah: itu **backend**. Set **Railway config file** = `packages/dashboard/railway.toml`, root = repo root (`/`), pindah domain `morv.run` ke morv-web |
| `ENOENT /package.json` saat build | Root directory salah (`packages/dashboard`). Ganti ke repo root — monorepo tidak bisa build dari subfolder saja |
| Deploy log: `backend ready` / `tsx` | Config file masih root `railway.toml` → backend start |
| Deploy log: `next build` / `next start` | Dashboard benar |
| 502 Bad Gateway | Target port domain = **8080** (Railway `PORT`), jangan set `PORT=3001` |
| Healthcheck failed | Cek Deploy Logs → `Missing env: DATABASE_URL` → link Postgres |
| `/ready` 503 | Lihat field `missing` di JSON response |
| NetworkError saat login | `NEXT_PUBLIC_MORV_API_URL` belum diset saat build → client fetch `localhost:3001`. Set `https://api.morv.run` di morv-web + redeploy |
| CORS error di browser | Tambah URL dashboard ke `MORV_CORS_ORIGINS` |
| Build warning secrets | Hapus GROQ/BANKR keys dari Railway morv-api variables |

---

## Push ke GitHub

```powershell
git push alamaxaja main
# atau
git push origin main
```

Branch lokal harus `main` (bukan `master`).
