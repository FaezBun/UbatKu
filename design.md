# UbatKu — Technical Design Document

| | |
|---|---|
| Product | UbatKu — Medicine & Clinic Appointment Assistant |
| Hackathon | ILMUcode: Jom Bina (YTL AI Labs) — Build Week 1–8 Dec 2026 |
| Version | 2.0 (updated: SQLite+Prisma database, public live URL, ILMUcode API workflow) |
| Stack | Next.js 16 (App Router) + TypeScript + Tailwind v4 + Prisma + SQLite |
| AI Platform | ILMU API (YTL AI Labs) — `https://api.ilmu.ai/v1` (OpenAI-compatible) |
| Companion doc | `prd.md` (requirements; this doc implements them) |

---

## 1. Architecture Overview

```
┌───────────────────────────┐        ┌────────────────────────────────────────────┐
│  Browser (phone/desktop)  │        │  Team server "seb" (Docker Compose)        │
│                           │  HTTPS │                                            │
│  Next.js client (React)   │◄──────►│  Next.js 16 standalone (container)         │
│  - Scan / Upload          │        │  ├─ app/          (UI + server)            │
│  - Review & Confirm       │        │  ├─ app/api/*     (route handlers)         │
│  - Schedule / Chat / Export        │  └─ lib/          (ilmu, llm-json, ics, db)│
└───────────────────────────┘        │        │                   │              │
        ▲                            │        │ ILMU API          │ Prisma        │
        │ public HTTPS               │        ▼                   ▼              │
   Tailscale Funnel                  │  api.ilmu.ai        SQLite (Docker volume)│
   https://ubatku...ts.net           │  ilmu-mini-v3.3     rekod/ubat/jadual/    │
   (judges + Real User access)       │  ilmu-v3.1          temujanji + seed data │
                                     │  ilmu-vision-v1.3                          │
                                     └────────────────────────────────────────────┘
GitHub (FaezBun/UbatKu) ──push──► both devs ──► server pulls main ──► docker compose up
```

Key decisions (updated):

- **Next.js single repo, two owners** — backend owns `app/api/**` + `lib/**` + `prisma/**`,
  frontend owns pages/components.
- **SQLite + Prisma database** (per team decision) — records persist server-side in a
  Docker volume; realistic **dummy seed data** ("Mak Aisyah" demo profile) for
  development and demos. Photos are processed transiently and never persisted.
- **API key never reaches the browser** — all ILMU calls go through route handlers.
- **Public live URL via Tailscale Funnel** on the server (T&C 9.1.1 requires a URL
  judges can access; must stay live until 14 Dec 2026, and Finals Day if shortlisted).
- **Code generation via the ILMUcode API** (T&C 8.2) — see §2.

## 2. Tooling & Compliance (T&C 8.2 / 8.3 / 9.4)

- **ILMUcode has no Linux desktop build**, so the team uses **ILMUcode as an API**
  (T&C 1.3: ILMUcode "offers APIs for coding platforms, development environments or code
  generation tools"). Coding agents on Linux (e.g. Cline/KiloCode or any OpenAI-compatible
  agent) are pointed at the ILMUcode endpoint:
  - `baseURL: https://api.ilmu.ai/v1`
  - coding models: `ilmu-glm-5.3` (agentic/coding) and `ilmu-glm-5.3-flash`
  - auth: personal ILMUcode API key via env var (never committed — T&C 17.6)
- **All substantial product code is generated through ILMUcode**; session transcripts /
  screenshots are retained as usage evidence (T&C 8.3 allows the Organiser to request it).
- **Commit discipline:** every commit dated 1–8 Dec 2026; history intact; no backdating.
- **Third-party components credited** in README (Next.js, React, Tailwind, Prisma, ILMU
  models, icons/fonts) per 9.4.
- Other tooling (git, Docker, GitHub, editors, planning assistants) is permitted under
  8.2's second sentence as long as 9.4 is met.

## 3. Tech Stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | Next.js 16 (App Router) + TypeScript | `output: "standalone"` for Docker (Cache Components enabled) |
| Styling | Tailwind CSS v4 | Large-font, high-contrast defaults (NFR-03) |
| AI SDK | `openai` npm package | `baseURL: https://api.ilmu.ai/v1` |
| Database | **SQLite + Prisma** | Single file in Docker volume; `prisma migrate deploy` + `db seed` on deploy |
| State | React state + context | `lang`, current extraction; records fetched from API |
| Validation | `zod` | Validate ILMU output shapes at the boundary |
| Deploy | Docker Compose on `seb` + pull-based deploy script | Public URL via Tailscale Funnel |
| Tests | Vitest (parser, ics, schemas) + fixture images | See §11 |

## 4. Repository Structure & Ownership

```
ubatku/
├── prd.md / design.md              # shared — this document pair
├── shared/
│   ├── types.ts                    # SHARED CONTRACT — change only by agreement
│   └── mocks/                      # extraction.json, jadual.json for parallel dev
├── app/
│   ├── layout.tsx, page.tsx        # frontend — landing + record list
│   ├── scan/page.tsx               # frontend — upload/capture + review flow
│   ├── jadual/[id]/page.tsx        # frontend — schedule + detail + chat
│   └── api/                        # BACKEND
│       ├── health/route.ts         #   liveness (no LLM call)
│       ├── rekod/route.ts          #   GET list / POST create
│       ├── rekod/[id]/route.ts     #   GET / PATCH / DELETE one record
│       ├── extract/route.ts        #   image → structured extraction
│       ├── analyze/route.ts        #   extraction → schedule + explanations
│       ├── ask/route.ts            #   follow-up chat
│       └── export/ics/route.ts     #   schedule → .ics file
├── components/                     # frontend — UI components
├── lib/
│   ├── ilmu.ts                     # backend — ILMU client + model constants
│   ├── llm-json.ts                 # backend — fence-stripping JSON parser + retry
│   ├── ics.ts                      # backend — .ics generator
│   ├── db.ts                       # backend — Prisma client singleton
│   ├── i18n.ts                     # frontend — BM/EN string dictionary
│   └── storage.ts                  # frontend — API client for records
├── prisma/
│   ├── schema.prisma               # backend — data model (§5)
│   ├── migrations/                 # backend — committed migrations
│   └── seed.ts                     # backend — dummy "Mak Aisyah" demo data
├── test/fixtures/                  # backend — sample label photos
├── Dockerfile, docker-compose.yml  # backend — includes SQLite volume
├── deploy/deploy.sh                # backend — server pull + migrate + seed + up
├── .env.example                    # ILMU_API_KEY= (real .env git-ignored)
└── .gitignore
```

**Parallel-dev rule:** frontend builds against `shared/mocks/*.json` (shape identical to
live API responses); switching to live APIs is a one-line change.

## 5. Data Model

### 5.1 Prisma schema (SQLite)

```prisma
model Rekod {
  id        String     @id @default(cuid())
  nama      String                    // "Mak Aisyah"
  lang      String     @default("bm")
  ringkasan String     @default("")   // generated summary (WhatsApp text)
  disclaimer String    @default("")   // language-specific disclaimer used
  createdAt DateTime   @default(now())
  updatedAt DateTime   @updatedAt
  ubat      UbatItem[]
  temujanji Temujanji?
  slot      SlotMasa[]
}

model UbatItem {
  id           String  @id @default(cuid())
  rekodId      String
  rekod        Rekod   @relation(fields: [rekodId], references: [id], onDelete: Cascade)
  namaLabel    String                    // "Amlodipine 5mg" (as printed)
  warnaBentuk  String?
  dos          String                    // "1 biji"
  kekerapan    String                    // "sekali sehari"
  masaCadangan String                    // JSON array string ["pagi","malam"]
  arahan       String?
  tempoh       String?
  confidence   String                    // "high" | "low"
  fungsiMudah  String    @default("")
  tips         String    @default("")
  amaran       String    @default("")
}

model SlotMasa {
  id             String @id @default(cuid())
  rekodId        String
  rekod          Rekod  @relation(fields: [rekodId], references: [id], onDelete: Cascade)
  slot           String                 // "Pagi" | "Tengah hari" | "Petang" | "Malam"
  waktuCadangan  String
  peringatan     String
  ubatIds        String                 // JSON array of UbatItem.id
  urutan         Int    @default(0)
}

model Temujanji {
  id      String  @id @default(cuid())
  rekodId String  @unique
  rekod   Rekod   @relation(fields: [rekodId], references: [id], onDelete: Cascade)
  tarikh  String                       // ISO date "2026-12-15"
  masa    String?
  klinik  String?
  doktor  String?
  nota    String?
}
```

Notes:
- Photos are **never stored** — only the extracted, user-confirmed fields (16.2).
- `prisma/seed.ts` creates the "Mak Aisyah" demo profile (4 medicines + 1 appointment)
  matching `shared/mocks/*` so demos work on a fresh deploy.

### 5.2 Shared TypeScript contract (`shared/types.ts`)

Unchanged from v1 (`UbatItem`, `Temujanji`, `ExtractionResult`, `SlotMasa`, `TeranganUbat`,
`Jadual`, `ChatMessage`, `ApiError`, request/response payloads) — these are the wire
format for API responses. `Rekod` (storage) is now the Prisma-backed aggregate; the API
returns it shaped as `{ id, nama, lang, extraction: ExtractionResult, jadual: Jadual, ... }`
so the frontend contract from v1 stays valid.

## 6. API Contract

All endpoints: JSON, no auth (public URL; see §9 hardening). Errors use `ApiError`.

| Endpoint | Request | Response | Notes |
|---|---|---|---|
| `GET /api/health` | — | `{ status: "ok", ... }` | No LLM/DB cost; used by deploy script |
| `GET /api/rekod` | — | `Rekod[]` (summaries) | Record list |
| `POST /api/rekod` | `{ nama, lang }` | `Rekod` | Create empty record |
| `GET /api/rekod/[id]` | — | `Rekod` | Full record |
| `PATCH /api/rekod/[id]` | partial `ExtractionResult` or `Jadual` | `Rekod` | Save user-confirmed edits |
| `DELETE /api/rekod/[id]` | — | `{ ok: true }` | Remove record |
| `POST /api/extract` | `{ imageBase64, mimeType }` | `ExtractionResult` | Stateless; 400 `IMAGE_TOO_LARGE`/`IMAGE_FORMAT`, 422 `OCR_GAGAL`, 502 `PARSE_GAGAL`, 429 `RATE_LIMITED` |
| `POST /api/analyze` | `{ extraction, lang }` | `Jadual` | Generated from confirmed data |
| `POST /api/ask` | `{ question, context, history, lang }` | `{ answer }` | P1; refuses clinical advice |
| `POST /api/export/ics` | `{ jadual, temujanji, tarikhMula, lang }` | `.ics` file | WhatsApp link generated client-side from `jadual.ringkasan` |

## 7. ILMU Integration Pipeline

| Stage | Model | Why | Params |
|---|---|---|---|
| Extract (image → JSON) | `ilmu-mini-v3.3` | cheap (RM 0.20/1M), fast, image input + JSON mode | `temperature: 0`, `response_format: json_object` |
| OCR fallback | `ilmu-vision-v1.3` | specialised OCR for messy labels | text → re-structured |
| Analyze (schedule + explanations) | `ilmu-v3.1` | flagship reasoning — dosing correctness matters | `temperature: 0.3`, JSON mode |
| Chat follow-up (P1) | `ilmu-mini-v3.3` | conversational | `temperature: 0.5` |

Known quirks (from ILMU docs): JSON may arrive wrapped in markdown fences even in JSON
mode — `lib/llm-json.ts` strips fences, takes the first balanced `{...}`, retries once,
falls back to the OCR model. `json_schema` is not guaranteed — we validate with zod.

### Prompt strategy (templates in Appendix A)

- Extract: "read Malaysian clinic medicine labels; extract only what is printed; never
  guess doses — set confidence 'low'"; teaches BM shorthand (`1x1`, `b.d.`, `p.c.`, ...).
- Analyze: plain language (primary-school level) in `lang`, grouped by time of day,
  colour/shape cues for pill identification.
- Chat: schedule-context only; refuse diagnosis/interaction questions.

## 8. Frontend Design

| Route | Purpose | Key components |
|---|---|---|
| `/` | Record list + "Scan ubat" CTA + disclaimer/privacy note | `RecordCard`, `LangToggle` |
| `/scan` | Upload/camera → preview → review & confirm | `ImagePicker`, `ExtractionTable`, `ConfidenceBadge`, `UnclearAlert` |
| `/jadual/[id]` | Schedule + medicine detail + chat (P1) | `ScheduleTimeline`, `UbatCard`, `ChatPanel`, `ExportBar` |

- `LangContext` (default `bm`) drives UI strings and the `lang` sent to analyze/ask.
- Records fetched/saved through `/api/rekod*` (`lib/storage.ts` client).
- Accessibility: ≥18px base font, ≥44px tap targets, high contrast, print stylesheet.
- Loading states: "Sedang membaca label ubat..." skeleton during extraction.

## 9. Deployment & Infrastructure

**Topology:** one team server `seb` (tailnet `100.124.41.46`), Docker Compose, SQLite
volume. **Public access via Tailscale Funnel** (T&C 9.1.1) — judges and the Real User
reach `https://ubatku.<node>.ts.net`; the app itself listens on port 3000 in-container.

### 9.1 Containerisation

- `Dockerfile`: multi-stage `node:22-alpine`, `npm ci`, `npm run build` (Next standalone),
  copy `public` + `.next/static` into standalone, non-root user.
- `docker-compose.yml`:
  - `ubatku` service (port 3000), `env_file: .env`
  - named volume `ubatku-data` mounted for the SQLite file (path configured via
    `DATABASE_URL=file:/data/ubatku.db`)

### 9.2 Deploy flow (pull-based, GitHub → server)

`deploy/deploy.sh` on the server:
1. `git fetch origin main && git reset --hard origin/main`
2. `docker compose build && docker compose up -d`
3. `docker compose run --rm ubatku npx prisma migrate deploy`
4. `docker compose run --rm ubatku npx prisma db seed` (idempotent — demo profile only)
5. Health check `curl http://localhost:3000/api/health`

Run manually or via cron (every 5 min) during Build Week. **Requirement:** the server
needs read access to `git@github.com-faezbun:FaezBun/UbatKu.git` (register the server's
public key on GitHub — one-time setup).

### 9.3 Live URL (team subdomain)

- The team lead registers a **subdomain** (e.g. `ubatku.<domain>`) pointing at server
  `seb`, fronted by a reverse proxy (Caddy/Nginx) with HTTPS. This is the **live URL**
  submitted under T&C 9.1.1.
- Fallback option if the domain is not ready: `tailscale funnel --bg 443` publishes
  `https://<node>.ts.net` from the same server.
- Uptime requirement: live from 6 Dec until **14 Dec 2026** (and Finals Day if Top 10).

### 9.4 Environment & ops

| Item | Value |
|---|---|
| Env vars (server `.env`) | `ILMU_API_KEY=`, `DATABASE_URL=file:/data/ubatku.db` |
| Health endpoint | `GET /api/health` (no LLM call) |
| Logs | `docker compose logs -f` — never log image contents or extracted personal data |
| Rollback | `git checkout <sha> && docker compose up -d --build` |
| Backup | Copy `ubatku-data` volume (demo data only; cheap) |

## 10. Security, Privacy & Compliance

- **Secrets:** `ILMU_API_KEY` only in server `.env` (T&C 17.6 — no keys in the repo).
  Two keys exposed in team chat during planning are **replaced** in the ILMU dashboard
  (T&C 14.3 — credentials are personal).
- **Privacy-by-design (T&C 16.2):** no photo persistence; only user-confirmed extracted
  fields stored; **all submission materials (demo video, screenshots, proof) use the
  dummy seed profile**; Real User session only with written consent (16.1); no personal
  data in logs; short in-app privacy statement.
- **Public hardening:** security headers (CSP, X-Frame-Options, nosniff), request body
  size limits (~7MB base64), rate-limit `/api/extract` lightly, keep DB unreachable
  except through the app.
- **Clinical safety:** disclaimer everywhere; confirmation gate; chat refuses clinical
  advice (prompt-enforced).

## 11. Testing Strategy

| Kind | Scope | Owner |
|---|---|---|
| Unit (Vitest) | `llm-json.ts` fence stripping, `ics.ts` output, zod schemas | Backend |
| Fixture tests | `/api/extract` against `test/fixtures/*.jpg` (real clinic bags & cards) | Backend |
| Seed/db tests | `prisma db seed` idempotent; record CRUD round-trip | Backend |
| Contract tests | `shared/mocks/*.json` match zod schemas exactly | Both |
| Manual demo test | Full flow on 2 phones + laptop via public URL; print view | Frontend |
| Real User session | Scripted session 5 Dec, bug list same day | Both |
| Demo fallback | 3–5 prepared sample photos ("Cuba contoh" button) | Both |

## 12. Technical Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Model wraps/validates JSON badly | Fence stripping + retry + fallback + zod |
| OCR reads wrong dose | `perluSemak` gate, confidence flags, user edit screen |
| Public URL exposes data | Demo-only data in video/proof; hardening (§10); no personal data in logs |
| GitHub push blocked (SHA-256 repo vs GitHub SHA-1) | Re-create server checkout as SHA-1 clone; keep commit history on GitHub (9.1.2) |
| Server unreachable during judging window | Health ping; keep Funnel up to 14 Dec; quick restart script |
| Docker build slow on server | `node:22-alpine`, npm cache layer, standalone output |

## Appendix A — Prompt Templates (draft)

**Extract (system):**
> You read medicine labels and appointment cards from Malaysian clinics. Extract ONLY
> what is printed in the image into the required JSON. Never guess: if text is unclear,
> set that field's confidence to "low" and describe the problem in `amaranKabur`.
> Understand local shorthand: 1x1 = once daily, 1x2 = twice daily, b.d. = twice daily,
> t.d.s. = three times daily, p.c. = after meals, a.c. = before meals.

**Analyze (system):**
> You are a careful medication-schedule helper for elderly Malaysian patients. Build a
> daily schedule from the confirmed JSON. Use simple words (primary-school level) in
> {lang}. Group by time of day. Include colour/shape cues. Never give medical advice;
> always remind users to confirm with their pharmacist or clinic. Output JSON only.

**Chat (system, P1):**
> Answer briefly in {lang} using ONLY the provided schedule context. For drug
> interactions, diagnosis, or dose changes, reply with a short refusal directing the
> user to a pharmacist or doctor.

## Appendix B — ILMU Model Reference (verified 2026-12-01)

| Model | Use in UbatKu | Context | PAYG (RM/1M in / out) |
|---|---|---|---|
| `ilmu-mini-v3.3` | extract, chat | 200K | 0.20 / 1.20 |
| `ilmu-v3.1` | schedule analysis | 200K | 4.00 / 16.00 |
| `ilmu-vision-v1.3` | OCR fallback | 128K | 1.60 / 4.80 |
| `ilmu-glm-5.3` / `-flash` | ILMUcode API — code generation (T&C 8.2) | 1M | 5.15/16.05 · 0.55/1.85 |

- Product inference base URL: `https://api.ilmu.ai/v1` (OpenAI SDK compatible).
- ILMUcode coding agents use the same endpoint with the coding models.
- Data residency: Malaysia. BM/Manglish corpus trained — good fit for our prompts.

## Appendix C — Submission Checklist (T&C 9.1)

- [ ] Live URL (public, up until 14 Dec 2026 / Finals Day)
- [ ] GitHub repo link with commit history intact (public or judging account)
- [ ] Demo video ≤ 2 minutes (English or BM)
- [ ] Proof of Real User use + written consent (16.1)
- [ ] Submit via Hackathon Site before **11:59am MYT, 8 Dec 2026**
