"""CHANGE 2b — badge-only captures at two playback moments + pixel readability."""

import json
import os
import sys

from PIL import Image

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, STATE, console_attach, shot_path

out = {}


def analyse(path, name):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    px = im.load()
    whites = 0
    dark = 0
    total = w * h
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            if r > 225 and g > 225 and b > 225:
                whites += 1
            if r < 90 and g < 60 and b < 60:
                dark += 1
    # mean colour of the central third (where the number sits)
    cx0, cx1 = w // 3, 2 * w // 3
    cy0, cy1 = h // 3, 2 * h // 3
    acc = [0, 0, 0]
    n = 0
    for y in range(cy0, cy1):
        for x in range(cx0, cx1):
            r, g, b = px[x, y]
            acc[0] += r
            acc[1] += g
            acc[2] += b
            n += 1
    return {
        "name": name,
        "size": [w, h],
        "white_pixels": whites,
        "white_fraction": round(whites / total, 3),
        "dark_outline_pixels": dark,
        "centre_mean_rgb": [round(v / n) for v in acc],
    }


with sync_playwright() as p:
    browser = p.chromium.launch(headless=False, args=["--window-size=1320,900"])
    ctx = browser.new_context(
        viewport={"width": 1280, "height": 800},
        device_scale_factor=2,
        storage_state=STATE,
    )
    page = ctx.new_page()
    page.bring_to_front()
    errs = []
    console_attach(page, errs, "change2b")
    page.goto(BASE + "/kalendar?rekod=demo-ayah-ibrahim", wait_until="networkidle")
    badge = page.locator('div.grid [role="img"]')
    badge.wait_for(timeout=30000)
    page.wait_for_timeout(250)
    p1 = shot_path("32-badge-element-300ms.png")
    badge.screenshot(path=p1)
    page.wait_for_timeout(900)
    p2 = shot_path("33-badge-element-1200ms.png")
    badge.screenshot(path=p2)
    out["moment_300"] = analyse(p1, "300ms")
    out["moment_1200"] = analyse(p2, "1200ms")
    out["identical"] = open(p1, "rb").read() == open(p2, "rb").read()
    out["frame_changed"] = not out["identical"]
    out["errors"] = errs
    browser.close()

print(json.dumps(out, indent=1))
