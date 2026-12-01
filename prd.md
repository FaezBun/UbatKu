# UbatKu — Product Requirements Document (PRD)

| | |
|---|---|
| Product | UbatKu — Pembantu Rekod Ubat & Temujanji Klinik (Medicine & Clinic Appointment Assistant) |
| Version | 1.0 (Draft for hackathon) |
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

The result: missed doses, wrong timing (e.g. taking a night pill in the morning),
double dosing, and missed appointments — real health risks for our own families.

**UbatKu** turns a photo of a medicine bag/label or a clinic appointment card into:

1. A clear, plain-language daily medication schedule
   (e.g. *"Pagi lepas sarapan: 1 biji ubat darah tinggi warna putih"*),
2. Simple explanations of what each medicine does (BM/English),
3. One-tap export of reminders to a calendar (`.ics`) or WhatsApp message for family.

## 2. Product Vision & Goals

**Vision:** Every family can safely understand and follow the medication instructions
they bring home from the clinic — in their own language.

**Goals for the hackathon MVP:**

- G1 — Turn a photo of printed medicine labels into a verified daily schedule in under
  60 seconds.
- G2 — Present instructions in plain Bahasa Malaysia or English (user toggle).
- G3 — Never present unverified OCR output as fact: the user always reviews and confirms
  before a schedule is finalised.
- G4 — Make reminders shareable: calendar file, WhatsApp text, printable view.

## 3. Success Metrics

| Metric | Target (MVP) |
|---|---|
| Extraction accuracy on clean printed labels | ≥ 90% of fields correct (name, dose, frequency) |
| Time from photo → first schedule draft | < 60 seconds (p95) |
| Time from photo → verified schedule (incl. user review) | < 3 minutes |
| Follow-up question answered usefully (spot check) | ≥ 8/10 sample questions |
| Demo reliability | 100% on prepared sample images |

## 4. Target Users & Personas

**Primary:** Elderly chronic patients and parents managing multiple medicines.
**Secondary:** Adult children / caregivers who organise medication for their parents.

### Persona A — "Mak Aisyah", 62
- Hypertension + diabetes, takes 6 medicines daily, low tech confidence.
- Reads BM; struggles with small printed labels and English drug names.
- Needs: large text, simple words, step-by-step guidance, paper printout.

### Persona B — "Faizal", 34 (caregiver son)
- Visits parents weekly, lives elsewhere; wants to set up reminders remotely.
- Comfortable with apps; wants fast scanning and easy sharing via WhatsApp.

## 5. User Journey (MVP Flow)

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
6. **Follow-up chat** — ask anything about the schedule ("Boleh makan ubat ni dengan
   panadol?") with the schedule as context.

## 6. Scope

### P0 — MVP (must ship)
- Upload/capture photo (JPEG/PNG/WebP, max 5 MB).
- Vision extraction to structured data (medicines + appointment).
- Review & edit screen with uncertainty highlighting.
- Daily schedule generation in BM and English (toggle).
- Plain-language explanation per medicine (BM/EN).
- Export: `.ics` calendar file + WhatsApp share text (wa.me link).
- Persistent local storage of records (per-device, no account).
- Medical disclaimer shown throughout.

### P1 — If time allows
- Follow-up chat with schedule context.
- Print-friendly view (large fonts) + share-text generator for family.
- Confidence indicators per field + "what's unclear" warnings.
- Multiple saved records (e.g. one profile per family member).

### P2 — Post-hackathon
- Voice input (ILMU ASR) and read-aloud (ILMU TTS) for low-literacy users.
- Scheduled reminders (push/email/WhatsApp Business API).
- RAG over trusted drug info sources (ILMU embeddings + reranker).
- Family sharing/sync accounts.

### Out of scope (MVP)
- Doctor/prescriber verification, drug-interaction database, e-pharmacy ordering,
  real appointment booking, user accounts/login.

## 7. Functional Requirements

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
| FR-10 | Store records locally (localStorage/IndexedDB) and reload them on return | P0 |
| FR-11 | Display medical disclaimer in scan, schedule, and detail views | P0 |
| FR-12 | Follow-up chat answering questions using the confirmed schedule as context | P1 |
| FR-13 | Print-friendly view with large typography | P1 |
| FR-14 | Copy-ready plain-text summary for family sharing | P1 |
| FR-15 | Support multiple records/profiles per device | P1 |
| FR-16 | Handle unreadable/failed extraction gracefully with retry guidance | P0 |

## 8. Non-Functional Requirements

| ID | Category | Requirement |
|---|---|---|
| NFR-01 | Performance | Extraction draft in < 60s p95; UI feedback within 200ms |
| NFR-02 | Localization | All UI strings and AI output available in BM and EN; BM supports casual phrasing |
| NFR-03 | Accessibility | Large base font (≥ 18px), high contrast, touch targets ≥ 44px, works on cheap Android phones |
| NFR-04 | Privacy | Photos processed server-side via ILMU (hosted in Malaysia); records stored on-device only; no third-party analytics |
| NFR-05 | Security | API key server-side only; never shipped to the client; secrets not committed to git |
| NFR-06 | Reliability | OCR/JSON failures retried once with fallback model; clear user-facing error states |
| NFR-07 | Deployability | Deployed on team server (Docker Compose) reachable over Tailscale only; auto-deploy from GitHub main |
| NFR-08 | Safety | Never present unverified extraction as medical advice; user confirmation gate enforced |

## 9. Localization Strategy

- UI strings: dictionary file (`lib/i18n.ts`) with `bm` / `en` keys; single `lang` state
  at app level (default: BM).
- AI output: `lang` parameter passed to `/api/analyze` and `/api/ask`; system prompt
  instructs the model to answer in the selected language using simple words
  (target reading level: primary school).
- Numbers/dates: formatted per language (e.g. "1 Dis 2026" vs "1 Dec 2026").

## 10. Safety, Medical Disclaimer & Liability

- UbatKu is **not a medical device** and does **not provide medical advice**.
- A persistent disclaimer is shown on scan, schedule, and detail views:
  *"UbatKu membantu membaca dan menyusun maklumat ubat anda. Ia bukan nasihat
  perubatan. Sahkan jadual dengan farmasi atau klinik anda."* / EN equivalent.
- The Review & Confirm screen is mandatory; the schedule is only created from
  user-confirmed data.
- The follow-up chat must refuse drug-interaction or diagnosis questions with a
  redirect to a pharmacist/doctor (prompt-enforced).
- Uncertain OCR content is labelled as uncertain, never silently "fixed" by the model.

## 11. Privacy & Compliance

- All inference runs on ILMU (YTL AI Labs), hosted in Malaysia — data residency
  aligned with PDPA expectations.
- Photos are transmitted only to our backend → ILMU for processing; not stored on the
  server after processing (only the extracted, user-confirmed record is kept, and only
  on the user's device).
- No user accounts in MVP; no tracking scripts.

## 12. Assumptions & Constraints

- Team of 2 (1 backend, 1 frontend), ~7 days to demo-ready.
- ILMU API key provided by hackathon organiser (pay-as-you-go balance managed by team).
- Demo will use prepared sample photos of real medicine bags and appointment cards
  ("Cuba contoh" button) as a fallback to live camera.
- Single-region single-server deployment; no HA required.

## 13. Risks & Mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| OCR misreads dose/frequency on messy labels | High (safety) | Mandatory review screen, confidence flags, fallback OCR model, disclaimer |
| Model returns JSON wrapped in markdown | Medium | Fence-stripping parser + one retry (known ILMU quirk) |
| Live camera demo fails on stage | Medium | Prepared sample images + "try sample" button |
| API latency during demo | Medium | Fast model for extraction, streaming-free short outputs, polished loading states |
| Scope creep (chat, voice, accounts) | High | Strict P0/P1/P2 split; P1 only after P0 demo-ready |
| API key leaked in chat history | Low/Med | Store in server `.env` only; rotate key after the hackathon |

## 14. Milestones & Timeline (7 days)

| Day | Backend | Frontend |
|---|---|---|
| 1 | Agree `shared/types.ts`, scaffold, mocks | Scaffold, layout, design tokens |
| 2–3 | `/api/extract` + `/api/analyze` (ILMU), JSON parser, errors | Scan + Review/Edit screens on mocks |
| 4 | `/api/ask` + `/api/export/ics`, unit tests | Dashboard, schedule view, chat UI |
| 5 | Prompt tuning (BM quality), edge cases | Wire real APIs, loading/error states |
| 6 | Real-image testing, fixes | Polish, print view, deploy |
| 7 | Demo support | Demo script, sample data, rehearsal |

## 15. Team Split & Interface

- **Backend owner:** `app/api/**`, `lib/ilmu.ts`, `lib/ics.ts`, parsing/validation,
  tests, server deployment config.
- **Frontend owner:** `app/**` pages (except `app/api`), `components/**`, `lib/i18n.ts`,
  UI state, styling, print view.
- **Shared contract:** `shared/types.ts` — single source of truth. Any change is agreed
  by both before implementation. Full contract in `design.md` §4–5.

## 16. Open Questions

- Should the WhatsApp export include per-medicine details or just the daily summary?
  *(MVP: summary + appointment; details as P1.)*
- Sample photo consent for demo images. *(Use team's own clinic bags only.)*
