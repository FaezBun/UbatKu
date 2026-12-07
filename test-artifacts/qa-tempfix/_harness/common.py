"""Scratch harness for the read-only UbatKu QA run (not application code)."""

import json
import os

from PIL import Image

BASE = "http://localhost:3000"
ART = r"C:\Users\index-01\.local\share\opencode\worktree\0a9779\stellar-garden\test-artifacts\qa-tempfix"
STATE = os.path.join(ART, "_harness", "state.json")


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
    page.wait_for_selector('input[name="email"]', timeout=30000)
    page.fill('input[name="email"]', "demo@ubatku.my")
    page.fill('input[name="password"]', "ubatku-demo")
    page.click('form button[type="submit"]')
    page.wait_for_selector('nav a[href="/kalendar"]', timeout=45000)
    page.wait_for_timeout(1500)


def sample(png, x, y):
    im = Image.open(png).convert("RGB")
    return im.getpixel((int(x), int(y)))


def geo(page):
    return page.evaluate(
        """() => {
        const d = document.documentElement;
        return {
          iw: window.innerWidth,
          ih: window.innerHeight,
          cw: d.clientWidth,
          ch: d.clientHeight,
          sbw: window.innerWidth - d.clientWidth,
          scrollY: window.scrollY,
          maxScroll: d.scrollHeight - d.clientHeight,
          dpr: window.devicePixelRatio,
          htmlClass: d.className,
          htmlScrolling: d.getAttribute('data-scrolling'),
        };
      }"""
    )


def box(page, selector):
    el = page.query_selector(selector)
    if el is None:
        return None
    return el.bounding_box()
