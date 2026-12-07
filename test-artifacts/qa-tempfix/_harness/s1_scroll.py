"""CHANGE 1 — home scrollbar feedback, measured in a focused (headed) window."""

import json
import os
import sys
import time

from PIL import Image

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ART, BASE, STATE, console_attach, geo, sample, shot_path

errs = []
out = {}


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
    console_attach(page, errs, "change1")
    page.goto(BASE + "/", wait_until="networkidle")
    page.wait_for_selector(".home-scroll-list", timeout=30000)
    page.wait_for_timeout(1200)
    page.bring_to_front()

    g0 = geo(page)
    out["idle_geo"] = g0
    sbw = g0["sbw"]
    xcol = g0["cw"] + sbw / 2.0  # middle of the document scrollbar column
    out["sbw"] = sbw
    out["idle_html_class_has_home"] = "home-scroll-page" in (g0["htmlClass"] or "")
    out["idle_data_scrolling"] = g0["htmlScrolling"]

    # ---- idle screenshot of the scrollbar column (full viewport height)
    idle_shot = crop(page, "01-page-scrollbar-idle.png", g0["cw"], sbw, 0, 800)
    out["idle_thumb_px_y100"] = sample(idle_shot, sbw / 2.0, 100)
    out["idle_track_px_y700"] = sample(idle_shot, sbw / 2.0, 700)

    # ---- native reference: scrollbar colour on /kalendar (route change below too)
    # ---- scroll the page with the wheel
    page.mouse.move(640, 400)
    t0 = time.time()
    page.mouse.wheel(0, 400)
    attr_now = page.evaluate("document.documentElement.getAttribute('data-scrolling')")
    t_attr = time.time() - t0
    page.wait_for_timeout(150)
    t_shot = time.time() - t0
    dur_shot = crop(page, "02-page-scrollbar-scrolling.png", g0["cw"], sbw, 0, 800)
    g1 = geo(page)
    out["scroll_during"] = {
        "attr_right_after_wheel": attr_now,
        "attr_latency_ms": round(t_attr * 1000),
        "shot_at_ms": round(t_shot * 1000),
        "scrollY": g1["scrollY"],
        "dpr": g1["dpr"],
    }
    out["scrolling_thumb_px_y100"] = sample(dur_shot, sbw / 2.0, 100)
    out["scrolling_track_px_y700"] = sample(dur_shot, sbw / 2.0, 700)

    # ---- fade back after 600ms + 240ms transition
    page.wait_for_timeout(800)
    g2 = geo(page)
    faded = crop(page, "03-page-scrollbar-faded.png", g0["cw"], sbw, 0, 800)
    out["after_wait"] = {
        "data_scrolling": g2["htmlScrolling"],
        "track_px": sample(faded, sbw / 2.0, 700),
        "thumb_px": sample(faded, sbw / 2.0, 100),
        "clientWidth": g2["cw"],
    }
    out["clientWidth_stable"] = g0["cw"] == g2["cw"]
    out["clientWidth_values"] = [g0["cw"], g1["cw"], g2["cw"]]

    # ---- keyboard: End / Home on the document
    page.mouse.move(640, 400)
    page.keyboard.press("End")
    page.wait_for_timeout(500)
    gk = geo(page)
    out["key_end"] = {"scrollY": gk["scrollY"], "max": gk["maxScroll"]}
    page.keyboard.press("Home")
    page.wait_for_timeout(500)
    out["key_home"] = {"scrollY": geo(page)["scrollY"]}

    # ---- drag the thumb (document scroller is at top: thumb spans the top)
    before_drag = geo(page)["scrollY"]
    page.mouse.move(xcol, 300)
    page.mouse.down()
    page.mouse.move(xcol, 430, steps=15)
    page.mouse.up()
    page.wait_for_timeout(400)
    out["thumb_drag"] = {
        "scrollY_before": before_drag,
        "scrollY_after": geo(page)["scrollY"],
    }

    # ---- inner "Rekod Tersimpan" list
    lst = page.query_selector(".home-scroll-list")
    lb = lst.bounding_box()
    list_idle = crop(
        page,
        "04-list-scrollbar-idle.png",
        lb["x"] + lb["width"] - 18,
        18,
        lb["y"],
        lb["height"],
    )
    out["list_box"] = lb
    out["list_geometry"] = page.evaluate(
        """() => { const el=document.querySelector('.home-scroll-list');
        const cs=getComputedStyle(el); return {maxHeight:cs.maxHeight, overflowY:cs.overflowY,
          scrollHeight:el.scrollHeight, clientHeight:el.clientHeight, offsetWidth:el.offsetWidth, clientWidth:el.clientWidth}; }"""
    )
    out["list_idle"] = {
        "data_scrolling": lst.get_attribute("data-scrolling"),
        "scrollTop": lst.evaluate("e => e.scrollTop"),
        "px_inside_list_bar": sample(
            list_idle, 8, lb["height"] / 2.0
        ),  # mid-height bar pixel
    }

    lx = lb["x"] + lb["width"] - 20
    ly = lb["y"] + lb["height"] / 2.0
    page.mouse.move(lx - 120, ly)
    t0 = time.time()
    page.mouse.wheel(0, 300)
    lst_attr = page.evaluate(
        "document.querySelector('.home-scroll-list').getAttribute('data-scrolling')"
    )
    t_attr = time.time() - t0
    page.wait_for_timeout(150)
    lst_scrolling = crop(
        page,
        "05-list-scrollbar-scrolling.png",
        lb["x"] + lb["width"] - 18,
        18,
        lb["y"],
        lb["height"],
    )
    out["list_scrolling"] = {
        "attr_right_after_wheel": lst_attr,
        "attr_latency_ms": round(t_attr * 1000),
        "shot_at_ms": round((time.time() - t0) * 1000),
        "scrollTop": lst.evaluate("e => e.scrollTop"),
        "px_inside_list_bar": sample(lst_scrolling, 8, lb["height"] / 2.0),
        "html_attr_also": page.evaluate(
            "document.documentElement.getAttribute('data-scrolling')"
        ),
    }
    page.wait_for_timeout(800)
    lst_faded = crop(
        page,
        "06-list-scrollbar-faded.png",
        lb["x"] + lb["width"] - 18,
        18,
        lb["y"],
        lb["height"],
    )
    out["list_after_wait"] = {
        "data_scrolling": lst.get_attribute("data-scrolling"),
        "px_inside_list_bar": sample(lst_faded, 8, lb["height"] / 2.0),
    }

    # ---- list keyboard scrolling
    lst.focus()
    page.keyboard.press("Home")
    page.wait_for_timeout(300)
    home_top = lst.evaluate("e => e.scrollTop")
    page.keyboard.press("End")
    page.wait_for_timeout(300)
    end_top = lst.evaluate(
        "e => ({top: e.scrollTop, max: e.scrollHeight - e.clientHeight})"
    )
    out["list_keys"] = {"home_scrollTop": home_top, "end": end_top}
    out["list_focus"] = page.evaluate(
        "() => document.activeElement && document.activeElement.className.includes('home-scroll-list')"
    )

    # ---- route change: home -> kalendar -> home
    def route_state(tag):
        return page.evaluate(
            """() => ({
              url: location.pathname + location.search,
              classHome: document.documentElement.classList.contains('home-scroll-page'),
              dataScrolling: document.documentElement.getAttribute('data-scrolling'),
            })"""
        )

    page.click('nav a[href="/kalendar"]')
    page.wait_for_function("location.pathname === '/kalendar'", timeout=30000)
    page.wait_for_timeout(900)
    out["route_kalendar"] = route_state("kalendar")
    gk2 = geo(page)
    native = crop(page, "07-kalendar-scrollbar.png", gk2["cw"], gk2["sbw"], 0, 800)
    out["kalendar_native_scrollbar"] = {
        "sbw": gk2["sbw"],
        "thumb_px": sample(native, gk2["sbw"] / 2.0, 300),
        "track_px": sample(native, gk2["sbw"] / 2.0, 700),
        "maxScroll": gk2["maxScroll"],
    }

    page.click('nav a[href="/"]')
    page.wait_for_function("location.pathname === '/'", timeout=30000)
    page.wait_for_selector(".home-scroll-list", timeout=30000)
    page.wait_for_timeout(900)
    out["route_home_again"] = route_state("home")
    out["route_home_list_attr"] = page.evaluate(
        "document.querySelector('.home-scroll-list') ? document.querySelector('.home-scroll-list').getAttribute('data-scrolling') : 'no-list'"
    )

    browser.close()

print(json.dumps(out, indent=1))
print("ERRORS:", json.dumps(errs, indent=1))
