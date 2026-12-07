"""Named last rows vs the fixed bottom nav at 360px, plus nav geometry."""

import json
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, FIXTURE, STATE, console_attach, shot_path  # noqa: E402

OUT = {}
ERRS = []
FIX = json.load(open(FIXTURE, encoding="utf-8"))

NAV_JS = """() => {
  const nav = document.querySelector('nav[aria-label]');
  const link = nav.querySelector('a');
  const nr = nav.getBoundingClientRect(), lr = link.getBoundingClientRect();
  const cs = getComputedStyle(nav);
  return {navTop: Math.round(nr.top * 100) / 100, navH: Math.round(nr.height * 100) / 100,
          navBottom: nr.bottom, linkH: Math.round(lr.height * 100) / 100,
          linkMinH: getComputedStyle(link).minHeight, navPB: cs.paddingBottom,
          vh: window.innerHeight, maxScroll: document.documentElement.scrollHeight - document.documentElement.clientHeight,
          scrollY: window.scrollY};
}"""

ROW_JS = """(sel) => {
  const el = document.querySelector(sel);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const nav = document.querySelector('nav[aria-label]').getBoundingClientRect();
  return {sel, text: (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 60),
          bottom: Math.round(r.bottom * 100) / 100, top: Math.round(r.top * 100) / 100,
          h: Math.round(r.height * 100) / 100,
          navTop: Math.round(nav.top * 100) / 100,
          gap: Math.round((nav.top - r.bottom) * 100) / 100};
}"""


def bottom(page):
    page.evaluate("() => window.scrollTo(0, document.documentElement.scrollHeight)")
    page.wait_for_timeout(300)


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(
        viewport={"width": 360, "height": 740},
        device_scale_factor=1,
        storage_state=STATE,
    )
    page = ctx.new_page()
    console_attach(page, ERRS, "rows")
    page.route(
        "**/api/extract",
        lambda r: r.fulfill(
            status=200, content_type="application/json", body=json.dumps(FIX)
        ),
    )

    # home footer
    page.goto(BASE + "/", wait_until="domcontentloaded")
    page.wait_for_selector(".home-scroll-list li", timeout=45000)
    page.wait_for_timeout(700)
    bottom(page)
    OUT["home"] = {
        "nav": page.evaluate(NAV_JS),
        "row": page.evaluate(ROW_JS, "footer p"),
    }
    page.screenshot(path=shot_path("16-home-bottom-360.png"))
    OUT["home"]["nav"]["linkMinH"] = None

    # scan pick
    page.goto(BASE + "/scan", wait_until="domcontentloaded")
    page.wait_for_selector("#scan-photo-picker, main", timeout=45000)
    page.wait_for_timeout(900)
    bottom(page)
    OUT["scanPick"] = {
        "nav": page.evaluate(NAV_JS),
        "row": page.evaluate(
            """() => {
              const b = [...document.querySelectorAll('main button')].find((x) => /Cuba Contoh/.test(x.textContent));
              const r = b.getBoundingClientRect();
              const nav = document.querySelector('nav[aria-label]').getBoundingClientRect();
              return {text: b.textContent.trim(), bottom: Math.round(r.bottom), navTop: Math.round(nav.top),
                      gap: Math.round(nav.top - r.bottom)};
            }"""
        ),
    }
    page.screenshot(path=shot_path("17-scan-bottom-360.png"))

    # scan review bottom (Buang Draf under the generate button)
    page.get_by_role("button", name="Cuba Contoh").click()
    page.wait_for_timeout(1600)
    page.get_by_role("button", name="Baca label / kad").click()
    page.wait_for_selector("fieldset input[type=checkbox]", timeout=60000)
    page.wait_for_timeout(1200)
    bottom(page)
    OUT["scanReview"] = {
        "nav": page.evaluate(NAV_JS),
        "row": page.evaluate(ROW_JS, "#scan-start-over"),
    }
    page.screenshot(path=shot_path("18-scan-review-bottom-360.png"))

    # kalendar duration box
    page.goto(BASE + "/kalendar?rekod=demo-ayah-ibrahim", wait_until="domcontentloaded")
    page.wait_for_selector('h2[aria-live="polite"]', timeout=45000)
    page.wait_for_timeout(900)
    bottom(page)
    OUT["kalendar"] = {
        "nav": page.evaluate(NAV_JS),
        "row": page.evaluate(
            """() => {
              const p = [...document.querySelectorAll('main p')]
                .find((x) => /tempoh|duration/i.test(x.textContent) && x.className.includes('font-semibold'));
              const box = p ? p.parentElement : null;
              const r = box.getBoundingClientRect();
              const nav = document.querySelector('nav[aria-label]').getBoundingClientRect();
              return {text: box.textContent.trim().replace(/\\s+/g, ' ').slice(0, 70),
                      bottom: Math.round(r.bottom), navTop: Math.round(nav.top),
                      gap: Math.round(nav.top - r.bottom)};
            }"""
        ),
    }
    page.screenshot(path=shot_path("19-kalendar-bottom-360.png"))

    # jadual action toolbar
    page.goto(BASE + "/jadual/demo-ayah-ibrahim", wait_until="domcontentloaded")
    page.wait_for_selector("article h1", timeout=45000)
    page.wait_for_timeout(900)
    bottom(page)
    OUT["jadual"] = {
        "nav": page.evaluate(NAV_JS),
        "row": page.evaluate(ROW_JS, ".ledger-actions"),
    }
    page.screenshot(path=shot_path("23-jadual-bottom-360.png"))

    OUT["console"] = ERRS
    browser.close()

with open(
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "E_rows.json"),
    "w",
    encoding="utf-8",
) as f:
    json.dump(OUT, f, indent=2)
print(json.dumps(OUT, indent=2))
