"""頭、眼、睫毛、髮型、鬍鬚、帽與頭巾。"""
import numpy as np, math
from mathutils import Vector
import mh, garment as G
from parts import skin_normals, Part, PAL, one, J, ALLJ, near_W, lathe, sphere, cyl, TAIL
I = mh.IDX; rnd = np.random.default_rng
# 臉部貼圖格（2048×1024，4×2 格；見 paint_faces.py）
CELLS = {'m_young': 0, 'm_mid': 1, 'old': 2, 'female': 3, 'child': 4, 'eyes': 5, 'hair': 6, 'misc': 7}
def cell(uv, name): c = CELLS[name]; uv = np.asarray(uv, float); return np.stack([(c % 4 + np.clip(uv[:, 0], .004, .996)) / 4, (c // 4 + np.clip(uv[:, 1], .004, .996)) / 2], 1)

PROF = __import__('os').environ.get('PROF')
class Head:
    def __init__(s, r, paint='m_young'):
        s.r = r; b = r.b; W = b.W; v = r.v; hw = W[:, [I[n] for n in ('head', 'jaw', 'eye_l', 'eye_r', 'lid_l', 'lid_r')]].sum(1); bf = [mh.FACES[i] for i in mh.group_faces('body')]; s.k = r.k
        sel = [f for f in bf if hw[f].max() >= .5]
        # 去掉口腔內壁：從嘴唇往內、朝後的面
        eye = (r.P['eye_l'] + r.P['eye_r']) / 2; s.eye = eye; hv = np.unique(np.concatenate(sel)); mid = hv[abs(v[hv, 0]) < .004]; fr = mid[v[mid, 2] > r.P['head'][2] + .03]; nose = fr[np.argmax(v[fr, 2] * (v[fr, 1] < eye[1]))]; s.nose = v[nose]
        prof = sorted([(y, max(v[i, 2] for i in fr if abs(v[i, 1] - y) < .0025)) for y in np.unique(v[fr, 1].round(4)) if y < s.nose[1] - .012 and y > s.nose[1] - .075]); ys = np.array([p[0] for p in prof]); zs = np.array([p[1] for p in prof])
        loc = [i for i in range(1, len(ys) - 1) if zs[i] <= zs[i - 1] and zs[i] < zs[i + 1] and ys[i] > s.nose[1] - .05 and ys[i] < s.nose[1] - .018] or [int(np.argmin(abs(ys - (s.nose[1] - .032))))]; s.mouth = np.array([0, ys[loc[-1]], zs[loc[-1]]])
        b2 = [(float(v[i, 1]), float(v[i, 2])) for i in fr if s.nose[1] - .024 < v[i, 1] <= s.nose[1]]; yy = np.arange(s.nose[1] - .022, s.nose[1], .0006); zz = np.interp(yy, *zip(*sorted((y, max(z for y_, z in b2 if abs(y_ - y) < .0012)) for y, _ in b2))); s.nbase = float(np.clip(yy[int(np.argmax(np.gradient(zz)))] - .001, s.nose[1] - .018, s.nose[1] - .004)); PROF and print('nb', round(s.nose[1] - s.nbase, 4), [round(float(q), 4) for q in zz]) # 鼻底：鼻孔的彩繪要對上去
        s.chin = min(v[i, 1] for i in fr if v[i, 2] > s.mouth[2] - .035 and v[i, 1] > s.mouth[1] - .07); s.top = v[hv, 1].max(); s.H = s.top - s.chin; s.C = np.array([0, eye[1] + .10 * s.H, r.P['head'][2] + .012])
        bt = r.tree(v, bf)
        def inner(f): # 嘴巴附近、正前方被別的面擋住 → 口腔內壁
            c = v[f].mean(0)
            if abs(c[1] - s.mouth[1]) > .04 or abs(c[0]) > .035 or c[2] < s.C[2] - .05: return False
            h = bt.ray_cast(Vector(c + [0, 0, .0015]), Vector((0, 0, 1))); return h[0] is not None and h[3] > .002
        sel = [f for f in sel if not inner(f)]; s.hv, s.hf, s.hW, u_ = G.compact(v, sel, W); s.hn = skin_normals(r)[u_]; s.tree = r.tree(s.hv, s.hf); s.paint = paint; s.lash = [mh.FACES[i] for i, g in enumerate(mh.GROUP) if 'eyelashes' in g and r.v[mh.FACES[i], 1].mean() > r.P['eye_l'][1] - .001]; s.hair_seed = 1
    def uv(s, v):
        """以五官為基準的正面圓柱投影：v 0 下巴、.28 嘴、.40 鼻底、.60 眼、.95 髮際。"""
        a = np.degrees(np.arctan2(v[:, 0], v[:, 2] - s.C[2] + .02)); ea = math.degrees(math.atan2(abs(s.r.P['eye_l'][0]), s.eye[2] - s.C[2] + .02)); u = .5 + a / ea * .17
        return np.stack([u, 1 - np.interp(v[:, 1], [s.chin - .02, s.mouth[1], s.nbase, s.eye[1], s.eye[1] + .33 * s.H], [0, .28, .40, .60, .95])], 1)
    def parts(s, ratio=1.0):
        out = [Part(s.hv, s.hf, s.hW, 'skin', 'skin', cell(s.uv(s.hv), s.paint), nrm=s.hn, name='head')]; r = s.r
        for q in 'lr':
            f = [mh.FACES[i] for i in mh.group_faces(f'helper-{q}-eye')]; v, f, w, _ = G.compact(r.v, f, r.b.W); c = r.P['eye_' + q]; rad = np.linalg.norm(v - v.mean(0), axis=1).max(); d = (v - v.mean(0)) / rad
            out.append(Part(v, f, np.tile(one('eye_' + q), (len(v), 1)), 'eye', 'eye', cell(np.stack([.25 + d[:, 0] * .24, .25 - d[:, 1] * .24], 1), 'eyes'), name='eye'))
        v, f, w, _ = G.compact(r.v, s.lash, r.b.W); v = np.array([(lambda q: np.array(q) + (c - np.array(q)) * .42)(s.tree.find_nearest(Vector(c))[0]) for c in v]); out.append(Part(v, f, w, 'hair', 'solid', name='lash'))
        # 唇縫後墊一條深色，張口說話時不會看穿到背景；兩端收尖、貼著唇後，不從嘴角露出來
        x = np.linspace(-.017, .017, 9) * s.k; hh = .0055 * (1 - (x / x[-1]) ** 2 * .85) * s.k; T_ = [s.tree.ray_cast(Vector((float(q), s.mouth[1] - .004 * s.k, .5)), Vector((0, 0, -1)))[0] for q in x]; z = np.array([(t.z if t else s.mouth[2]) - .0075 for t in T_]); v = np.concatenate([np.stack([x, s.mouth[1] + o * hh, z], 1) for o in (1, -1)]); f = [[i, i + 9, i + 10, i + 1] for i in range(8)]; out.append(Part(v, f, np.tile(one('head'), (18, 1)), 'leather', 'solid', name='mouth')); return out

    # ---------- 頭髮 ----------
    def surf(s, d, lift):
        d = d / np.linalg.norm(d); h = s.tree.ray_cast(Vector(s.C + d * .4), Vector(-d)); R = .4 - h[3] if h[0] else .1 * s.k; return s.C + d * (max(R, .075 * s.k) + lift)
    def hairline(s, az):
        """方位角（度，0 為正前）→ 髮際高度。"""
        return s.eye[1] + s.H * float(np.interp(abs(az), [0, 25, 45, 60, 74, 84, 96, 108, 122, 145, 180], [.285, .29, .27, .17, .02, -.06, .10, .03, -.12, -.29, -.34]))
    def az_dir(s, az, y):
        a = math.radians(az); p = np.array([math.sin(a), 0, math.cos(a)]); lo, hi = -1.2, 1.5
        for _ in range(22): # 找出該方位上高度為 y 的方向
            m = (lo + hi) / 2; d = p * math.cos(m) + np.array([0, math.sin(m), 0]); (lo, hi) = (m, hi) if s.surf(d, 0)[1] < y else (lo, m)
        return p * math.cos(lo) + np.array([0, math.sin(lo), 0])
    def cap(s, lift=.005):
        a = np.degrees(np.arctan2(s.hv[:, 0], s.hv[:, 2] - s.C[2])); hl = np.array([s.hairline(x) for x in a]); ear = (abs(s.hv[:, 0]) > np.percentile(abs(s.hv[:, 0]), 97)); in_ = (s.hv[:, 1] > hl - .013) & ~ear; f = [q for q in s.hf if in_[q].all()]; v, f, w, _ = G.compact(s.hv, f, s.hW); n = G.normals(v, f); d = v - s.C; r = np.linalg.norm(d, axis=1)
        v0 = v.copy(); k = np.clip((v[:, 1] - np.array([s.hairline(math.degrees(math.atan2(p[0], p[2] - s.C[2]))) for p in v])) / .03, 0, 1); v = v + n * (lift * (.25 + .75 * k))[:, None]
        el = np.arcsin(np.clip(d[:, 1] / r, -1, 1)); uv = np.stack([.04 + ((np.degrees(np.arctan2(d[:, 0], d[:, 2])) / 360 * 5) % 1) * .4, .3 + .3 * (el / 1.6)], 1)
        return Part(v, f, w, 'hair', 'scalp', cell(np.stack([np.clip(.25 + d[:, 0] * 1.6, .03, .47), np.clip(.5 - d[:, 2] * 2.5, .25, .75)], 1), 'hair'), sway=1 - np.clip((v0[:, 1] - np.array([s.hairline(math.degrees(math.atan2(p[0], p[2] - s.C[2]))) for p in v0]) + .012) / .022, 0, 1), name='cap') # 邊緣疏密交給著色器：sway 在頭皮上是「稀疏度」
    def strand(s, pts, w0, nrm, u=None, taper=(.7, .25), W=None, sway=0.0, v0=0.0, curl=.12):
        """一束髮片：橫向 3 點、中間略拱。貼圖 v 沿長度（末端透明）。"""
        p = np.asarray(pts, float); n = len(p); T = np.gradient(p, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9; N = np.asarray(nrm, float); N = N - (N * T).sum(1, keepdims=True) * T; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9; S = np.cross(T, N); t = np.linspace(0, 1, n)
        w = w0 * np.interp(t, [0, .25, .7, 1], [taper[0], 1, .92, taper[1]])[:, None] / 2; rg = np.stack([p - S * w, p + N * w * curl * 2, p + S * w], 1); v, f = G.tube(rg, closed_u=False); u = s.rng.uniform(0, .75) if u is None else u
        uv = np.stack([np.tile([u, u + .125, u + .25], n), np.repeat(v0 + (1 - v0) * t, 3)], 1); s.S.append((v, f, uv, np.repeat(np.linspace(0, 1, n), 3) * sway, W, np.repeat(N, 3, 0)))
    def flush(s, name='hair'):
        out = []
        if s.S:
            off = 0; V, F, U, Q, WW, NN = [], [], [], [], [], []
            for v, f, uv, sw, W, N in s.S: V.append(v); F += [[i + off for i in q] for q in f]; U.append(uv); Q.append(sw); NN.append(N); WW.append(np.tile(one('head'), (len(v), 1)) if W is None else W); off += len(v)
            out.append(Part(np.concatenate(V), F, np.concatenate(WW), 'hair', 'hair', cell(np.concatenate(U), 'hair'), sway=np.concatenate(Q), nrm=np.concatenate(NN), name=name))
        s.S = []; return out
    def combed(s, target, n=46, layers=2, w=.030, lift=.006, bulge=.010, az=(-180, 180), up=1.0, part=None):
        if s.flat: lift, bulge, layers = .003, .001, 1
        """由髮際往 target 方向梳攏。part：中分／側分時前額先往兩側。"""
        T = np.asarray(target, float); T = T / np.linalg.norm(T)
        for L in range(layers):
            for i in range(n):
                a = az[0] + (az[1] - az[0]) * (i + .5 * L + s.rng.uniform(-.25, .25)) / n; y = s.hairline(a) + s.rng.uniform(-.010, .004) + L * .003
                if 78 < abs(a) < 104: y += .012
                d0 = s.az_dir(a, y); pts = []; ns = []
                for t in np.linspace(0, 1, 9):
                    om = math.acos(np.clip(d0 @ T, -1, 1)); d = (math.sin((1 - t) * om) * d0 + math.sin(t * om) * T) / max(math.sin(om), 1e-4) if om > 1e-3 else T
                    if part and abs(a) < 80: d = d + np.array([np.sign(a or 1) * part * math.sin(math.pi * t) * (1 - abs(a) / 80), 0, 0]); d /= np.linalg.norm(d)
                    pts.append(s.surf(d, lift * min(1, .15 + t * 4) + L * .0025 + bulge * math.sin(math.pi * min(1, t * 1.1)) * up)); ns.append(d)
                s.strand(pts, w * s.k * s.rng.uniform(.85, 1.2), ns, taper=(.55, .55), v0=.0)
        if not s.flat: # 額角細毛：短、細、貼著皮膚，讓髮際由疏到密
            for i in range(110):
                a = s.rng.uniform(-76, 76); y = s.hairline(a) - s.rng.uniform(.002, .015); d0 = s.az_dir(a, y); om = math.acos(np.clip(d0 @ T, -1, 1)); g = s.rng.uniform(.035, .055) / (.1 * om); ds = [(math.sin((1 - t) * om) * d0 + math.sin(t * om) * T) / max(math.sin(om), 1e-4) for t in np.linspace(0, g, 5)]; s.strand([s.surf(d, .0008 + .004 * q) for d, q in zip(ds, np.linspace(0, 1, 5))], .0046 * s.k, ds, taper=(.35, .9), curl=.02)
        if part: # 補滿中分線，免得頭頂露出凹槽
            for i in range(7):
                a = (i / 6 * 2 - 1) * 9; d0 = s.az_dir(a, s.hairline(a)); om = math.acos(np.clip(d0 @ T, -1, 1)); ds = [(math.sin((1 - t) * om) * d0 + math.sin(t * om) * T) / math.sin(om) for t in np.linspace(0, 1, 9)]; s.strand([s.surf(d, lift * min(1, .15 + t * 4) + bulge * .72 * math.sin(math.pi * min(1, t * 1.1))) for d, t in zip(ds, np.linspace(0, 1, 9))], w * s.k, ds, taper=(.55, .55))
    def loose(s, start, dirs, length, w, sway=.8, n=8, W=None, nrm=None, curl=.12, taper=(.7, .25), xlim=None, snap=.09, back=False): # 由起點依方向場往下垂
        p = np.array(start, float)
        for _ in range(12 if back else 0): # 起點要在後腦上；太低時往上找
            h = s.tree.ray_cast(Vector((p[0], p[1], -.6)), Vector((0, 0, 1)))
            if h[0] is not None and h[0][2] < s.C[2] - .055 * s.k: p[2] = h[0][2] - .008; break
            p[1] += .006
        pts = [p.copy()]
        for i in range(1, n):
            d = np.array([np.interp(i / (n - 1), np.linspace(0, 1, len(dirs)), [q[k] for q in dirs]) for k in range(3)]); d /= np.linalg.norm(d); p = p + d * length / (n - 1)
            for tr in (s.tree, getattr(s.r, 'top_tree', None)):
                if back: # 後髮一律停在背後：從正後方往前找表面，不會從喉嚨穿出來
                    h = tr.ray_cast(Vector((p[0], p[1], -.6)), Vector((0, 0, 1))) if tr else (None,)
                    if h[0] is not None and p[2] > h[0][2] - .012: p[2] = h[0][2] - .012 - s.rng.uniform(0, .006)
                    continue
                q = tr.find_nearest(Vector(p)) if tr else (None,)
                if q[0] is not None and (Vector(p) - q[0]).dot(q[1]) < .012 and q[3] < snap: p = np.array(q[0] + q[1] * (.012 + s.rng.uniform(0, .006)))
            if xlim is not None: x = xlim[0] + (xlim[1] - xlim[0]) * i / (n - 1); p[0] = np.clip(p[0], -x, x)
            pts.append(p.copy())
        N = np.tile(nrm if nrm is not None else [0, 0, 1.], (n, 1)); s.strand(pts, w, N, sway=sway, W=W, curl=curl, taper=taper); return np.array(pts)
    def side_locks(s, length=.19, w=.0105, both=True):
        for q in (1, -1) if both else (1,):
            for j in range(2): p = s.surf(s.az_dir(q * (66 + j * 6), s.hairline(66) + .012), .006); s.loose(p, [[q * .25, -.7, .25], [q * .05, -1, .12], [-q * .08, -1, -.02]], (length - j * .03) * s.k, w * s.k, nrm=[q, 0, .5], sway=1.0, snap=.03)
    def bun(s, c, size=(.036, .034, .036), pin=True, band='belt', tilt=0):
        out = []; m, n = 14, 9; v, f = sphere(m, n); a = np.arctan2(v[:, 0], v[:, 2]); v = v * (1 + .05 * np.sin(a * 5 + v[:, 1] * 3.2))[:, None]; uv = np.stack([.05 + (np.tile(np.arange(m), n) / m) * .4, .25 + .5 * np.repeat(np.linspace(0, 1, n), m)], 1)
        R = mh.rot('x', tilt); q = v * np.array(size) * s.k @ R.T + c; out.append(Part(q, f, np.tile(one('head'), (len(q), 1)), 'hair', 'scalp', cell(np.clip(uv, .02, .97), 'hair'), name='bun'))
        if band: v, f = lathe([(.0215, -.006), (.024, -.004), (.024, .006), (.0215, .008)], 14); v = v * s.k @ R.T + np.asarray(c) - R @ np.array([0, size[1] * .92 * s.k, 0]); out.append(Part(v, f, None, band, 'cloth', bone='head'))
        if pin: k = s.k; e = np.array([.074 * k, .012 * k, -.004]); v, f = cyl(np.asarray(c) - e, np.asarray(c) + e, .0032, .0042, 8); out.append(Part(v, f, None, 'wood', 'solid', bone='head', name='pin')); v, f = sphere(8, 6); out.append(Part(v * .007 * k + np.asarray(c) + e, f, None, 'jade' if pin == 'jade' else 'wood', 'solid', bone='head', name='pin'))
        return out
    def beard_base(s, full):
        """貼膚的鬍根：唇上、頦下（或連鬢），由密到疏。"""
        k = s.k; x = abs(s.hv[:, 0]) / k; y = (s.hv[:, 1] - s.mouth[1]) / k; z = s.hv[:, 2] - s.C[2]; sm = lambda a, b, t: np.clip((t - a) / (b - a), 0, 1); front = sm(.0, .03, z)
        up = sm(.0045, .0085, y) * sm(.024, .015, y) * sm(.036, .020, x); low = (s.chin - s.mouth[1]) / k; ch = sm(-.011, -.019, y) * sm(low - .030, low - .012, y)
        dn = ch * (sm(.062, .040, x) if full else sm(.026, .012, x)); side = sm(.022, .036, x) * sm(.075, .055, x) * sm(.018, -.002, y) * sm(low - .020, low, y) if full else 0
        m = np.maximum(np.maximum(up, dn), side) * front; f = [q for q in s.hf if m[q].max() > .02]; v, f, w, u = G.compact(s.hv, f, s.hW); n = G.normals(v, f); d = v - s.C
        return Part(v + n * .0012, f, w, 'hair', 'scalp', cell(np.stack([np.clip(.25 + d[:, 0] * 1.6, .03, .47), np.clip(.5 - d[:, 1] * 2.5, .25, .75)], 1), 'hair'), sway=1 - m[u] * .80, name='stubble')
    def beard(s, length=.10, full=False, must=True, n=84):
        cx = s.mouth; T = s.tree
        for i in range(n if full else n // 2):
            q = (i + .5) / (n if full else n // 2) * 2 - 1; span = .046 if full else .018; x = q * span * s.k; y = s.chin + (.010 + (.040 * abs(q) ** 1.8 if full else .004) + .014 * s.rng.random()) * s.k; # 根部高低錯開，不切成一條直線
            h = T.ray_cast(Vector((x * 1.25, y, .5)), Vector((-x * .5, 0, -1)).normalized())
            if not h[0]: continue
            p = np.array(h[0]) + np.array(h[1]) * .002; L = length * s.k * (1 - .55 * abs(q) ** 1.5) * s.rng.uniform(.62, 1.1); s.loose(p, [[q * .15, -.7, .45], [q * .02, -1, .08], [-q * .15, -1, -.05]], L, .0056 * s.k, n=6, nrm=[q * .8, .1, 1], sway=.5, snap=.016, taper=(.45, .10))
        if must:
            for q in (-1, 1):
                for j in range(26): h = T.ray_cast(Vector((q * (.0025 + j * .00095) * s.k, s.mouth[1] + (.0140 - j * .00022 - .0042 * s.rng.random()) * s.k, .5)), Vector((0, 0, -1))); p = np.array(h[0]) + [0, 0, .001]; s.loose(p, [[q * .95, -.35, .1], [q * .8, -.7, -.1], [q * .35, -1, -.1]], (.014 + .00085 * j) * s.k * s.rng.uniform(.7, 1.15), .0027 * s.k, n=6, nrm=[q * .4, .2, 1], sway=.2, taper=(.55, .08), curl=.05, snap=.016)
    def style(s, kind, seed=3, band='belt', pin=True, flat=False):
        s.flat = flat
        s.rng = rnd(seed); s.S = []; out = [s.cap()]; k = s.k; up = np.array([0, .86, -.52]); crown = s.surf(up, .004)
        if kind in ('topknot', 'hero', 'gu'):
            s.combed(up, n=60, w=.030); c = crown + up / np.linalg.norm(up) * (.029 if kind == 'topknot' else .031) * k; out += s.bun(c, (.036, .037, .035), pin=pin, band=band, tilt=-28)
            if kind != 'topknot': s.side_locks(.17 if kind == 'hero' else .22)
            if kind in ('hero', 'gu'): # 髻後垂下的長髮
                n = 9
                for i in range(20):
                    a = (i / 19 * 2 - 1); L = (.40 if kind == 'hero' else .50) * k * s.rng.uniform(.8, 1.05); st = c + np.array([a * .018, -.01, -.022 - .008 * math.cos(a)]) * k; W = np.zeros((n * 3, len(ALLJ)), np.float32); t = np.repeat(np.linspace(0, 1, n), 3) * 4 - .3
                    for m in range(4): W[:, J[TAIL[m]]] = np.clip(1 - abs(t - m - .2), 0, 1)
                    W[:, J['head']] = np.clip(1 - W.sum(1), 0, 1); W /= W.sum(1, keepdims=True); s.loose(st, [[a * .3, -.2, -1], [a * .25, -1, -.35], [a * .05, -1, .10], [-a * .1, -1, .12]], L, .026 * k, n=n, nrm=[a * .5, .1, -1], sway=.5, W=W)
                s.tail0 = c + np.array([0, -.012, -.03]) * k; s.tailL = (.36 if kind == 'hero' else .46) * k
        elif kind in ('long', 'lu'):
            s.combed(np.array([0, .55, -.84]), n=48, w=.032, part=.22, bulge=.012); c = s.surf(np.array([0, .8, -.6]), .012); out += s.bun(c, (.030, .024, .028), pin='jade', band=None, tilt=-35) if kind == 'long' else s.bun(c + np.array([0, .02, 0]), (.022, .030, .022), pin='jade', band='metal', tilt=-20)
            n = 10; s.side_locks(.19 if kind == 'long' else .30, .012); sp = s.r
            for L in range(2):
                for i in range(18):
                    q = (i + .5 * L) / 17 * 2 - 1; az = 180 + q * 44; yy = s.eye[1] + (.02 - .06 * (1 - abs(q)) - L * .02); d = s.az_dir(az if az < 180 else az - 360, yy); p = s.surf(d, .010 + L * .003)
                    ln = (.46 if kind == 'long' else .62) * k * s.rng.uniform(.88, 1.05); W = np.zeros((n * 3, len(ALLJ)), np.float32); t = np.repeat(np.linspace(0, 1, n), 3) * 4 - .5
                    for m in range(4): W[:, J[TAIL[m]]] = np.clip(1 - abs(t - m - .2), 0, 1)
                    W[:, J['head']] = np.clip(1 - W.sum(1), 0, 1); W /= W.sum(1, keepdims=True); sx = d[0]; s.loose(p, [[sx * .1, -1, -.30], [-sx * .35, -1, -.30], [-sx * .45, -1, -.10], [-sx * .12, -1, .04], [0, -1, .04]], ln, .034 * k, n=n, nrm=[sx * .8, 0, -1], sway=.5, W=W, xlim=(.085 * k, .045 * k), back=True)
            s.tail0 = s.surf(np.array([0, -.1, -1]), .01); s.tailL = (.40 if kind == 'long' else .55) * k
        elif kind == 'buns':
            s.combed(np.array([.75, .55, -.35]), n=22, az=(0, 180), w=.032); s.combed(np.array([-.75, .55, -.35]), n=22, az=(-180, 0), w=.032)
            for q in (1, -1): c = s.surf(np.array([q * .75, .55, -.35]), .016); out += s.bun(c, (.027, .025, .027), pin=False, band='trim', tilt=0)
            s.side_locks(.12)
        elif kind == 'low':
            t = np.array([0, .05, -1.]); s.combed(t, n=46, w=.032, part=.25); c = s.surf(t, .020); out += s.bun(c, (.040, .032, .026), pin=True, band=None)
        if kind == 'none': return out
        return out + s.flush()
    # ---------- 帽 ----------
    def scarf(s, pal='accent', knot=True):
        """包頭巾：貼著顱頂的布，髮際上一指寬，後腦打結垂兩角。"""
        a = np.linspace(0, 360, 36, endpoint=False); rg = []
        for t in np.linspace(0, 1, 9):
            row = []
            for x in a: az = x if x <= 180 else x - 360; y0 = max(s.hairline(az), s.eye[1] + .10 * s.H) + .012; d0 = s.az_dir(az, y0); d = d0 * (1 - t) + np.array([0, 1, -.12]) * t; row.append(s.surf(d, .013 + .003 * math.sin(math.radians(x) * 7 + t * 5) * (1 - t) + .008 * math.sin(math.pi * t) + (.004 if t < .13 else 0)))
            rg.append(row)
        v, f = G.tube(np.array(rg)); out = [Part(v, f, None, pal, 'cloth', bone='head', name='scarf')]
        if knot:
            c = s.surf(np.array([0, .05, -1]), .016); v, f = sphere(10, 7); out.append(Part(v * [.018, .014, .014] + c, f, None, pal, 'cloth', bone='head'))
            for q in (-1, 1): p = np.array([c + np.array([q * .01 + q * t * .035, -.09 * t, -.012 * math.sin(t * 3)]) for t in np.linspace(0, 1, 6)]); v, f = G.ribbon(p, np.tile([q * .3, 0, -1.], (6, 1)), np.linspace(.018, .04, 6), .002); out.append(Part(v, f, None, pal, 'cloth', bone='head', sway=np.repeat(np.linspace(0, 1, 6), 5)))
        return out
    def cap_hat(s, pal='hat'): # 東坡巾式方帽
        c = s.surf(np.array([0, 1, -.1]), 0); y0 = s.eye[1] + .19 * s.H; m = 32; a = np.linspace(0, 2 * np.pi, m, endpoint=False); rg = []; sq = lambda p, r: np.stack([np.sin(a) * r / np.maximum(abs(np.sin(a)) ** p + abs(np.cos(a)) ** p, .01) ** (1 / p), np.cos(a) * r / np.maximum(abs(np.sin(a)) ** p + abs(np.cos(a)) ** p, .01) ** (1 / p)], 1)
        for y, r, p in ((y0, .088, 2.2), (y0 + .004, .093, 2.3), (y0 + .030, .094, 2.6), (y0 + .031, .090, 2.6), (y0 + .075, .083, 4), (y0 + .103, .079, 5), (y0 + .105, .062, 5), (y0 + .100, .001, 5)): q = sq(p, r * s.k); rg.append(np.stack([q[:, 0], np.full(m, y), q[:, 1] * 1.12 + s.C[2] - .004], 1))
        v, f = G.tube(np.array(rg)); return [Part(v, f, None, ['trim' if (i // m) < 2 else pal for i in range(len(f))], 'cloth', bone='head', name='hat')]
    def douli(s, pal='hat', r=.30):
        c = s.surf(np.array([0, 1, -.1]), 0); m = 40; k = s.k; pr = [(.0, .118), (.03, .112), (.10, .072), (.20, .022), (r, -.028), (r + .004, -.034), (r - .004, -.036), (.20, .012), (.10, .060), (.0, .100)]; v, f = lathe([(a * k, b * k) for a, b in pr], m); a = np.arctan2(v[:, 0], v[:, 2]); rr = np.hypot(v[:, 0], v[:, 2]); v[:, 1] += np.sin(a * 20) * .0022 * np.clip(rr / .1, 0, 1); v[:, 1] += np.cos(a * 2) * .008 * np.clip(rr / r, 0, 1) ** 2; R = mh.rot('x', -6); v = v @ R.T + c + np.array([0, .0, -.01]); uv = np.stack([a / (2 * np.pi) * 14, rr / .06], 1)
        out = [Part(v, f, None, pal, 'straw', uv, bone='head', name='hat')]
        for q in (1, -1): # 繫帶貼著鬢角、臉頰繞到下巴底
            top = s.C[1] + (c[1] - s.C[1]) * .72; tt = np.linspace(0, 1, 11); d = [s.az_dir(q * np.interp(t, [0, .55, 1], [80, 62, 4]), np.interp(t, [0, .55, 1], [top, s.mouth[1] - .004, s.chin - .006])) for t in tt]; pp = np.array([s.surf(e, .010 if t < .3 else .005) for e, t in zip(d, tt)]); v, f = G.ribbon(pp, np.array(d), .007, .0015); out.append(Part(v, f, None, 'belt', 'cloth', bone='head'))
        return out
