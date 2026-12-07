"""EVIDENCE — served-CSS state of the scrollbar, plus a clean per-route console log."""

import json
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, STATE, console_attach, geo, sample, shot_path

out = {"routes": {}}
per_route = []

with sync_playwright() as p:
    browser = p.chromium.launch(headless=False, args=["--window-size=1320,950"])
    ctx = browser.new_context(
        viewport={"width": 1280, "height": 800},
        device_scale_factor=1,
        storage_state=STATE,
    )
    page = ctx.new_page()
    page.bring_to_front()

    # --- served CSS freshness
    page.goto(BASE + "/", wait_until="networkidle")
    page.wait_for_selector(".home-scroll-list", timeout=30000)
    page.wait_for_timeout(600)
    href = page.evaluate("() => document.querySelector('link[rel=stylesheet]').href")
    css = ctx.request.get(href).text()
    g = geo(page)
    shot = shot_path("12-page-scrollbar-served-css.png")
    page.screenshot(
        path=shot, clip={"x": g["cw"], "y": 0, "width": g["sbw"], "height": 800}
    )
    out["served_css"] = {
        "href": href,
        "length": len(css),
        "has_home_scroll_rules": "home-scroll" in css,
        "has_scrollbar_color": "scrollbar-color" in css,
        "has_grainient": "grainient" in css,
        "has_new_grid_utility": "1fr auto 1fr" in css,
        "computed_scrollbarColor": page.evaluate(
            "getComputedStyle(document.documentElement).scrollbarColor"
        ),
        "home_thumb_px": sample(shot, g["sbw"] / 2.0, 100),
        "home_track_px": sample(shot, g["sbw"] / 2.0, 700),
        "html_class_has_home": "home-scroll-page" in g["htmlClass"],
    }

    # --- clean console pass across routes
    routes = [
        "/",
        "/scan",
        "/kalendar?rekod=demo-ayah-ibrahim",
        "/jadual/demo-kakak-farah",
    ]
    for route in routes:
        bucket = []
        console_attach(page, bucket, route)
        page.goto(BASE + route, wait_until="networkidle")
        page.wait_for_timeout(1800)
        out["routes"][route] = {
            "url": page.url,
            "status": "loaded",
            "issues": bucket,
            "title": page.title(),
        }
        per_route.append((route, [b["text"] for b in bucket]))

    browser.close()

print(json.dumps(out, indent=1))
print("PER ROUTE:", json.dumps(per_route, indent=1))
