#!/usr/bin/env python3
"""Compose 2.5D street from parametric building sprites (jiangnan, pitch32)."""
import random
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

BASE = Path(__file__).parent
W, H = 1920, 1240
rng = random.Random(20261231)
FONT = "/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc"

def lerp(a, b, t): return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

# --- sky / mist / distant mountains ---
img = Image.new("RGB", (W, H))
d = ImageDraw.Draw(img, "RGBA")
for y in range(H):
    t = y / H
    d.line([(0, y), (W, y)], fill=lerp((214, 224, 216), (196, 178, 146), min(1, t * 1.6)))
# mountain layers
for layer, (base_y, amp, col) in enumerate([(300, 150, (140, 160, 152, 120)),
                                            (380, 110, (112, 138, 126, 150))]):
    pts = [(0, base_y)]
    x = 0
    while x < W:
        x += rng.randint(140, 300)
        pts.append((x, base_y - rng.randint(40, amp)))
        pts.append((min(W, x + rng.randint(80, 180)), base_y - rng.randint(0, 40)))
    pts += [(W, base_y), (W, 560), (0, 560)]
    d.polygon(pts, fill=col)
# mist band
mist = Image.new("RGBA", (W, H), (0, 0, 0, 0))
md = ImageDraw.Draw(mist)
for i in range(26):
    y = rng.randint(240, 520)
    mx = rng.randint(-300, W - 500)
    md.ellipse([mx, y, mx + rng.randint(500, 1100), y + rng.randint(26, 60)],
               fill=(232, 238, 230, rng.randint(28, 66)))
img = Image.alpha_composite(img.convert("RGBA"), mist.filter(ImageFilter.GaussianBlur(18)))
d = ImageDraw.Draw(img, "RGBA")

# --- ground ---
d.rectangle([0, 500, W, H], fill=(164, 146, 112, 255))
for _ in range(9000):  # texture breakup speckle
    x, y = rng.randint(0, W), rng.randint(500, H)
    c = rng.choice([(166, 148, 114), (190, 172, 138), (156, 140, 108), (198, 182, 150)])
    d.point((x, y), fill=c + (160,))
# grass patches at edges
for _ in range(90):
    x = rng.choice([rng.randint(0, 260), rng.randint(W - 260, W), rng.randint(0, W)])
    y = rng.randint(520, H - 30)
    if 560 < y < 780 and 260 < x < W - 260:
        continue
    for _ in range(14):
        gx, gy = x + rng.randint(-26, 26), y + rng.randint(-7, 7)
        d.line([(gx, gy), (gx + rng.randint(-3, 3), gy - rng.randint(6, 14))],
               fill=rng.choice([(96, 122, 82, 200), (116, 140, 94, 200), (82, 108, 74, 200)]), width=2)

# --- stone road (band between rows) ---
d.rectangle([0, 566, W, 776], fill=(154, 146, 132, 255))
for row, y in enumerate(range(572, 770, 34)):
    off = 60 if row % 2 else 0
    for x in range(-120 + off, W, 124):
        tone = rng.randint(-10, 10)
        d.rounded_rectangle([x + 3, y + 3, x + 118, y + 30], 7,
                            fill=(168 + tone, 158 + tone, 140 + tone, 255),
                            outline=(128, 120, 104, 255), width=2)
        for _ in range(16):
            d.point((rng.randint(x + 8, x + 112), rng.randint(y + 6, y + 26)),
                    fill=(140, 132, 116, 150))
d.rectangle([0, 560, W, 570], fill=(120, 110, 92, 255))
d.rectangle([0, 772, W, 784], fill=(120, 110, 92, 255))
# worn centre line of lighter stones
for x in range(20, W, 90):
    d.ellipse([x, 660 + rng.randint(-6, 6), x + 46, 678 + rng.randint(-6, 6)],
              fill=(182, 172, 152, 120))

def tree(cx, base_y, s=1.0):
    d.rectangle([cx - 5 * s, base_y - 90 * s, cx + 5 * s, base_y], fill=(92, 70, 50, 255))
    for _ in range(46):
        a = rng.uniform(0, 6.28); r = rng.uniform(0, 62) * s
        x, y = cx + r * 0.9 * rng.choice([-1, 1]), base_y - 120 * s + rng.uniform(-46, 30) * s
        rad = rng.uniform(16, 34) * s
        col = rng.choice([(74, 104, 70), (90, 122, 80), (62, 92, 62), (104, 134, 88)])
        d.ellipse([x - rad, y - rad * 0.72, x + rad, y + rad * 0.72], fill=col + (235,))
    for _ in range(26):  # dawn highlights
        x, y = cx + rng.uniform(-58, 58) * s, base_y - rng.uniform(96, 168) * s
        d.ellipse([x, y, x + 4 * s, y + 3 * s], fill=(140, 164, 112, 130))

def lantern(cx, base_y, s=1.0):
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([cx - 56 * s, base_y - 196 * s, cx + 56 * s, base_y - 84 * s],
               fill=(255, 176, 92, 88))
    img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(22)))
    dd = ImageDraw.Draw(img, "RGBA")
    dd.rectangle([cx - 3 * s, base_y - 168 * s, cx + 3 * s, base_y], fill=(74, 58, 44, 255))
    dd.line([(cx, base_y - 168 * s), (cx + 26 * s, base_y - 168 * s)], fill=(74, 58, 44, 255), width=int(4 * s))
    lx, ly = cx + 26 * s, base_y - 168 * s
    dd.rounded_rectangle([lx - 15 * s, ly + 4 * s, lx + 15 * s, ly + 44 * s], 9 * s,
                         fill=(226, 110, 64, 255), outline=(146, 62, 38, 255), width=2)
    dd.line([(lx, ly + 44 * s), (lx, ly + 58 * s)], fill=(176, 58, 47, 255), width=3)
    return dd

def load(name):
    im = Image.open(BASE / "buildings" / name / "dir_0.png").convert("RGBA")
    return im.crop(im.getchannel("A").getbbox())

def place(name, cx, base_y, scale, label=None, sign_col=(58, 44, 34)):
    global d
    im = load(name)
    nw, nh = int(im.width * scale), int(im.height * scale)
    im = im.resize((nw, nh), Image.LANCZOS)
    x, y = int(cx - nw / 2), int(base_y - nh)
    # contact shadow
    sh = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.ellipse([x + 6, base_y - 20, x + nw - 2, base_y + 16], fill=(52, 46, 36, 118))
    img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(9)))
    img.alpha_composite(im, (x, y))
    d = ImageDraw.Draw(img, "RGBA")
    if label:  # vertical hanging sign, identity layer for shops
        sx, sy = x + nw - 34, base_y - int(nh * 0.52)
        d.line([(sx + 17, sy - 26), (sx + 17, sy)], fill=(70, 54, 40, 255), width=3)
        d.rounded_rectangle([sx, sy, sx + 36, sy + 34 + 40 * len(label)], 4,
                            fill=sign_col + (255,), outline=(201, 164, 96, 255), width=2)
        f = ImageFont.truetype(FONT, 30)
        for i, ch in enumerate(label):
            d.text((sx + 18, sy + 24 + i * 40), ch, font=f, fill=(240, 226, 196, 255), anchor="mm")
    return x, y, nw, nh

def crates(cx, base_y, n=3):
    for i in range(n):
        x, y = cx + i * 34, base_y - (26 if i == 2 else 0)
        d.rectangle([x, y - 30, x + 32, y], fill=(146, 114, 78, 255), outline=(102, 78, 52, 255), width=2)
        d.line([(x, y - 30), (x + 32, y)], fill=(102, 78, 52, 255), width=2)
        d.line([(x + 32, y - 30), (x, y)], fill=(102, 78, 52, 255), width=2)

def sacks(cx, base_y, n=4):
    for i in range(n):
        x, y = cx + (i % 2) * 36, base_y - (i // 2) * 26
        d.ellipse([x, y - 34, x + 40, y + 4], fill=(186, 164, 120, 255), outline=(140, 120, 84, 255), width=2)
        d.ellipse([x + 13, y - 40, x + 27, y - 28], fill=(168, 146, 104, 255))

# back row
tree(70, 580, 1.15); tree(1858, 584, 1.2)
place("farmhouse", 96, 574, 0.8)
place("inn", 430, 578, 0.94, "客棧", (122, 48, 38))
tree(716, 584, 0.9)
place("general-store", 985, 578, 0.94, "雜貨鋪", (84, 64, 40))
place("granary", 1505, 578, 0.94, "糧行", (96, 76, 44))
sacks(1688, 584, 4); crates(742, 586, 2)
d = lantern(150, 742, 0.92); d = lantern(700, 748, 0.92)
d = lantern(1246, 748, 0.92); d = lantern(1790, 742, 0.92)
place("market-stall", 1300, 786, 0.92)
crates(1406, 788, 3)

# dirt paths from front doors to road + courtyard fences
for cx in (380, 972, 1548):
    for i in range(46):
        y = 786 + i * 8
        wdt = 52 + i * 0.7
        d.ellipse([cx - wdt, y, cx + wdt, y + 14], fill=(188, 168, 132, 90))
    d.line([(cx + 58, 818), (cx + 230, 818)], fill=(120, 96, 66, 255), width=4)
for _ in range(60):  # bushes
    x, y = rng.randint(30, W - 30), rng.choice([rng.randint(520, 556), rng.randint(800, 1180)])
    if 780 < y < 850: continue
    r = rng.randint(12, 26)
    d.ellipse([x - r, y - r // 2, x + r, y + r // 2], fill=rng.choice([(88, 116, 78, 220), (74, 102, 68, 220)]))

# front row
place("apothecary", 380, 1164, 1.0, "回春堂", (38, 84, 78))
place("forge", 972, 1164, 1.0, "鐵匠鋪", (52, 44, 40))
place("house", 1548, 1164, 1.0, "民居", (66, 76, 88))
crates(596, 1170, 3); sacks(1188, 1172, 3)
# forge glow + anvil hint
glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
ImageDraw.Draw(glow).ellipse([806, 1030, 920, 1140], fill=(255, 140, 60, 96))
img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(20)))
d = ImageDraw.Draw(img, "RGBA")
d.rectangle([842, 1118, 884, 1132], fill=(70, 70, 76, 255))
d.rectangle([854, 1132, 872, 1158], fill=(58, 58, 64, 255))
tree(90, 1210, 1.05); tree(1846, 1214, 1.1)

# title plaque
f = ImageFont.truetype(FONT, 34)
d.rounded_rectangle([36, 34, 430, 92], 8, fill=(46, 40, 34, 214), outline=(201, 164, 96, 255), width=2)
d.text((233, 63), "望雲村 · 2.5D 建築集", font=f, fill=(240, 226, 196, 255), anchor="mm")

img.convert("RGB").save(BASE / "street.png")
print("street.png", img.size)
