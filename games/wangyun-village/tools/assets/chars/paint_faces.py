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
def stroke(pts, ws, n=60): # 一筆：沿曲線由粗到細
    im = layer(); d = ImageDraw.Draw(im); pts = np.array(pts, float); t = np.linspace(0, 1, n); tt = np.linspace(0, 1, len(pts)); X = np.interp(t, tt, pts[:, 0]); Y = np.interp(t, tt, pts[:, 1]); w = np.interp(t, np.linspace(0, 1, len(ws)), ws) / 2; dx, dy = np.gradient(X), np.gradient(Y); l = np.hypot(dx, dy) + 1e-9; nx, ny = -dy / l, dx / l
    d.polygon([P(x, y) for x, y in zip(X + nx * w, Y + ny * w)] + [P(x, y) for x, y in zip((X - nx * w)[::-1], (Y - ny * w)[::-1])], fill=255); return im
HAIRX = [0, 14, 30, 46, 58, 68, 76, 84]; HAIRY = [.262, .290, .300, .262, .190, .085, .00, -.045] # 與 head.py 的 hairline 同一條
def face(sex='m', age=0, brow=(.026, .95), lip=(156, 84, 74), lipa=.5, blush=.0, beard=.0, tan=.0, brow_c=(30, 24, 22), bags=.0, brow_tilt=0.0, arch=.030, shadow=(150, 78, 66), sh=.22):
    f = Face()
    # 工筆淡彩：只留大塊、乾淨的色溫，不畫毛孔
    f.add(blob(.5, .52, .10, .10), (196, 104, 84), .10 + blush * .15, 50)
    for q in (-1, 1):
        f.add(blob(.5 + q * .225, .545, .080, .060), (208, 88, 74), .10 + blush, 44); f.add(blob(.5 + q * .175, .352, .105, .034), shadow, sh, 16); f.add(blob(.5 + q * .058, .47, .014, .10), (140, 84, 66), .16, 14); f.add(blob(.5 + q * .036, .607, .015, .008), (70, 30, 26), .70, 4); f.add(blob(.5 + q * .32, .62, .06, .20), (146, 88, 66), .12, 44)
        f.add(line(curve((.5 + q * .088, .372), (.5 + q * .165, .318), (.5 + q * .268, .362)), 4), (112, 60, 50), .42, 2.5) # 雙眼皮一線
        if bags: f.add(line(curve((.5 + q * .105, .462), (.5 + q * .17, .486), (.5 + q * .245, .452)), 6), (130, 74, 62), .5 * bags, 6)
    f.add(blob(.5, .618, .050, .010), (130, 70, 58), .24, 9)
    # 唇：上深下淺，中間一線
    up = [(.5 - .112, .722), (.5 - .055, .697), (.5 - .018, .690), (.5, .697), (.5 + .018, .690), (.5 + .055, .697), (.5 + .112, .722), (.5, .726)]; lo = [(.5 - .108, .722), (.5, .726), (.5 + .108, .722), (.5 + .06, .752), (.5, .763), (.5 - .06, .752)]
    f.add(poly(up), tuple(int(c * .80) for c in lip), lipa, 5); f.add(poly(lo), lip, lipa * .92, 6); f.add(stroke(curve((.5 - .118, .7195), (.5, .7270), (.5 + .118, .7195)), [.001, .0045, .003, .0045, .001]), (66, 24, 22), .85, 1.6); f.add(blob(.5, .741, .032, .006), (240, 186, 170), .30 * lipa, 6); f.add(blob(.5, .784, .045, .009), (130, 78, 62), .22, 10)
    # 眉：一筆墨，起筆散、收筆尖
    for q in (-1, 1):
        th, al = brow; T_ = np.linspace(0, 1, 40); X = .066 + T_ * .222; Y = .316 - arch * np.sin(np.minimum(1, T_ * 1.25) * np.pi * .62) + .034 * np.maximum(0, T_ - .62) * 2 + brow_tilt * (T_ - .3); W_ = th * np.interp(T_, [0, .10, .38, .72, 1], [.62, .95, 1, .60, .04]); f.add(stroke(np.stack([.5 + q * X, Y], 1), W_), brow_c, al * .80, 3.2)
        im = layer(); d = ImageDraw.Draw(im) # 眉頭幾絲飛白
        for i in range(90):
            t = rng.random() ** 1.5; x = .062 + t * .20; y = np.interp(t, T_, Y) + rng.uniform(-.55, .45) * np.interp(t, T_, W_); L = .016 + .010 * rng.random(); ang = np.interp(t, [0, .3, .8], [-1.0, -.45, .25]); d.line([P(.5 + q * x, y), P(.5 + q * (x + L * np.cos(ang)), y + L * np.sin(ang) * .8)], fill=255, width=3)
        f.add(im, brow_c, al * .55, 1.6)
    if age: # 皺紋：幾筆淡墨線
        a = age
        for i in range(3): f.add(stroke(curve((.32, .175 + i * .040), (.5, .160 + i * .040), (.68, .175 + i * .040)), [.001, .005, .001]), (128, 76, 58), .34 * a, 3)
        for q in (-1, 1):
            f.add(stroke(curve((.5 + q * .066, .600), (.5 + q * .145, .650), (.5 + q * .148, .738)), [.002, .009, .001]), (126, 72, 56), .50 * a, 4); f.add(stroke(curve((.5 + q * .13, .765), (.5 + q * .148, .80), (.5 + q * .135, .84)), [.001, .005, .001]), (126, 72, 56), .30 * a, 4)
            for k in range(3): f.add(stroke(curve((.5 + q * .285, .400 + k * .014), (.5 + q * .31, .395 + k * .022), (.5 + q * .345, .385 + k * .034)), [.004, .001]), (126, 72, 56), .40 * a, 2.5)
    if beard: f.add(blob(.5, .90, .22, .10), (74, 62, 58), beard, 34); f.add(blob(.5, .668, .085, .013), (74, 60, 56), beard * .9, 8)
    if tan: f.add(blob(.5, .42, .34, .30), (150, 78, 48), tan, 70)
    # 髮際：貼著髮殼邊緣一圈淡墨與細毛，讓髮色慢慢化進皮膚
    im = layer(); d = ImageDraw.Draw(im); im2 = layer(); d2 = ImageDraw.Draw(im2); A = np.linspace(-80, 80, 400); hx = .5 + A / 19.6 * .17; hv = np.array([np.mean([np.interp(abs(a + o), HAIRX, HAIRY) for o in (-5, -2.5, 0, 2.5, 5)]) for a in A]); hy = 1 - np.where(hv > 0, .60 + .35 * hv / .33, .60 + hv * 1.6); m = (hx > -.1) & (hx < 1.1); d.polygon([P(x, y + .010) for x, y in zip(hx[m], hy[m])] + [P(1.1, -.1), P(-.1, -.1)], fill=255)
    for i in range(520): a = rng.uniform(-62, 62); x = .5 + a / 19.6 * .17; y = np.interp(a, A, hy); L = rng.uniform(.012, .034); d2.line([P(x, y - .012), P(x - np.sign(a) * L * .35 * abs(a) / 60, y + L)], fill=int(rng.uniform(110, 255)), width=int(rng.integers(1, 4)))
    hc = (40, 30, 27) if sex != 'c' else (52, 38, 32); f.add(im, hc, .72, 9); f.add(im2, hc, .46, 1.3)
    x = np.linspace(0, 1, N)[None]; y = np.linspace(0, 1, N)[:, None] * np.ones((1, N)); f.a = f.a * np.clip((1 - y) / .10, 0, 1) * np.clip(np.minimum(x, 1 - x) / .10, 0, 1) # 邊緣淡出，接頸部不留縫
    return np.concatenate([f.rgb, f.a[..., None] * 255], 2)
def eyes():
    """大而清楚的虹膜：深色外圈、下半透亮、瞳孔分明；上緣一道瞼影。"""
    im = np.zeros((N, N, 4)); im[..., 3] = 255; yy, xx = np.mgrid[0:N, 0:N] / N; ss = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((v - a) / (b - a), 0, 1))
    for cx, cy, c0, c1 in [(.25, .25, (168, 108, 62), (62, 34, 20)), (.75, .25, (150, 172, 180), (70, 90, 104)), (.25, .75, (150, 104, 40), (70, 40, 16)), (.75, .75, (90, 60, 40), (30, 20, 14))]:
        r = np.hypot(xx - cx, yy - cy) / .24; dn = (yy - cy) / .24; ang = np.arctan2(yy - cy, xx - cx); m = r < 1.05; ir = .52; w = np.stack([np.full_like(r, 240), np.full_like(r, 233), np.full_like(r, 224)], -1) * (1 - .22 * ss(.62, 1., r))[..., None]; w = w * (1 - .26 * ss(-.05, -.50, dn))[..., None]
        t = np.clip(r / ir, 0, 1); lit = ss(-.25, .45, dn) * ss(1.0, .75, t); fib = .90 + .16 * np.sin(ang * 31 + np.sin(ang * 9) * 2) * t; irc = (np.array(c1)[None, None] * (1 - lit[..., None]) + np.array(c0)[None, None] * lit[..., None]) * fib[..., None]; irc = irc * (1 - .70 * ss(.80, 1., t))[..., None]
        k1 = np.clip((ir - r) / .035, 0, 1)[..., None]; col = w * (1 - k1) + irc * k1; pu = np.clip((.21 - r) / .035, 0, 1)[..., None]; col = col * (1 - pu) + np.array([9, 6, 6]) * pu; im[..., :3] = np.where(m[..., None], col, im[..., :3])
    return im
def hair():
    im = np.zeros((N, N, 4)); x = np.arange(N); fine = rng.random(N); g = lambda s: np.convolve(np.concatenate([rng.random(N)] * 3), np.exp(-np.linspace(-3, 3, s) ** 2) / np.exp(-np.linspace(-3, 3, s) ** 2).sum(), 'same')[N:2 * N]
    a, b, c = g(3), g(17), g(61); lum = .42 + (a - .5) * .9 + (b - .5) * 1.4 + (c - .5) * 1.6; end = .72 + g(9) * .9 - .32; gap = g(13); v = np.linspace(0, 1, N)[:, None]
    wav = np.stack([np.roll(lum, int(6 * np.sin(q * 9))) for q in np.linspace(0, 1, N)]); im[..., :3] = (np.clip(wav * (1 + .18 * np.sin(v * 7)), .12, 1) * 255)[..., None]
    al = np.clip((end[None] - v) / .05, 0, 1) * np.clip(1 - np.clip((v - .15) / .8, 0, 1) * np.clip((gap[None] - .50) * 14, 0, 1), 0, 1) * np.clip((v - .07 * fine[None] - .04 * g(9)[None]) / .09, 0, 1); im[..., 3] = al * 255; return im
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
CELLS = [face('m', brow=(.030, 1.), brow_tilt=-.055, arch=.024), face('m', .45, (.031, 1.), beard=.24, tan=.12, bags=.25), face('m', 1.0, (.026, .85), brow_c=(116, 108, 100), tan=.08, bags=.5, lipa=.4),
         face('f', brow=(.0165, .92), lip=(196, 62, 58), lipa=.80, blush=.13, brow_tilt=.02, arch=.030, shadow=(186, 74, 66), sh=.30), face('c', brow=(.0175, .85), lip=(200, 92, 84), lipa=.55, blush=.20, brow_tilt=.02, arch=.028, sh=.14), eyes(), hair(), misc()]
S = 512; out = Image.new('RGBA', (S * 4, S * 2))
for i, c in enumerate(CELLS): out.paste(Image.fromarray(np.clip(c, 0, 255).astype(np.uint8), 'RGBA').resize((S, S), Image.LANCZOS), (i % 4 * S, i // 4 * S))
out.save(sys.argv[1])
if len(sys.argv) > 2: bg = Image.new('RGBA', out.size, (214, 164, 132, 255)); bg.alpha_composite(out); bg.convert('RGB').resize((1536, 768)).save(sys.argv[2])
