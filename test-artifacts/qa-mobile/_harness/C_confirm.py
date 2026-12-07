"""Follow-up: async settle re-measurements + dialog focus return with real clicks."""

import json
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, FIXTURE, console_attach, shot_path  # noqa: E402

OUT = {}
ERRS = []
FIX = json.load(open(FIXTURE, encoding="utf-8"))


def active(page):
    return page.evaluate(
        """() => {
          const a = document.activeElement;
          return a ? {tag: a.tagName, id: a.id, aria: a.getAttribute('aria-label'),
                      text: (a.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 45)} : null;
        }"""
    )


def open_dialogs(page):
    return page.evaluate(
        "() => [...document.querySelectorAll('dialog[open]')].map((d) => (d.getAttribute('aria-label') || d.querySelector('h2')?.textContent || '').trim())"
    )


with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(
        viewport={"width": 390, "height": 844}, device_scale_factor=1
    )
    page = ctx.new_page()
    console_attach(page, ERRS, "confirm")
    page.route(
        "**/api/extract",
        lambda r: r.fulfill(
            status=200, content_type="application/json", body=json.dumps(FIX)
        ),
    )

    page.goto(BASE + "/?mode=login", wait_until="domcontentloaded")
    page.wait_for_selector("#auth-email", timeout=45000)
    page.fill("#auth-email", "demo@ubatku.my")
    page.fill("#auth-password", "ubatku-demo")
    page.click("#auth-login-submit")
    page.wait_for_selector(".home-scroll-list li", timeout=60000)
    page.wait_for_timeout(600)

    page.goto(BASE + "/jadual/demo-ayah-ibrahim", wait_until="domcontentloaded")
    page.wait_for_selector("article h1", timeout=45000)
    page.wait_for_timeout(900)

    # ---------- delete confirm: real click, Escape, focus
    page.locator('main button[aria-label="Padam Rekod"]').first.click()
    page.wait_for_timeout(500)
    OUT["delete"] = {"open": open_dialogs(page), "focusInDialog": active(page)}
    page.keyboard.press("Escape")
    page.wait_for_timeout(500)
    OUT["delete"]["afterEscape"] = {"open": open_dialogs(page), "focus": active(page)}
    page.locator('main button[aria-label="Padam Rekod"]').first.click()
    page.wait_for_timeout(400)
    page.get_by_role("button", name="Kekal").click()
    page.wait_for_timeout(400)
    OUT["delete"]["afterCancel"] = {"open": open_dialogs(page), "focus": active(page)}

    # ---------- appointment dialog: real click, Escape, focus, close button
    page.get_by_role("button", name="Sunting Temujanji").first.click()
    page.wait_for_timeout(700)
    OUT["appt"] = {"open": open_dialogs(page), "focus": active(page)}
    page.keyboard.press("Escape")
    page.wait_for_timeout(600)
    OUT["appt"]["afterEscape"] = {"open": open_dialogs(page), "focus": active(page)}
    page.get_by_role("button", name="Sunting Temujanji").first.click()
    page.wait_for_timeout(600)
    page.locator("dialog[open] button[aria-label='Tutup']").click()
    page.wait_for_timeout(500)
    OUT["appt"]["afterCloseBtn"] = {"open": open_dialogs(page), "focus": active(page)}

    # ---------- Maklumat ubat disclosure (settled)
    before = page.evaluate(
        """() => {
          const b = document.querySelector('.ubat-info-toggle');
          const panel = b.parentElement.querySelector('.ubat-info-panel');
          return {expanded: b.getAttribute('aria-expanded'), h: Math.round(panel.getBoundingClientRect().height),
                  hidden: panel.className.includes('hidden'), label: b.textContent.trim()};
        }"""
    )
    page.locator(".ubat-info-toggle").first.click()
    page.wait_for_timeout(500)
    after = page.evaluate(
        """() => {
          const b = document.querySelector('.ubat-info-toggle');
          const panel = b.parentElement.querySelector('.ubat-info-panel');
          return {expanded: b.getAttribute('aria-expanded'), h: Math.round(panel.getBoundingClientRect().height),
                  hidden: panel.className.includes('hidden'), label: b.textContent.trim(),
                  text: panel.textContent.trim().replace(/\\s+/g, ' ').slice(0, 110)};
        }"""
    )
    page.screenshot(path=shot_path("63-jadual-ubatinfo-open.png"))
    page.locator(".ubat-info-toggle").first.click()
    page.wait_for_timeout(400)
    again = page.evaluate(
        """() => {
          const b = document.querySelector('.ubat-info-toggle');
          const panel = b.parentElement.querySelector('.ubat-info-panel');
          return {expanded: b.getAttribute('aria-expanded'), h: Math.round(panel.getBoundingClientRect().height),
                  label: b.textContent.trim()};
        }"""
    )
    OUT["infoToggle"] = {"before": before, "after": after, "closedAgain": again}

    # ---------- WhatsApp: Escape closes + focus
    page.get_by_role("button", name="Kongsi Jadual (WhatsApp)").first.click()
    page.wait_for_timeout(600)
    OUT["wa"] = {"open": open_dialogs(page), "focus": active(page)}
    page.keyboard.press("Escape")
    page.wait_for_timeout(500)
    OUT["wa"]["afterEscape"] = {"open": open_dialogs(page), "focus": active(page)}

    # ---------- keyboard tab order on jadual
    page.evaluate("() => document.body.focus()")
    tabs = []
    for _ in range(6):
        page.keyboard.press("Tab")
        page.wait_for_timeout(120)
        tabs.append(active(page))
    OUT["tabOrder"] = tabs

    # ---------- scan: chip settle
    page.goto(BASE + "/scan", wait_until="domcontentloaded")
    page.wait_for_selector("#scan-photo-picker, main", timeout=45000)
    page.wait_for_timeout(800)
    page.get_by_role("button", name="Cuba Contoh").click()
    page.wait_for_timeout(1600)
    page.get_by_role("button", name="Baca label / kad").click()
    page.wait_for_selector("fieldset input[type=checkbox]", timeout=60000)
    page.wait_for_timeout(1200)
    chip = page.locator("fieldset button[aria-pressed='false']").first
    chip_text = chip.text_content().strip()
    chip.scroll_into_view_if_needed()
    chip.click()
    page.wait_for_timeout(500)
    OUT["chip"] = page.evaluate(
        """(t) => {
          const b = [...document.querySelectorAll('fieldset button[aria-pressed]')]
            .find((x) => x.textContent.trim() === t && x.getAttribute('aria-pressed') === 'true');
          return b ? {text: b.textContent.trim(), pressed: b.getAttribute('aria-pressed'),
                      h: Math.round(b.getBoundingClientRect().height)} : {found: false};
        }""",
        chip_text,
    )
    page.screenshot(path=shot_path("72-scan-chip-selected.png"))

    # ---------- calendar: today + appointment aria-pressed settled; patient switch
    page.goto(BASE + "/kalendar?rekod=demo-ayah-ibrahim", wait_until="domcontentloaded")
    page.wait_for_selector('h2[aria-live="polite"]', timeout=45000)
    page.wait_for_timeout(900)
    page.locator('main button[aria-current="date"]').click()
    page.wait_for_timeout(600)
    OUT["calToday"] = page.evaluate(
        """() => {
          const b = document.querySelector('main button[aria-current="date"]');
          return {label: b.getAttribute('aria-label'), pressed: b.getAttribute('aria-pressed'),
                  url: location.search};
        }"""
    )
    page.locator("main button[aria-label]").filter(has_text="›").first.click()
    page.wait_for_timeout(600)
    appt = page.evaluate(
        """() => {
          const b = [...document.querySelectorAll('main button[aria-pressed]')]
            .find((x) => (x.className || '').includes('border-amber-600'));
          return b ? b.getAttribute('aria-label') : null;
        }"""
    )
    OUT["calApptLabel"] = appt
    if appt:
        page.locator(f'main button[aria-label="{appt}"]').click()
        page.wait_for_timeout(700)
        OUT["calAppt"] = page.evaluate(
            """() => {
              const b = document.querySelector('main button[aria-pressed="true"]');
              return {label: b.getAttribute('aria-label'), pressed: b.getAttribute('aria-pressed'),
                      url: location.search,
                      heading: document.querySelector('main section h3')?.textContent.trim()};
            }"""
        )
    page.screenshot(path=shot_path("73-calendar-appt-selected.png"), full_page=True)

    # patient switch -> no-streak record
    page.locator("#pesakit").click()
    page.wait_for_timeout(400)
    opts = page.evaluate(
        """() => [...document.querySelectorAll('[role=option]')].map((o) => ({
          text: o.textContent.trim(), sel: o.getAttribute('aria-selected')}))"""
    )
    OUT["patientOptions"] = opts
    target = next((o for o in opts if "Uncle Tan" in o["text"]), None)
    if target:
        page.locator("[role=option]", has_text="Uncle Tan").first.click()
        page.wait_for_timeout(1500)
        OUT["afterSwitchNoStreak"] = page.evaluate(
            """() => {
              const badge = document.querySelector('[role="img"][aria-label*="hari"], [role="img"][aria-label*="days"]');
              return {badge: badge ? badge.getAttribute('aria-label') : null,
                      badgeCount: document.querySelectorAll('[role="img"]').length,
                      patient: document.querySelector('#pesakit')?.textContent.trim(),
                      title: document.querySelector('h2[aria-live="polite"]')?.textContent.trim(),
                      url: location.search,
                      sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth};
            }"""
        )
        page.screenshot(path=shot_path("74-calendar-uncle-tan.png"), full_page=True)

    OUT["console"] = ERRS
    browser.close()

with open(
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "C_confirm.json"),
    "w",
    encoding="utf-8",
) as f:
    json.dump(OUT, f, indent=2)
print(json.dumps(OUT, indent=2))
