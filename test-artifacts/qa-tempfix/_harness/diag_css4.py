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
    page.goto(BASE + "/", wait_until="networkidle")
    page.wait_for_timeout(500)
    href = page.evaluate("() => document.querySelector('link[rel=stylesheet]').href")
    text = ctx.request.get(href).text()
    for marker in [
        "grainient",
        "paparan-mak-ayah",
        "overflow-y: scroll",
        "ubatku-progress",
        "home-scroll",
        "scrollbar-color",
        "Atkinson",
    ]:
        print(f"{marker!r}: {marker in text}")
    print("chars:", len(text))
    # body computed font + html overflow
    print(
        page.evaluate(
            "() => ({bodyFont: getComputedStyle(document.body).fontFamily, htmlOverflowY: getComputedStyle(document.documentElement).overflowY, cw: document.documentElement.clientWidth})"
        )
    )
    browser.close()
