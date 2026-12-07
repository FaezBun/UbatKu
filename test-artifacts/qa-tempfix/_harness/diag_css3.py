import json
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, STATE

with sync_playwright() as p:
    browser = p.chromium.launch(headless=False, args=["--window-size=1300,950"])
    ctx = browser.new_context(
        viewport={"width": 1280, "height": 800}, storage_state=STATE
    )
    page = ctx.new_page()
    page.goto(BASE + "/kalendar?rekod=demo-ayah-ibrahim", wait_until="networkidle")
    page.wait_for_timeout(800)
    hrefs = page.evaluate(
        "() => Array.from(document.querySelectorAll('link[rel=stylesheet]')).map(l => l.href)"
    )
    resp = ctx.request.get(hrefs[0])
    text = resp.text()
    checks = {
        "href": hrefs[0],
        "len": len(text),
        "scrollbar-color": "scrollbar-color" in text,
        "grid 1fr auto 1fr": "1fr auto 1fr" in text,
        "home-scroll": "home-scroll" in text,
        "text-base": "text-base" in text,
        "lottie-display": "lottie-display" in text,
    }
    print(json.dumps(checks, indent=1))
    # is the badge rendered at all? (JS freshness)
    print(
        "badge count:",
        page.locator('[role="img"]').count(),
        "| lottie nodes:",
        page.locator(".lottie-display").count(),
    )
    print(
        "badge aria:",
        page.evaluate(
            "() => Array.from(document.querySelectorAll('[role=img]')).map(e => e.getAttribute('aria-label'))"
        ),
    )
    browser.close()
