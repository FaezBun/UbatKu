"""Review layout stacking check at 360 (photo column above fields)."""

import json
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, FIXTURE, STATE, console_attach, shot_path  # noqa: E402

FIX = json.load(open(FIXTURE, encoding="utf-8"))
OUT = {}
ERRS = []

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(
        viewport={"width": 360, "height": 740},
        device_scale_factor=1,
        storage_state=STATE,
    )
    page = ctx.new_page()
    console_attach(page, ERRS, "review-layout")
    page.route(
        "**/api/extract",
        lambda r: r.fulfill(
            status=200, content_type="application/json", body=json.dumps(FIX)
        ),
    )
    page.goto(BASE + "/scan", wait_until="domcontentloaded")
    page.wait_for_selector("#scan-photo-picker, main", timeout=45000)
    page.wait_for_timeout(800)
    page.get_by_role("button", name="Cuba Contoh").click()
    page.wait_for_timeout(1600)
    page.get_by_role("button", name="Baca label / kad").click()
    page.wait_for_selector("fieldset input[type=checkbox]", timeout=60000)
    page.wait_for_timeout(1200)

    OUT["layout"] = page.evaluate(
        """() => {
          const main = document.querySelector('main');
          const photoH2 = [...main.querySelectorAll('h2')].find((h) => /Gambar asal/.test(h.textContent));
          const editorH2 = [...main.querySelectorAll('h2')].find((h) => /Semak apa/.test(h.textContent));
          const grid = photoH2.closest('div').parentElement;   // the two-column wrapper
          const photoCol = photoH2.closest('div');
          const fieldsCol = editorH2.closest('div');
          const cs = getComputedStyle(grid);
          const abs = (el) => {
            const r = el.getBoundingClientRect();
            return {top: Math.round((r.top + window.scrollY) * 10) / 10, left: Math.round(r.left),
                    w: Math.round(r.width), h: Math.round(r.height)};
          };
          const p = abs(photoCol), f = abs(fieldsCol);
          return {gridDisplay: cs.display, gridTemplateColumns: cs.gridTemplateColumns,
                  gridGap: cs.gap, photoCol: p, fieldsCol: f,
                  photoAbove: p.top + p.h <= f.top + 1, sameLeft: p.left === f.left,
                  gapBetween: Math.round((f.top - (p.top + p.h)) * 10) / 10,
                  scrollY: window.scrollY};
        }"""
    )
    page.screenshot(path=shot_path("45-scan-review-top-360.png"))
    OUT["console"] = ERRS
    browser.close()

with open(
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "F_review.json"),
    "w",
    encoding="utf-8",
) as f:
    json.dump(OUT, f, indent=2)
print(json.dumps(OUT, indent=2))
