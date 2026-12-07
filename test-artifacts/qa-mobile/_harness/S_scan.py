"""Item 4: scan pick + review measurements at 360 (no paid API: /api/extract intercepted)."""

import json
import os
import sys

from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BASE, FIXTURE, STATE, console_attach, login, shot_path  # noqa: E402

OUT = {}
ERRS = []

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True)
    ctx = browser.new_context(
        viewport={"width": 360, "height": 740},
        device_scale_factor=1,
        storage_state=STATE,
    )
    page = ctx.new_page()
    console_attach(page, ERRS, "scan")

    fixture = json.load(open(FIXTURE, encoding="utf-8"))
    seen = []

    def fulfil_extract(route):
        seen.append(
            {
                "url": route.request.url,
                "hasBase64": "imageBase64" in (route.request.post_data or ""),
            }
        )
        route.fulfill(
            status=200, content_type="application/json", body=json.dumps(fixture)
        )

    page.route("**/api/extract", fulfil_extract)
    page.goto(BASE + "/scan", wait_until="domcontentloaded")
    page.wait_for_selector("nav[aria-label]", timeout=45000)
    page.wait_for_timeout(1200)

    OUT["sample"] = page.evaluate(
        """() => {
          const b = [...document.querySelectorAll('main button')]
            .find((x) => /Cuba Contoh/.test(x.textContent));
          if (!b) return {found: false};
          const r = b.getBoundingClientRect(), cs = getComputedStyle(b);
          const main = document.querySelector('main').getBoundingClientRect();
          return {found: true, w: r.width, h: r.height, left: r.left, right: r.right,
                  size: cs.fontSize, minH: cs.minHeight, display: cs.display,
                  mainW: main.width, mainLeft: main.left,
                  cardW: b.parentElement.getBoundingClientRect().width,
                  text: b.textContent.trim()};
        }"""
    )
    OUT["pick_overflow"] = page.evaluate(
        "() => ({sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth})"
    )
    page.screenshot(path=shot_path("40-scan-360.png"), full_page=True)

    page.get_by_role("button", name="Cuba Contoh").click()
    page.wait_for_timeout(1800)
    OUT["after_sample"] = page.evaluate(
        """() => ({buttons: [...document.querySelectorAll('main button')].map(b => b.textContent.trim()).slice(0,14),
                   imgCount: document.querySelectorAll('main img').length,
                   error: [...document.querySelectorAll('[role=alert]')].map(e => e.textContent.trim())})"""
    )
    page.screenshot(path=shot_path("41-scan-sample-360.png"), full_page=True)

    page.get_by_role("button", name="Baca label / kad").click()
    page.wait_for_selector("fieldset input[type=checkbox]", timeout=60000)
    page.wait_for_timeout(1500)
    OUT["extract_calls"] = seen
    OUT["api_calls_total"] = page.evaluate(
        "() => performance.getEntriesByType('resource').length"
    )

    OUT["review"] = page.evaluate(
        """() => {
          const main = document.querySelector('main');
          const h2s = [...main.querySelectorAll('h2')].map((h) => {
            const r = h.getBoundingClientRect(), cs = getComputedStyle(h);
            return {text: h.textContent.trim().slice(0, 40), top: Math.round(r.top),
                    left: Math.round(r.left), w: Math.round(r.width), size: cs.fontSize,
                    font: cs.fontFamily.split(',')[0].replace(/"/g, '')};
          });
          const labels = [...main.querySelectorAll('label')]
            .filter((l) => !l.querySelector('input[type=checkbox]'))
            .map((l) => ({text: l.textContent.trim().slice(0, 24), size: getComputedStyle(l).fontSize}));
          const inputs = [...main.querySelectorAll('fieldset input:not([type=checkbox])')].map((i) => ({
            id: i.id, type: i.type, size: getComputedStyle(i).fontSize,
            h: Math.round(i.getBoundingClientRect().height * 10) / 10,
          }));
          const chips = [...main.querySelectorAll('fieldset button[aria-pressed]')].map((c) => ({
            text: c.textContent.trim(), h: Math.round(c.getBoundingClientRect().height * 10) / 10,
            w: Math.round(c.getBoundingClientRect().width)}));
          const acks = [...main.querySelectorAll('fieldset input[type=checkbox]')].map((c) => {
            const r = c.getBoundingClientRect(), lab = c.closest('label');
            const lr = lab.getBoundingClientRect();
            const holder = lab.closest('div').getBoundingClientRect();
            return {id: c.id, w: r.width, h: r.height,
                    labelW: Math.round(lr.width), labelH: Math.round(lr.height),
                    holderW: Math.round(holder.width)};
          });
          const gen = [...main.querySelectorAll('button')]
            .find((b) => b.textContent.includes('Sahkan & Jana Jadual'));
          const gr = gen.getBoundingClientRect();
          return {h2s, labelSizes: [...new Set(labels.map((l) => l.size))],
                  labelCount: labels.length,
                  inputs: inputs.slice(0, 8), inputCount: inputs.length,
                  chips: chips.slice(0, 8), chipCount: chips.length,
                  ack: acks[0], ackCount: acks.length,
                  generate: {top: Math.round(gr.top), h: Math.round(gr.height),
                             w: Math.round(gr.width), text: gen.textContent.trim(),
                             disabled: gen.disabled},
                  doc: {sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth}};
        }"""
    )
    page.screenshot(path=shot_path("42-scan-review-360.png"), full_page=True)

    # ack label is a click target for the whole row
    OUT["ack_label_click"] = page.evaluate(
        """() => {
          const cb = document.querySelector('fieldset input[type=checkbox]');
          const label = cb.closest('label');
          const before = cb.checked;
          label.click();
          const after = cb.checked;
          const status = document.getElementById(cb.id.replace('-ack', '-ack-status'));
          return {before, after, toggled: before !== after, disabled: cb.disabled,
                  statusText: status ? status.textContent.trim() : null};
        }"""
    )
    page.wait_for_timeout(300)

    # generate reachability above the nav
    page.evaluate("() => window.scrollTo(0, document.documentElement.scrollHeight)")
    page.wait_for_timeout(400)
    OUT["generate_reach"] = page.evaluate(
        """() => {
          const main = document.querySelector('main');
          const gen = [...main.querySelectorAll('button')]
            .find((b) => b.textContent.includes('Sahkan & Jana Jadual'));
          const nav = document.querySelector('nav[aria-label]').getBoundingClientRect();
          const r = gen.getBoundingClientRect();
          return {genTop: Math.round(r.top), genBottom: Math.round(r.bottom),
                  navTop: Math.round(nav.top), gap: Math.round(nav.top - r.bottom),
                  inViewport: r.top >= 0 && r.bottom <= window.innerHeight,
                  enabled: !gen.disabled};
        }"""
    )
    page.screenshot(path=shot_path("43-scan-review-bottom-360.png"))

    # gate: tick every ack, blank a required field, press generate
    page.evaluate(
        """() => {
          const boxes = [...document.querySelectorAll('fieldset input[type=checkbox]')];
          for (const b of boxes) { if (!b.checked && !b.disabled) b.click(); }
        }"""
    )
    page.wait_for_timeout(400)
    OUT["all_acked"] = page.evaluate(
        """() => [...document.querySelectorAll('fieldset input[type=checkbox]')]
                 .map(b => ({id: b.id, checked: b.checked}))"""
    )
    # blank the dose of the first medicine
    first_dose = page.evaluate(
        """() => {
          const i = document.querySelector('fieldset input[id$="-dos"]');
          return i ? i.id : null;
        }"""
    )
    OUT["doseField"] = first_dose
    if first_dose:
        page.fill(f"#{first_dose}", "")
        page.wait_for_timeout(300)
    page.evaluate("() => window.scrollTo(0, document.documentElement.scrollHeight)")
    page.wait_for_timeout(200)
    page.get_by_role("button", name="Sahkan & Jana Jadual").click()
    page.wait_for_timeout(700)
    OUT["gate"] = page.evaluate(
        """() => {
          const alerts = [...document.querySelectorAll('[role=alert]')].map(a => a.textContent.trim());
          const statuses = [...document.querySelectorAll('fieldset [role=status]')].map(s => s.textContent.trim());
          return {alerts, statuses: statuses.slice(0, 3),
                  url: location.href,
                  ackStates: [...document.querySelectorAll('fieldset input[type=checkbox]')]
                    .map(b => ({id: b.id, checked: b.checked, disabled: b.disabled}))};
        }"""
    )
    page.screenshot(path=shot_path("44-scan-gate-360.png"))

    OUT["console"] = ERRS
    browser.close()

with open(
    os.path.join(os.path.dirname(os.path.abspath(__file__)), "S_scan.json"),
    "w",
    encoding="utf-8",
) as f:
    json.dump(OUT, f, indent=2)
print(json.dumps(OUT, indent=2))
