import json
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ART, BASE, STATE, console_attach, geo, login, sample, shot_path

errors = []
with sync_playwright() as p:
    browser = p.chromium.launch(headless=False, args=["--window-size=1300,900"])
    ctx = browser.new_context(
        viewport={"width": 1280, "height": 800}, device_scale_factor=1
    )
    page = ctx.new_page()
    console_attach(page, errors, "login+home")
    login(page)
    print("url after login:", page.url)
    print("lang:", page.evaluate("document.documentElement.lang"))
    page.wait_for_selector(".home-scroll-list", timeout=30000)
    page.wait_for_timeout(800)
    print("records:", page.locator(".home-scroll-list li").count())
    print("geo:", json.dumps(geo(page)))
    print(
        "h1:",
        page.evaluate(
            """() => { const h=document.querySelector('h1'); const cs=getComputedStyle(h); return {text:h.textContent.trim(), font:cs.fontFamily, size:cs.fontSize, weight:cs.fontWeight, lh:cs.lineHeight}; }"""
        ),
    )
    ctx.storage_state(path=STATE)
    page.screenshot(path=shot_path("00-home-1280.png"), full_page=False)
    browser.close()

print("ERRORS:", json.dumps(errors, indent=1))
