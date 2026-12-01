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
cp .env.example .env      # fill in ILMU_API_KEY
npm install
npm run dev               # http://localhost:3000
```

## Project layout & ownership

| Path | Owner | Purpose |
|---|---|---|
| `shared/types.ts` | shared | API contract — change by agreement only |
| `shared/mocks/*.json` | shared | Mock API responses for parallel development |
| `app/api/**` | backend | Route handlers (extract / analyze / ask / export) |
| `lib/ilmu.ts`, `lib/llm-json.ts`, `lib/ics.ts` | backend | ILMU client, JSON parser, .ics generator |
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
