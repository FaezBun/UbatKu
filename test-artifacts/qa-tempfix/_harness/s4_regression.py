"""REGRESSION — routes, console errors, record open/back, day selection, overflow."""

import json
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, STATE, console_attach, shot_path

out = {}
errs = []


def overflow(page):
    return page.evaluate(
        """() => { const d = document.documentElement;
        return {sw: d.scrollWidth, cw: d.clientWidth, bodySW: document.body.scrollWidth, over: d.scrollWidth - d.clientWidth}; }"""
    )


with sync_playwright() as p:
    browser = p.chromium.launch(headless=False, args=["--window-size=1320,950"])
    ctx = browser.new_context(
        viewport={"width": 1280, "height": 900},
        device_scale_factor=1,
        storage_state=STATE,
    )
    page = ctx.new_page()
    console_attach(page, errs, "regression")

    # --- home
    page.goto(BASE + "/", wait_until="networkidle")
    page.wait_for_selector(".home-scroll-list", timeout=30000)
    page.wait_for_timeout(600)
    out["home_records"] = page.locator(".home-scroll-list li").count()
    first_href = page.eval_on_selector(
        ".home-scroll-list li a", "a => a.getAttribute('href')"
    )
    out["first_record_href"] = first_href
    page.click(".home-scroll-list li a")
    page.wait_for_function("location.pathname.startsWith('/jadual/')", timeout=30000)
    page.wait_for_timeout(1500)
    out["record_page"] = {
        "url": page.url,
        "h1": page.evaluate(
            "() => { const h = document.querySelector('h1'); return h ? h.textContent.trim() : null; }"
        ),
        "overflow": overflow(page),
    }
    page.screenshot(path=shot_path("50-record-detail.png"))
    page.go_back()
    page.wait_for_selector(".home-scroll-list", timeout=30000)
    page.wait_for_timeout(800)
    out["back_home"] = {
        "url": page.url,
        "records": page.locator(".home-scroll-list li").count(),
    }

    # --- day selection on the calendar
    page.goto(BASE + "/kalendar?rekod=demo-ayah-ibrahim", wait_until="networkidle")
    page.wait_for_selector("button[aria-pressed]", timeout=30000)
    page.wait_for_timeout(800)
    before = page.eval_on_selector_all(
        "button[aria-pressed]",
        "els => els.filter(e => e.getAttribute('aria-pressed') === 'true').map(e => e.getAttribute('aria-label'))",
    )
    target = page.eval_on_selector_all(
        "button[aria-pressed]", "els => els.map(e => e.getAttribute('aria-label'))"
    )[9]
    page.click(f"button[aria-label='{target}']")
    page.wait_for_timeout(700)
    after = page.eval_on_selector_all(
        "button[aria-pressed]",
        "els => els.filter(e => e.getAttribute('aria-pressed') === 'true').map(e => e.getAttribute('aria-label'))",
    )
    out["day_select"] = {
        "before": before,
        "clicked": target,
        "after": after,
        "url": page.url,
        "panel_text": page.evaluate(
            "() => { const el = [...document.querySelectorAll('h2,h3,p')].find(e => e.textContent.includes('Disember') && e.offsetParent); return el ? el.textContent.trim().slice(0,80) : null; }"
        ),
    }
    page.screenshot(path=shot_path("51-calendar-day-selected.png"))

    # --- pick stage present
    page.goto(BASE + "/scan", wait_until="networkidle")
    page.wait_for_selector("#scan-photo-picker", timeout=30000)
    out["scan_pick_renders"] = page.is_visible("#scan-photo-picker")

    # --- overflow sweep
    sweep = {}
    for route in ["/", "/scan", "/kalendar?rekod=demo-ayah-ibrahim"]:
        sweep[route] = {}
        for w, h in [(320, 568), (390, 844), (1280, 900)]:
            page.set_viewport_size({"width": w, "height": h})
            page.goto(BASE + route, wait_until="networkidle")
            page.wait_for_timeout(900)
            sweep[route][str(w)] = overflow(page)
            if w == 320:
                name = {
                    "/": "52-home-320.png",
                    "/scan": "53-scan-320.png",
                }.get(route, "54-kalendar-320.png")
                page.screenshot(path=shot_path(name), full_page=True)
            if w == 390 and route == "/":
                page.screenshot(path=shot_path("55-home-390.png"), full_page=True)
    out["overflow_sweep"] = sweep
    page.set_viewport_size({"width": 1280, "height": 900})

    browser.close()

print(json.dumps(out, indent=1))
print("ERRORS:", json.dumps(errs, indent=1))
