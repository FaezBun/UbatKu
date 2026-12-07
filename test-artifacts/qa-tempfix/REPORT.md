# QA report — UbatKu branch `tempfix`, three UI changes

Read-only browser verification. No application code, tests, config or data were modified.
Screenshots: `test-artifacts/qa-tempfix/*.png`. Harness (scratch, not repo tests): `_harness/`.

## Environment

- Chromium 159 (Playwright bundled, headed + focused window), Windows, device_scale_factor 1 (2 for badge close-ups).
- Dev server already running at http://localhost:3000 (process started 20:36:38, `next dev` 16.4.6 + Tailwind 4.3.3), worktree `0a9779\stellar-garden`, branch `tempfix` @ ceb7745 + uncommitted work.
- Synthetic account `demo@ubatku.my`; records `demo-ayah-ibrahim` (streak 3), `demo-mak-aisyah`, `demo-uncle-tan`.
- BM is the default language (document lang `ms`); no demo data was created, edited or deleted.

## IMPORTANT — the running dev server serves a STALE `globals.css` chunk

The whole Change-1 CSS block is **absent from the CSS the running server delivers**:

- served chunk `/_next/static/chunks/[root-of-the-server]__0itzrbwc66qfi._.css` (85 345 B, on disk written 21:22:21):
  `home-scroll` = absent, `scrollbar-color` = absent, but `grainient`/`paparan-mak-ayah`/`ubatku-progress`/`jadual-ledger` present and the new Tailwind utility `1fr auto 1fr` present.
- `app/globals.css` mtime 21:14:57 (server started 20:36:38), file is valid (68/68 braces), and compiling it with the repo's own `@tailwindcss/node` 4.3.3 **does** emit `.home-scroll-page … scrollbar-color …`.
- Consequence: on the running server `getComputedStyle(html).scrollbarColor === "auto"` and the home scrollbar renders exactly like `/kalendar`'s native bar (thumb `rgb(139,139,139)`, track `rgb(252,252,252)`) — see `12-page-scrollbar-served-css.png`.
- So Change 1 was verified in two passes: (a) as served → styling not visible (environment staleness), (b) with the authored block injected at runtime (`page.add_style_tag`, byte-identical to the file) → all behaviours measured below. A dev-server restart / fresh build is required before visual acceptance of Change 1.

## CHANGE 1 — home scrollbar feedback

| Item                                     | Measured                                                                                                                                                                                                                            | Verdict                  |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| `html` carries `home-scroll-page` on `/` | classList contains it (idle)                                                                                                                                                                                                        | PASS                     |
| idle: no `data-scrolling`                | `null` on `<html>` and on `.home-scroll-list`                                                                                                                                                                                       | PASS                     |
| thumb styled (teal)                      | pixel `rgb(110,191,184)` = `rgba(13,148,136,.6)` over white; native reference `rgb(139,139,139)`                                                                                                                                    | PASS (with authored CSS) |
| track transparent at rest                | pixel `rgb(255,255,255)`                                                                                                                                                                                                            | PASS                     |
| scroll page → track tint ≤200 ms         | attr `true` immediately after wheel; tint `rgb(236,241,241)` already at the first sample (~50 ms) and at 250 ms                                                                                                                     | PASS                     |
| clears ~600 ms after last scroll         | attr set→cleared exactly 600 ms after the last wheel (MutationObserver 4347.6 → 4947.7 ms)                                                                                                                                          | PASS                     |
| back to transparent by 800 ms            | at 566 ms still tinted, at 682 ms `rgb(255,255,255)` (fade finished < 700 ms)                                                                                                                                                       | PASS                     |
| list does the same with its own attr     | `.home-scroll-list[data-scrolling]` toggles; `html` stays `null` while the list scrolls                                                                                                                                             | PASS                     |
| list bar tint                            | track over aurora backdrop `rgb(218,248,244)` → `rgb(201,235,230)` while scrolling → back after 600 ms                                                                                                                              | PASS                     |
| layout stability                         | `clientWidth` 1265 before/during/after (identical)                                                                                                                                                                                  | PASS                     |
| native wheel scroll                      | `scrollY` 0 → 178.4 (= maxScroll 178)                                                                                                                                                                                               | PASS                     |
| thumb drag                               | `scrollY` 0 → 166.4 by dragging the thumb 130 px                                                                                                                                                                                    | PASS                     |
| Home/End                                 | page: End → 178.4 (max), Home → 0; list (focused): Home → 0, End → 223.2 (max 223)                                                                                                                                                  | PASS                     |
| route `/` → `/kalendar` → `/`            | class removed on `/kalendar`, `data-scrolling` null; class re-added + attr null on return                                                                                                                                           | PASS                     |
| engine / limits                          | Chromium 159 only (Firefox `scrollbar-color` fallback not executed). Chromium honours `scrollbar-color`, so the `::-webkit-scrollbar-track` 240 ms transition is inert: the tint flips on/off with the attribute instead of easing. |

Screenshots: `01-…idle`, `02-…scrolling`, `02b-…scrolling-late`, `03-…faded`, `04/05/06-list-*`, `08-timing-t*`, `09/10/11-list-*`, `12-…served-css`, `07-kalendar-scrollbar`.

## CHANGE 2 — circular streak badge

| Item                         | Measured                                                                                                                                                                                                                                                             | Verdict |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| title centred                | title centre 632.40 = header centre 632.40 → offset **0.00 px**                                                                                                                                                                                                      | PASS    |
| prev/next aligned & usable   | both 48×48, `cy` 220.8 both; next → Jan 2027 → Feb 2027, prev → Jan 2027 → Dec 2026                                                                                                                                                                                  | PASS    |
| badge right of ›             | badge x 759.34, next right 753.34 → gap **6.00 px**; vertical centre delta 0                                                                                                                                                                                         | PASS    |
| 56 px circular               | box 56×56, ring `border-radius` 2.68e7 px (rounded-full), `overflow:hidden`                                                                                                                                                                                          | PASS    |
| number on top of Lottie      | `.lottie-display` present with 1 `<svg>` (viewBox `0 0 1080 1080`); number span `position:relative; z-index:10`; `elementFromPoint(centre)` returns the number span                                                                                                  | PASS    |
| two playback moments         | inner HTML length 5125 → 5425, element screenshots differ (`32`/`33`)                                                                                                                                                                                                | PASS    |
| number readability           | white 20 px glyph vs median backdrop luminance 210 → direct contrast ≈ **1.5:1**; vs darkest 5 % (the brown text-shadow) ≈ **4.3:1**. Legible in practice thanks to the shadow, but the glyph colour alone does not meet 3:1. Observation, not a functional failure. |
| Uncle Tan → no badge         | badge absent (`div.grid [role=img]` = 0), title still centred 0.00                                                                                                                                                                                                   | PASS    |
| back to Ayah → badge returns | 56×56, label `3 hari berturut-turut`                                                                                                                                                                                                                                 | PASS    |
| `demo-mak-aisyah`            | no badge (0 `[role=img]` on page)                                                                                                                                                                                                                                    | PASS    |
| EN/BM labels                 | EN: `3 days in a row`, title `December 2026`, `html lang=en`; BM: `3 hari berturut-turut`, `Disember 2026`, `lang=ms`                                                                                                                                                | PASS    |
| reduced motion               | `reduced_motion="reduce"`: `.lottie-display` count 0, lucide `flame` svg (`h-7 w-7 sm:h-8 sm:w-8`, 1 path), aria-label intact                                                                                                                                        | PASS    |
| 320 / 390 / 1280             | badge 48/48/56 px; `documentElement.scrollWidth == clientWidth` (305/375/1265); header `scrollWidth == clientWidth` (265/335/632); title one line (20/20/22.5 px) centred −0.01/−0.01/0.00                                                                           | PASS    |
| a11y                         | badge is `<span role="img">`, no `tabindex`, not a button; Tab after the next-chevron goes to day button 1, 2, 3, 4 (badge not in tab order)                                                                                                                         | PASS    |

Screenshots: `20/21` (300 ms), `22/23` (1200 ms), `32/33` element captures, `34` zoom BM, `24/25/26` patient switching, `27` EN, `28/29-320|390|1280`, `30` reduced motion, `35` reduced-motion zoom.

## CHANGE 3 — typography

| Element                                          | Font / size / weight                                       | Expected       | Verdict               |
| ------------------------------------------------ | ---------------------------------------------------------- | -------------- | --------------------- |
| Home h1 "Pembantu Rekod Ubat & Temujanji Klinik" | Fraunces 20 px / 700                                       | same           | PASS                  |
| Home h2 "Rekod Tersimpan"                        | Fraunces 18 px / 700                                       | same           | PASS                  |
| Home card name                                   | Atkinson 16 px / 600                                       | same           | PASS                  |
| Home card meta                                   | Atkinson 16 px / 400                                       | same           | PASS                  |
| Home card date                                   | Atkinson 16 px / 400, `font-variant-numeric: tabular-nums` | same           | PASS                  |
| Scan h1 "Imbas Label Ubat"                       | Fraunces 20 px / 700                                       | same           | PASS                  |
| Scan primary CTA "Baca label / kad"              | 18 px / 600                                                | 16 px / 600    | **FAIL (criterion)**  |
| Scan "Cuba Contoh"                               | 18 px / 600                                                | 16/600 claimed | FAIL (same criterion) |
| Scan "Isi Manual", "Pilih Foto Lain"             | 16 px / 600                                                | 16/600         | PASS                  |
| Review photo column "Gambar asal"                | `<h2>` Fraunces 18 px / 700                                | same           | PASS                  |
| Review editor h2 "Semak apa yang UbatKu faham"   | `<h2>` Fraunces 18 px / 700                                | same           | PASS                  |
| Review labels (nama, ubat, dos, … )              | 16 px / 600                                                | same           | PASS                  |
| Review inputs                                    | 18 px (all 34 text/date/time fields)                       | same           | PASS                  |
| Kalendar h1 "Kalendar Ubat"                      | Fraunces 20 px / 700                                       | same           | PASS                  |
| Kalendar month h2 "Disember 2026"                | Atkinson 18 px / 700                                       | same           | PASS                  |

Reached the review step with `page.route("**/api/extract")` fulfilled from `shared/mocks/extraction.json` after selecting `public/samples/contoh-label.png` — exactly 1 intercepted call, no paid API.

Note: two extra `<h2 class="…text-xl">` "Gambar asal" / "Buang foto" (20 px) exist inside closed `<dialog>` lightbox/confirm elements — outside the stated review layout, but still 20 px if they should match.

Screenshots: `40-home-typography`, `41-scan-pick-typography`, `42-scan-review-typography`.

## Regression

- Home list renders **7** records; opening `/jadual/demo-kakak-farah` works (`h1` "Kakak Farah (Demo)"), back returns to `/` with 7 records. PASS
- Calendar day selection: selected day "Isnin, 7 Disember 2026" → click "Khamis, 10 Disember 2026" → `aria-pressed` moves, URL `?rekod=demo-ayah-ibrahim&tarikh=2026-12-10`. PASS
- Scan pick stage renders (`#scan-photo-picker` visible). PASS
- No horizontal overflow: `/`, `/scan`, `/kalendar` at 320/390/1280 → `scrollWidth == clientWidth` (305/375/1265) everywhere. PASS
- Console: **zero** `console.error` and zero `pageerror` on `/`, `/scan`, `/kalendar`, `/jadual/demo-kakak-farah`. The only network anomaly observed was `GET /api/rekod :: net::ERR_ABORTED` during client-side navigation (request cancelled on unmount), not an error.

## Limitations

- Only Chromium 159; no Firefox/WebKit pass, so the documented Firefox `scrollbar-color` fallback is unexecuted.
- Change 1 CSS is not delivered by the running dev server (stale Turbopack CSS chunk) — visual acceptance needs a dev restart or fresh build; measurements above use the authored CSS injected at runtime.
- The digit-contrast figure is a pixel-level estimate from two frames of the animation.
