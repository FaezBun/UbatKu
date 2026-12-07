"""CHANGE 2c — ASCII/luminance proof that the number is painted over the flame."""

import os
import sys

from PIL import Image

ART = r"C:\Users\index-01\.local\share\opencode\worktree\0a9779\stellar-garden\test-artifacts\qa-tempfix"


def lum(px):
    return 0.2126 * px[0] + 0.7152 * px[1] + 0.0722 * px[2]


CHARS = " .:-=+*#%@"


def show(path, label):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    # digit bbox in physical px (badge element shot is 2x DPR)
    region = im.crop((int(w * 0.32), int(h * 0.26), int(w * 0.68), int(h * 0.74)))
    rw, rh = region.size
    print(
        f"\n== {label} {w}x{h} — digit region {rw}x{rh} (luminance map, dark=space bright=@)"
    )
    px = region.load()
    for y in range(0, rh, 2):
        row = ""
        for x in range(0, rw):
            row += CHARS[min(9, int(lum(px[x, y]) / 25.6))]
        print("   " + row)
    lums = [lum(px[x, y]) for y in range(rh) for x in range(rw)]
    lums.sort()
    n = len(lums)
    print(
        "   luminance p05/p50/p95/max: %.0f / %.0f / %.0f / %.0f"
        % (lums[int(n * 0.05)], lums[n // 2], lums[int(n * 0.95)], lums[-1])
    )

    # contrast between the brightest (glyph) and the median backdrop
    def cr(a, b):
        la = (a / 255.0) ** 2.2
        lb = (b / 255.0) ** 2.2
        hi, lo = max(la, lb), min(la, lb)
        return (hi + 0.05) / (lo + 0.05)

    print(
        "   contrast glyph(max) vs median: %.2f : 1 ; vs p05 (shadow edge): %.2f : 1"
        % (cr(lums[-1], lums[n // 2]), cr(lums[-1], lums[int(n * 0.05)]))
    )


for f, label in [
    ("32-badge-element-300ms.png", "badge @300ms"),
    ("33-badge-element-1200ms.png", "badge @1200ms"),
]:
    show(os.path.join(ART, f), label)
