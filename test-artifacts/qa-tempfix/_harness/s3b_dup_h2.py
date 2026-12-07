"""CHANGE 3b — where do the extra 20px 'Gambar asal' / 'Buang foto' H2s come from?"""

import json
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, STATE, shot_path

FIXTURE = os.path.join(
    r"C:\Users\index-01\.local\share\opencode\worktree\0a9779\stellar-garden",
    "shared",
    "mocks",
    "extraction.json",
)
SAMPLE = os.path.join(
    r"C:\Users\index-01\.local\share\opencode\worktree\0a9779\stellar-garden",
    "public",
    "samples",
    "contoh-label.png",
)
out = {}
with sync_playwright() as p:
    browser = p.chromium.launch(headless=False, args=["--window-size=1320,950"])
    ctx = browser.new_context(
        viewport={"width": 1280, "height": 900},
        device_scale_factor=1,
        storage_state=STATE,
    )
    page = ctx.new_page()
    page.route(
        "**/api/extract",
        lambda r: r.fulfill(
            status=200,
            content_type="application/json",
            body=open(FIXTURE, encoding="utf-8").read(),
        ),
    )
    page.goto(BASE + "/scan", wait_until="networkidle")
    page.wait_for_selector("#scan-photo-picker", timeout=30000)
    page.click("#scan-photo-picker")
    page.set_input_files("input[type=file]", SAMPLE)
    page.wait_for_timeout(2500)
    page.click("button:has-text('Baca')")
    page.wait_for_selector("h2:has-text('Gambar asal')", timeout=30000)
    page.wait_for_timeout(1200)
    out["h2s"] = page.eval_on_selector_all(
        "h2",
        """els => els.map(e => {
          const cs = getComputedStyle(e);
          const r = e.getBoundingClientRect();
          const chain = [];
          let n = e;
          for (let i = 0; i < 4 && n; i++) { chain.push(n.tagName + (n.className ? '.' + String(n.className).split(' ').slice(0,2).join('.') : '')); n = n.parentElement; }
          return {text: e.textContent.trim(), size: cs.fontSize, weight: cs.fontWeight, font: cs.fontFamily.split(',')[0].replace(/"/g,''),
                  box: {x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height)},
                  visible: r.width > 0 && r.height > 0, hiddenAncestor: !!e.closest('[hidden], [aria-hidden="true"]'),
                  chain, html: e.outerHTML.slice(0, 160)};
        })""",
    )
    # are duplicates inside a screen-reader-only or print-only wrapper?
    out["wrappers"] = page.eval_on_selector_all(
        "h2",
        """els => els.map(e => {
          let n = e.parentElement, cls = [];
          for (let i = 0; i < 5 && n; i++) { cls.push((n.className||'').toString().slice(0,80)); n = n.parentElement; }
          return cls;
        })""",
    )
    out["counts"] = {
        "gambar_asal": page.locator("h2", has_text="Gambar asal").count(),
        "all_h2": page.locator("h2").count(),
        "sr_only_h2": page.eval_on_selector_all(
            "h2",
            "els => els.map(e => getComputedStyle(e).position + '|' + getComputedStyle(e).clip + '|' + getComputedStyle(e).clipPath)",
        ),
    }
    print(json.dumps(out, indent=1, ensure_ascii=False))
    browser.close()
