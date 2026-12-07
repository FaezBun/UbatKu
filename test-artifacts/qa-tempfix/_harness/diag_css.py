import json
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, STATE, shot_path

with sync_playwright() as p:
    browser = p.chromium.launch(headless=False, args=["--window-size=1300,950"])
    ctx = browser.new_context(
        viewport={"width": 1280, "height": 800},
        device_scale_factor=1,
        storage_state=STATE,
    )
    page = ctx.new_page()
    page.goto(BASE + "/", wait_until="networkidle")
    page.wait_for_selector(".home-scroll-list", timeout=30000)
    page.wait_for_timeout(500)
    print("UA:", page.evaluate("navigator.userAgent"))
    info = page.evaluate(
        """() => {
      const d = document.documentElement;
      const cs = getComputedStyle(d);
      let rules = [];
      for (const sheet of document.styleSheets) {
        try {
          for (const r of sheet.cssRules) {
            if (r.cssText && r.cssText.includes('home-scroll')) rules.push(r.cssText.slice(0, 200));
          }
        } catch (e) {}
      }
      const list = document.querySelector('.home-scroll-list');
      const lcs = getComputedStyle(list);
      return {
        scrollbarColor: cs.scrollbarColor,
        scrollbarWidth: cs.scrollbarWidth,
        listScrollbarColor: lcs.scrollbarColor,
        listScrollbarWidth: lcs.scrollbarWidth,
        inline: d.style.cssText,
        rulesFound: rules,
        supportsScrollbarColor: CSS.supports('scrollbar-color', 'red blue'),
        supportsScrollbarWidth: CSS.supports('scrollbar-width', 'thin'),
      };
    }"""
    )
    print(json.dumps(info, indent=1))
    browser.close()
