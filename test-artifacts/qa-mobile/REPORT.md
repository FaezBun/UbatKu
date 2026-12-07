# QA report — mobile usability pass (older adults)

Read-only browser verification. Branch `tempfix` @ `ceb7745` + uncommitted work. No application code, tests, configuration or seed data were modified (`git status` before/after identical: same 14 modified files, `app/globals.css` mtime still 21:14:57). Artifacts: `test-artifacts/qa-mobile/*.png`, raw JSON + scratch harness in `test-artifacts/qa-mobile/_harness/`.

## Environment

- Chromium bundled with Playwright (Python 3.11), **headless**, `device_scale_factor=1`, viewports 320×740 / 360×740 / 390×844 / 1280×900.
- Dev server already running (not restarted, not rebuilt) at `http://localhost:3000`, Next 16.4.6 dev. **Served CSS is current**: chunk `/_next/static/chunks/[root-of-the-server]__0itzrbwc66qfi._.css`, 86 729 B, contains `home-scroll-*`, `calc(6rem`, `calc(7rem`, `env(safe-area-inset-bottom)` and `md\:max-h-\[28rem\]`. (The stale-CSS problem from `qa-tempfix/REPORT.md` is gone — no runtime CSS injection was needed this time.)
- Synthetic account `demo@ubatku.my`; records: `demo-kakak-farah`, `demo-uncle-tan`, `demo-nenek-salmah`, `demo-ayah-ibrahim`, `demo-one-step`, `cmxas156d0001j69c81c99e7d` ("KAMAL"), `demo-mak-aisyah` — **7 records before and after every run** (no record created, edited or deleted).
- Extraction was never sent to the paid API: `**/api/extract` was intercepted and fulfilled from `shared/mocks/extraction.json` (measured: exactly **1** intercepted request per review entry, `hasBase64: true`, no external call).
- BM is default (`html lang="ms"`); `env(safe-area-inset-bottom)` evaluates to **0px** in all runs (desktop Chromium), so the expected values below are the env=0 values.

## Verdict summary

| #   | Scenario                                                                                                               | Verdict                                                                   |
| --- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 1   | Bottom padding 96/112 px on all six routes                                                                             | **PASS**                                                                  |
| 1   | Last content row clears the fixed nav at 360                                                                           | **PASS** (gaps 50.8–195.5 px)                                             |
| 2   | Home list: no inner scroll ≤767, inner scroll ≥768                                                                     | **PASS**                                                                  |
| 2   | Notice 18 px / language badge 14 px                                                                                    | **PASS**                                                                  |
| 3   | Calendar day numbers 18 px, cells 52 tall, no overflow, single-line title, badge right of ›                            | **PASS**                                                                  |
| 3   | Day cells ≥40 px wide **at 320**                                                                                       | **FAIL — 36.56 px** (42.28 px at 360 is PASS)                             |
| 3   | Date tapping / aria-pressed (today, appointment day, other day)                                                        | **PASS**                                                                  |
| 4   | "Cuba Contoh" full width (320 px) × 44 px                                                                              | **PASS**                                                                  |
| 4   | Review: stacked photo above fields, labels 16 px, inputs 18 px, chips 52 px, ack 28 px + full-row label, CTA reachable | **PASS**                                                                  |
| 5   | Login inputs 18 px / 48 px tall, BM switch link 107.6 px, BM↔EN                                                        | **PASS**                                                                  |
| 5   | Login switch link ≥100 px **in EN**                                                                                    | **FAIL — 74.59 px** ("Sign Up")                                           |
| —   | Core journey 320 BM / 390 EN / 1280 BM                                                                                 | **PASS**                                                                  |
| —   | Dialogs (delete, appointment, WhatsApp) + Escape + focus return                                                        | **PASS**                                                                  |
| —   | 200 % text at 390 (Mak Ayah 125 % + `zoom:2`)                                                                          | home **PASS**; jadual **FAIL** (440 > 390); kalendar **FAIL** (477 > 390) |
| —   | Offline error → retry → recovery                                                                                       | **PASS**                                                                  |
| —   | `npx tsc --noEmit`                                                                                                     | **PASS** (exit 0)                                                         |

## Item 1 — page bottom padding / nav clearance

Wrapper `padding-bottom` measured on the documented elements (`common.py` `PADDING_JS`):

| Route                  | Wrapper class                                                                               | `padding-bottom` | Expected |
| ---------------------- | ------------------------------------------------------------------------------------------- | ---------------- | -------- |
| `/`                    | `relative isolate flex min-h-screen flex-col pb-[calc(6rem_+_env(safe-area-inset-bottom))]` | **96px**         | 96px ✓   |
| `/scan`                | `flex min-h-screen flex-col pb-[calc(6rem_…)]`                                              | **96px**         | ✓        |
| `/kalendar`            | `flex min-h-screen flex-col pb-[calc(6rem_…)]`                                              | **96px**         | ✓        |
| `/jadual/[id]`         | `jadual-ledger … pb-[calc(7rem_+_env(…))]`                                                  | **112px**        | 112px ✓  |
| `/jadual/[id]/semak`   | `… pb-[calc(6rem_…)] print:pb-0`                                                            | **96px**         | ✓        |
| `/jadual/[id]/sunting` | `… pb-[calc(6rem_…)]`                                                                       | **96px**         | ✓        |

Note: the nav's _rendered_ height is **69 px**, not 64 px — each tab link has `min-h-[64px]` but its content (28 px icon + 4 gap + 20 px label + 16 px padding) plus the 1 px top border makes the link 68 px and the nav 69 px (`navTop 671`, `navBottom 740` at vh 740). Clearance below is measured against the real nav top.

Named last rows at 360×740, scrolled to the document end (`E_rows.json`):

| Route            | Last row measured                                 | Row bottom | Nav top | Gap        |
| ---------------- | ------------------------------------------------- | ---------- | ------- | ---------- |
| `/`              | `footer p` (disclaimer)                           | 620.25     | 671     | **+50.75** |
| `/scan` (pick)   | "Cuba Contoh"                                     | 620        | 671     | **+51**    |
| `/scan` (review) | last button under the CTA (`#scan-start-over`)    | 620        | 671     | **+51**    |
| `/kalendar`      | duration box ("Jadual ini berulang setiap hari…") | 598        | 671     | **+73**    |
| `/jadual/[id]`   | `.ledger-actions` toolbar                         | 475.5      | 671     | **+195.5** |

Deepest visible element per route (whole-page state, `A_items.json`): home footer 644.25 vs nav 671 → +26.75; scan main 643.78 → +27.2; kalendar 644.25 → +26.75; jadual footer 627.5 → +43.5; semak 644 → +27; sunting 644 → +27. **No row is covered by the nav on any route.** Screenshots: `10-…15-*-360.png`, `16-home-bottom-360.png`, `17-scan-bottom-360.png`, `18-scan-review-bottom-360.png`, `19-kalendar-bottom-360.png`, `23-jadual-bottom-360.png`.

## Item 2 — home "Rekor Tersimpan" list

| Metric                    | 360                           | 390         | 1280                              |
| ------------------------- | ----------------------------- | ----------- | --------------------------------- |
| `maxHeight`               | **none**                      | **none**    | **448px**                         |
| `overflow-y`              | **visible**                   | **visible** | **auto**                          |
| list client/scroll height | 1006 / 1006 (no inner scroll) | 854 / 854   | 448 / **702** (`canScroll: true`) |
| records                   | 7                             | 7           | 7                                 |

- Natural page scroll to record 7 at 360: `scrollIntoView` on the 7th card → visible (`top 374`, `bottom 520`, nav top 671), `list.scrollTop = 0`, `window.scrollY = 928` (= max scroll). **PASS** — screenshot `22-home-record7-360.png`.
- Demo notice (`p.border-amber-500…`) computed `font-size` **18px**; record-card language badge (`li [role="img"]`) **14px**. **PASS.**
- Desktop inner scroll is back at ≥768 (448 px box, 254 px hidden). **PASS** — `21-home-list-1280.png`, `20-home-list-360.png`.

## Item 3 — calendar (`/kalendar?rekod=demo-ayah-ibrahim`)

| Metric                                      | 320                                                                                  | 360                                 | 1280                                      | Expected              |
| ------------------------------------------- | ------------------------------------------------------------------------------------ | ----------------------------------- | ----------------------------------------- | --------------------- |
| day-number `font-size`                      | **18px** (600)                                                                       | **18px** (600)                      | 18px                                      | 18px ✓                |
| day cell width                              | **36.56px**                                                                          | **42.28px**                         | 86.86px                                   | ≥40 → **FAIL at 320** |
| day cell height                             | **52px**                                                                             | **52px**                            | 52px                                      | 52 ✓                  |
| `documentElement.scrollWidth / clientWidth` | 320 / 320                                                                            | 360 / 360                           | 1280 / 1280                               | no overflow ✓         |
| month title                                 | "Disember 2026", 1 line (`getClientRects().length = 1`, h 20, scrollW = clientW 123) | same                                | 1 line (h 22.5)                           | single line ✓         |
| badge vs ›                                  | badge left 252 > next right 246 (gap 6), centre y 218 = chevron 218                  | left 292 > 286 (gap 6), y 218 = 218 | left 766.94 > 760.94 (gap 6), y 222 = 222 | right of › ✓          |
| badge                                       | 48×48 (56 at 1280), `aria-label "3 hari berturut-turut"`                             | same                                | 56×56                                     | ✓                     |

**Why 320 fails:** grid `grid-cols-7 gap-1` inside `main … px-5` → (320 − 40 − 6×4) / 7 = 36.56 px per cell; at 360 it is 42.28 px. The cell height (52 px) and everything else still pass.

Date interaction (settled re-measure, `C_confirm.json`): today → `aria-pressed="true"`, URL `?rekod=…&tarikh=2026-12-07`; appointment day (next month, 8 Jan 2027, amber cell) → `aria-pressed="true"`, heading "8 Januari 2027", URL `…&tarikh=2027-01-08`; a third day → pressed moves and URL updates. **PASS.** (An early read in `B_journey.json` shows `pressedAfter: "false"` — that is a same-tick React read artefact; the settled measurement in `C_confirm.json` and the changed URL prove the toggle.)

Screenshots: `30-calendar-360.png`, `30-calendar-360-clicked.png`, `31-calendar-320.png`, `31-calendar-320-clicked.png`, `32-calendar-1280.png`, `73-calendar-appt-selected.png`.

## Item 4 — scan pick + review at 360

- "Cuba Contoh": **320 × 44 px**, `left 20 / right 340` = the full 320 px card column (`main` 360 − `px-5`), font 16 px, `min-height: 44px`. **PASS** (`40-scan-360.png`). At 320 the same button is 280 px (full column) — `S_scan.json`, `B_journey.json`.
- Reached review with **no paid API**: "Cuba Contoh" only loads `public/samples/contoh-label.png` (no API); pressing "Baca label / kad" is what calls `/api/extract`, which was intercepted → 1 call, fixture body.
- Review layout at 360 (`F_review.json`): wrapper `display: block` (not grid), photo column `top 258, left 20, w 320, h 376`, fields column `top 658, left 20, w 320` → **stacked, photo above, 24 px gap**. **PASS**
- Labels **16px** (30 labels, single distinct size); inputs **18px**, 56 px tall (29 fields); timing chips **52px** tall (16 chips, e.g. Pagi 92×52, "Tengah hari" 121×52). **PASS**
- Ack checkbox **28 × 28 px** (`h-7 w-7`), label row **256 px** wide inside a 284 px holder; clicking the label text toggles the checkbox (`false → true`, status "Disemak"). **PASS**
- Generate CTA "Sahkan & Jana Jadual": 320 × 60 px; after scrolling to the end `genBottom 544`, `navTop 671` → **127 px above the nav**, in viewport, enabled. It was **not** pressed in the final state. **PASS**
- Gate error (required field blanked): first press (patient name empty) → `role=alert` "Isi nama pesakit dahulu."; after filling the name and blanking the dose → **"Semak dan sahkan setiap ubat dahulu."** with status "3/4 ubat disemak / Belum diisi: Dos" and the changed medicine's ack auto-unchecked + disabled. EN: "Review and confirm each medicine first." / "Still empty: Dose". **PASS** (`44-scan-gate-360.png`, `68-*-scan-gate.png`).
- No horizontal overflow on pick or review (`320/320`, `360/360`, `390/390`, `1280/1280`).

Screenshots: `40-scan-360.png`, `41-scan-sample-360.png`, `42-scan-review-360.png`, `43-scan-review-bottom-360.png`, `45-scan-review-top-360.png`, `72-scan-chip-selected.png`.

## Item 5 — login (logged out, `/?mode=login`)

| Metric                          | 320             | 360             | 390             | Expected           |
| ------------------------------- | --------------- | --------------- | --------------- | ------------------ |
| email/password `font-size`      | **18px**        | **18px**        | **18px**        | 18px ✓             |
| email/password height           | **48px**        | **48px**        | **48px**        | ≥44 ✓              |
| switch link (BM "Daftar Akaun") | **107.55 × 44** | **107.55 × 44** | **107.55 × 44** | ≥100 wide ✓        |
| switch link (EN "Sign Up")      | **74.59 × 44**  | 74.59           | 74.59           | **FAIL (EN only)** |
| nav on auth page                | absent          | absent          | absent          | ✓                  |
| horizontal overflow             | 320/320         | 320/320         | 390/390         | ✓                  |

BM↔EN still switches: `html lang` `ms → en`, h1 "Selamat kembali" → "Welcome back" (and back). Flip-card login→signup→login works with focus moving to `auth-name` then back to `auth-email`; the hidden face is `aria-hidden="true"`. Keyboard tab order on the login face: email → password → show-password → submit → switch → (next). **PASS**

Screenshots: `50-login-360.png`, `51-login-en-360.png`, `52-login-320-bm.png`, `52-login-390-bm.png`, `53-login-320-en.png`, `53-login-390-en.png`.

## Core journey (320 BM, 390 EN, 1280 BM)

All three full passes executed end-to-end (`B_journey.json`), plus the settled re-checks in `C_confirm.json`.

| Step                                                                      | 320 BM                                                                                             | 390 EN                                       | 1280 BM                       |
| ------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------- | ----------------------------- |
| login → home, notice read                                                 | PASS (BM notice, 7 records)                                                                        | PASS (EN notice, 7 records)                  | PASS                          |
| scroll to + open the LAST record                                          | PASS (`/jadual/demo-mak-aisyah`)                                                                   | PASS                                         | PASS                          |
| jadual: medicine names / instructions / dose                              | 5 medicines read ("Amlodipine 5mg \| putih bulat", … 1 biji; "Arahan pada label: lepas sarapan" …) | same record, EN UI with BM content note      | same                          |
| "Paparan Mak Ayah"                                                        | pressed, `root 20px`, med name 22.5px, `sw=cw`                                                     | pressed, `root 20px`, `sw=cw`                | pressed, `root 20px`, `sw=cw` |
| one "Maklumat ubat"                                                       | expands `aria-expanded true`, panel 309px, "Fungsi/Tips/Amaran" text, collapses again              | PASS ("Medicine info" → "Close")             | PASS                          |
| delete confirm open + **cancel** (never confirm)                          | PASS — dialog "Padam rekod …?", buttons "Kekal"/"Padam Rekod"; cancel closes                       | PASS ("Keep"/"Delete Record")                | PASS                          |
| WhatsApp preview open + close                                             | PASS — "Pratonton mesej WhatsApp", 785 chars, closes                                               | PASS ("WhatsApp message preview")            | PASS                          |
| back → home                                                               | PASS, 7 records                                                                                    | PASS                                         | PASS                          |
| scan: Cuba Contoh → review                                                | PASS, no overflow                                                                                  | PASS                                         | PASS                          |
| gate with required field blanked                                          | PASS (BM copy)                                                                                     | PASS (EN copy)                               | PASS                          |
| fill a timing chip                                                        | `aria-pressed false→true`, 52px                                                                    | same                                         | same                          |
| final generate CTA verified only (enabled + reachable, **not submitted**) | enabled, gap 127, in viewport                                                                      | enabled, gap 127                             | enabled, gap 127              |
| calendar: month nav                                                       | Disember 2026 → Januari 2027 → Disember 2026                                                       | December 2026 → January 2027 → December 2026 | same                          |
| select a date                                                             | today + appointment day, `aria-pressed` moves                                                      | PASS                                         | PASS                          |
| patient switch resets the streak                                          | Ayah Ibrahim (3) → Kakak Farah (1) → Uncle Tan (**badge gone, 0 `[role=img]`**)                    | PASS                                         | PASS                          |

No record was written by any pass: 7 records on the home list afterwards and 7 options in the calendar patient picker. No POST to `/api/analyze` or `/api/rekod` occurred (the only intercepted API is `/api/extract`).

## Dialogs (720 ms observation windows, real mouse clicks)

| Dialog                            | Opens                                                                                        | Closes                  | Escape        | Focus after close                                           |
| --------------------------------- | -------------------------------------------------------------------------------------------- | ----------------------- | ------------- | ----------------------------------------------------------- |
| Delete confirm (jadual)           | `dialog[open]` "Padam rekod Ayah Ibrahim (Demo)?", focus lands on **"Kekal"** (safe default) | "Kekal" closes          | Escape closes | returns to the **"Padam Rekod"** button (both paths)        |
| Appointment (`Sunting Temujanji`) | opens, 6 inputs, focus on its **"Tutup"** button                                             | own close button closes | Escape closes | returns to the **"Sunting Temujanji"** trigger (both paths) |
| WhatsApp preview                  | opens with message text (785 chars)                                                          | own "Tutup" closes      | Escape closes | returns to **"Kongsi Jadual (WhatsApp)"**                   |

## 200 % text (390 px, "Paparan Mak Ayah" + `html { zoom: 2 }`)

| Page                                      | root font | zoom | scrollWidth / clientWidth | Verdict  |
| ----------------------------------------- | --------- | ---- | ------------------------- | -------- |
| `/` (no big-text toggle on home)          | 16px      | 2    | **390 / 390**             | PASS     |
| `/jadual/demo-ayah-ibrahim` (Mak Ayah on) | 20px      | 1    | 390 / 390                 | PASS     |
| `/jadual/…` (Mak Ayah on)                 | 20px      | 2    | **440 / 390 (+50)**       | **FAIL** |
| `/kalendar?rekod=demo-ayah-ibrahim`       | 16px      | 2    | **477 / 390 (+87)**       | **FAIL** |

Offending elements (right edge > 390, decorative `grainient-wash` layers excluded because they do not extend the scroll width at zoom 1):

- jadual: `BUTTON` "Sunting temujanji" (`ml-auto … min-h-[44px]`, right 403) and the ledger action button (right 431) inside `div.relative.ml-auto` (right **440**, = scrollWidth) — `app/jadual/[id]/jadual-client.tsx:769-783`, `components/schedule-view-menu.tsx:56`.
- kalendar: the streak badge span (`relative inline-flex h-12 w-12 shrink-0`, right **477**) inside the `grid-cols-[1fr_auto_1fr]` month header (`app/kalendar/kalendar-client.tsx:425-457`); at 195 logical px the row needs prev 48 + title ~123 + next 48 + badge 48.

At normal zoom and with "Paparan Mak Ayah" (125 %) both pages are clean (390/390), so this is a 200 %-only issue, not a regression in the default view.

## Errors / recovery

`/api/rekod` was aborted in-page (`route.abort("internetdisconnected")`) on a home reload — the only way to get the app's own error state (a real `context.set_offline` also kills the document itself).

1. Error state: `role=alert` **"Gagal memuatkan rekod. Semak sambungan internet anda."**, retry button "Cuba Lagi" (52 px tall), 0 records. Screenshot `90-offline-error.png`.
2. Retry while genuinely offline (`context.set_offline(True)`): error persists, 0 records — no false success.
3. Back online + route removed, retry: alert gone, **7 records** loaded. Screenshot `91-offline-recovered.png`. **PASS**

## Console / network

- `console.error` / `pageerror`: **zero** across all six harness runs except the two deliberate, expected `Failed to load resource: net::ERR_INTERNET_DISCONNECTED` lines during the offline test.
- Network anomalies: `GET /api/rekod :: net::ERR_ABORTED` once per full pass — the Home component's abort-on-unmount during client-side navigation (same benign cancel reported in `qa-tempfix/REPORT.md`); `net::ERR_INTERNET_DISCONNECTED` only in the offline run.
- No `/api/extract` request left the browser (intercepted), no `/api/analyze`, no writes.

## Type check

`npx tsc --noEmit` → **exit 0**, no output. Production build was **not** run (per instructions).

## Not verified / limits

- No physical phone and no real on-screen keyboard: the Android/iOS behaviour of a 96 px bottom padding above a shrinking visual viewport was not exercised.
- `env(safe-area-inset-bottom)` was 0 in every run (desktop Chromium); non-zero notch/home-indicator values were not observable here.
- Chromium only — no Firefox/WebKit pass (the `scrollbar-color` fallback and iOS dialog behaviour are unexecuted).
- 200 % was evaluated only as `html { zoom: 2 }` (as requested); a real browser "text size: 200 %" setting can lay out differently.
- Touch gestures (long-press, pinch, swipe) and landscape orientations were not tested; `device_scale_factor` fixed at 1.
- Contrast was not re-measured (not in this scope).

## Suggested before/after pairing (`test-artifacts/qa-tempfix/` → `test-artifacts/qa-mobile/`)

| What                                | Before                                 | After                                                        |
| ----------------------------------- | -------------------------------------- | ------------------------------------------------------------ |
| Calendar at 320 (day cells + badge) | `28-calendar-badge-320.png`            | `31-calendar-320.png`                                        |
| Calendar at 390                     | `28-calendar-badge-390.png`            | (regenerate at 390 — only 320/360/1280 captured this run)    |
| Home at 320 (list scroll + type)    | `52-home-320.png`                      | `60-320-bm-home.png`                                         |
| Home at 390                         | `55-home-390.png`                      | `60-390-en-home.png` (EN — pair `60-320-bm-home.png` for BM) |
| Scan pick at 320                    | `53-scan-320.png`                      | `40-scan-360.png` / `41-scan-sample-360.png` (360 this run)  |
| Calendar at 320 (full page)         | `54-kalendar-320.png`                  | `31-calendar-320.png`                                        |
| Record detail (jadual)              | `50-record-detail.png` (1280)          | `61-320-bm-jadual.png`, `61-1280-bm-jadual.png`              |
| Scan review typography              | `42-scan-review-typography.png` (1280) | `42-scan-review-360.png`, `67-1280-bm-scan-review.png`       |
| Home typography                     | `40-home-typography.png`               | `60-320-bm-home.png`                                         |

## Follow-ups for the parent (not fixed — read-only run)

1. **Item 3 at 320 px:** day cells 36.56 px wide (< 40 px) — either accept 320 as out of spec or reduce the cell gap/padding (`app/kalendar/kalendar-client.tsx:470`, `main … px-5` at `:332`).
2. **Item 5 in EN:** the login↔signup switch link is 74.59 px wide ("Sign Up") — below the 100 px target; the BM label masks it (`components/auth-panel.tsx:182`).
3. **200 % text:** jadual overflows +50 px and kalendar +87 px at `zoom: 2` (streak badge / `ml-auto` action rows). Worth deciding whether 200 % is in scope for this pass.
