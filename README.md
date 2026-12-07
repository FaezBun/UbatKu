# UbatKu — Pembantu Rekod Ubat & Temujanji Klinik

Turn a photo of a medicine label, clinic appointment card, or **MySejahtera
appointment screenshot** into a clear daily medication schedule in Bahasa
Malaysia or English — built for chronic patients, the elderly, and caregivers.

Built with **ILMUcode** for the ILMUcode: Jom Bina hackathon (YTL AI Labs,
Dec 2026).

- **Live URL:** https://ubatku.faezyahizan.xyz
- **Demo account (for judges):** `demo@ubatku.my` / `ubatku-demo`
- Product requirements: [`prd.md`](./prd.md)
- Technical design & API contract: [`design.md`](./design.md)
- Shared types (backend ⇄ frontend contract): [`shared/types.ts`](./shared/types.ts)

## Features

- 📷 **Scan medicine labels** — camera opens directly on phones; AI extracts
  medicines, doses, timing and plain-language explanations
- 📅 **Scan appointment cards / MySejahtera screenshots** — the appointment
  (date, time, clinic) is autofilled for review; manual entry always available
- ✍️ **Manual entry fallback** — "Isi Manual" when a scan can't be read, or for
  typing from the start
- ✔️ **Review & confirm gate** — nothing is saved without the user checking it
  (safety: never present unverified OCR as medical advice)
- 💊 **Daily schedule** in simple BM/EN, grouped Pagi → Tengah hari → Petang →
  Malam; dates displayed DD-MM-YYYY
- ☑️ **"Sudah Makan ✓" check-off** — one tap per slot per day records the
  actual time taken; full days show ✓ in the calendar and build a 🔥 streak
  (consecutive fully-completed days, today-partial safe)
- 🔊 **"Baca Untuk Saya" (Read For Me)** — the schedule is read aloud via
  ILMU text-to-speech for users who find reading hard; the button becomes
  **Hentikan Suara / Sambung Bacaan** while playing (one familiar tap to
  stop, no dead-looking button)
- 📨 **Progress share** — today's slot states + streak as a WhatsApp message
  for remote family members
- 🍽️ **Routine context** — optional plain-language cues ("lepas sarapan")
  editable inline on the schedule; shown read-only elsewhere and printed with
  a "bukan arahan doktor" note (never fed into timing or AI generation)
- 🗓️ **In-app calendar** — no .ics import needed (elderly-friendly); appointment
  days marked 📅, fully-taken days marked ✓; 📅 **.ics export** also available
- ✏️ **Full editing** — add/edit/remove medicines (e.g. discontinued) and
  appointments (postpone/cancel); saving regenerates the schedule, including
  removing an OCR-derived time slot
- 👤 **Scan-to-existing patient** — scanning again for a known patient
  updates that record instead of creating duplicates
- 💬 **WhatsApp share** — schedule sorted by time of day with meal instructions
- 🖨️ Print-friendly view
- 🔐 **Accounts** — email + password (bcrypt) or Google sign-in; every record is
  private to its owner (`/api/rekod*` returns 401 without a session). Google
  sessions resolve to the local user row (JWT `sub` is the DB id — see
  `lib/auth.ts`), so saves work on the first try
- 💾 Scan drafts survive navigating away and back
- 🌐 BM/EN language toggle throughout

## Stack

Next.js 16 (App Router) + TypeScript + Tailwind v4 + Prisma (SQLite) +
Auth.js v5 · ILMU API (OpenAI-compatible, `https://api.ilmu.ai/v1`, hosted in
Malaysia) · Docker Compose on the team server behind a Cloudflare Tunnel.

## Quick start

```bash
cp .env.example .env      # fill in ILMU_API_KEY + AUTH_SECRET (openssl rand -base64 32)
npm install
npx prisma migrate dev    # + npx prisma db seed (demo user + record)
npm run dev               # http://localhost:3000
```

## AI models (ILMU)

**Current configuration** (`lib/ilmu.ts`) — the four pipeline roles use
`ilmu-glm-5.3-flash`, and text-to-speech uses `ilmu-tts-v2.1`:

| Role | Configured model |
|---|---|
| Image extraction (labels + MySejahtera screenshots) | `ilmu-glm-5.3-flash` |
| OCR fallback for messy labels | `ilmu-glm-5.3-flash` |
| Schedule generation & plain-language explanations | `ilmu-glm-5.3-flash` |
| Follow-up chat | `ilmu-glm-5.3-flash` |
| "Baca Untuk Saya" text-to-speech | `ilmu-tts-v2.1` (voice `nova`) |

The TTS model was verified against the live API (2026-12-03): HTTP 200 with a
real MP3 response; the voice must be one of the API's supported names (`nova`,
`shimmer`, …) — anything else returns 400.

The original design (design.md §7) planned a multi-model split (`ilmu-mini-v3.3`
extract/chat · `ilmu-v3.1` analyze · `ilmu-vision-v1.3` OCR fallback). On
2026-12-03 those models returned `403 model_not_allowed` (observed access
restriction; account-specific cause not established), so the constants were
switched to `ilmu-glm-5.3-flash`. A limited blank-image test with flash
returned HTTP 200 — not proof of extraction accuracy or full compatibility.
Any future model change is a team decision with compatibility checks (image
input, JSON mode), not something to do just because documentation differs.

## Project layout & ownership

| Path | Owner | Purpose |
|---|---|---|
| `shared/types.ts` | shared | API contract — change by agreement only |
| `shared/mocks/*.json` | shared | Mock API responses for parallel development |
| `app/api/**` | backend | Route handlers (auth, rekod, check-in/pengambilan, tts, extract/analyze/ask/export) |
| `lib/ilmu.ts`, `lib/llm-json.ts`, `lib/pipeline.ts`, `lib/auth.ts` | backend | ILMU client, JSON parser, extraction/analyze pipeline, Auth.js config |
| `app/**` (pages), `components/**`, `lib/i18n.ts` | frontend | UI, BM/EN strings, calendar, editors |
| `Dockerfile`, `docker-compose.yml`, `deploy/deploy.sh` | backend | Server deployment |

## Deployment

Runs in Docker Compose on the team server (`seb`): Next.js standalone + Prisma
migrations + seed run automatically at container start; SQLite lives in a named
Docker volume. Public access via Cloudflare Tunnel →
`https://ubatku.faezyahizan.xyz`. Behind the tunnel, `AUTH_URL` must be set to
the public origin in the server `.env` — otherwise auth redirects (signout,
Google callback) go to the container bind address (`http://0.0.0.0:3000`).

```bash
./deploy/deploy.sh                 # on the server: git pull (default branch main)
BRANCH=prod ./deploy/deploy.sh     # deploy the testing branch instead
```

Branch workflow: `zaf` (frontend work) → `prod` (testing) → `main` (release) →
server.

## Compliance notes (hackathon T&C)

- Builds made using ILMUcode (T&C 8.2); commits within Build Week only (8.3)
- Photos are processed transiently and never stored; demo data is used in
  submission materials (T&C 16.2)
- ILMU inference is hosted in Malaysia (PDPA-aligned data residency)

## ⚠️ Medical disclaimer

UbatKu helps read and organise medication information. It is **not medical
advice**. Always confirm the schedule with a pharmacist or clinic.
