import os
import sys

from PIL import Image

ART = r"C:\Users\index-01\.local\share\opencode\worktree\0a9779\stellar-garden\test-artifacts\qa-tempfix"

for name in [
    "01-page-scrollbar-idle.png",
    "02-page-scrollbar-scrolling.png",
    "02b-page-scrollbar-scrolling-late.png",
    "03-page-scrollbar-faded.png",
    "04-list-scrollbar-idle.png",
    "05-list-scrollbar-scrolling.png",
    "06-list-scrollbar-faded.png",
    "07-kalendar-scrollbar.png",
]:
    p = os.path.join(ART, name)
    if not os.path.exists(p):
        print(name, "MISSING")
        continue
    im = Image.open(p).convert("RGB")
    w, h = im.size
    x = w // 2
    col = [im.getpixel((x, y)) for y in range(h)]
    # compress into runs
    runs = []
    prev = col[0]
    start = 0
    for y in range(1, h):
        if col[y] != prev:
            if y - start >= 4:
                runs.append((start, y - 1, prev))
            prev = col[y]
            start = y
    if h - start >= 4:
        runs.append((start, h - 1, prev))
    print(f"\n== {name} ({w}x{h}) x={x}")
    for r in runs[:14]:
        print("   y %d-%d : %s" % r)
