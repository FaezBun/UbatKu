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
    page.wait_for_timeout(800)
    hrefs = page.evaluate(
        "() => Array.from(document.querySelectorAll('link[rel=stylesheet]')).map(l => l.href)"
    )
    print("stylesheets:", hrefs)
    for h in hrefs:
        resp = ctx.request.get(h)
        text = resp.text()
        print(h, resp.status, len(text), "home-scroll" in text, "text-xl" in text)
        idx = text.find("Home scrollbar")
        print("marker idx:", idx)
    # also inline <style> tags
    inline = page.evaluate(
        "() => Array.from(document.querySelectorAll('style')).map(s => s.textContent.length + ':' + (s.textContent.includes('home-scroll') ? 'HAS' : 'no'))"
    )
    print("inline styles:", inline)
    browser.close()
