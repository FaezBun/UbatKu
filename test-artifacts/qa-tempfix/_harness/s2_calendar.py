"""CHANGE 2 — circular streak badge on /kalendar (desktop 1280)."""

import hashlib
import json
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, STATE, console_attach, shot_path

out = {}
errs = []
HEADER = "main div.grid, div.grid"


def rect(page, sel, nth=0):
    return page.evaluate(
        """([sel, nth]) => {
        const els = document.querySelectorAll(sel);
        const el = els[nth]; if (!el) return null;
        const r = el.getBoundingClientRect();
        return {x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width/2, cy: r.y + r.height/2,
                right: r.right, bottom: r.bottom};
      }""",
        [sel, nth],
    )


def header_info(page):
    return page.evaluate(
        """() => {
        const h2 = document.querySelector('h2[aria-live="polite"]');
        const header = h2.closest('div.grid');
        const prev = header.querySelector('button[aria-label]');
        const btns = header.querySelectorAll('button');
        const next = btns[1];
        const badge = header.querySelector('[role="img"]');
        const r = (e) => { const b = e.getBoundingClientRect(); return {x: +b.x.toFixed(2), y: +b.y.toFixed(2), w: +b.width.toFixed(2), h: +b.height.toFixed(2), cx: +(b.x+b.width/2).toFixed(2), cy: +(b.y+b.height/2).toFixed(2), right: +b.right.toFixed(2), bottom: +b.bottom.toFixed(2)}; };
        const hr = header.getBoundingClientRect();
        const res = {
          title: h2.textContent.trim(),
          titleRect: r(h2),
          headerRect: {x: hr.x, w: hr.width, cx: hr.x + hr.width/2},
          titleCenterOffset: +(r(h2).cx - (hr.x + hr.width/2)).toFixed(2),
          prevLabel: prev ? prev.getAttribute('aria-label') : null,
          nextLabel: next ? next.getAttribute('aria-label') : null,
          prevRect: prev ? r(prev) : null,
          nextRect: next ? r(next) : null,
          titleLineHeight: getComputedStyle(h2).lineHeight,
          titleHeight: +h2.getBoundingClientRect().height.toFixed(2),
          titleFont: getComputedStyle(h2).fontFamily,
          titleSize: getComputedStyle(h2).fontSize,
          titleWeight: getComputedStyle(h2).fontWeight,
        };
        if (badge) {
          res.badge = {rect: r(badge), label: badge.getAttribute('aria-label'), tag: badge.tagName,
                       tabIndex: badge.getAttribute('tabindex'), focusable: badge.matches(':any-link, button, [tabindex]')};
          res.gapFromNext = +(r(badge).x - r(next).right).toFixed(2);
          res.verticalCentreDelta = +(r(badge).cy - r(next).cy).toFixed(2);
          const lottie = badge.querySelector('.lottie-display');
          res.lottie = lottie ? {hasSvg: !!lottie.querySelector('svg'), svgCount: lottie.querySelectorAll('svg').length,
                                 rect: r(lottie), html: lottie.innerHTML.length} : null;
          if (res.lottie && res.lottie.hasSvg) {
            res.lottie.htmlHash = lottie.innerHTML.length + ':' + lottie.querySelector('svg').getAttribute('viewBox');
            res.lottiePathCount = lottie.querySelectorAll('path').length;
          }
          const num = badge.querySelector('span.z-10') || badge.querySelectorAll('span')[1];
          if (num) {
            const cs = getComputedStyle(num);
            const nr = r(num);
            const top = document.elementFromPoint(nr.cx, nr.cy);
            res.number = {text: num.textContent.trim(), zIndex: cs.zIndex, position: cs.position, fontSize: cs.fontSize,
                          color: cs.color, textShadow: cs.textShadow, rect: nr,
                          topmostAtCentre: top ? (top === num ? 'number span itself' : top.tagName + '.' + top.className) : null,
                          paintedAboveLottie: top === num || (top && num.contains(top))};
          }
        } else {
          res.badge = null;
        }
        return res;
      }"""
    )


with sync_playwright() as p:
    browser = p.chromium.launch(headless=False, args=["--window-size=1320,900"])
    ctx = browser.new_context(
        viewport={"width": 1280, "height": 800},
        device_scale_factor=1,
        storage_state=STATE,
    )
    page = ctx.new_page()
    page.bring_to_front()
    console_attach(page, errs, "change2")
    page.goto(BASE + "/kalendar?rekod=demo-ayah-ibrahim", wait_until="networkidle")
    page.wait_for_selector('h2[aria-live="polite"]', timeout=30000)
    page.wait_for_timeout(300)
    first = header_info(page)
    page.screenshot(path=shot_path("20-calendar-header-300ms.png"))
    page.screenshot(
        path=shot_path("21-calendar-badge-300ms.png"),
        clip={
            "x": first["headerRect"]["x"] - 10,
            "y": first["titleRect"]["y"] - 10,
            "width": first["headerRect"]["w"] + 20,
            "height": first["titleRect"]["h"] + 60,
        },
    )
    h1 = page.evaluate(
        "() => { const l = document.querySelector('.lottie-display'); return l ? l.innerHTML.length : -1; }"
    )
    page.wait_for_timeout(900)
    second = header_info(page)
    h2len = page.evaluate(
        "() => { const l = document.querySelector('.lottie-display'); return l ? l.innerHTML.length : -1; }"
    )
    page.screenshot(path=shot_path("22-calendar-header-1200ms.png"))
    page.screenshot(
        path=shot_path("23-calendar-badge-1200ms.png"),
        clip={
            "x": second["headerRect"]["x"] - 10,
            "y": second["titleRect"]["y"] - 10,
            "width": second["headerRect"]["w"] + 20,
            "height": second["titleRect"]["h"] + 60,
        },
    )
    out["t300"] = first
    out["t1200"] = second
    out["lottie_inner_lengths"] = [h1, h2len]
    out["animation_progressing"] = h1 != h2len

    # --- month navigation
    nav = {}
    prev = page.locator("button[aria-label]:near(h2[aria-live])").first
    next_btn = page.locator("h2[aria-live='polite'] ~ div button")
    page.click("h2[aria-live='polite'] ~ div button >> nth=0")
    page.wait_for_timeout(400)
    nav["after_next"] = page.locator("h2[aria-live='polite']").inner_text().strip()
    page.click("h2[aria-live='polite'] ~ div button >> nth=0")
    page.wait_for_timeout(400)
    nav["after_next2"] = page.locator("h2[aria-live='polite']").inner_text().strip()
    page.click("div:has(> button[aria-label]) button[aria-label] >> nth=0")
    page.wait_for_timeout(400)
    nav["after_prev"] = page.locator("h2[aria-live='polite']").inner_text().strip()
    page.click("div:has(> button[aria-label]) button[aria-label] >> nth=0")
    page.wait_for_timeout(400)
    nav["after_prev2"] = page.locator("h2[aria-live='polite']").inner_text().strip()
    out["month_nav"] = nav
    out["after_nav_badge"] = bool(page.query_selector('div.grid [role="img"]'))

    # --- patient switching
    page.click("button[aria-haspopup='listbox']")
    page.wait_for_selector("[role='option']", timeout=10000)
    options = page.eval_on_selector_all(
        "[role='option']", "els => els.map(e => e.textContent.trim())"
    )
    out["patient_options"] = options
    page.click("[role='option']:has-text('Uncle Tan')")
    page.wait_for_timeout(1200)
    out["uncle_tan"] = {
        "url": page.url,
        "badge": page.evaluate(
            "() => !!document.querySelector('div.grid [role=\\\"img\\\"]')"
        ),
        "header": header_info(page),
    }
    page.screenshot(path=shot_path("24-calendar-uncle-tan.png"))
    page.click("button[aria-haspopup='listbox']")
    page.wait_for_timeout(300)
    page.click("[role='option']:has-text('Ayah')")
    page.wait_for_timeout(1500)
    out["back_to_ayah"] = {
        "url": page.url,
        "badgeLabel": page.evaluate(
            "() => { const b = document.querySelector('div.grid [role=\\\"img\\\"]'); return b ? b.getAttribute('aria-label') : null; }"
        ),
        "badgeRect": rect(page, 'div.grid [role="img"]'),
    }
    page.screenshot(path=shot_path("25-calendar-back-to-ayah.png"))

    # --- other patient (mak aisyah) has no badge
    page.goto(BASE + "/kalendar?rekod=demo-mak-aisyah", wait_until="networkidle")
    page.wait_for_selector('h2[aria-live="polite"]', timeout=30000)
    page.wait_for_timeout(1200)
    out["mak_aisyah"] = {
        "badge": page.evaluate(
            "() => !!document.querySelector('div.grid [role=\\\"img\\\"]')"
        ),
        "title": page.locator("h2[aria-live='polite']").inner_text().strip(),
        "badge_count_any": page.locator("[role='img']").count(),
    }
    page.screenshot(path=shot_path("26-calendar-mak-aisyah-nobadge.png"))

    # --- language toggle
    page.goto(BASE + "/kalendar?rekod=demo-ayah-ibrahim", wait_until="networkidle")
    page.wait_for_selector('div.grid [role="img"]', timeout=30000)
    page.wait_for_timeout(800)
    out["bm"] = {
        "lang": page.evaluate("document.documentElement.lang"),
        "title": page.locator("h2[aria-live='polite']").inner_text().strip(),
        "badge": page.locator('div.grid [role="img"]').first.get_attribute(
            "aria-label"
        ),
    }
    page.click("button[aria-label*='Tukar'], button[aria-label*='Switch']")
    page.wait_for_timeout(900)
    out["en"] = {
        "lang": page.evaluate("document.documentElement.lang"),
        "title": page.locator("h2[aria-live='polite']").inner_text().strip(),
        "badge": page.locator('div.grid [role="img"]').first.get_attribute(
            "aria-label"
        ),
    }
    page.screenshot(path=shot_path("27-calendar-badge-en.png"))
    page.click("button[aria-label*='Tukar'], button[aria-label*='Switch']")
    page.wait_for_timeout(900)
    out["bm_again"] = {
        "lang": page.evaluate("document.documentElement.lang"),
        "badge": page.locator('div.grid [role="img"]').first.get_attribute(
            "aria-label"
        ),
        "title": page.locator("h2[aria-live='polite']").inner_text().strip(),
    }

    # --- a11y: tab order around the badge
    page.evaluate("() => document.querySelector('h2[aria-live]').scrollIntoView()")
    page.focus("h2[aria-live='polite'] ~ div button")
    seq = []
    for _ in range(4):
        page.keyboard.press("Tab")
        seq.append(
            page.evaluate(
                """() => { const a = document.activeElement;
                return {tag: a.tagName, label: a.getAttribute('aria-label'), role: a.getAttribute('role'),
                        text: (a.textContent||'').trim().slice(0, 24), cls: (a.className||'').toString().slice(0, 40)}; }"""
            )
        )
    out["tab_after_next_button"] = seq
    out["badge_is_button"] = page.evaluate(
        "() => { const b = document.querySelector('div.grid [role=\\\"img\\\"]'); return b ? b.tagName : null; }"
    )

    # --- responsive widths
    resp = {}
    for w, h in [(320, 568), (390, 844), (1280, 800)]:
        page.set_viewport_size({"width": w, "height": h})
        page.wait_for_timeout(700)
        info = header_info(page)
        resp[str(w)] = {
            "badgeW": info["badge"]["rect"]["w"] if info["badge"] else None,
            "badgeH": info["badge"]["rect"]["h"] if info["badge"] else None,
            "title": info["title"],
            "titleCentreOffset": info["titleCenterOffset"],
            "titleHeight": info["titleHeight"],
            "titleFontSize": info["titleSize"],
            "gapFromNext": info.get("gapFromNext"),
            "overflow": page.evaluate(
                "() => ({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth})"
            ),
            "headerOverflow": page.evaluate(
                """() => { const h2 = document.querySelector('h2[aria-live="polite"]');
                const header = h2.closest('div.grid');
                return {clientW: header.clientWidth, scrollW: header.scrollWidth}; }"""
            ),
        }
        page.screenshot(path=shot_path(f"28-calendar-badge-{w}.png"))
        page.screenshot(
            path=shot_path(f"29-calendar-header-{w}.png"),
            clip={
                "x": 0,
                "y": max(0, info["titleRect"]["y"] - 12),
                "width": w,
                "height": 90,
            },
        )
    out["responsive"] = resp
    browser.close()

# --- reduced motion context
with sync_playwright() as p:
    browser = p.chromium.launch(headless=False, args=["--window-size=1320,900"])
    ctx = browser.new_context(
        viewport={"width": 1280, "height": 800},
        device_scale_factor=1,
        storage_state=STATE,
        reduced_motion="reduce",
    )
    page = ctx.new_page()
    console_attach(page, errs, "change2-reduced")
    page.goto(BASE + "/kalendar?rekod=demo-ayah-ibrahim", wait_until="networkidle")
    page.wait_for_selector('div.grid [role="img"]', timeout=30000)
    page.wait_for_timeout(1000)
    out["reduced"] = page.evaluate(
        """() => { const b = document.querySelector('div.grid [role="img"]');
        return {media: matchMedia('(prefers-reduced-motion: reduce)').matches,
                lottieNodes: b.querySelectorAll('.lottie-display').length,
                svgCount: b.querySelectorAll('svg').length,
                svgClass: b.querySelector('svg') ? b.querySelector('svg').getAttribute('class') : null,
                svgHasLottiePath: b.querySelectorAll('svg path').length,
                label: b.getAttribute('aria-label'),
                text: b.textContent.trim(),
                html: b.innerHTML.slice(0, 240)}; }"""
    )
    page.screenshot(path=shot_path("30-calendar-badge-reduced-motion.png"))
    page.screenshot(
        path=shot_path("31-calendar-badge-reduced-motion-zoom.png"),
        clip={"x": 900, "y": 200, "width": 380, "height": 120},
    )
    browser.close()

print(json.dumps(out, indent=1))
print("ERRORS:", json.dumps(errs, indent=1))
