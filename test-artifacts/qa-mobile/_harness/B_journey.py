"""Core journey at 320/390/1280 in BM and EN + dialogs + 200% text + offline retry."""

import json
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, FIXTURE, console_attach, shot_path  # noqa: E402

OUT = {}
ERRS = []
FIX = json.load(open(FIXTURE, encoding="utf-8"))


def shot(page, name, full=False):
    page.screenshot(path=shot_path(name), full_page=full)


def wide(page):
    return page.evaluate(
        "() => ({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth})"
    )


def dialog_state(page, label):
    return page.evaluate(
        """(lab) => {
          const d = [...document.querySelectorAll('dialog')].find((x) => x.getAttribute('aria-label') === lab || (x.querySelector('h2') && dtext(x).includes(lab)));
          function dtext(x){return (x.textContent||'').trim();}
          const all = [...document.querySelectorAll('dialog')];
          return {count: all.length, open: all.filter((x) => x.open).map((x) => (x.getAttribute('aria-label') || x.textContent.trim().slice(0, 60)))};
        }""",
        label,
    )


def active(page):
    return page.evaluate(
        """() => {
          const a = document.activeElement;
          return a ? {tag: a.tagName, id: a.id, text: (a.textContent||'').trim().slice(0,40),
                      aria: a.getAttribute('aria-label')} : null;
        }"""
    )


def run_pass(browser, w, h, lang, tag):
    ctx = browser.new_context(viewport={"width": w, "height": h}, device_scale_factor=1)
    page = ctx.new_page()
    console_attach(page, ERRS, f"{tag}")
    page.route(
        "**/api/extract",
        lambda r: r.fulfill(
            status=200, content_type="application/json", body=json.dumps(FIX)
        ),
    )
    res = {"viewport": f"{w}x{h}", "lang": lang}
    en = lang == "en"

    # ---------------- login
    page.goto(BASE + "/?mode=login", wait_until="domcontentloaded")
    page.wait_for_selector("#auth-email", timeout=45000)
    page.fill("#auth-email", "demo@ubatku.my")
    page.fill("#auth-password", "ubatku-demo")
    page.click("#auth-login-submit")
    page.wait_for_selector(".home-scroll-list li", timeout=60000)
    page.wait_for_timeout(600)
    res["login"] = {"ok": True, "url": page.url}
    if en:
        page.get_by_role("button", name="Tukar ke Bahasa Inggeris").click()
        page.wait_for_timeout(500)
    res["htmlLang"] = page.evaluate("() => document.documentElement.lang")

    # ---------------- home
    home = page.evaluate(
        """() => {
          const list = document.querySelector('.home-scroll-list');
          const links = [...list.querySelectorAll('li a')];
          const notice = [...document.querySelectorAll('main p')].find((n) =>
            (n.className || '').includes('border-amber-500'));
          return {
            h1: document.querySelector('main h1')?.textContent.trim(),
            notice: notice ? notice.textContent.trim() : null,
            noticeFont: notice ? getComputedStyle(notice).fontSize : null,
            count: links.length,
            hrefs: links.map((a) => a.getAttribute('href')),
            names: links.map((a) => a.querySelector('span')?.textContent.trim().slice(0, 40)),
            sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
          };
        }"""
    )
    home["listMax"] = page.evaluate(
        "() => { const el=document.querySelector('.home-scroll-list'); const cs=getComputedStyle(el); return {maxHeight: cs.maxHeight, overflowY: cs.overflowY}; }"
    )
    shot(page, f"60-{tag}-home.png", full=True)
    res["home"] = home

    # open the LAST record (scroll to it)
    last_link = page.locator(".home-scroll-list li a").last
    last_link.scroll_into_view_if_needed()
    page.wait_for_timeout(300)
    last_href = last_link.get_attribute("href")
    res["home"]["lastHref"] = last_href
    last_link.click()
    page.wait_for_selector("article h1", timeout=45000)
    page.wait_for_timeout(900)
    res["jadual_url"] = page.url

    # ---------------- jadual: content
    res["jadual"] = page.evaluate(
        """() => {
          const art = document.querySelector('main article');
          const names = [...art.querySelectorAll('.ledger-med-name')].map((n) => n.textContent.trim());
          const doses = [...art.querySelectorAll('.ledger-med-dose')].map((n) => n.textContent.trim());
          const instr = [...art.querySelectorAll('p')].map((p) => p.textContent.trim())
            .filter((t) => /Arahan|Instruction/.test(t)).slice(0, 3);
          const blocks = [...art.querySelectorAll('li')].slice(0, 2).map((li) => li.textContent.trim().replace(/\\s+/g, ' ').slice(0, 220));
          return {patient: document.querySelector('article h1').textContent.trim(),
                  names, doses, instr, blocks,
                  slots: [...art.querySelectorAll('ol li p')].map((p) => p.textContent.trim().slice(0, 40)).slice(0, 8),
                  sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
                  rootFont: getComputedStyle(document.documentElement).fontSize};
        }"""
    )
    shot(page, f"61-{tag}-jadual.png", full=True)

    # ---------------- Paparan Mak Ayah
    page.evaluate(
        """() => {
          const b = [...document.querySelectorAll('main article button')]
            .find((x) => (x.textContent||'').match(/Paparan Mak Ayah|Large Text View/));
          if (b) b.click();
        }"""
    )
    page.wait_for_timeout(600)
    res["bigText"] = page.evaluate(
        """() => {
          const b = [...document.querySelectorAll('main article button')]
            .find((x) => (x.textContent||'').match(/Paparan Mak Ayah|Large Text View/));
          return {pressed: b ? b.getAttribute('aria-pressed') : null,
                  rootFont: getComputedStyle(document.documentElement).fontSize,
                  htmlClass: document.documentElement.className,
                  sw: document.documentElement.scrollWidth,
                  cw: document.documentElement.clientWidth,
                  medNameFont: document.querySelector('.ledger-med-name')
                    ? getComputedStyle(document.querySelector('.ledger-med-name')).fontSize : null};
        }"""
    )
    shot(page, f"62-{tag}-jadual-bigtext.png", full=True)

    # ---------------- Maklumat ubat disclosure
    res["infoToggle"] = page.evaluate(
        """() => {
          const b = document.querySelector('.ubat-info-toggle');
          if (!b) return {found: false};
          const panel = b.parentElement.querySelector('.ubat-info-panel');
          const before = {expanded: b.getAttribute('aria-expanded'), hidden: panel.className.includes('hidden'),
                          h: panel.getBoundingClientRect().height};
          b.click();
          const after = {expanded: b.getAttribute('aria-expanded'), hidden: panel.className.includes('hidden'),
                         h: panel.getBoundingClientRect().height,
                         text: panel.textContent.trim().replace(/\\s+/g, ' ').slice(0, 90)};
          return {found: true, before, after, label: b.textContent.trim()};
        }"""
    )
    page.wait_for_timeout(400)
    shot(page, f"63-{tag}-jadual-ubatinfo.png")

    # ---------------- delete confirm: open, cancel (never confirm), Escape
    page.evaluate(
        """() => {
          const b = [...document.querySelectorAll('main button')]
            .find((x) => /Padam|Delete/.test(x.getAttribute('aria-label') || ''));
          b.click();
        }"""
    )
    page.wait_for_timeout(500)
    res["deleteDialog"] = {
        "open": dialog_state(page, "Padam"),
        "shot": True,
        "confirmButtons": page.evaluate(
            """() => [...document.querySelectorAll('dialog[open] button')].map((b) => b.textContent.trim())"""
        ),
    }
    shot(page, f"64-{tag}-delete-confirm.png")
    page.evaluate(
        """() => {
          const d = document.querySelector('dialog[open]');
          const b = [...d.querySelectorAll('button')].find((x) => /Kekal|Keep/.test(x.textContent));
          b.click();
        }"""
    )
    page.wait_for_timeout(400)
    res["deleteDialog"]["afterCancelOpen"] = page.evaluate(
        "() => [...document.querySelectorAll('dialog[open]')].length"
    )
    # reopen + Escape
    page.evaluate(
        """() => {
          const b = [...document.querySelectorAll('main button')]
            .find((x) => /Padam|Delete/.test(x.getAttribute('aria-label') || ''));
          b.click();
        }"""
    )
    page.wait_for_timeout(400)
    page.keyboard.press("Escape")
    page.wait_for_timeout(400)
    res["deleteDialog"]["afterEscapeOpen"] = page.evaluate(
        "() => [...document.querySelectorAll('dialog[open]')].length"
    )
    res["deleteDialog"]["focusAfterEscape"] = active(page)

    # ---------------- WhatsApp preview open + close
    page.evaluate(
        """() => {
          const b = [...document.querySelectorAll('main button')]
            .find((x) => /WhatsApp/.test(x.textContent));
          b.click();
        }"""
    )
    page.wait_for_timeout(600)
    res["wa"] = page.evaluate(
        """() => {
          const d = [...document.querySelectorAll('dialog')].find((x) => x.open);
          if (!d) return {open: false};
          const pre = d.querySelector('pre');
          return {open: true, label: d.getAttribute('aria-label'),
                  textLen: pre ? pre.textContent.length : 0,
                  textHead: pre ? pre.textContent.slice(0, 120) : null,
                  closeLabel: d.querySelector('button[aria-label]')?.getAttribute('aria-label')};
        }"""
    )
    shot(page, f"65-{tag}-wa-preview.png")
    page.evaluate(
        """() => {
          const d = [...document.querySelectorAll('dialog')].find((x) => x.open);
          const b = [...d.querySelectorAll('button')].find((x) => /Tutup|Close/.test(x.getAttribute('aria-label') || ''));
          b.click();
        }"""
    )
    page.wait_for_timeout(400)
    res["wa"]["openAfterClose"] = page.evaluate(
        "() => [...document.querySelectorAll('dialog[open]')].length"
    )

    # ---------------- appointment dialog: open, Escape (focus), reopen+close
    appt_label = "Sunting Temujanji|Tambah Temujanji|Edit Appointment|Add Appointment"
    res["appt"] = page.evaluate(
        """(re) => {
          const b = [...document.querySelectorAll('main button')].find((x) => new RegExp(re).test(x.textContent));
          if (!b) return {found: false};
          b.click();
          return {found: true, label: b.textContent.trim()};
        }""",
        appt_label,
    )
    page.wait_for_timeout(700)
    res["appt"]["open"] = page.evaluate(
        """() => {
          const d = [...document.querySelectorAll('dialog')].find((x) => x.open);
          return d ? {open: true, text: d.textContent.trim().replace(/\\s+/g,' ').slice(0, 80),
                      fields: [...d.querySelectorAll('input')].length,
                      dir: d.getAttribute('aria-label') || d.querySelector('h2')?.textContent.trim()} : {open: false};
        }"""
    )
    shot(page, f"66-{tag}-appt-dialog.png")
    page.keyboard.press("Escape")
    page.wait_for_timeout(600)
    res["appt"]["afterEscape"] = page.evaluate(
        "() => [...document.querySelectorAll('dialog[open]')].length"
    )
    res["appt"]["focusAfterEscape"] = active(page)

    # reopen and close with the dialog's own close button
    res["appt"]["reopen"] = page.evaluate(
        """(re) => {
          const b = [...document.querySelectorAll('main button')].find((x) => new RegExp(re).test(x.textContent));
          if (!b) return {found: false};
          b.click();
          return {found: true};
        }""",
        appt_label,
    )
    page.wait_for_timeout(700)
    page.evaluate(
        """() => {
          const d = [...document.querySelectorAll('dialog')].find((x) => x.open);
          const b = d.querySelector('button[aria-label]');
          b.click();
        }"""
    )
    page.wait_for_timeout(600)
    res["appt"]["afterCloseBtn"] = page.evaluate(
        "() => [...document.querySelectorAll('dialog[open]')].length"
    )

    # back to home via the header control
    page.evaluate(
        """() => {
          const b = [...document.querySelectorAll('header button')]
            .find((x) => /Halaman Utama|Home/.test(x.textContent));
          b.click();
        }"""
    )
    page.wait_for_selector(".home-scroll-list li", timeout=45000)
    page.wait_for_timeout(600)
    res["backToHome"] = {
        "url": page.url,
        "records": page.locator(".home-scroll-list li").count(),
    }

    # ---------------- scan
    page.goto(BASE + "/scan", wait_until="domcontentloaded")
    page.wait_for_selector("#scan-photo-picker, main", timeout=45000)
    page.wait_for_timeout(900)
    res["scan"] = {
        "sample": page.evaluate(
            """() => {
              const b = [...document.querySelectorAll('main button')]
                .find((x) => /Cuba Contoh|Try Sample/.test(x.textContent));
              const r = b.getBoundingClientRect();
              return {w: r.width, h: r.height, text: b.textContent.trim()};
            }"""
        ),
        "wide": wide(page),
    }
    page.get_by_role("button", name="Cuba Contoh" if not en else "Try Sample").click()
    page.wait_for_timeout(1600)
    page.get_by_role(
        "button", name="Baca label / kad" if not en else "Read label / card"
    ).click()
    page.wait_for_selector("fieldset input[type=checkbox]", timeout=60000)
    page.wait_for_timeout(1200)
    res["scan"]["reviewReached"] = True
    res["scan"]["wideReview"] = wide(page)
    shot(page, f"67-{tag}-scan-review.png", full=True)

    # fill patient name, tick all acks, blank a required field, press generate
    page.fill("#nama2", "Ujian QA")
    page.wait_for_timeout(200)
    page.evaluate(
        """() => {
          for (const b of document.querySelectorAll('fieldset input[type=checkbox]')) {
            if (!b.checked && !b.disabled) b.click();
          }
        }"""
    )
    page.wait_for_timeout(400)
    page.fill("#mock-u1-dos", "")
    page.wait_for_timeout(300)
    page.evaluate("() => window.scrollTo(0, document.documentElement.scrollHeight)")
    page.wait_for_timeout(300)
    page.get_by_role(
        "button",
        name="Sahkan & Jana Jadual" if not en else "Confirm & Generate Schedule",
    ).click()
    page.wait_for_timeout(700)
    res["scan"]["gate"] = page.evaluate(
        """() => ({
          alerts: [...document.querySelectorAll('[role=alert]')].map((a) => a.textContent.trim()),
          statuses: [...document.querySelectorAll('fieldset [role=status]')].map((s) => s.textContent.trim()).slice(0, 4),
          url: location.href,
          ack1: (() => { const b = document.querySelector('#mock-u1-ack'); return b ? {checked: b.checked, disabled: b.disabled} : null; })(),
        })"""
    )
    shot(page, f"68-{tag}-scan-gate.png")

    # fill the timing chip, restore the dose, check the CTA only (never submit)
    res["scan"]["chip"] = page.evaluate(
        """() => {
          const b = [...document.querySelectorAll('fieldset button[aria-pressed]')]
            .find((x) => x.getAttribute('aria-pressed') === 'false');
          const before = b.getAttribute('aria-pressed');
          b.click();
          const after = b.getAttribute('aria-pressed');
          return {before, after, text: b.textContent.trim(), h: b.getBoundingClientRect().height};
        }"""
    )
    page.fill("#mock-u1-dos", "1 biji")
    page.wait_for_timeout(400)
    page.evaluate("() => window.scrollTo(0, document.documentElement.scrollHeight)")
    page.wait_for_timeout(300)
    res["scan"]["generate"] = page.evaluate(
        """() => {
          const gen = [...document.querySelectorAll('main button')]
            .find((b) => /Sahkan & Jana Jadual|Confirm & Generate Schedule/.test(b.textContent));
          const nav = document.querySelector('nav[aria-label]').getBoundingClientRect();
          const r = gen.getBoundingClientRect();
          return {enabled: !gen.disabled, top: Math.round(r.top), bottom: Math.round(r.bottom),
                  navTop: Math.round(nav.top), gap: Math.round(nav.top - r.bottom),
                  inViewport: r.top >= 0 && r.bottom <= window.innerHeight,
                  text: gen.textContent.trim()};
        }"""
    )
    shot(page, f"69-{tag}-scan-ready.png")
    res["scan"]["stillOnReview"] = not page.evaluate(
        "() => !!document.querySelector('fieldset') === false"
    )

    # ---------------- calendar
    page.goto(BASE + "/kalendar?rekod=demo-ayah-ibrahim", wait_until="domcontentloaded")
    page.wait_for_selector('h2[aria-live="polite"]', timeout=45000)
    page.wait_for_timeout(900)
    cal = {}
    cal["start"] = page.evaluate(
        """() => {
          const b = document.querySelector('[role="img"][aria-label*="hari"], [role="img"][aria-label*="days"]');
          const t = document.querySelector('h2[aria-live="polite"]');
          return {title: t.textContent.trim(),
                  badge: b ? {label: b.getAttribute('aria-label'), text: b.textContent.trim()} : null,
                  sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth};
        }"""
    )
    # month navigation
    page.evaluate(
        """() => {
          const btns = [...document.querySelectorAll('main button[aria-label]')];
          btns.find((b) => b.textContent.trim() === '›').click();
        }"""
    )
    page.wait_for_timeout(500)
    cal["nextTitle"] = page.evaluate(
        "() => document.querySelector('h2[aria-live=\"polite\"]').textContent.trim()"
    )
    # Jan 2027 has the appointment (08-01-2027)
    cal["apptDay"] = page.evaluate(
        """() => {
          const b = [...document.querySelectorAll('main button[aria-pressed]')]
            .find((x) => (x.className || '').includes('border-amber-600'));
          if (!b) return null;
          const label = b.getAttribute('aria-label');
          b.click();
          return {label, pressedAfter: document.querySelector(`main button[aria-label="${label}"]`).getAttribute('aria-pressed')};
        }"""
    )
    page.wait_for_timeout(600)
    cal["apptSelected"] = page.evaluate(
        """() => {
          const h3 = document.querySelector('main section h3');
          const amber = [...document.querySelectorAll('main .bg-amber-200')].map((n) => n.textContent.trim().replace(/\\s+/g,' ').slice(0, 120));
          return {dayHeading: h3 ? h3.textContent.trim() : null, amberBlocks: amber.slice(0, 2), url: location.search};
        }"""
    )
    shot(page, f"70-{tag}-calendar-appt.png", full=True)
    page.evaluate(
        """() => {
          const btns = [...document.querySelectorAll('main button[aria-label]')];
          btns.find((b) => b.textContent.trim() === '‹').click();
        }"""
    )
    page.wait_for_timeout(500)
    cal["prevTitle"] = page.evaluate(
        "() => document.querySelector('h2[aria-live=\"polite\"]').textContent.trim()"
    )
    # select today
    cal["today"] = page.evaluate(
        """() => {
          const b = document.querySelector('main button[aria-current="date"]');
          const label = b.getAttribute('aria-label');
          b.click();
          return {label, pressed: document.querySelector(`main button[aria-label="${label}"]`).getAttribute('aria-pressed')};
        }"""
    )
    page.wait_for_timeout(400)
    # patient switch -> streak resets
    cal["patients"] = page.evaluate(
        """() => {
          const trig = document.querySelector('#pesakit');
          if (!trig) return null;
          trig.click();
          const opts = [...document.querySelectorAll('[role=option]')].map((o) => ({
            text: o.textContent.trim().slice(0, 50), sel: o.getAttribute('aria-selected')}));
          return {trigger: trig.textContent.trim(), options: opts};
        }"""
    )
    page.wait_for_timeout(300)
    cal["switch"] = page.evaluate(
        """() => {
          const opts = [...document.querySelectorAll('[role=option]')];
          const other = opts.find((o) => o.getAttribute('aria-selected') !== 'true');
          if (!other) return {found: false};
          const text = other.textContent.trim();
          other.click();
          return {found: true, picked: text};
        }"""
    )
    page.wait_for_timeout(1300)
    cal["afterSwitch"] = page.evaluate(
        """() => {
          const b = document.querySelector('[role="img"][aria-label*="hari"], [role="img"][aria-label*="days"]');
          const t = document.querySelector('h2[aria-live="polite"]');
          return {badge: b ? b.getAttribute('aria-label') : null, badgeCount: document.querySelectorAll('[role="img"]').length,
                  title: t ? t.textContent.trim() : null,
                  patient: document.querySelector('#pesakit')?.textContent.trim(),
                  url: location.search,
                  sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth};
        }"""
    )
    shot(page, f"71-{tag}-calendar-switched.png", full=True)
    res["calendar"] = cal

    res["overflow"] = {
        "home": home["sw"] == home["cw"],
        "jadual": res["jadual"]["sw"] == res["jadual"]["cw"],
        "jadualBig": res["bigText"]["sw"] == res["bigText"]["cw"],
        "scan": res["scan"]["wide"]["sw"] == res["scan"]["wide"]["cw"],
        "scanReview": res["scan"]["wideReview"]["sw"]
        == res["scan"]["wideReview"]["cw"],
        "calendar": cal["start"]["sw"] == cal["start"]["cw"],
        "calendarAfterSwitch": cal["afterSwitch"]["sw"] == cal["afterSwitch"]["cw"],
    }
    ctx.close()
    return res


def zoom_pass(browser):
    """390px, Paparan Mak Ayah + CSS zoom 2 on <html>."""
    ctx = browser.new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=1
    )
    page = ctx.new_page()
    console_attach(page, ERRS, "zoom200")
    page.goto(BASE + "/?mode=login", wait_until="domcontentloaded")
    page.wait_for_selector("#auth-email", timeout=45000)
    page.fill("#auth-email", "demo@ubatku.my")
    page.fill("#auth-password", "ubatku-demo")
    page.click("#auth-login-submit")
    page.wait_for_selector(".home-scroll-list li", timeout=60000)
    page.wait_for_timeout(600)

    def measure(label):
        return page.evaluate(
            """() => {
              const over = [...document.querySelectorAll('body *')].filter((el) => {
                const r = el.getBoundingClientRect();
                return r.width > 0 && r.right > document.documentElement.clientWidth + 1;
              }).slice(0, 5).map((el) => ({tag: el.tagName, cls: String(el.className).slice(0, 60),
                                           right: Math.round(el.getBoundingClientRect().right)}));
              return {rootFont: getComputedStyle(document.documentElement).fontSize,
                      zoom: getComputedStyle(document.documentElement).zoom,
                      sw: document.documentElement.scrollWidth,
                      cw: document.documentElement.clientWidth,
                      bodySW: document.body.scrollWidth,
                      overflowing: over};
            }"""
        )

    out = {}
    out["home_beforeZoom"] = measure("home")
    page.evaluate("() => { document.documentElement.style.zoom = '2'; }")
    page.wait_for_timeout(800)
    out["home_zoom"] = measure("home")
    shot(page, "80-zoom-home.png", full=True)
    page.evaluate("() => { document.documentElement.style.zoom = '1'; }")

    # jadual with Paparan Mak Ayah
    page.goto(BASE + "/jadual/demo-ayah-ibrahim", wait_until="domcontentloaded")
    page.wait_for_selector("article h1", timeout=45000)
    page.wait_for_timeout(700)
    page.evaluate(
        """() => {
          const b = [...document.querySelectorAll('main article button')]
            .find((x) => /Paparan Mak Ayah|Large Text View/.test(x.textContent));
          if (b) b.click();
        }"""
    )
    page.wait_for_timeout(600)
    out["jadual_big"] = measure("jadual")
    page.evaluate("() => { document.documentElement.style.zoom = '2'; }")
    page.wait_for_timeout(800)
    out["jadual_zoom"] = measure("jadual")
    shot(page, "81-zoom-jadual.png", full=True)
    page.evaluate("() => { document.documentElement.style.zoom = '1'; }")

    page.goto(BASE + "/kalendar?rekod=demo-ayah-ibrahim", wait_until="domcontentloaded")
    page.wait_for_selector('h2[aria-live="polite"]', timeout=45000)
    page.wait_for_timeout(800)
    page.evaluate("() => { document.documentElement.style.zoom = '2'; }")
    page.wait_for_timeout(800)
    out["kalendar_zoom"] = measure("kalendar")
    shot(page, "82-zoom-kalendar.png", full=True)
    page.evaluate("() => { document.documentElement.style.zoom = '1'; }")
    ctx.close()
    return out


def offline_pass(browser):
    """Abort the in-page /api/rekod request, then retry (route abort == real network failure)."""
    ctx = browser.new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=1
    )
    page = ctx.new_page()
    console_attach(page, ERRS, "offline")
    page.goto(BASE + "/?mode=login", wait_until="domcontentloaded")
    page.wait_for_selector("#auth-email", timeout=45000)
    page.fill("#auth-email", "demo@ubatku.my")
    page.fill("#auth-password", "ubatku-demo")
    page.click("#auth-login-submit")
    page.wait_for_selector(".home-scroll-list li", timeout=60000)
    page.wait_for_timeout(500)

    out = {}
    page.route("**/api/rekod", lambda r: r.abort("internetdisconnected"))
    page.reload(wait_until="domcontentloaded")
    page.wait_for_timeout(2500)
    out["errorState"] = page.evaluate(
        """() => {
          const alert = document.querySelector('[role=alert]');
          const retry = [...document.querySelectorAll('main button')]
            .find((b) => /Cuba Lagi|Try Again/.test(b.textContent));
          return {alert: alert ? alert.textContent.trim() : null,
                  retry: retry ? {text: retry.textContent.trim(), h: retry.getBoundingClientRect().height} : null,
                  records: document.querySelectorAll('.home-scroll-list li').length};
        }"""
    )
    shot(page, "90-offline-error.png", full=True)
    # still offline: retry must keep the error state
    ctx.set_offline(True)
    page.get_by_role("button", name="Cuba Lagi").click()
    page.wait_for_timeout(2000)
    out["retryWhileOffline"] = page.evaluate(
        "() => ({alert: document.querySelector('[role=alert]')?.textContent.trim() || null, records: document.querySelectorAll('.home-scroll-list li').length})"
    )
    # back online + remove the abort route -> retry succeeds
    page.unroute("**/api/rekod")
    ctx.set_offline(False)
    page.wait_for_timeout(300)
    page.get_by_role("button", name="Cuba Lagi").click()
    page.wait_for_selector(".home-scroll-list li", timeout=30000)
    page.wait_for_timeout(700)
    out["retryOnline"] = page.evaluate(
        """() => ({alert: document.querySelector('[role=alert]')?.textContent.trim() || null,
                   records: document.querySelectorAll('.home-scroll-list li').length})"""
    )
    shot(page, "91-offline-recovered.png", full=True)
    ctx.close()
    return out


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    try:
        OUT["pass_320_bm"] = run_pass(browser, 320, 740, "bm", "320-bm")
    except Exception as exc:  # noqa: BLE001
        OUT["pass_320_bm"] = {"error": repr(exc)}
    try:
        OUT["pass_390_en"] = run_pass(browser, 390, 844, "en", "390-en")
    except Exception as exc:  # noqa: BLE001
        OUT["pass_390_en"] = {"error": repr(exc)}
    try:
        OUT["pass_1280_bm"] = run_pass(browser, 1280, 900, "bm", "1280-bm")
    except Exception as exc:  # noqa: BLE001
        OUT["pass_1280_bm"] = {"error": repr(exc)}
    try:
        OUT["zoom200"] = zoom_pass(browser)
    except Exception as exc:  # noqa: BLE001
        OUT["zoom200"] = {"error": repr(exc)}
    try:
        OUT["offline"] = offline_pass(browser)
    except Exception as exc:  # noqa: BLE001
        OUT["offline"] = {"error": repr(exc)}
    browser.close()

OUT["console"] = ERRS
with open(
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "B_journey.json"),
    "w",
    encoding="utf-8",
) as f:
    json.dump(OUT, f, indent=2)
print("done", len(json.dumps(OUT)))
