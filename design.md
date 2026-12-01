# UbatKu — Technical Design Document

| | |
|---|---|
| Product | UbatKu — Medicine & Clinic Appointment Assistant |
| Version | 1.0 (Draft for hackathon) |
| Date | 2026-12-01 |
| Stack | Next.js (App Router) + TypeScript + Tailwind, deployed via Docker Compose |
| AI Platform | ILMU API (YTL AI Labs) — `https://api.ilmu.ai/v1` (OpenAI-compatible) |
| Companion doc | `prd.md` (requirements; this doc implements them) |

---

## 1. Architecture Overview

```
┌───────────────────────────┐        ┌────────────────────────────────────────┐
│  Browser (phone/desktop)  │        │  Team server (tailnet only)            │
│                           │        │                                        │
│  Next.js client (React)   │  HTTPS │  Next.js standalone (Docker container) │
│  - Scan / Upload          │◄──────►│  ├─ app/  (UI server + static)         │
│  - Review & Confirm       │        │  └─ app/api/*  (route handlers)        │
│  - Schedule / Chat / Export        │        │                               │
│  localStorage (records)   │        │        │ server-side only             │
└───────────────────────────┘        │        ▼                               │
                                     │  ILMU API (api.ilmu.ai, hosted in MY)  │
                                     │  - ilmu-mini-v3.3  (extract, chat)     │
                                     │  - ilmu-v3.1       (schedule/analysis) │
                                     │  - ilmu-vision-v1.3 (OCR fallback)     │
                                     └────────────────────────────────────────┘
GitHub (main) ──push──► GitHub Actions (self-hosted runner on the server)
                        └──► docker compose build && up ──► app restarted
```

Key decisions:

- **Single Next.js repo** — one deployable, two owners (backend owns `app/api/**` +
  `lib/**` core, frontend owns pages/components). Simplest for a 2-person team.
- **API key never reaches the browser.** All ILMU calls go through Next.js route
  handlers on the server.
- **User records live in `localStorage`** — no database, no accounts (P0). The server is
  stateless. (If records must survive devices later, add SQLite — P2.)
- **Tailnet-only access** — the server is not exposed to the public internet; teammates
  and demo devices join the tailnet (Tailscale).

## 2. Tech Stack

| Layer | Choice | Notes |
|---|---|---|
| Framework | Next.js 15 (App Router) + TypeScript | `output: "standalone"` for Docker |
| Styling | Tailwind CSS | Large-font, high-contrast defaults (NFR-03) |
| AI SDK | `openai` npm package | `baseURL: https://api.ilmu.ai/v1` |
| State | React state + context (no Redux) | `lang`, `records`, current extraction |
| Validation | `zod` | Validate ILMU output shapes at the boundary |
| Storage | `localStorage` (JSON, versioned key) | Key: `ubatku:records:v1` |
| Deploy | Docker Compose + GitHub Actions (self-hosted runner) | See §10 |
| Tests | Vitest (parser, ics, zod schemas) + fixture images | See §11 |

## 3. Repository Structure & Ownership

```
ubatku/
├── prd.md / design.md              # shared — this document pair
├── shared/
│   └── types.ts                    # SHARED CONTRACT — change only by agreement
├── app/
│   ├── layout.tsx, page.tsx        # frontend — landing + record list
│   ├── scan/page.tsx               # frontend — upload/capture + review flow
│   ├── jadual/[id]/page.tsx        # frontend — schedule + medicine detail + chat
│   └── api/                        # BACKEND
│       ├── extract/route.ts        #   image → structured extraction
│       ├── analyze/route.ts        #   extraction → schedule + explanations
│       ├── ask/route.ts            #   follow-up chat
│       └── export/ics/route.ts     #   schedule → .ics file
├── components/                     # frontend — UI components
├── lib/
│   ├── ilmu.ts                     # backend — ILMU client + model constants
│   ├── llm-json.ts                 # backend — fence-stripping JSON parser + retry
│   ├── ics.ts                      # backend — .ics generator
│   ├── i18n.ts                     # frontend — BM/EN string dictionary
│   └── storage.ts                  # frontend — localStorage record store
├── shared/mocks/                   # shared — extraction.json, jadual.json for parallel dev
├── test/fixtures/                  # backend — sample label photos for tests
├── Dockerfile, docker-compose.yml  # backend
├── .github/workflows/deploy.yml    # backend
├── .env.example                    # ILMU_API_KEY= (real .env git-ignored)
└── .gitignore
```

**Parallel-dev rule:** frontend builds against `shared/mocks/*.json`; backend keeps mock
shape identical to live API responses so the switch is a one-line change.

## 4. Data Model (`shared/types.ts`)

```typescript
export type Lang = "bm" | "en";
export type Confidence = "high" | "low";

export interface UbatItem {
  id: string;                       // uuid generated server-side
  namaLabel: string;                // text as printed on the label ("Amlodipine 5mg")
  warnaBentuk: string | null;       // "putih bulat"
  dos: string;                      // "1 biji"
  kekerapan: string;                // "sekali sehari"
  masaCadangan: string[];           // ["pagi"] — pagi|tengah hari|petang|malam
  arahan: string | null;            // "lepas sarapan"
  tempoh: string | null;            // "30 hari"
  confidence: Confidence;
}

export interface Temujanji {
  tarikh: string;                   // ISO date "2026-12-15" (null → unknown field omitted)
  masa: string | null;              // "09:30"
  klinik: string | null;
  doktor: string | null;
  nota: string | null;
}

export interface ExtractionResult {
  items: UbatItem[];
  temujanji: Temujanji | null;
  amaranKabur: string[];            // human-readable warnings about unclear label parts
  perluSemak: boolean;              // true if any confidence === "low" or amaranKabur non-empty
}

export interface SlotMasa {
  slot: string;                     // "Pagi" | "Tengah hari" | "Petang" | "Malam"
  waktuCadangan: string;            // "7:00–8:00 pagi, selepas sarapan"
  ubat: { id: string; namaLabel: string; warnaBentuk: string | null; dos: string }[];
  peringatan: string;               // plain-language action line for this slot
}

export interface TeranganUbat {
  fungsiMudah: string;              // "Ubat ini membantu menurunkan tekanan darah..."
  tips: string;
  amaran: string;                   // "Jangan berhenti makan ubat tanpa cakap dengan doktor."
}

export interface Jadual {
  jadualHarian: SlotMasa[];
  teranganUbat: Record<string, TeranganUbat>;  // keyed by UbatItem.id
  ringkasan: string;                // short summary used for WhatsApp text
  disclaimer: string;
}

export interface ChatMessage { role: "user" | "assistant"; content: string; }

export interface ApiError {
  error: {
    code: "IMAGE_TOO_LARGE" | "IMAGE_FORMAT" | "OCR_GAGAL" | "PARSE_GAGAL"
        | "RATE_LIMITED" | "INTERNAL";
    message: string;                // safe to show; localized later on the client
  };
}
```

**localStorage record** (`ubatku:records:v1`):

```typescript
export interface Rekod {
  id: string;
  nama: string;                     // e.g. "Mak Aisyah"
  lang: Lang;
  extraction: ExtractionResult;     // user-confirmed version
  jadual: Jadual;
  createdAt: string; updatedAt: string;
}
```

## 5. API Contract

All endpoints: `POST`, `Content-Type: application/json`, no auth (tailnet-only).
Errors always returned as `ApiError` with an appropriate HTTP status.

### 5.1 `POST /api/extract`

Turns a photo into a structured extraction draft.

```typescript
req: { imageBase64: string; mimeType: "image/jpeg" | "image/png" | "image/webp" }
res: 200 → ExtractionResult
     400 → IMAGE_TOO_LARGE (base64 payload > ~7 MB / decoded > 5 MB)
     400 → IMAGE_FORMAT
     422 → OCR_GAGAL   (model could not read anything useful)
     502 → PARSE_GAGAL (LLM output invalid JSON after retry)
     429 → RATE_LIMITED
```

Behaviour:
1. Validate size/format (frontend also compresses to max 1600px before upload).
2. Call `ilmu-mini-v3.3` with image + `response_format: {"type":"json_object"}`.
3. Parse via `lib/llm-json.ts` (fence-stripping, one retry). On second failure →
   fallback single attempt with `ilmu-vision-v1.3` for raw text, then `ilmu-mini-v3.3`
   text-only structuring. Still failing → `PARSE_GAGAL`.
4. Server generates `id` per item and sets `perluSemak`.

### 5.2 `POST /api/analyze`

Generates the friendly schedule + explanations from *user-confirmed* extraction.

```typescript
req: { extraction: ExtractionResult; lang: Lang }
res: 200 → Jadual
     400 → PARSE_GAGAL / 429 → RATE_LIMITED / 500 → INTERNAL
```

Behaviour: `ilmu-v3.1` (JSON mode) with a BM/EN system prompt; output validated with
zod; `disclaimer` appended server-side (never model-generated).

### 5.3 `POST /api/ask` (P1)

```typescript
req: { question: string; context: Jadual; history: ChatMessage[]; lang: Lang }
res: 200 → { answer: string }
```

Behaviour: `ilmu-mini-v3.3`, schedule embedded as context. System prompt **must** refuse
diagnosis/drug-interaction questions with "sila tanya farmasi/doktor" redirect
(FR-12 + §10 Safety).

### 5.4 `POST /api/export/ics` (P0)

```typescript
req: { jadual: Jadual; temujanji: Temujanji | null; tarikhMula: string; lang: Lang }
res: 200 → text/calendar (.ics attachment)
```

One all-day "Medication schedule" event + one timed event per appointment.
Frontend downloads the file; WhatsApp share is generated client-side from
`jadual.ringkasan` via `https://wa.me/?text=...` (no backend needed).

## 6. ILMU Integration Pipeline

| Stage | Model | Why | Params |
|---|---|---|---|
| Extract (image → JSON) | `ilmu-mini-v3.3` | cheap (RM 0.20/1M), fast, image input + JSON mode supported | `temperature: 0`, `response_format: json_object`, `max_tokens: 2000` |
| OCR fallback | `ilmu-vision-v1.3` | specialised OCR for messy labels | text output, then re-structured |
| Analyze (schedule + explanations) | `ilmu-v3.1` | flagship reasoning — dosing/timing correctness matters | `temperature: 0.3`, `response_format: json_object` |
| Chat follow-up (P1) | `ilmu-mini-v3.3` | high-volume conversational | `temperature: 0.5` |

Known quirks and how we handle them (from ILMU docs + measurement):

- **JSON may arrive wrapped in markdown** (```` ```json ... ``` ````) even in JSON mode —
  `lib/llm-json.ts` strips fences and takes the first balanced `{...}` block before
  `JSON.parse`. Every parse failure triggers **exactly one** retry with an explicit
  "return raw JSON only" reminder.
- **GLM models only support `tool_choice: "auto"`** — we don't use forced tool calls.
- **`json_schema` is not guaranteed** — we validate with zod client-side of the model
  instead of relying on the API.
- **Timeouts:** requests without streaming stop at ~110s; our targets are far below, and
  route handlers set a 60s abort with a friendly error.

### Prompt strategy (summary; full templates in Appendix A)

- Extract system prompt: *"You read Malaysian clinic medicine labels. Extract exactly
  what is printed. If unclear, set confidence 'low' — never guess the dose."*
  BM abbreviations taught in-prompt: `1x1` = once daily, `b.d.` = twice daily,
  `p.c.` = after meals, `a.c.` = before meals, etc.
- Analyze system prompt: plain language, primary-school reading level, output in the
  requested `lang`, morning-first ordering, colour/appearance cues ("warna putih")
  to help elderly users identify pills.

## 7. Frontend Design

### Pages

| Route | Purpose | Key components |
|---|---|---|
| `/` | Record list + "Scan ubat" CTA + disclaimer | `RecordCard`, `LangToggle` |
| `/scan` | Upload/camera → preview → review & confirm | `ImagePicker`, `ExtractionTable`, `ConfidenceBadge`, `UnclearAlert` |
| `/jadual/[id]` | Schedule + per-medicine detail + chat (P1) | `ScheduleTimeline`, `UbatCard`, `ChatPanel`, `ExportBar` |

### State & i18n

- `LangContext` (default `bm`) drives both UI strings (`lib/i18n.ts`) and the `lang`
  sent to `/api/analyze` & `/api/ask`.
- Records loaded/saved through `lib/storage.ts`; re-analysis on edit (debounced "jana
  semula" button rather than automatic calls).

### Accessibility & elderly-first defaults

- Base font 18px+, schedule action lines 20px+, high-contrast palette, tap targets ≥ 44px,
  minimal steps per screen, icons paired with words.
- Print stylesheet: black-on-white, 16pt+, one page per day.

### Loading / error states

- Extraction: progress skeleton + reassurance text ("Sedang membaca label ubat... 30 saat").
- Every `ApiError.code` maps to a friendly BM/EN message with a retry action.

## 8. Error Handling Strategy

| Layer | Strategy |
|---|---|
| Client | Compress/validate images before upload; friendly messages per error code; retry button |
| Route handlers | try/catch → typed `ApiError`; never leak stack traces or the API key |
| LLM output | zod validation + fence stripping + one retry + model fallback (§6) |
| Rate limit | Surface `RATE_LIMITED` with "cuba lagi dalam 1 minit" |

## 9. Security & Secrets

- `ILMU_API_KEY` lives only in the server's `.env` (mounted into the container); added to
  `.gitignore`; never referenced in client bundles (`NEXT_PUBLIC_*` is never used for it).
- ⚠️ Two keys have already been pasted into chat history during planning — **rotate both
  in the ILMU dashboard after the hackathon.**
- Tailnet-only exposure (§10) means no public attack surface; still keep the container
  non-root and the dependency lockfile committed.
- No auth in MVP (assumption: private tailnet). If exposed publicly later: add auth
  before anything else.

## 10. Deployment & Infrastructure

**Topology:** one team server on the tailnet. Access via Tailscale (MagicDNS or
Tailscale Serve for HTTPS). Nothing is published to the public internet.

### 10.1 Containerisation

```dockerfile
# Dockerfile (sketch)
FROM node:22-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci
FROM node:22-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build          # next.config: output: "standalone"
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
EXPOSE 3000
CMD ["node", "server.js"]
```

```yaml
# docker-compose.yml (sketch)
services:
  ubatku:
    build: .
    restart: unless-stopped
    env_file: .env            # ILMU_API_KEY=... (server-local, never committed)
    ports:
      - "3000:3000"
```

Optional HTTPS nicety: `tailscale serve` on the server proxies
`https://ubatku.<machine>.<tailnet>.ts.net` → `localhost:3000` so demo devices just open
a normal URL while on the tailnet.

### 10.2 CI/CD — GitHub → server (pull-based)

**Chosen approach (updated 2026-12-01):** GitHub is the code hub only — both developers
push there (the frontend owner pushes directly). The **server drives deployment**: it
pulls the latest `main` from GitHub and rebuilds with Docker Compose. No GitHub Actions
is required.

- On the server: `deploy/deploy.sh` → `git fetch` + `git reset --hard origin/main` +
  `docker compose build` + `docker compose up -d` + health check (`/api/health`).
- Run manually (`./deploy/deploy.sh`) or automatically via cron (every 5 minutes) for
  hands-off deploys during the hackathon.
- **Requirement:** the server needs read access to `git@github.com-faezbun:FaezBun/UbatKu.git`
  — register the server's `~/.ssh/id_faezbun.pub` on the GitHub account (SSH keys or
  repo deploy key).

> Historical note: an earlier draft used a GitHub Actions self-hosted runner. The
> pull-based script above replaces it — simpler, and nothing is exposed outside the tailnet.

### 10.3 Environment & ops

| Item | Value |
|---|---|
| Env vars (server `.env`) | `ILMU_API_KEY=sk-...` |
| Health endpoint | `GET /api/health` → `{ status: "ok" }` (cheap, no LLM call) |
| Logs | `docker compose logs -f` — no request/response bodies with images logged |
| Rollback | `git checkout <sha> && docker compose up -d --build` |
| Backups | None needed (state is client-side); `shared/` + repo is the source of truth |

## 11. Testing Strategy

| Kind | Scope | Owner |
|---|---|---|
| Unit (Vitest) | `llm-json.ts` fence stripping & malformed JSON, `ics.ts` output format, zod schemas | Backend |
| Fixture tests | Run `/api/extract` against `test/fixtures/*.jpg` (real clinic bags & appointment cards) and assert field accuracy | Backend |
| Contract tests | Mock responses in `shared/mocks/` match zod schemas exactly | Both |
| Manual demo test | Full flow on 2 phones + laptop over tailnet, incl. print view | Frontend |
| Demo fallback | 3–5 prepared sample photos wired to a "Cuba contoh" button | Both |

## 12. Technical Risks & Mitigations

| Risk | Mitigation |
|---|---|
| Model wraps/validates JSON badly | Fence stripping + retry + fallback model + zod (§6) |
| OCR reads wrong dose | `perluSemak` gate, `confidence: "low"` flags, user edit screen (PRD FR-03/04) |
| Image payload too large | Client-side compression to 1600px / 5 MB hard limit |
| Server unreachable in demo | Tailnet pre-checked; phone hotspot + tailscale exit; demo on laptop too |
| Docker build slow on server | `node:22-alpine`, npm cache layer, `standalone` output |

## Appendix A — Prompt Templates (draft)

**Extract (system):**
> You read medicine labels and appointment cards from Malaysian clinics. Extract ONLY
> what is printed in the image into the required JSON. Never guess: if text is unclear,
> set that field's confidence to "low" and describe the problem in `amaranKabur`.
> Understand local shorthand: 1x1 = once daily, 1x2 = twice daily, 2x1 = one tablet twice
> daily, b.d. = twice daily, t.d.s. = three times daily, p.c. = after meals,
> a.c. = before meals, "sebelum tidur" = at night before sleep.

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
| `ilmu-glm-5.3` / `-flash` | reserved (agentic/coding) | 1M | 5.15/16.05 · 0.55/1.85 |
| `ilmu-embedding-v1`, `bge-m3`, `bge-reranker` | P2 RAG only | — | see ILMU pricing |

- Base URL: `https://api.ilmu.ai/v1` (OpenAI SDK compatible).
- Data residency: Malaysia. BM/Manglish corpus trained — good fit for our prompts.
