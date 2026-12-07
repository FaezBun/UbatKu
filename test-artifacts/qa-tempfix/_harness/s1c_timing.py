"""CHANGE 1c — precise fade timing (page + list), computed scrollbar-color states."""

import json
import os
import sys
import time

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, STATE, console_attach, geo, sample, shot_path

CSS_BLOCK = open(
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "block.css"),
    encoding="utf-8",
).read()

out = {}
errs = []

with sync_playwright() as p:
    browser = p.chromium.launch(headless=False, args=["--window-size=1300,950"])
    ctx = browser.new_context(
        viewport={"width": 1280, "height": 800},
        device_scale_factor=1,
        storage_state=STATE,
    )
    page = ctx.new_page()
    page.bring_to_front()
    console_attach(page, errs, "change1c")
    page.goto(BASE + "/", wait_until="networkidle")
    page.wait_for_selector(".home-scroll-list", timeout=30000)
    page.add_style_tag(content=CSS_BLOCK)
    page.wait_for_timeout(800)
    page.bring_to_front()
    g = geo(page)
    cw, sbw = g["cw"], g["sbw"]

    # in-page instrumentation: record when data-scrolling is set/cleared
    page.evaluate(
        """() => {
      window.__marks = {page: [], list: []};
      const watch = (el, key) => {
        new MutationObserver(() => {
          window.__marks[key].push({t: performance.now(), v: el.getAttribute('data-scrolling')});
        }).observe(el, {attributes: true, attributeFilter: ['data-scrolling']});
      };
      watch(document.documentElement, 'page');
      watch(document.querySelector('.home-scroll-list'), 'list');
    }"""
    )

    def track_px(label, y):
        el = page.evaluate(
            "() => ({t: performance.now(), scrollY: window.scrollY, attr: document.documentElement.getAttribute('data-scrolling')})"
        )
        shot = shot_path(f"08-timing-{label}.png")
        page.screenshot(path=shot, clip={"x": cw, "y": 0, "width": sbw, "height": 800})
        return {
            "label": label,
            "t_ms_inpage": round(el["t"]),
            "scrollY": el["scrollY"],
            "attr": el["attr"],
            "track_px": sample(shot, sbw / 2.0, y),
            "thumb_px": sample(shot, sbw / 2.0, 700),
        }

    # park at the bottom so the track is visible above the thumb
    page.mouse.move(200, 700)
    page.keyboard.press("End")
    page.wait_for_timeout(1200)
    out["parked_bottom"] = track_px("parked", 100)

    # last wheel event is the reference point
    page.mouse.wheel(0, -40)
    t0 = time.time()
    marks = []
    for label, target in [
        ("t050", 0.05),
        ("t250", 0.25),
        ("t550", 0.55),
        ("t680", 0.68),
        ("t760", 0.76),
        ("t820", 0.82),
        ("t900", 0.9),
        ("t1100", 1.1),
    ]:
        wait = target - (time.time() - t0)
        if wait > 0:
            page.wait_for_timeout(int(wait * 1000))
        marks.append(track_px(label, 100))
    out["fade_series"] = marks
    out["marks_page"] = page.evaluate("() => window.__marks.page")
    out["marks_rel"] = [
        {"dt_after_wheel_ms": round(m["t"] - 0, 0), "v": m["v"]}
        for m in page.evaluate("() => window.__marks.page")
    ]

    # computed scrollbar-color of the list while it scrolls
    page.evaluate("window.__marks.list = []")
    lst = page.query_selector(".home-scroll-list")
    lb = lst.bounding_box()
    out["list_color_idle"] = page.evaluate(
        "getComputedStyle(document.querySelector('.home-scroll-list')).scrollbarColor"
    )
    page.mouse.move(lb["x"] + 120, lb["y"] + 60)
    page.mouse.wheel(0, 60)
    out["list_color_scrolling"] = page.evaluate(
        "getComputedStyle(document.querySelector('.home-scroll-list')).scrollbarColor"
    )
    page.wait_for_timeout(1200)
    out["list_color_after"] = page.evaluate(
        "getComputedStyle(document.querySelector('.home-scroll-list')).scrollbarColor"
    )
    out["list_marks"] = page.evaluate("() => window.__marks.list")
    out["page_color_idle"] = page.evaluate(
        "getComputedStyle(document.documentElement).scrollbarColor"
    )
    # list scrollbar pixel: track above thumb while parked at its bottom
    lst.evaluate("e => e.scrollTop = e.scrollHeight")
    page.wait_for_timeout(1200)
    lbar_x = lb["x"] + lb["width"] - 18
    a = shot_path("09-list-parked.png")
    page.screenshot(
        path=a, clip={"x": lbar_x, "y": lb["y"], "width": 18, "height": lb["height"]}
    )
    page.mouse.move(lb["x"] + 120, lb["y"] + 60)
    page.mouse.wheel(0, -60)
    page.wait_for_timeout(90)
    b = shot_path("10-list-scrolling-90ms.png")
    page.screenshot(
        path=b, clip={"x": lbar_x, "y": lb["y"], "width": 18, "height": lb["height"]}
    )
    page.wait_for_timeout(1200)
    c = shot_path("11-list-faded.png")
    page.screenshot(
        path=c, clip={"x": lbar_x, "y": lb["y"], "width": 18, "height": lb["height"]}
    )
    out["list_track_px"] = {
        "parked_y40": sample(a, 9, 40),
        "scrolling_y40": sample(b, 9, 40),
        "faded_y40": sample(c, 9, 40),
        "parked_y100": sample(a, 9, 100),
        "scrolling_y100": sample(b, 9, 100),
        "faded_y100": sample(c, 9, 100),
    }
    browser.close()

print(json.dumps(out, indent=1))
print("ERRORS:", json.dumps(errs, indent=1))
