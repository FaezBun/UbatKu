"""Scratch harness for the read-only UbatKu mobile-usability QA run.

Not application code. Writes screenshots + JSON under test-artifacts/qa-mobile.
"""

import json
import os

BASE = "http://localhost:3000"
ART = r"C:\Users\index-01\.local\share\opencode\worktree\0a9779\stellar-garden\test-artifacts\qa-mobile"
HARNESS = os.path.join(ART, "_harness")
STATE = os.path.join(HARNESS, "state.json")
FIXTURE = r"C:\Users\index-01\.local\share\opencode\worktree\0a9779\stellar-garden\shared\mocks\extraction.json"


def shot_path(name):
    return os.path.join(ART, name)


def console_attach(page, bucket, tag=""):
    def on_console(msg):
        if msg.type == "error":
            bucket.append({"kind": "console.error", "where": tag, "text": msg.text})

    def on_pageerror(err):
        bucket.append({"kind": "pageerror", "where": tag, "text": str(err)})

    def on_reqfail(req):
        if "/_next/static" in req.url or "favicon" in req.url:
            return
        bucket.append(
            {
                "kind": "requestfailed",
                "where": tag,
                "text": f"{req.method} {req.url} :: {req.failure}",
            }
        )

    page.on("console", on_console)
    page.on("pageerror", on_pageerror)
    page.on("requestfailed", on_reqfail)


def login(page):
    page.goto(BASE + "/?mode=login", wait_until="domcontentloaded")
    page.wait_for_selector('input[name="email"]', timeout=45000)
    page.fill('input[name="email"]', "demo@ubatku.my")
    page.fill('input[name="password"]', "ubatku-demo")
    page.click('form button[type="submit"]')
    page.wait_for_selector('nav a[href="/kalendar"]', timeout=60000)
    page.wait_for_selector(".home-scroll-list li", timeout=45000)
    page.wait_for_timeout(400)


def geo(page):
    return page.evaluate(
        """() => {
        const d = document.documentElement;
        return {
          iw: window.innerWidth, ih: window.innerHeight,
          cw: d.clientWidth, ch: d.clientHeight, sw: d.scrollWidth,
          scrollY: window.scrollY,
          maxScroll: d.scrollHeight - d.clientHeight,
        };
      }"""
    )


def rect_of(page, selector):
    return page.evaluate(
        """(sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return {x: r.x, y: r.y, w: r.width, h: r.height, top: r.top, bottom: r.bottom,
                left: r.left, right: r.right, display: cs.display, fontSize: cs.fontSize};
      }""",
        selector,
    )


PADDING_JS = """() => {
  const wraps = [...document.querySelectorAll('div')].filter((d) => {
    const c = typeof d.className === 'string' ? d.className : '';
    return c.includes('pb-[calc(6rem') || c.includes('pb-[calc(7rem');
  });
  return wraps.map((w) => {
    const cs = getComputedStyle(w);
    return {cls: w.className, paddingBottom: cs.paddingBottom};
  });
}"""

LAST_CONTENT_JS = """() => {
  const wrap = [...document.querySelectorAll('div')].find((d) => {
    const c = typeof d.className === 'string' ? d.className : '';
    return c.includes('pb-[calc(6rem') || c.includes('pb-[calc(7rem');
  });
  if (!wrap) return null;
  const nav = document.querySelector('nav[aria-label]');
  const all = wrap.querySelectorAll('*');
  let best = null, bestBottom = -1;
  for (const el of all) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed') continue;
    if (el.closest('dialog:not([open])')) continue;
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) continue;
    const b = r.bottom + window.scrollY;
    if (b > bestBottom) { bestBottom = b; best = el; }
  }
  const nb = nav ? nav.getBoundingClientRect() : null;
  const bestDoc = best ? best.getBoundingClientRect() : null;
  return {
    wrapPad: getComputedStyle(wrap).paddingBottom,
    last: best ? {
      tag: best.tagName, cls: String(best.className).slice(0, 110),
      text: (best.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 70),
      bottomDoc: bestBottom,
      bottomViewport: bestDoc ? bestDoc.bottom : null,
    } : null,
    navTop: nb ? nb.top : null,
    navHeight: nb ? nb.height : null,
    navLabel: nav ? nav.getAttribute('aria-label') : null,
    vh: window.innerHeight,
    scrollY: window.scrollY,
    maxScroll: document.documentElement.scrollHeight - document.documentElement.clientHeight,
  };
}"""
