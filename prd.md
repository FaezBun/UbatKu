# UbatKu — Product Requirements Document (PRD)

| | |
|---|---|
| Product | UbatKu — Pembantu Rekod Ubat & Temujanji Klinik (Medicine & Clinic Appointment Assistant) |
| Hackathon | ILMUcode: Jom Bina (YTL AI Labs) — Build Week 1–8 Dec 2026 |
| Version | 2.1 (added user accounts & record binding — see §7, FR-18–21) |
| Date | 2026-12-01 |
| Status | Approved for build |
| Team | 2 people — 1 Backend, 1 Frontend |
| Companion doc | `design.md` (technical design, API contract, deployment) |

---

## 1. Overview & Problem Statement

Chronic patients (especially elderly people with hypertension, diabetes, or multiple
conditions) and parents managing family medication often leave the clinic confused:

- Medicine instructions are printed on small plastic bags or labels that are hard to read.
- Medicine names are long, unfamiliar, and hard to pronounce.
- Dosage shorthand ("1x1", "b.d.", "p.c.") is not understood by laypeople.
- Follow-up appointment cards get lost or forgotten.

The result: missed doses, wrong timing, double dosing, and missed appointments — real
health risks for our own families.

**UbatKu** turns a photo of a medicine bag/label or a clinic appointment card into:

1. A clear, plain-language daily medication schedule
   (e.g. *"Pagi lepas sarapan: 1 biji ubat darah tinggi warna putih"*),
2. Simple explanations of what each medicine does (BM/English),
3. One-tap export of reminders to a calendar (`.ics`) or WhatsApp message for family.

## 2. Hackathon Context (ILMUcode: Jom Bina)

| Requirement | Source | How we comply |
|---|---|---|
| Builds must be made using ILMUcode | T&C 8.2 | All product code is generated through the **ILMUcode API** (`https://api.ilmu.ai/v1`, coding models `ilmu-glm-5.3` / `-flash`) driven by a coding agent on Linux (ILMUcode has no Linux desktop build; T&C 1.3 explicitly provides ILMUcode as an API "for coding platforms, development environments or code generation tools"). Usage evidence (session transcripts/screenshots) is retained. Other tools (Next.js, Prisma, Docker, GitHub) are permitted under 8.2's second sentence and credited per 9.4. |
| Substantial code written during Build Week only | T&C 8.3 | All commits dated 1–8 Dec 2026. Commit history kept intact; no backdating. |
| Real User must use the Build | T&C 8.1, 9.1.4, 16 | Real User = a parent with chronic illness managing multiple medicines. Written consent (16.1) obtained before use/recording; proof of use captured (screen recording / screenshots / statement). |
| Live URL accessible to judges | T&C 9.1.1 | Public HTTPS URL via **Tailscale Funnel** on team server `seb`, live until 14 Dec 2026 (and until Finals Day if shortlisted). |
| GitHub repo with intact commit history | T&C 9.1.2 | `github.com-faezbun:FaezBun/UbatKu` — public or shared with the judging account. |
| Demo video ≤ 2 minutes | T&C 9.1.3 | Filmed 7 Dec; BM or English (9.3). |
| Submission deadline | T&C 7, 9.1 | **8 Dec 2026, before 11:59am MYT** (submit early; 9.1 states 11:59am). |
| Judging criteria | T&C 10.1 | Working product 40% · Real-world usefulness 30% · Creativity 20% · Demo 10% |

## 3. Product Vision & Goals

**Vision:** Every family can safely understand and follow the medication instructions
they bring home from the clinic — in their own language.

**Goals for the hackathon MVP:**

- G1 — Turn a photo of printed medicine labels into a verified daily schedule in under
  60 seconds.
- G2 — Present instructions in plain Bahasa Malaysia or English (user toggle).
- G3 — Never present unverified OCR output as fact: the user always reviews and confirms
  before a schedule is finalised.
- G4 — Make reminders shareable: calendar file, WhatsApp text, printable view.
- G5 — Get the Real User (parent) actually using it before submission (30% of judging).

## 4. Success Metrics

| Metric | Target (MVP) |
|---|---|
| Extraction accuracy on clean printed labels | ≥ 90% of fields correct (name, dose, frequency) |
| Time from photo → first schedule draft | < 60 seconds (p95) |
| Real User completed at least one full session | Yes — with recorded proof (9.1.4) |
| Follow-up question answered usefully (spot check) | ≥ 8/10 sample questions |
| Demo reliability | 100% on prepared sample images |

## 5. Target Users & Personas

**Primary:** Elderly chronic patients and parents managing multiple medicines.
**Secondary:** Adult children / caregivers who organise medication for their parents.
**Real User (T&C 8.1):** one parent with chronic illness (hypertension/diabetes) who
takes multiple daily medicines — must genuinely use the Build before submission.

### Persona A — "Mak Aisyah", 62 (mirrors the Real User)
- Hypertension + diabetes, takes 6 medicines daily, low tech confidence.
- Reads BM; struggles with small printed labels and English drug names.
- Needs: large text, simple words, step-by-step guidance, paper printout.

### Persona B — "Faizal", 34 (caregiver son)
- Visits parents weekly, lives elsewhere; wants to set up reminders remotely.
- Comfortable with apps; wants fast scanning and easy sharing via WhatsApp.

## 6. User Journey (MVP Flow)

```
Landing → [Scan / Upload photo] → [Review & Confirm screen] → [Daily Schedule view]
                                                                      │
                    ┌─────────────────────────────────────────────────┤
                    ▼                         ▼                       ▼
            [Medicine detail]         [Export .ics / WhatsApp]   [Print view]
            + plain-language info
                    │
                    ▼
            [Ask follow-up question (chat)]
```

1. **Scan/Upload** — take or upload a photo of medicine bags/labels or an appointment card.
2. **Review & Confirm** — extracted items are shown editable; uncertain fields are
   highlighted and must be confirmed. *(Safety gate — never skipped.)*
3. **Daily Schedule** — timeline grouped by time of day ("Pagi / Tengah hari / Malam")
   with plain-language action lines.
4. **Medicine detail** — what the medicine is for, tips, and warnings in simple words.
5. **Export** — calendar `.ics` file, WhatsApp-ready text (wa.me link), print-friendly
   page for the elderly user.
6. **Follow-up chat** — ask anything about the schedule with the schedule as context.

## 7. Scope

### P0 — MVP (must ship by 8 Dec)
- Upload/capture photo (JPEG/PNG/WebP, max 5 MB).
- Vision extraction to structured data (medicines + appointment).
- Review & edit screen with uncertainty highlighting.
- Daily schedule generation in BM and English (toggle).
- Plain-language explanation per medicine (BM/EN).
- Export: `.ics` calendar file + WhatsApp share text (wa.me link).
- **Server-side database (SQLite + Prisma)** storing records, with **dummy/seed data**
  ("Mak Aisyah" profile) for development and demos.
- **User accounts (v2.1):** signup with email+password or Google; every record is
  bound to its owner's account, so each user only sees their own records — required
  now that the live URL is public (judges, 9.1.1).
- **Demo account for judges:** seeded `demo@ubatku.my` account owning the demo
  record; credentials shown on the landing page so judges can try the Build without
  touching real data.
- Medical disclaimer + short privacy statement shown throughout.
- Live public URL (Tailscale Funnel) + `/api/health`.

### P1 — If time allows
- Follow-up chat with schedule context.
- Print-friendly view (large fonts) + share-text generator for family.
- Confidence indicators per field + "what's unclear" warnings.
- Multiple saved records (profiles per family member).

### P2 — Post-hackathon
- Voice input (ILMU ASR) and read-aloud (ILMU TTS) for low-literacy users.
- Scheduled reminders (push/email/WhatsApp Business API).
- RAG over trusted drug info sources (ILMU embeddings + reranker).
- Family sharing: multiple accounts viewing/managing the same record.

### Out of scope (MVP)
- Doctor/prescriber verification, drug-interaction database, e-pharmacy ordering,
  real appointment booking, email verification/password reset flows.

## 8. Functional Requirements

| ID | Requirement | Priority |
|---|---|---|
| FR-01 | Upload or capture a photo of medicine label(s) or appointment card | P0 |
| FR-02 | Extract structured data: medicine name, form/colour, dose, frequency, timing, instructions, duration; appointment date/time/clinic | P0 |
| FR-03 | User can review, correct, add, or delete any extracted item before confirming | P0 |
| FR-04 | Low-confidence fields are visually flagged and must be confirmed | P0 |
| FR-05 | Generate a daily schedule grouped by time of day with plain-language action lines | P0 |
| FR-06 | Toggle all UI and AI output between Bahasa Malaysia and English | P0 |
| FR-07 | Show plain-language explanation of each medicine's function, tips, and cautions | P0 |
| FR-08 | Export schedule + appointment to a standard `.ics` calendar file | P0 |
| FR-09 | Generate WhatsApp share text (wa.me deep link) containing the summary | P0 |
| FR-10 | Persist records in the server database (SQLite/Prisma); list/reopen saved records | P0 |
| FR-11 | Display medical disclaimer + privacy statement in scan, schedule, and detail views | P0 |
| FR-12 | Seed script provides realistic dummy data (demo profile) for development and demos | P0 |
| FR-13 | Follow-up chat answering questions using the confirmed schedule as context | P1 |
| FR-14 | Print-friendly view with large typography | P1 |
| FR-15 | Copy-ready plain-text summary for family sharing | P1 |
| FR-16 | Support multiple records/profiles per device | P1 |
| FR-17 | Handle unreadable/failed extraction gracefully with retry guidance | P0 |
| FR-18 | Signup/login with email + password (hashed with bcrypt) or Google OAuth; JWT cookie session | P0 |
| FR-19 | Every record is bound to its owner's account; users only see and edit their own records | P0 |
| FR-20 | Seeded demo account (`demo@ubatku.my`) owns the demo record; credentials shown on the landing page for judges | P0 |
| FR-21 | Protected pages redirect unauthenticated visitors to login; log-out ends the session | P0 |

## 9. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Performance | Extraction draft in < 60s p95; UI feedback within 200ms |
| NFR-02 | Localization | All UI strings and AI output available in BM and EN; BM supports casual phrasing |
| NFR-03 | Accessibility | Large base font (≥ 18px), high contrast, touch targets ≥ 44px, works on cheap Android phones |
| NFR-04 | Privacy (16.2) | Privacy-by-design: collect the minimum; **demo video and submission proof use dummy/anonymised data only**; Real User data only with written consent (16.1); no personal data in logs; short privacy statement in-app |
| NFR-05 | Security | API key server-side only (`.env`, never committed — T&C 17.6); DB not exposed publicly beyond the app; passwords hashed (bcrypt), sessions via signed HTTP-only JWT cookie (`AUTH_SECRET`) |
| NFR-06 | Reliability | OCR/JSON failures retried once with fallback model; clear user-facing error states |
| NFR-07 | Deployability | Docker Compose on team server `seb` (SQLite volume); auto-pull deploy from GitHub; public HTTPS via Tailscale Funnel; stays live until 14 Dec (Finals Day if shortlisted) |
| NFR-08 | Safety | Never present unverified extraction as medical advice; user confirmation gate enforced |
| NFR-09 | Compliance | Builds made via ILMUcode API (8.2); commits dated 1–8 Dec only (8.3); third-party components credited (9.4) |
| NFR-10 | Auth (v2.1) | Minimal PII per account (email + display name only); no email verification (hackathon trade-off, stated in-app); Auth.js v5 with Google + credentials providers |

## 10. Localization Strategy

- UI strings: dictionary file (`lib/i18n.ts`) with `bm` / `en` keys; single `lang` state
  at app level (default: BM).
- AI output: `lang` parameter passed to `/api/analyze` and `/api/ask`; system prompt
  instructs the model to answer in the selected language using simple words.
- Numbers/dates: formatted per language (e.g. "1 Dis 2026" vs "1 Dec 2026").

## 11. Safety, Medical Disclaimer & Privacy (T&C 16)

- UbatKu is **not a medical device** and **does not provide medical advice**.
- Persistent disclaimer on scan, schedule, and detail views (BM/EN).
- Review & Confirm is mandatory; schedules are only created from user-confirmed data.
- The follow-up chat refuses diagnosis/drug-interaction questions with a redirect to a
  pharmacist/doctor (prompt-enforced).
- **Privacy-by-design (16.2 mitigation):**
  - Only the extracted, user-confirmed record is stored in our database — photos are
    processed transiently for OCR and never persisted.
  - Demo video, screenshots and submission proof use **dummy seed data** ("Mak Aisyah"
    sample profile) — no real personal data is shown.
  - Real User participation follows 16.1: informed agreement (incl. recording/screenshot
    consent) captured in writing before their session; proof of use anonymised where
    possible.
  - No analytics, no third-party trackers; ILMU inference is the only external service
    (hosted in Malaysia — PDPA-aligned data residency).
  - **Accounts (v2.1):** an account stores only email + optional display name
    (passwords hashed, never stored in plain text). Binding records to accounts is
    what keeps them private on the public URL; the in-app privacy statement mentions
    accounts. Google sign-in sends only the email/name scope.
- **Credentials (14.3):** ILMU/ILMUcode accounts are personal — never shared. Two keys
  exposed in team chat during planning are replaced in the ILMU dashboard; real keys
  live only in the server's `.env` (17.6).

## 12. Assumptions & Constraints

- Team of 2 (1 backend, 1 frontend), Build Week 1–8 Dec 2026; submission before
  11:59am MYT, 8 Dec.
- ILMUcode is used through its API on Linux (no Linux desktop build); coding agents
  (e.g. Cline/KiloCode) point at the ILMUcode endpoint and coding models.
- ILMU API key provided via hackathon onboarding (PAYG balance managed by team).
- Demo uses prepared sample photos ("Cuba contoh" button) as fallback to live camera.
- Single server (`seb`) hosting app + SQLite database; no HA required.

## 13. Risks & Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| OCR misreads dose/frequency on messy labels | High (safety) | Mandatory review screen, confidence flags, fallback OCR model, disclaimer |
| 16.2 sensitive-health-data tension | High (compliance) | Privacy-by-design (§11): dummy data in all submission materials, written Real User consent, minimum collection, no photo persistence |
| Live URL exposed publicly with a health app | Medium | No personal data in demo materials; DB holds demo data; simple hardening (headers, no directory listing) |
| Model returns JSON wrapped in markdown | Medium | Fence-stripping parser + one retry (known ILMU quirk) |
| Live camera demo fails on stage | Medium | Prepared sample images + "try sample" button |
| API latency during demo | Medium | Fast model for extraction, polished loading states |
| ILMUcode-compliance evidence questioned (8.2/8.3) | Medium | Coding via ILMUcode API with retained transcripts; commits dated within Build Week; README credits tooling |
| Auth.js v5 (beta) incompatible with Next 16 | Medium | Fallback: hand-rolled auth (bcrypt + JWT + manual Google OAuth, ~150 lines) — same schema, no contract change |
| Account binding ties identity to health data (16.2) | Medium | Minimal PII (email only), self-hosted Auth.js (no third-party sees data), privacy statement updated |
| Scope creep | High | Strict P0/P1/P2 split; P1 only after P0 demo-ready |

## 14. Milestones & Timeline (Build Week — MYT)

| Date | Backend | Frontend | Compliance / Real User |
|---|---|---|---|
| 1 Dec | Fix GitHub push (SHA-256→SHA-1 repo), Prisma schema + seed, ILMUcode API pipeline, deploy to server | Layout + design tokens | Draft Real User consent text; replace exposed API keys |
| 2 Dec | **Auth.js v5: User model + binding + protected APIs + demo account (v2.1)**; finish record CRUD | Scan + Review/Edit screens (mocks) | Google OAuth client setup (team lead) |
| 4 Dec | `/api/ask` + `/api/export/ics`, unit tests | Dashboard, schedule view, chat UI | — |
| 5 Dec | Fixes from testing | Wire real APIs | **Real User session** (consent first) + capture proof |
| 6 Dec | Stabilise, seed demo data | Polish, print view | Setup Tailscale Funnel → **live URL** |
| 7 Dec | Demo rehearsal | Demo script | **Record demo video ≤ 2 min** |
| **8 Dec (before 11:59am)** | Support | Support | **Submit**: live URL + repo + video + Real User proof |

## 15. Team Split & Interface

- **Backend owner:** `app/api/**` (incl. `/api/auth/**`), `lib/ilmu.ts`, `lib/llm-json.ts`,
  `lib/ics.ts`, `lib/db.ts`, `lib/auth.ts`, `prisma/**`, tests, server deployment config.
- **Frontend owner:** `app/**` pages (except `app/api`), `components/**`, `lib/i18n.ts`,
  UI state, styling, print view.
- **Shared contract:** `shared/types.ts` — single source of truth; changes by agreement.
- **Tooling (8.2):** both members generate product code through the ILMUcode API and keep
  usage evidence.

## 16. Open Questions

- WhatsApp export: per-medicine details or daily summary? *(MVP: summary + appointment.)*
- Final demo-video language: BM or English? *(Decide on 7 Dec based on Real User voice.)*
