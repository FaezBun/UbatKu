# This is a test line, ignore it

# UbatKu — Pembantu Rekod Ubat & Temujanji Klinik

Turn a photo of a medicine bag/label or clinic appointment card into a clear daily
medication schedule in Bahasa Malaysia or English — built for chronic patients, the
elderly, and caregivers.

- **Product requirements:** [`prd.md`](./prd.md)
- **Technical design & API contract:** [`design.md`](./design.md)
- **Shared types (backend ⇄ frontend contract):** [`shared/types.ts`](./shared/types.ts)

## Stack

Next.js 16 (App Router) + TypeScript + Tailwind v4 · ILMU API (OpenAI-compatible,
`https://api.ilmu.ai/v1`) · Docker Compose · deployed on team server `seb` (tailnet only).

## Quick start

```bash
cp .env.example .env      # fill in ILMU_API_KEY + AUTH_SECRET (openssl rand -base64 32)
npm install
npx prisma migrate dev    # + npx prisma db seed (demo user + record)
npm run dev               # http://localhost:3000
```

## Accounts (v2.1)

- **Email + password** signup works out of the box (bcrypt-hashed, JWT cookie session via Auth.js v5).
- **Demo account for judges:** `demo@ubatku.my` / `ubatku-demo` (seeded; owns the "Mak Aisyah (Demo)" record).
- **Google sign-in** (optional): create an OAuth client, set `AUTH_GOOGLE_ID` + `AUTH_GOOGLE_SECRET` and `NEXT_PUBLIC_GOOGLE_ENABLED=1` (Docker build arg), redirect URI `<origin>/api/auth/callback/google`.
- Every record is bound to its owner's account — `/api/rekod*` returns 401 without a session.

## Project layout & ownership

| Path | Owner | Purpose |
|---|---|---|
| `shared/types.ts` | shared | API contract — change by agreement only |
| `shared/mocks/*.json` | shared | Mock API responses for parallel development |
| `app/api/**` | backend | Route handlers (auth, rekod, extract / analyze / ask / export) |
| `lib/ilmu.ts`, `lib/llm-json.ts`, `lib/ics.ts`, `lib/auth.ts` | backend | ILMU client, JSON parser, .ics generator, Auth.js config |
| `app/**` (pages), `components/**`, `lib/i18n.ts`, `lib/storage.ts` | frontend | UI, BM/EN toggle, local storage |
| `Dockerfile`, `docker-compose.yml`, `deploy/deploy.sh` | backend | Server deployment |

## Deployment (server `seb`, tailnet only)

GitHub is the code hub; the server deploys by pulling `main` and rebuilding:

```bash
./deploy/deploy.sh        # on the server: git pull + docker compose up + health check
```

## AI models (ILMU)

| Model | Use |
|---|---|
| `ilmu-mini-v3.3` | image extraction, chat (cheap & fast) |
| `ilmu-v3.1` | schedule generation & explanations (reasoning) |
| `ilmu-vision-v1.3` | OCR fallback for messy labels |

## ⚠️ Medical disclaimer

UbatKu helps read and organise medication information. It is **not medical advice**.
Always confirm the schedule with a pharmacist or clinic.
