"""程序繪製臉部／眼睛／髮絲／紋樣圖集（2048×1024，RGBA）。不使用任何外部素材。"""
import numpy as np, sys
from PIL import Image, ImageDraw, ImageFilter
N = 1024; rng = np.random.default_rng(7)
def layer(): return Image.new('L', (N, N), 0)
def P(x, y): return (x * N, y * N)
class Face:
    def __init__(s): s.rgb = np.zeros((N, N, 3)); s.a = np.zeros((N, N))
    def add(s, mask, color, alpha=1.0, blur=0):
        if blur: mask = mask.filter(ImageFilter.GaussianBlur(blur))
        m = np.asarray(mask, float) / 255 * alpha; c = np.array(color, float); na = m + s.a * (1 - m); s.rgb = np.where(na[..., None] > 1e-5, (c * m[..., None] + s.rgb * (s.a * (1 - m))[..., None]) / np.maximum(na, 1e-5)[..., None], s.rgb); s.a = na
def blob(x, y, rx, ry): im = layer(); ImageDraw.Draw(im).ellipse([*P(x - rx, y - ry), *P(x + rx, y + ry)], fill=255); return im
def poly(pts): im = layer(); ImageDraw.Draw(im).polygon([P(*p) for p in pts], fill=255); return im
def line(pts, w): im = layer(); d = ImageDraw.Draw(im); d.line([P(*p) for p in pts], fill=255, width=w, joint='curve'); return im
def curve(a, b, c, n=24): t = np.linspace(0, 1, n)[:, None]; a, b, c = map(np.array, (a, b, c)); return ((1 - t) ** 2 * a + 2 * t * (1 - t) * b + t ** 2 * c).tolist()
def face(sex='m', age=0, brow=(.022, .85), lip=(150, 84, 74), lipa=.5, blush=.0, stubble=.0, tan=.0, brow_c=(34, 27, 24), liner=.7, wing=0.0, bags=.15, brow_tilt=0.0, arch=.030):
    f = Face()
    # 大面積色溫：額與下巴偏黃、鼻頰偏紅、眼窩偏冷
    f.add(blob(.5, .50, .17, .10), (178, 92, 74), .20 + blush * .3, 46)
    for q in (-1, 1):
        f.add(blob(.5 + q * .215, .545, .085, .065), (188, 84, 72), .16 + blush, 40); f.add(blob(.5 + q * .17, .375, .105, .050), (112, 70, 66), .26 + bags * .4, 22); f.add(blob(.5 + q * .06, .50, .018, .10), (120, 74, 60), .16, 16); f.add(blob(.5 + q * .036, .607, .017, .010), (58, 26, 22), .75, 5); f.add(blob(.5 + q * .30, .60, .06, .20), (120, 76, 60), .16, 44)
    f.add(blob(.5, .618, .055, .012), (112, 62, 52), .30, 9)
    # 唇
    up = [(.5 - .120, .722), (.5 - .055, .695), (.5 - .018, .690), (.5, .697), (.5 + .018, .690), (.5 + .055, .695), (.5 + .120, .722), (.5, .726)]; lo = [(.5 - .118, .722), (.5, .726), (.5 + .118, .722), (.5 + .06, .752), (.5, .762), (.5 - .06, .752)]
    f.add(poly(up), tuple(int(c * .82) for c in lip), lipa, 7); f.add(poly(lo), lip, lipa * .92, 8); f.add(line(curve((.5 - .125, .7205), (.5, .7265), (.5 + .125, .7205)), 5), (58, 22, 20), .80, 2.5); f.add(blob(.5, .740, .035, .007), (232, 170, 155), .25 * lipa, 6); f.add(blob(.5, .782, .05, .010), (110, 66, 54), .28, 10)
    # 眉：一根根的筆觸
    for q in (-1, 1):
        im = layer(); d = ImageDraw.Draw(im); th, al = brow
        for i in range(430):
            t = rng.random(); x = .072 + t * .213; y = .322 - arch * np.sin(min(1, t * 1.25) * np.pi * .62) + .034 * max(0, t - .62) * 2 + brow_tilt * (t - .3); w = th * np.interp(t, [0, .12, .4, .75, 1], [.55, .95, 1, .62, .06]); o = np.clip(rng.normal() * .52, -1, 1) * w; ang = np.interp(t, [0, .3, .7, 1], [-1.05, -.55, .10, .42]) + rng.normal() * .10; L = (.017 + .008 * rng.random()) * (1 - .25 * t)
            x0, y0 = .5 + q * x, y + o; d.line([P(x0, y0), P(x0 + q * L * np.cos(ang), y0 + L * np.sin(ang) * .8)], fill=int((150 + 105 * rng.random()) * np.interp(t, [0, .15], [.55, 1])), width=3)
        f.add(im, brow_c, al, 1.6); f.add(im, brow_c, al * .42, 6)
        # 眼線（重彩）：上緣濃、尾端微揚
        c = curve((.5 + q * .085, .412), (.5 + q * .165, .360), (.5 + q * (.262 + wing), .398 - wing * .7)); f.add(line(c, 9), (26, 16, 15), liner, 3); f.add(line(curve((.5 + q * .10, .425), (.5 + q * .17, .437), (.5 + q * .245, .412)), 4), (70, 38, 34), liner * .5, 3); f.add(line(curve((.5 + q * .090, .388), (.5 + q * .165, .343), (.5 + q * .262, .383)), 4), (92, 52, 44), .5, 3)
    if age: # 皺紋
        a = age
        for i in range(3): f.add(line(curve((.30, .175 + i * .042), (.5, .160 + i * .042 + .01 * (i % 2)), (.70, .175 + i * .042)), 5), (104, 62, 48), .42 * a, 3.5)
        for q in (-1, 1):
            f.add(line(curve((.5 + q * .065, .600), (.5 + q * .145, .655), (.5 + q * .150, .745)), 8), (104, 58, 46), .55 * a, 5); f.add(line(curve((.5 + q * .105, .462), (.5 + q * .17, .486), (.5 + q * .245, .452)), 6), (110, 62, 54), .5 * a, 5); f.add(line(curve((.5 + q * .13, .760), (.5 + q * .15, .80), (.5 + q * .135, .85)), 6), (104, 60, 48), .35 * a, 5)
            for k in range(3): f.add(line(curve((.5 + q * .275, .400 + k * .014), (.5 + q * .30, .395 + k * .022), (.5 + q * .335, .385 + k * .034)), 4), (104, 60, 48), .5 * a, 2.5)
        for _ in range(int(16 * a)): f.add(blob(.18 + rng.random() * .64, .12 + rng.random() * .6, .004 + rng.random() * .006, .004 + rng.random() * .005), (112, 66, 44), .30, 4)
    if stubble: f.add(blob(.5, .86, .30, .17), (62, 60, 62), stubble, 40); f.add(blob(.5, .668, .11, .022), (62, 58, 60), stubble, 12)
    if tan: f.add(blob(.5, .42, .34, .30), (150, 78, 48), tan, 70)
    # 毛孔與斑駁
    n = rng.normal(size=(N // 4, N // 4)); n = np.asarray(Image.fromarray(((n - n.min()) / np.ptp(n) * 255).astype(np.uint8)).resize((N, N), Image.BICUBIC).filter(ImageFilter.GaussianBlur(2)), float) / 255; f.add(Image.fromarray((np.clip(n - .52, 0, 1) * 900).clip(0, 255).astype(np.uint8)), (140, 78, 62), .10)
    # 髮際陰影
    y = np.linspace(0, 1, N)[:, None] * np.ones((1, N)); f.add(Image.fromarray((np.clip((.115 - y) / .115, 0, 1) ** 1.3 * 255).astype(np.uint8)), (44, 32, 28), .75 if sex != 'c' else .6)
    x = np.linspace(0, 1, N)[None]; f.a = f.a * np.clip((1 - y) / .10, 0, 1) * np.clip(np.minimum(x, 1 - x) / .10, 0, 1) # 邊緣淡出，接頸部不留縫
    return np.concatenate([f.rgb, f.a[..., None] * 255], 2)
def eyes():
    im = np.zeros((N, N, 4)); im[..., 3] = 255; yy, xx = np.mgrid[0:N, 0:N] / N
    for k, (cx, cy, c0, c1) in enumerate([(.25, .25, (74, 44, 26), (26, 15, 10)), (.75, .25, (150, 172, 180), (70, 90, 104)), (.25, .75, (150, 104, 40), (70, 40, 16)), (.75, .75, (90, 60, 40), (30, 20, 14))]):
        r = np.hypot(xx - cx, yy - cy) / .24; ang = np.arctan2(yy - cy, xx - cx); m = r < 1.05; w = np.stack([np.full_like(r, 226), np.full_like(r, 218), np.full_like(r, 208)], -1); w = w * (1 - .35 * np.clip((r - .5) / .5, 0, 1))[..., None] - np.clip((cy - yy) / .24, 0, 1)[..., None] * 46; ir = .50; fib = .82 + .25 * np.sin(ang * 37 + np.sin(ang * 11) * 2) * np.clip(r / ir, 0, 1); t = np.clip(r / ir, 0, 1)[..., None]; irc = np.array(c0) * (1 - t ** 3) * fib[..., None] + np.array(c1) * t ** 3; irc = irc * (1 - .45 * np.clip((cy - yy) / .1, 0, 1))[..., None] + np.array(c0) * .55 * np.clip((yy - cy) / .10, 0, 1)[..., None]
        k1 = np.clip((ir - r) / .05, 0, 1)[..., None]; col = w * (1 - k1) + irc * k1; pu = np.clip((.24 - r) / .04, 0, 1)[..., None]; col = col * (1 - pu) + np.array([10, 7, 7]) * pu; hl = np.clip((.075 - np.hypot(xx - cx + .040, yy - cy + .045)) / .02 / .24 * .24, 0, 1)[..., None]; hl = np.clip((.026 - np.hypot(xx - cx + .036, yy - cy + .042)) / .008, 0, 1)[..., None]; col = col * (1 - hl) + 255 * hl; im[..., :3] = np.where(m[..., None], col, im[..., :3])
    return im
def hair():
    im = np.zeros((N, N, 4)); x = np.arange(N); fine = rng.random(N); g = lambda s: np.convolve(np.concatenate([rng.random(N)] * 3), np.exp(-np.linspace(-3, 3, s) ** 2) / np.exp(-np.linspace(-3, 3, s) ** 2).sum(), 'same')[N:2 * N]
    a, b, c = g(3), g(17), g(61); lum = .42 + (a - .5) * .9 + (b - .5) * 1.4 + (c - .5) * 1.6; end = .72 + g(9) * .9 - .32; gap = g(13); v = np.linspace(0, 1, N)[:, None]
    wav = np.stack([np.roll(lum, int(6 * np.sin(q * 9))) for q in np.linspace(0, 1, N)]); im[..., :3] = (np.clip(wav * (1 + .18 * np.sin(v * 7)), .12, 1) * 255)[..., None]
    al = np.clip((end[None] - v) / .05, 0, 1) * np.clip(1 - np.clip((v - .15) / .8, 0, 1) * np.clip((gap[None] - .50) * 14, 0, 1), 0, 1) * np.clip((v - .09 * fine[None] - .05 * g(9)[None]) / .015, 0, 1); im[..., 3] = al * 255; return im
def misc():
    im = Image.new('L', (N, N), 0); d = ImageDraw.Draw(im); h = 256
    for i in range(4): # 回紋
        x, u = i * 256, 32; pts = [(x + 16, 216), (x + 16, 40), (x + 208, 40), (x + 208, 184), (x + 80, 184), (x + 80, 104), (x + 144, 104)]; d.line(pts, fill=255, width=20, joint='curve'); d.line([(x + 16, 216), (x + 272, 216)], fill=255, width=20)
    for i in range(2): # 雲紋
        x, y = i * 512 + 130, 256 + 150
        for r, s in ((86, 0), (54, 20), (24, 40)): d.arc([x - r, y - r, x + r, y + r], 150 + s, 420, fill=255, width=13)
        d.arc([x + 60, y - 60, x + 200, y + 80], 170, 400, fill=255, width=13); d.arc([x + 96, y - 30, x + 164, y + 40], 180, 420, fill=255, width=11); d.line([(x + 150, y + 78), (x + 390, y + 78)], fill=255, width=12)
    for i in range(16): d.line([(i * 64 + 10, 512 + 128), (i * 64 + 44, 512 + 128)], fill=255, width=12)
    for i in range(8): d.arc([i * 128 - 20, 800, i * 128 + 148, 960], 180, 360, fill=255, width=12); d.arc([i * 128 + 14, 836, i * 128 + 114, 940], 180, 360, fill=255, width=10)
    a = np.asarray(im.filter(ImageFilter.GaussianBlur(1.5)), float); return np.stack([np.full_like(a, 255)] * 3 + [a], 2)
CELLS = [face('m', brow=(.0155, .95), stubble=.05, bags=.05, liner=.75, brow_tilt=-.05), face('m', .55, (.0185, .92), stubble=.20, tan=.16, liner=.5, bags=.3), face('m', 1.0, (.0145, .80), brow_c=(112, 104, 96), tan=.10, liner=.35, bags=.6, lipa=.4),
         face('f', brow=(.0112, .90), lip=(186, 66, 62), lipa=.78, blush=.16, liner=.95, wing=.022, bags=0, brow_tilt=.03, arch=.024), face('c', brow=(.0115, .8), lip=(190, 92, 84), lipa=.55, blush=.22, liner=.65, bags=0, brow_tilt=.03, arch=.026), eyes(), hair(), misc()]
S = 512; out = Image.new('RGBA', (S * 4, S * 2))
for i, c in enumerate(CELLS): out.paste(Image.fromarray(np.clip(c, 0, 255).astype(np.uint8), 'RGBA').resize((S, S), Image.LANCZOS), (i % 4 * S, i // 4 * S))
out.save(sys.argv[1])
if len(sys.argv) > 2: bg = Image.new('RGBA', out.size, (214, 164, 132, 255)); bg.alpha_composite(out); bg.convert('RGB').resize((1536, 768)).save(sys.argv[2])
