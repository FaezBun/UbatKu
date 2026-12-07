"""Items 1-5: padding/nav clearance, home list, calendar grid, scan, login."""

import json
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import (  # noqa: E402
    BASE,
    FIXTURE,
    STATE,
    console_attach,
    geo,
    login,
    shot_path,
)

OUT = {}
ERRS = []
W = 360
H = 740

import atexit  # noqa: E402


def _dump():
    OUT["console"] = ERRS
    with open(
        os.path.join(os.path.dirname(os.path.abspath(__file__)), "A_items.json"),
        "w",
        encoding="utf-8",
    ) as f:
        json.dump(OUT, f, indent=2)


atexit.register(_dump)


def wait_idle(page, ms=600):
    page.wait_for_timeout(ms)


def scroll_bottom(page):
    page.evaluate("() => window.scrollTo(0, document.documentElement.scrollHeight)")
    page.wait_for_timeout(250)


PAD_JS = open(os.path.join(os.path.dirname(__file__), "common.py")).read()  # noqa: F841 (unused)
from common import LAST_CONTENT_JS, PADDING_JS  # noqa: E402


def collect(page, tag):
    return {
        "pads": page.evaluate(PADDING_JS),
        "last": page.evaluate(LAST_CONTENT_JS),
        "geo": geo(page),
    }


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(viewport={"width": W, "height": H}, device_scale_factor=1)
    page = ctx.new_page()
    console_attach(page, ERRS, "A")
    login(page)
    ctx.storage_state(path=STATE)

    # ---------------- ITEM 1: bottom padding + nav clearance at 360
    item1 = {}
    routes = [
        ("home", "/", "10-padding-home-360"),
        ("scan", "/scan", "11-padding-scan-360"),
        ("kalendar", "/kalendar?rekod=demo-ayah-ibrahim", "12-padding-kalendar-360"),
        ("jadual", "/jadual/demo-ayah-ibrahim", "13-padding-jadual-360"),
        ("semak", "/jadual/demo-ayah-ibrahim/semak", "14-padding-semak-360"),
        ("sunting", "/jadual/demo-ayah-ibrahim/sunting", "15-padding-sunting-360"),
    ]
    for key, route, shot in routes:
        page.goto(BASE + route, wait_until="domcontentloaded")
        page.wait_for_selector("nav[aria-label]", timeout=45000)
        wait_idle(page, 1200)
        top = collect(page, key)
        scroll_bottom(page)
        item1[key] = collect(page, key)
        page.screenshot(path=shot_path(shot + ".png"))
        item1[key]["topPads"] = top["pads"]
        # restore
        page.evaluate("() => window.scrollTo(0, 0)")
    OUT["item1_padding"] = item1

    # ---------------- ITEM 2: home list max-height behaviour
    item2 = {}
    page.goto(BASE + "/", wait_until="domcontentloaded")
    page.wait_for_selector(".home-scroll-list li", timeout=45000)
    wait_idle(page, 800)
    LIST_JS = """() => {
      const el = document.querySelector('.home-scroll-list');
      const cs = getComputedStyle(el);
      const items = [...el.querySelectorAll('li')];
      const badge = el.querySelector('li [role="img"]');
      const notice = [...document.querySelectorAll('main p')].find((n) => {
        const c = typeof n.className === 'string' ? n.className : '';
        return c.includes('border-amber-500');
      });
      return {
        maxHeight: cs.maxHeight, overflowY: cs.overflowY, overflowX: cs.overflowX,
        clientHeight: el.clientHeight, scrollHeight: el.scrollHeight,
        count: items.length,
        badgeFont: badge ? getComputedStyle(badge).fontSize : null,
        noticeFont: notice ? getComputedStyle(notice).fontSize : null,
        noticeText: notice ? notice.textContent.trim().slice(0, 60) : null,
        listDocHeight: el.getBoundingClientRect().height,
      };
    }"""
    item2["mobile360"] = page.evaluate(LIST_JS)
    page.screenshot(path=shot_path("20-home-list-360.png"), full_page=True)
    # scroll naturally to record 7
    last_li = page.locator(".home-scroll-list li").nth(6)
    last_li.scroll_into_view_if_needed()
    page.wait_for_timeout(300)
    item2["record7"] = page.evaluate(
        """() => {
          const li = document.querySelectorAll('.home-scroll-list li')[6];
          const r = li.getBoundingClientRect();
          const nav = document.querySelector('nav[aria-label]').getBoundingClientRect();
          return {visible: r.top >= 0 && r.bottom <= window.innerHeight,
                  top: r.top, bottom: r.bottom, navTop: nav.top,
                  text: li.textContent.trim().replace(/\\s+/g,' ').slice(0,50),
                  innerListScroll: document.querySelector('.home-scroll-list').scrollTop,
                  pageScrollY: window.scrollY};
        }"""
    )
    page.screenshot(path=shot_path("22-home-record7-360.png"))

    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(500)
    item2["mobile390"] = page.evaluate(LIST_JS)

    page.set_viewport_size({"width": 1280, "height": 900})
    page.wait_for_timeout(600)
    item2["desktop1280"] = page.evaluate(LIST_JS)
    item2["desktop1280"]["innerScrollable"] = page.evaluate(
        """() => { const el = document.querySelector('.home-scroll-list');
                   return {clientHeight: el.clientHeight, scrollHeight: el.scrollHeight,
                           canScroll: el.scrollHeight > el.clientHeight}; }"""
    )
    page.screenshot(path=shot_path("21-home-list-1280.png"), full_page=True)
    OUT["item2_home_list"] = item2

    # ---------------- ITEM 3: calendar grid at 360 / 320
    CAL_JS = """() => {
      const main = document.querySelector('main');
      const dbtn = [...document.querySelectorAll('main button[aria-pressed]')]
        .filter((b) => /^\\d+$/.test(b.querySelector('span')?.textContent?.trim() || ''));
      const first = dbtn[0];
      const num = first ? first.querySelector('span') : null;
      const title = document.querySelector('h2[aria-live="polite"]');
      const next = document.querySelector('button[aria-label]') && null;
      const btns = [...document.querySelectorAll('main button[aria-label]')];
      const nextBtn = btns.find((b) => b.textContent.trim() === '›');
      const prevBtn = btns.find((b) => b.textContent.trim() === '‹');
      const badge = document.querySelector('[role="img"]');
      const tr = title ? title.getBoundingClientRect() : null;
      const nr = nextBtn ? nextBtn.getBoundingClientRect() : null;
      const pr = prevBtn ? prevBtn.getBoundingClientRect() : null;
      const br = badge ? badge.getBoundingClientRect() : null;
      return {
        cells: dbtn.length,
        cellW: first ? first.getBoundingClientRect().width : null,
        cellH: first ? first.getBoundingClientRect().height : null,
        numFont: num ? getComputedStyle(num).fontSize : null,
        numFontWeight: num ? getComputedStyle(num).fontWeight : null,
        title: title ? title.textContent.trim() : null,
        titleFont: title ? getComputedStyle(title).fontSize : null,
        titleH: tr ? tr.height : null,
        titleLineHeight: title ? getComputedStyle(title).lineHeight : null,
        titleRects: title ? title.getClientRects().length : null,
        titleScrollW: title ? title.scrollWidth : null,
        titleClientW: title ? title.clientWidth : null,
        prevRight: pr ? pr.right : null, nextLeft: nr ? nr.left : null,
        nextRight: nr ? nr.right : null, nextCY: nr ? nr.top + nr.height / 2 : null,
        badge: br ? {w: br.width, h: br.height, left: br.left, right: br.right,
                     cy: br.top + br.height / 2, label: badge.getAttribute('aria-label')} : null,
        badgeText: badge ? badge.textContent.trim() : null,
        mainW: main ? main.getBoundingClientRect().width : null,
        doc: {sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth},
      };
    }"""

    item3 = {}
    for w, h, shot in [(360, 740, "30-calendar-360"), (320, 740, "31-calendar-320")]:
        page.set_viewport_size({"width": w, "height": h})
        page.goto(
            BASE + "/kalendar?rekod=demo-ayah-ibrahim", wait_until="domcontentloaded"
        )
        page.wait_for_selector('h2[aria-live="polite"]', timeout=45000)
        wait_idle(page, 900)
        item3[str(w)] = page.evaluate(CAL_JS)
        page.screenshot(path=shot_path(shot + ".png"), full_page=True)

        # click dates: today (aria-current=date), an appointment day, another day
        clicks = {}
        today = page.query_selector('main button[aria-current="date"]')
        appt = page.evaluate(
            """() => {
              const b = [...document.querySelectorAll('main button[aria-pressed]')]
                .find((x) => (x.className || '').includes('border-amber-600'));
              return b ? b.getAttribute('aria-label') : null;
            }"""
        )
        if today:
            page.click('main button[aria-current="date"]')
            page.wait_for_timeout(350)
            clicks["today"] = page.evaluate(
                """() => {
                  const b = document.querySelector('main button[aria-current="date"]');
                  return {label: b.getAttribute('aria-label'), pressed: b.getAttribute('aria-pressed')};
                }"""
            )
        if appt:
            page.click(f'main button[aria-label="{appt}"]')
            page.wait_for_timeout(350)
            clicks["appointment"] = page.evaluate(
                """() => {
                  const b = document.querySelector('main button[aria-pressed="true"]');
                  return {label: b.getAttribute('aria-label'),
                          prevTodayPressed: document.querySelector('main button[aria-current="date"]')?.getAttribute('aria-pressed')};
                }"""
            )
        # third different day
        other = page.evaluate(
            """() => {
              const bs=[...document.querySelectorAll('main button[aria-pressed]')]
                .filter(b=>b.getAttribute('aria-pressed')==='false' && /^\\d+$/.test(b.querySelector('span')?.textContent?.trim()||''));
              return bs.length ? bs[Math.min(3, bs.length-1)].getAttribute('aria-label') : null;
            }"""
        )
        if other:
            page.click(f'main button[aria-label="{other}"]')
            page.wait_for_timeout(350)
            clicks["third"] = page.evaluate(
                """() => {
                  const b = document.querySelector('main button[aria-pressed="true"]');
                  return {label: b.getAttribute('aria-label'), url: location.search};
                }"""
            )
        item3[str(w)]["clicks"] = clicks
        item3[str(w)]["appointmentDayLabel"] = appt
        page.screenshot(path=shot_path(shot + "-clicked.png"))

    page.set_viewport_size({"width": 1280, "height": 900})
    page.goto(BASE + "/kalendar?rekod=demo-ayah-ibrahim", wait_until="domcontentloaded")
    page.wait_for_selector('h2[aria-live="polite"]', timeout=45000)
    wait_idle(page, 700)
    item3["1280"] = page.evaluate(CAL_JS)
    page.screenshot(path=shot_path("32-calendar-1280.png"))
    OUT["item3_calendar"] = item3

    # ---------------- ITEM 4: scan pick + review at 360
    page.set_viewport_size({"width": W, "height": H})
    fixture = json.load(open(FIXTURE, encoding="utf-8"))
    seen = []

    def fulfil_extract(route):
        seen.append(route.request.url)
        route.fulfill(
            status=200,
            content_type="application/json",
            body=json.dumps(fixture),
        )

    page.route("**/api/extract", fulfil_extract)
    page.goto(BASE + "/scan", wait_until="domcontentloaded")
    page.wait_for_selector("#scan-photo-picker, main", timeout=45000)
    wait_idle(page, 900)
    item4 = {}
    item4["sample"] = page.evaluate(
        """() => {
          const b = [...document.querySelectorAll('main button')]
            .find((x) => /Cuba Contoh|Try Sample/.test(x.textContent));
          if (!b) return null;
          const r = b.getBoundingClientRect();
          const cs = getComputedStyle(b);
          return {w: r.width, h: r.height, left: r.left, right: r.right,
                  fontSize: cs.fontSize, text: b.textContent.trim(),
                  mainW: document.querySelector('main').getBoundingClientRect().width,
                  display: cs.display};
        }"""
    )
    page.screenshot(path=shot_path("40-scan-360.png"), full_page=True)
    page.get_by_role("button", name="Cuba Contoh").click()
    page.wait_for_timeout(1500)
    item4["after_sample"] = page.evaluate(
        """() => ({stageBtns: [...document.querySelectorAll('main button')].map(b=>b.textContent.trim()).slice(0,12),
                   img: !!document.querySelector('main img')})"""
    )
    page.screenshot(path=shot_path("41-scan-sample-360.png"), full_page=True)
    # read the label (intercepted /api/extract)
    read_btn = page.query_selector("main button.text-lg, main button")
    page.get_by_role("button", name="Baca label / kad").click()
    page.wait_for_selector("fieldset input[type=checkbox]", timeout=60000)
    wait_idle(page, 1200)
    item4["extract_calls"] = seen
    item4["review"] = page.evaluate(
        """() => {
          const main = document.querySelector('main');
          const h2s = [...main.querySelectorAll('h2')].map((h) => {
            const r = h.getBoundingClientRect(); const cs = getComputedStyle(h);
            return {text: h.textContent.trim().slice(0, 40), top: r.top, left: r.left,
                    w: r.width, size: cs.fontSize};
          });
          const labels = [...main.querySelectorAll('label')].map((l) => ({
            text: l.textContent.trim().slice(0, 30), size: getComputedStyle(l).fontSize,
          }));
          const inputs = [...main.querySelectorAll('fieldset input:not([type=checkbox])')].map((i) => ({
            id: i.id, type: i.type, size: getComputedStyle(i).fontSize,
            h: i.getBoundingClientRect().height,
          }));
          const chips = [...main.querySelectorAll('fieldset button[aria-pressed]')].map((c) => ({
            text: c.textContent.trim(), h: c.getBoundingClientRect().height,
            w: c.getBoundingClientRect().width,
          }));
          const acks = [...main.querySelectorAll('fieldset input[type=checkbox]')].map((c) => {
            const r = c.getBoundingClientRect();
            const lab = c.closest('label');
            const lr = lab ? lab.getBoundingClientRect() : null;
            const holder = lab ? lab.closest('div') : null;
            return {id: c.id, w: r.width, h: r.height,
                    labelW: lr ? lr.width : null, labelH: lr ? lr.height : null,
                    holderW: holder ? holder.getBoundingClientRect().width : null};
          });
          const gen = [...main.querySelectorAll('button')]
            .find((b) => /Jana|Generate|Simpan/.test(b.textContent) && b.className.includes('bg-teal-700'));
          const gr = gen ? gen.getBoundingClientRect() : null;
          return {h2s, labelSizes: [...new Set(labels.map(l => l.size))],
                  inputs: inputs.slice(0, 6), inputCount: inputs.length,
                  chips: chips.slice(0, 8), chipCount: chips.length,
                  acks, generate: gr ? {top: gr.top, h: gr.height, w: gr.width,
                                        text: gen.textContent.trim(), disabled: gen.disabled} : null,
                  doc: {sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth}};
        }"""
    )
    page.screenshot(path=shot_path("42-scan-review-360.png"), full_page=True)

    # ack label click maps to the checkbox (first medicine)
    item4["ack_label_click"] = page.evaluate(
        """() => {
          const cb = document.querySelector('fieldset input[type=checkbox]');
          const label = cb.closest('label');
          const before = cb.checked;
          label.click();
          return {before, after: cb.checked, didToggle: before !== cb.checked, disabled: cb.disabled};
        }"""
    )
    page.wait_for_timeout(300)
    # reachability of the generate button above the nav
    page.evaluate("() => window.scrollTo(0, document.documentElement.scrollHeight)")
    page.wait_for_timeout(300)
    item4["generate_reach"] = page.evaluate(
        """() => {
          const main = document.querySelector('main');
          const gen = [...main.querySelectorAll('button')]
            .find((b) => /Jana|Generate|Simpan/.test(b.textContent) && b.className.includes('bg-teal-700'));
          const nav = document.querySelector('nav[aria-label]').getBoundingClientRect();
          const r = gen.getBoundingClientRect();
          return {genBottom: r.bottom, navTop: nav.top, gap: nav.top - r.bottom,
                  inViewport: r.top >= 0 && r.bottom <= window.innerHeight,
                  text: gen.textContent.trim()};
        }"""
    )
    page.screenshot(path=shot_path("43-scan-review-bottom-360.png"))
    page.unroute("**/api/extract")

    # ---------------- ITEM 5: login (logged out)
    ctx2 = browser.new_context(
        viewport={"width": W, "height": H}, device_scale_factor=1
    )
    p2 = ctx2.new_page()
    console_attach(p2, ERRS, "A-login")
    p2.goto(BASE + "/?mode=login", wait_until="domcontentloaded")
    p2.wait_for_selector("#auth-email", timeout=45000)
    p2.wait_for_timeout(900)
    item5 = {}
    item5["fields"] = p2.evaluate(
        """() => {
          const out = {};
          for (const id of ['auth-email', 'auth-password']) {
            const el = document.getElementById(id);
            const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
            out[id] = {w: r.width, h: r.height, size: cs.fontSize};
          }
          const sw = document.getElementById('show-signup');
          const r = sw.getBoundingClientRect();
          out.switch = {w: r.width, h: r.height, text: sw.textContent.trim()};
          return out;
        }"""
    )
    p2.screenshot(path=shot_path("50-login-360.png"), full_page=True)
    p2.click("#show-signup")
    p2.wait_for_timeout(700)
    item5["signup"] = p2.evaluate(
        """() => ({visibleName: !!document.querySelector('#auth-name'),
                   ariaHiddenLogin: document.querySelector('#auth-email')?.closest('.auth-face')?.getAttribute('aria-hidden'),
                   focus: document.activeElement?.id})"""
    )
    p2.click("#show-login")
    p2.wait_for_timeout(500)
    item5["backToLogin"] = p2.evaluate(
        """() => ({focus: document.activeElement?.id, loginFaceHidden:
                   document.querySelector('#auth-email')?.closest('.auth-face')?.getAttribute('aria-hidden')})"""
    )
    # language switch
    item5["langBefore"] = p2.evaluate(
        "() => ({lang: document.documentElement.lang, t: document.querySelector('h1')?.textContent.trim()})"
    )
    p2.get_by_role("button", name="Tukar ke Bahasa Inggeris").click()
    p2.wait_for_timeout(500)
    item5["langAfter"] = p2.evaluate(
        "() => ({lang: document.documentElement.lang, t: document.querySelector('h1')?.textContent.trim()})"
    )
    p2.screenshot(path=shot_path("51-login-en-360.png"))
    OUT["item5_login"] = item5
    ctx2.close()

    browser.close()

OUT["console"] = ERRS
with open(
    os.path.join(os.path.dirname(__file__), "A_items.json"), "w", encoding="utf-8"
) as f:
    json.dump(OUT, f, indent=2)
print(json.dumps(OUT, indent=2)[:20000])
