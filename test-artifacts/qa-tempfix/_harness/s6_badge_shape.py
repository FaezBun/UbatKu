"""CHANGE 2d — badge circle geometry + corrected reduced-motion zoom screenshot."""

import json
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, STATE, shot_path

out = {}
with sync_playwright() as p:
    browser = p.chromium.launch(headless=False, args=["--window-size=1320,950"])
    ctx = browser.new_context(
        viewport={"width": 1280, "height": 800},
        device_scale_factor=2,
        storage_state=STATE,
    )
    page = ctx.new_page()
    page.goto(BASE + "/kalendar?rekod=demo-ayah-ibrahim", wait_until="networkidle")
    page.wait_for_selector('div.grid [role="img"]', timeout=30000)
    page.wait_for_timeout(800)
    out["badge"] = page.evaluate(
        """() => {
        const b = document.querySelector('div.grid [role="img"]');
        const ring = b.firstElementChild;
        const cs = getComputedStyle(ring);
        const br = b.getBoundingClientRect();
        return {outer: {w: br.width, h: br.height},
                ringRadius: cs.borderRadius, ringBg: cs.backgroundColor, ringOverflow: cs.overflow,
                numberClass: b.lastElementChild.className,
                badgeRole: b.getAttribute('role'), badgeLabel: b.getAttribute('aria-label')};
      }"""
    )
    box = page.evaluate(
        """() => { const b = document.querySelector('div.grid [role="img"]').getBoundingClientRect();
        return {x: b.x - 8, y: b.y - 8, width: b.width + 16, height: b.height + 16}; }"""
    )
    page.screenshot(path=shot_path("34-badge-zoom-bm.png"), clip=box)
    browser.close()

with sync_playwright() as p:
    browser = p.chromium.launch(headless=False, args=["--window-size=1320,950"])
    ctx = browser.new_context(
        viewport={"width": 1280, "height": 800},
        device_scale_factor=2,
        storage_state=STATE,
        reduced_motion="reduce",
    )
    page = ctx.new_page()
    page.goto(BASE + "/kalendar?rekod=demo-ayah-ibrahim", wait_until="networkidle")
    page.wait_for_selector('div.grid [role="img"]', timeout=30000)
    page.wait_for_timeout(900)
    box = page.evaluate(
        """() => { const b = document.querySelector('div.grid [role="img"]').getBoundingClientRect();
        return {x: b.x - 8, y: b.y - 8, width: b.width + 16, height: b.height + 16}; }"""
    )
    page.screenshot(path=shot_path("35-badge-zoom-reduced-motion.png"), clip=box)
    out["reduced_badge"] = page.evaluate(
        """() => { const b = document.querySelector('div.grid [role="img"]');
        return {lottie: b.querySelectorAll('.lottie-display').length,
                svgClass: b.querySelector('svg').getAttribute('class'),
                pathCount: b.querySelectorAll('path').length,
                label: b.getAttribute('aria-label')}; }"""
    )
    browser.close()

print(json.dumps(out, indent=1))
