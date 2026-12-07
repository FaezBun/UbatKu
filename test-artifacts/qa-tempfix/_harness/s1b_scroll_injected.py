"""CHANGE 1b — same checks, but with the authored globals.css block injected
(see report: the running dev server serves a stale globals.css chunk)."""

import json
import os
import sys
import time

from PIL import Image

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, STATE, console_attach, geo, sample, shot_path

CSS_BLOCK = r"""
.home-scroll-page,
.home-scroll-list {
  scrollbar-color: rgba(13, 148, 136, 0.6) transparent;
  scrollbar-width: auto;
}
.home-scroll-page[data-scrolling="true"],
.home-scroll-list[data-scrolling="true"] {
  scrollbar-color: rgba(13, 148, 136, 0.6) rgba(19, 78, 74, 0.08);
}
.home-scroll-page::-webkit-scrollbar-track,
.home-scroll-list::-webkit-scrollbar-track {
  background-color: transparent;
  transition: background-color 240ms ease-out;
}
.home-scroll-page[data-scrolling="true"]::-webkit-scrollbar-track,
.home-scroll-list[data-scrolling="true"]::-webkit-scrollbar-track {
  background-color: rgba(19, 78, 74, 0.08);
}
.home-scroll-page::-webkit-scrollbar-thumb,
.home-scroll-list::-webkit-scrollbar-thumb {
  background-color: rgba(13, 148, 136, 0.6);
  border-radius: 999px;
}
.home-scroll-page::-webkit-scrollbar-thumb:hover,
.home-scroll-list::-webkit-scrollbar-thumb:hover {
  background-color: rgba(13, 148, 136, 0.85);
}
"""

out = {}
errs = []


def crop(page, name, x, w, y, h):
    path = shot_path(name)
    page.screenshot(path=path, clip={"x": x, "y": y, "width": w, "height": h})
    return path


with sync_playwright() as p:
    browser = p.chromium.launch(headless=False, args=["--window-size=1300,950"])
    ctx = browser.new_context(
        viewport={"width": 1280, "height": 800},
        device_scale_factor=1,
        storage_state=STATE,
    )
    page = ctx.new_page()
    page.bring_to_front()
    console_attach(page, errs, "change1b")
    page.goto(BASE + "/", wait_until="networkidle")
    page.wait_for_selector(".home-scroll-list", timeout=30000)
    page.add_style_tag(content=CSS_BLOCK)
    page.wait_for_timeout(1000)
    page.bring_to_front()

    g = geo(page)
    sbw, cw = g["sbw"], g["cw"]
    out["geo"] = {k: g[k] for k in ("iw", "cw", "sbw", "maxScroll")}
    out["scrollbar_color_after_inject"] = page.evaluate(
        "getComputedStyle(document.documentElement).scrollbarColor"
    )
    out["list_scrollbar_color_after_inject"] = page.evaluate(
        "getComputedStyle(document.querySelector('.home-scroll-list')).scrollbarColor"
    )

    idle = crop(page, "01-page-scrollbar-idle.png", cw, sbw, 0, 800)
    out["idle"] = {
        "data_scrolling": g["htmlScrolling"],
        "thumb_y100": sample(idle, sbw / 2.0, 100),
        "track_y700": sample(idle, sbw / 2.0, 700),
    }
    thumb_h = page.evaluate("() => 800 * (800 / document.documentElement.scrollHeight)")
    out["thumb_height_estimate"] = round(thumb_h)

    # --- page scroll: pointer over the page gutter, away from the list
    page.mouse.move(200, 700)
    t0 = time.time()
    page.mouse.wheel(0, 120)
    page.mouse.wheel(0, 120)
    attr = page.evaluate("document.documentElement.getAttribute('data-scrolling')")
    t_attr = (time.time() - t0) * 1000
    page.wait_for_timeout(80)
    s1 = crop(page, "02-page-scrollbar-scrolling.png", cw, sbw, 0, 800)
    t1 = (time.time() - t0) * 1000
    out["during_80ms"] = {
        "attr": attr,
        "attr_latency_ms": round(t_attr),
        "shot_at_ms": round(t1),
        "scrollY": geo(page)["scrollY"],
        "track_y700": sample(s1, sbw / 2.0, 700),
    }
    page.wait_for_timeout(160)
    s2 = crop(page, "02b-page-scrollbar-scrolling-late.png", cw, sbw, 0, 800)
    out["during_320ms"] = {
        "shot_at_ms": round((time.time() - t0) * 1000),
        "track_y700": sample(s2, sbw / 2.0, 620),
        "attr": page.evaluate(
            "document.documentElement.getAttribute('data-scrolling')"
        ),
    }

    # --- fade back: timer 600ms + 240ms transition
    page.wait_for_timeout(900)
    faded = crop(page, "03-page-scrollbar-faded.png", cw, sbw, 0, 800)
    gf = geo(page)
    out["after_900ms"] = {
        "attr": gf["htmlScrolling"],
        "track_y700": sample(faded, sbw / 2.0, 700),
        "thumb_y100": sample(faded, sbw / 2.0, 100),
        "clientWidth": gf["cw"],
    }
    out["clientWidth_stable"] = gf["cw"] == g["cw"]

    # --- keyboard page scroll
    page.mouse.move(200, 700)
    page.keyboard.press("End")
    page.wait_for_timeout(400)
    gk = geo(page)
    out["page_keys"] = {
        "end_scrollY": gk["scrollY"],
        "max": gk["maxScroll"],
        "end_reached": abs(gk["scrollY"] - gk["maxScroll"]) < 2,
    }
    page.keyboard.press("Home")
    page.wait_for_timeout(400)
    out["page_keys"]["home_scrollY"] = geo(page)["scrollY"]

    # --- drag the thumb
    before = geo(page)["scrollY"]
    page.mouse.move(cw + sbw / 2.0, 250)
    page.mouse.down()
    page.mouse.move(cw + sbw / 2.0, 380, steps=15)
    page.mouse.up()
    page.wait_for_timeout(400)
    out["thumb_drag"] = {
        "before": before,
        "after": geo(page)["scrollY"],
        "moved": geo(page)["scrollY"] > before,
    }
    page.keyboard.press("Home")
    page.wait_for_timeout(400)

    # --- inner list
    lst = page.query_selector(".home-scroll-list")
    lb = lst.bounding_box()
    out["list"] = {
        "box": {k: round(v) for k, v in lb.items()},
        "scrollHeight": lst.evaluate("e => e.scrollHeight"),
        "clientHeight": lst.evaluate("e => e.clientHeight"),
        "scrollbar_inner_width": lst.evaluate("e => e.offsetWidth - e.clientWidth"),
    }
    lbar_x = lb["x"] + lb["width"] - 18
    lbar_mid = lb["height"] / 2.0
    li = crop(page, "04-list-scrollbar-idle.png", lbar_x, 18, lb["y"], lb["height"])
    out["list_idle"] = {
        "attr": lst.get_attribute("data-scrolling"),
        "scrollTop": lst.evaluate("e => e.scrollTop"),
        "bar_px_mid": sample(li, 9, lbar_mid),
        "bar_px_y20": sample(li, 9, 20),
    }

    page.mouse.move(lb["x"] + 100, lb["y"] + lb["height"] / 2.0)
    t0 = time.time()
    page.mouse.wheel(0, 120)
    page.mouse.wheel(0, 120)
    lattr = page.evaluate(
        "document.querySelector('.home-scroll-list').getAttribute('data-scrolling')"
    )
    page.wait_for_timeout(120)
    ls = crop(
        page, "05-list-scrollbar-scrolling.png", lbar_x, 18, lb["y"], lb["height"]
    )
    out["list_during"] = {
        "attr": lattr,
        "shot_at_ms": round((time.time() - t0) * 1000),
        "scrollTop": lst.evaluate("e => e.scrollTop"),
        "scrollTop_max": lst.evaluate("e => e.scrollHeight - e.clientHeight"),
        "bar_px_mid": sample(ls, 9, lbar_mid),
        "html_attr": page.evaluate(
            "document.documentElement.getAttribute('data-scrolling')"
        ),
    }
    page.wait_for_timeout(900)
    lf = crop(page, "06-list-scrollbar-faded.png", lbar_x, 18, lb["y"], lb["height"])
    out["list_after_900ms"] = {
        "attr": lst.get_attribute("data-scrolling"),
        "bar_px_mid": sample(lf, 9, lbar_mid),
        "bar_px_y20": sample(lf, 9, 20),
    }

    lst.focus()
    page.keyboard.press("Home")
    page.wait_for_timeout(250)
    ht = lst.evaluate("e => e.scrollTop")
    page.keyboard.press("End")
    page.wait_for_timeout(250)
    out["list_keys"] = {
        "home_scrollTop": ht,
        "end_scrollTop": lst.evaluate("e => e.scrollTop"),
        "end_max": lst.evaluate("e => e.scrollHeight - e.clientHeight"),
    }

    # --- route change
    def rstate():
        return page.evaluate(
            """() => ({url: location.pathname, classHome: document.documentElement.classList.contains('home-scroll-page'), dataScrolling: document.documentElement.getAttribute('data-scrolling')})"""
        )

    page.click('nav a[href="/kalendar"]')
    page.wait_for_function("location.pathname === '/kalendar'", timeout=30000)
    page.wait_for_timeout(800)
    out["route_kalendar"] = rstate()
    page.click('nav a[href="/"]')
    page.wait_for_function("location.pathname === '/'", timeout=30000)
    page.wait_for_selector(".home-scroll-list", timeout=30000)
    page.wait_for_timeout(800)
    page.add_style_tag(content=CSS_BLOCK)  # cleanup removed it with the page
    out["route_home_again"] = rstate()
    out["route_home_list_attr"] = page.evaluate(
        "document.querySelector('.home-scroll-list').getAttribute('data-scrolling')"
    )

    page.screenshot(path=shot_path("00-home-scroll-page-full.png"))
    browser.close()

print(json.dumps(out, indent=1))
print("ERRORS:", json.dumps(errs, indent=1))
