"""Login form measurements at 320/390 in BM and EN (logged out)."""

import json
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, console_attach, shot_path  # noqa: E402

OUT = {}
ERRS = []

JS = """() => {
  const o = {};
  for (const id of ['auth-email', 'auth-password']) {
    const el = document.getElementById(id);
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
    o[id] = {w: Math.round(r.width), h: Math.round(r.height), size: cs.fontSize};
  }
  const sw = document.getElementById('show-signup');
  const r = sw.getBoundingClientRect();
  o.switch = {w: Math.round(r.width * 100) / 100, h: r.height, text: sw.textContent.trim()};
  const demo = [...document.querySelectorAll('button')].find((b) => /Cuba Demo|Try Demo/.test(b.textContent));
  if (demo) { const d = demo.getBoundingClientRect(); o.demo = {w: Math.round(d.width), h: Math.round(d.height)}; }
  o.navPresent = !!document.querySelector('nav[aria-label]');
  o.sw = document.documentElement.scrollWidth;
  o.cw = document.documentElement.clientWidth;
  return o;
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    for w, h in [(320, 740), (390, 844)]:
        ctx = browser.new_context(
            viewport={"width": w, "height": h}, device_scale_factor=1
        )
        page = ctx.new_page()
        console_attach(page, ERRS, f"login-{w}")
        page.goto(BASE + "/?mode=login", wait_until="domcontentloaded")
        page.wait_for_selector("#auth-email", timeout=45000)
        page.wait_for_timeout(800)
        key = f"bm_{w}"
        OUT[key] = page.evaluate(JS)
        page.screenshot(path=shot_path(f"52-login-{w}-bm.png"), full_page=True)
        page.get_by_role("button", name="Tukar ke Bahasa Inggeris").click()
        page.wait_for_timeout(500)
        OUT[f"en_{w}"] = page.evaluate(JS)
        page.screenshot(path=shot_path(f"53-login-{w}-en.png"), full_page=True)
        # keyboard: Tab from the top, record the first 6 stops
        page.evaluate("() => document.body.focus()")
        tabs = []
        for _ in range(6):
            page.keyboard.press("Tab")
            page.wait_for_timeout(100)
            tabs.append(
                page.evaluate(
                    """() => { const a = document.activeElement;
                        return {tag: a.tagName, id: a.id, type: a.type || null,
                                label: a.getAttribute('aria-label')}; }"""
                )
            )
        OUT[f"tabs_{w}"] = tabs
        ctx.close()
    browser.close()

OUT["console"] = ERRS
with open(
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "D_login.json"),
    "w",
    encoding="utf-8",
) as f:
    json.dump(OUT, f, indent=2)
print(json.dumps(OUT, indent=2))
