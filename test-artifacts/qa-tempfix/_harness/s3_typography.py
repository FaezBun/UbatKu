"""CHANGE 3 — typography alignment measurements (home / scan / kalendar)."""

import json
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, STATE, console_attach, shot_path

FIXTURE = os.path.join(
    r"C:\Users\index-01\.local\share\opencode\worktree\0a9779\stellar-garden",
    "shared",
    "mocks",
    "extraction.json",
)

out = {}
errs = []

STYLE_JS = """(el) => {
  const cs = getComputedStyle(el);
  return {
    tag: el.tagName,
    text: (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 60),
    font: cs.fontFamily.split(',')[0].replace(/"/g, ''),
    size: cs.fontSize,
    weight: cs.fontWeight,
    lineHeight: cs.lineHeight,
    numeric: cs.fontVariantNumeric,
  };
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(headless=False, args=["--window-size=1320,900"])
    ctx = browser.new_context(
        viewport={"width": 1280, "height": 900},
        device_scale_factor=1,
        storage_state=STATE,
    )
    page = ctx.new_page()
    console_attach(page, errs, "change3")

    # ---------- HOME
    page.goto(BASE + "/", wait_until="networkidle")
    page.wait_for_selector(".home-scroll-list", timeout=30000)
    page.wait_for_timeout(600)
    out["home"] = {
        "h1": page.evaluate(STYLE_JS, page.query_selector("h1")),
        "h2_records": page.evaluate(
            STYLE_JS,
            page.query_selector(".home-scroll-list")
            and page.evaluate_handle(
                "() => { const els=[...document.querySelectorAll('h2')]; return els.find(e=>e.textContent.includes('Rekod Tersimpan')); }"
            ).as_element(),
        ),
        "card_name": page.evaluate(
            STYLE_JS,
            page.query_selector(".home-scroll-list li span.font-semibold"),
        ),
        "card_meta": page.evaluate(
            STYLE_JS,
            page.query_selector(".home-scroll-list li p"),
        ),
        "card_date": page.evaluate(
            STYLE_JS, page.query_selector(".home-scroll-list li time")
        ),
        "card_count": page.locator(".home-scroll-list li").count(),
        "h2_all": page.eval_on_selector_all(
            "h2",
            """els => els.map(e => { const cs=getComputedStyle(e); return {text:e.textContent.trim().slice(0,40), font:cs.fontFamily.split(',')[0].replace(/"/g,''), size:cs.fontSize, weight:cs.fontWeight}; })""",
        ),
    }
    page.screenshot(path=shot_path("40-home-typography.png"), full_page=True)

    # ---------- KALENDAR reference
    page.goto(BASE + "/kalendar?rekod=demo-ayah-ibrahim", wait_until="networkidle")
    page.wait_for_selector('h2[aria-live="polite"]', timeout=30000)
    page.wait_for_timeout(600)
    out["kalendar"] = {
        "h1": page.evaluate(STYLE_JS, page.query_selector("h1"))
        if page.query_selector("h1")
        else None,
        "h1_all": page.eval_on_selector_all(
            "h1",
            """els => els.map(e => { const cs=getComputedStyle(e); return {text:e.textContent.trim().slice(0,40), font:cs.fontFamily.split(',')[0].replace(/"/g,''), size:cs.fontSize, weight:cs.fontWeight}; })""",
        ),
        "month_h2": page.evaluate(
            STYLE_JS, page.query_selector('h2[aria-live="polite"]')
        ),
        "h2_all": page.eval_on_selector_all(
            "h2",
            """els => els.map(e => { const cs=getComputedStyle(e); return {text:e.textContent.trim().slice(0,40), font:cs.fontFamily.split(',')[0].replace(/"/g,''), size:cs.fontSize, weight:cs.fontWeight}; })""",
        ),
    }

    # ---------- SCAN pick stage
    page.goto(BASE + "/scan", wait_until="networkidle")
    page.wait_for_selector("#scan-photo-picker", timeout=30000)
    page.wait_for_timeout(500)
    out["scan_pick"] = {
        "h1": page.evaluate(STYLE_JS, page.query_selector("h1")),
        "buttons": page.eval_on_selector_all(
            "button",
            """els => els.filter(e => e.offsetParent !== null).map(e => { const cs=getComputedStyle(e);
              return {text:(e.textContent||'').trim().replace(/\\s+/g,' ').slice(0,40), size:cs.fontSize, weight:cs.fontWeight, font:cs.fontFamily.split(',')[0].replace(/"/g,'')}; })""",
        ),
        "input_fonts": page.eval_on_selector_all(
            "input:not([type=file]), select, textarea",
            """els => els.filter(e => e.offsetParent !== null).map(e => { const cs=getComputedStyle(e); return {id:e.id, size:cs.fontSize}; })""",
        ),
    }
    page.screenshot(path=shot_path("41-scan-pick-typography.png"), full_page=True)

    # ---------- SCAN review stage (intercepted /api/extract, synthetic fixture)
    body = open(FIXTURE, encoding="utf-8").read()
    seen = {"extract": 0}

    def handle_extract(route):
        seen["extract"] += 1
        route.fulfill(
            status=200,
            content_type="application/json",
            body=body,
        )

    page.route("**/api/extract", handle_extract)
    page.click("#scan-photo-picker")  # opens the hidden file input
    page.wait_for_timeout(200)
    page.set_input_files(
        "input[type=file]",
        os.path.join(
            r"C:\Users\index-01\.local\share\opencode\worktree\0a9779\stellar-garden",
            "public",
            "samples",
            "contoh-label.png",
        ),
    )
    page.wait_for_timeout(2500)
    # the "Baca label / kad" primary button appears once a photo is prepared
    read_btn = page.query_selector("button:has-text('Baca')")
    out["scan_pick_with_photo"] = {
        "read_button": page.evaluate(STYLE_JS, read_btn) if read_btn else None,
        "visible_buttons": page.eval_on_selector_all(
            "button",
            """els => els.filter(e => e.offsetParent !== null).map(e => { const cs=getComputedStyle(e);
              return {text:(e.textContent||'').trim().replace(/\\s+/g,' ').slice(0,40), size:cs.fontSize, weight:cs.fontWeight}; })""",
        ),
    }
    if read_btn:
        read_btn.click()
    try:
        page.wait_for_selector("h2:has-text('Gambar asal')", timeout=30000)
    except Exception as e:
        out["review_error"] = str(e)[:300]
    page.wait_for_timeout(1200)
    out["extract_calls"] = seen["extract"]
    out["scan_review"] = {
        "url": page.url,
        "headings": page.eval_on_selector_all(
            "h1, h2, h3",
            """els => els.map(e => { const cs=getComputedStyle(e); return {tag:e.tagName, text:e.textContent.trim().replace(/\\s+/g,' ').slice(0,40), font:cs.fontFamily.split(',')[0].replace(/"/g,''), size:cs.fontSize, weight:cs.fontWeight}; })""",
        ),
        "labels": page.eval_on_selector_all(
            "label",
            """els => els.map(e => { const cs=getComputedStyle(e); return {for:e.htmlFor, text:e.textContent.trim().slice(0,30), size:cs.fontSize, weight:cs.fontWeight}; })""",
        ),
        "inputs": page.eval_on_selector_all(
            "input:not([type=file]), textarea, select",
            """els => els.filter(e => e.offsetParent !== null).map(e => { const cs=getComputedStyle(e); return {id:e.id, size:cs.fontSize, weight:cs.fontWeight}; })""",
        ),
    }
    page.screenshot(path=shot_path("42-scan-review-typography.png"), full_page=True)
    browser.close()

print(json.dumps(out, indent=1, ensure_ascii=False))
print("ERRORS:", json.dumps(errs, indent=1))
