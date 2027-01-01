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
STY = {'m_young': dict(e=1.26, up=9), 'm_mid': dict(e=1.16, up=5), 'old': dict(e=1.12, up=3), 'female': dict(e=1.34, up=11, jaw=.02, mouth=.08), 'child': dict(e=1.30, up=9, jaw=.05)}
def stylize(r, e=1.2, up=8, back=.72, jaw=0, mouth=0):
    """風格化眼睛：連眼瞼、眼球一起以眼心等比放大並往後收，再把上瞼往上推開。骨頭跟著移。"""
    ss = lambda t: np.clip(t, 0, 1) ** 2 * (3 - 2 * np.clip(t, 0, 1))
    if jaw or mouth: # 下半臉往中線收：臉頰以下漸強，後頸與耳後不動
        ey = r.P['eye_l'][1]; hw = r.b.W[:, [I['head'], I['jaw']]].sum(1); z0 = r.P['head'][2]; y = r.v[:, 1]; low = ss((ey - .004 * r.k - y) / (.075 * r.k)); fr = ss((r.v[:, 2] - z0 + .035 * r.k) / (.07 * r.k)); r.v[:, 0] *= 1 - jaw * low * fr * hw; m = ss((.030 * r.k - abs(r.v[:, 0])) / (.012 * r.k)) * ss(1 - abs(y - ey + .068 * r.k) / (.022 * r.k)) * (r.v[:, 2] > z0 + .05 * r.k); r.v[:, 0] *= 1 - mouth * m * hw
    for q in 'lr':
        ix = np.unique(np.concatenate([mh.FACES[i] for i in mh.group_faces(f'helper-{q}-eye')])); b = r.v[ix]; c = b.mean(0); R = np.linalg.norm(b - c, axis=1).max(); d = r.v - c; n = np.linalg.norm(d, axis=1); near = n < 3.4 * R; k = ss((3.3 * R - n) / (3.3 * R - 1.5 * R)) * near
        el = np.degrees(np.arctan2(d[:, 1], np.maximum(d[:, 2], 1e-5))); lid = np.interp(el, [-4, 14, 30, 62], [0, 1, .85, 0]) * ss((1.75 * R - n) / (.35 * R)) * (d[:, 2] > 0) * up; lid[ix] = 0; a = np.radians(lid); y = d[:, 1] * np.cos(a) + d[:, 2] * np.sin(a); z = d[:, 2] * np.cos(a) - d[:, 1] * np.sin(a); d[:, 1], d[:, 2] = y, z
        mv = np.array([0, 0, -(e - 1) * R * back]); r.v[near] = (c + d * (1 + (e - 1) * k)[:, None] + mv * k[:, None])[near]
        for nm in (f'eye_{q}', f'lid_{q}'): r.b.pos[nm] = r.b.pos[nm] + mv; r.P[nm] = r.P[nm] + mv; r.p0[I[nm]] += mv; r.p1[I[nm]] += mv
class Head:
    def __init__(s, r, paint='m_young'):
        stylize(r, **STY[paint]); s.r = r; b = r.b; W = b.W; v = r.v; hw = W[:, [I[n] for n in ('head', 'jaw', 'eye_l', 'eye_r', 'lid_l', 'lid_r')]].sum(1); bf = [mh.FACES[i] for i in mh.group_faces('body')]; s.k = r.k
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
        out += s.liner()
        # 唇縫後墊一條深色，張口說話時不會看穿到背景；兩端收尖、貼著唇後，不從嘴角露出來
        x = np.linspace(-.017, .017, 9) * s.k; hh = .0055 * (1 - (x / x[-1]) ** 2 * .85) * s.k; T_ = [s.tree.ray_cast(Vector((float(q), s.mouth[1] - .004 * s.k, .5)), Vector((0, 0, -1)))[0] for q in x]; z = np.array([(t.z if t else s.mouth[2]) - .0075 for t in T_]); v = np.concatenate([np.stack([x, s.mouth[1] + o * hh, z], 1) for o in (1, -1)]); f = [[i, i + 9, i + 10, i + 1] for i in range(8)]; out.append(Part(v, f, np.tile(one('head'), (18, 1)), 'leather', 'solid', name='mouth')); return out

    def liner(s):
        """沿真正的眼瞼邊緣長出來的眼線：由眼心往外打光線找瞼緣，內眥細、外眥粗並微微上揚。"""
        out = []; wide, wing = {'female': (4.2, 6), 'child': (3.6, 3), 'm_young': (3.8, 3), 'm_mid': (3.2, 1.5), 'old': (2.6, 0)}[s.paint]; from scipy.spatial import cKDTree; kd = cKDTree(s.hv)
        for q in 'lr':
            ix = np.unique(np.concatenate([mh.FACES[i] for i in mh.group_faces(f'helper-{q}-eye')])); b = s.r.v[ix]; c = b.mean(0); R = np.linalg.norm(b - c, axis=1).max(); sg = 1 if q == 'l' else -1
            D = lambda az, el: Vector((sg * math.sin(math.radians(az)) * math.cos(math.radians(el)), math.sin(math.radians(el)), math.cos(math.radians(az)) * math.cos(math.radians(el)))); C = Vector(c)
            def edge(az, sn): # 由 0 往上（下）掃，第一條被皮膚擋住的光線就是瞼緣
                for e in np.arange(0, 46, .5):
                    h = s.tree.ray_cast(C, D(az, sn * e), 1.9 * R)
                    if h[0] is not None: return sn * e
                return None
            az = np.arange(-62, 63, 2.); U = [edge(x, 1) for x in az]; L = [edge(x, -1) for x in az]; ok = [i for i in range(len(az)) if U[i] is not None and L[i] is not None and U[i] - L[i] > 2.5]
            if len(ok) < 8: print('  眼瞼線：找不到瞼緣', q); continue
            x = az[ok]; fu = np.poly1d(np.polyfit(x, [U[i] for i in ok], 5)); fl = np.poly1d(np.polyfit(x, [L[i] for i in ok], 4)); x0, x1 = x[0] - 1, x[-1] + 1
            def outer(a_, e_): h = s.tree.ray_cast(C + D(a_, e_) * R * 3, -D(a_, e_)); return np.array(h[0]) + np.array(D(a_, e_)) * .0010 * s.k if h[0] is not None else np.array(C + D(a_, e_) * R * 1.12)
            def band(lo, hi, name, pal): # lo、hi：沿 t 的 (方位, 仰角)
                n = len(lo); rows = np.array([[outer(lo[i][0] + (hi[i][0] - lo[i][0]) * j / 3, lo[i][1] + (hi[i][1] - lo[i][1]) * j / 3) for j in range(4)] for i in range(n)]); rows[:, 0] = rows[:, 0] * .5 + np.array([np.array(C + D(*lo[i]) * R * 1.015) for i in range(n)]) * .5; v = rows.reshape(-1, 3); f = [[i * 4 + j, i * 4 + j + 1, i * 4 + j + 5, i * 4 + j + 4] for i in range(n - 1) for j in range(3)]; out.append(Part(v, f, s.hW[kd.query(v)[1]], pal, 'solid', nrm=np.array([list(D(p[0], p[1])) for p in lo for _ in range(4)]), name='lash'))
            t = np.linspace(0, 1, 26); xx = x0 + (x1 - x0) * t; w = wide * np.interp(t, [0, .12, .45, .85, 1], [.18, .50, .85, 1.1, .7]); up = [(a_, float(fu(np.clip(a_, x[0], x[-1]))) - .8) for a_ in xx]; hi = [(a_, e_ + w_) for (a_, e_), w_ in zip(up, w)]
            if wing: # 眼尾：收成一筆尖
                e_ = up[-1][1]; up += [(x1 + wing * .45, e_ + wing * .22), (x1 + wing, e_ + wing * .75)]; hi += [(x1 + wing * .45, e_ + wing * .22 + wide * .45), (x1 + wing, e_ + wing * .75 + .3)]
            band(up, hi, 'up', 'hair' if s.paint != 'old' else 'leather'); xx = x0 + (x1 - x0) * np.linspace(.30, 1, 14); lo = [(a_, float(fl(np.clip(a_, x[0], x[-1]))) + .4) for a_ in xx]; band([(a_, e_ - 1.5 * wide / 6 * (.25 + .75 * i / 13)) for i, (a_, e_) in enumerate(lo)], lo, 'lo', 'leather')
        return out

    # ---------- 頭髮 ----------
    def surf(s, d, lift):
        d = d / np.linalg.norm(d); h = s.tree.ray_cast(Vector(s.C + d * .4), Vector(-d)); R = .4 - h[3] if h[0] else .1 * s.k; return s.C + d * (max(R, .075 * s.k) + lift)
    def hairline(s, az):
        """方位角（度，0 為正前）→ 髮際高度。"""
        x = [0, 14, 30, 46, 58, 68, 76, 84, 96, 108, 122, 145, 180]; y = [.262, .290, .300, .262, .190, .085, .00, -.045, .10, .03, -.12, -.29, -.34]; return s.eye[1] + s.H * float(np.mean([np.interp(min(180, abs(az + o)), x, y) for o in (-5, -2.5, 0, 2.5, 5)]))
    def az_dir(s, az, y):
        a = math.radians(az); p = np.array([math.sin(a), 0, math.cos(a)]); lo, hi = -1.2, 1.5
        for _ in range(22): # 找出該方位上高度為 y 的方向
            m = (lo + hi) / 2; d = p * math.cos(m) + np.array([0, math.sin(m), 0]); (lo, hi) = (m, hi) if s.surf(d, 0)[1] < y else (lo, m)
        return p * math.cos(lo) + np.array([0, math.sin(lo), 0])
    def strand(s, pts, w0, nrm, u=None, taper=(.7, .04), W=None, sway=0.0, v0=0.0, curl=.12):
        """一束髮片：橫向 3 點、中間略拱。貼圖 v 沿長度（末端透明）。"""
        p = np.asarray(pts, float); n = len(p); T = np.gradient(p, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9; N = np.asarray(nrm, float); N = N - (N * T).sum(1, keepdims=True) * T; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9; S = np.cross(T, N); t = np.linspace(0, 1, n)
        w = w0 * np.interp(t, [0, .25, .62, .85, 1], [taper[0], 1, .86, .45, min(taper[1], .06)])[:, None] / 2; rg = np.stack([p - S * w, p + N * w * curl * 2, p + S * w], 1); v, f = G.tube(rg, closed_u=False); u = s.rng.uniform(0, .75) if u is None else u
        uv = np.stack([np.tile([u, u + .125, u + .25], n), np.repeat(.17 + .13 * t, 3)], 1); s.S.append((v, f, uv, np.repeat(np.linspace(0, 1, n), 3) * sway, W, np.repeat(N, 3, 0)))
    def flush(s, name='hair'):
        out = []
        if s.S:
            off = 0; V, F, U, Q, WW, NN = [], [], [], [], [], []
            for v, f, uv, sw, W, N in s.S: V.append(v); F += [[i + off for i in q] for q in f]; U.append(uv); Q.append(sw); NN.append(N); WW.append(np.tile(one('head'), (len(v), 1)) if W is None else W); off += len(v)
            out.append(Part(np.concatenate(V), F, np.concatenate(WW), 'hair', 'hair', cell(np.concatenate(U), 'hair'), sway=np.concatenate(Q), nrm=np.concatenate(NN), name=name))
        s.S = []; return out
    def shell(s, target, az=(-180, 180), part=None, lift=.0105, locks=34, seed=0, half=0):
        """整塊雕塑式的梳髮：由髮際沿大圓往 target 收攏，邊緣貼進皮膚成一條乾淨的線，表面是一綹綹圓脊。"""
        if s.flat: lift = .0035
        T = np.asarray(target, float); T = T / np.linalg.norm(T); m = max(24, int((az[1] - az[0]) / 3.2)); full = az[1] - az[0] > 350; A = np.linspace(az[0], az[1], m, endpoint=not full); N = 17; D0 = [s.az_dir(a, s.hairline(a) + .010 * math.exp(-((abs(a) - 91) / 11) ** 2)) for a in A]
        if half: # 中分：沿髮際走半圈，再沿頭頂正中的髮線繞回來
            D0 = [s.az_dir(a * half, s.hairline(a) + .010 * math.exp(-((a - 91) / 11) ** 2)) for a in np.linspace(0, 180, 34)]; f_, b_ = (math.atan2(q[1], q[2]) for q in (D0[0], D0[-1])); b_ += 2 * math.pi * (b_ < 0); D0 += [np.array([half * .003, math.sin(q), math.cos(q)]) for q in np.linspace(b_, f_, 30)[1:-1]]; m = len(D0); full = True; A = np.linspace(0, 360, m, endpoint=False)
        tt = np.linspace(0, 1, N) ** 1.25; R = np.zeros((N, m)); DD = np.zeros((N, m, 3)); g = np.random.default_rng(seed + 5); ph = np.interp(np.arange(m), np.linspace(0, m, locks + 1), np.arange(locks + 1) + np.concatenate([[0], g.uniform(-.28, .28, locks - 1), [0]]))
        for j, a in enumerate(A):
            d0 = D0[j]; om = math.acos(np.clip(d0 @ T, -1, 1))
            for i, t in enumerate(tt):
                d = (math.sin((1 - t) * om) * d0 + math.sin(t * om) * T) / max(math.sin(om), 1e-4) if om > 1e-3 else T
                if part and not half and abs(a) < 90: d = d + np.array([np.clip(a / 9, -1, 1) * part * math.sin(math.pi * t) * (1 - abs(a) / 90), 0, 0]); d = d / np.linalg.norm(d)
                DD[i, j] = d; R[i, j] = np.linalg.norm(s.surf(d, 0) - s.C)
        for i in range(N): # 耳朵不算頭形
            pad = np.pad(R[i], 9, mode='wrap' if full else 'edge'); med = np.array([np.median(pad[j:j + 19]) for j in range(m)]) + .003; R[i] = np.where(abs(DD[i, :, 0]) > (.62 if half else 0), np.minimum(R[i], med), R[i])
        for i in range(1, N): R[i] = np.maximum(R[i], R[i - 1] * 0 + .068 * s.k)
        rid = abs(np.sin(np.pi * ph)) ** .55; pt = 1 - (.75 * np.exp(-(A / 3.4) ** 2) if part and not half else 0); rg = []
        for i, t in enumerate(tt): h = lift * s.k * np.interp(t, [0, .04, .14, .5, .85, 1], [-.12, .22, .72, 1.08, 1.0, .9]); am = .0034 * s.k * np.interp(t, [0, .10, .4, .9, 1], [0, .45, 1, .85, .7]) * (.4 if s.flat else 1); rg.append(s.C + DD[i] * (R[i] + h * pt + am * (rid - .6))[:, None])
        rg = np.array(rg); v, f = G.tube(rg, closed_u=full); f = [q for q in f]; c = v[np.array([q[0] for q in f])]; nn = G.normals(v, f)
        if ((v - s.C) * nn).sum(1).mean() < 0: f = [q[::-1] for q in f]; nn = -nn
        tri = lambda x: 1 - abs((x % 2) - 1); uv = np.stack([.03 + .94 * np.tile(tri((A - az[0]) / 60), N), np.repeat(.16 + .14 * tt, m)], 1)
        s.fuzz(D0, T, m, full); return Part(v, f, np.tile(one('head'), (len(v), 1)), 'hair', 'scalp', cell(uv, 'hair'), nrm=nn, name='shell')
    def fuzz(s, D0, T, m, full):
        """髮際絨髮：貼著皮膚的一圈薄帶，從髮殼底下往外由密到疏（濃淡寫在 sway，由著色器畫成一根根）。"""
        rows = ((.16, 0.), (.05, .12), (-.02, .45), (-.075, .80), (-.12, 1.)); R = np.zeros((len(rows), m)); DD = np.zeros((len(rows), m, 3))
        for j, d0 in enumerate(D0):
            e = T - d0 * (T @ d0); e /= np.linalg.norm(e) + 1e-9
            for i, (a, _) in enumerate(rows): d = d0 * math.cos(a) + e * math.sin(a); DD[i, j] = d; R[i, j] = np.linalg.norm(s.surf(d, 0) - s.C)
        for i in range(len(rows)): pad = np.pad(R[i], 7, mode='wrap' if full else 'edge'); R[i] = np.minimum(R[i], np.array([np.median(pad[j:j + 15]) for j in range(m)]) + .002)
        v, f = G.tube(s.C + DD * (R + np.array([.0022, .0018, .0013, .0011, .0009])[:, None])[..., None], closed_u=full); nn = G.normals(v, f)
        if ((v - s.C) * nn).sum(1).mean() < 0: f = [q[::-1] for q in f]; nn = -nn
        uv = np.stack([np.tile(.03 + .94 * abs(((np.arange(m) / 9.) % 2) - 1), len(rows)), np.full(len(v), .20)], 1); s.fz = getattr(s, 'fz', []) + [Part(v, f, np.tile(one('head'), (len(v), 1)), 'hair', 'scalp', cell(uv, 'hair'), sway=np.repeat([q[1] for q in rows], m), nrm=nn, name='fuzz')]
    def lock(s, pts, w, nrm, th=.45, root=.35, u=None):
        """一綹實心的毛：扁橢圓截面、兩頭收尖，像毛筆尖。"""
        p = np.asarray(pts, float); n = len(p); T = np.gradient(p, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9; Nn = np.tile(np.asarray(nrm, float), (n, 1)); Nn = Nn - (Nn * T).sum(1, keepdims=True) * T; Nn /= np.linalg.norm(Nn, axis=1, keepdims=True) + 1e-9; S = np.cross(T, Nn); t = np.linspace(0, 1, n); r = w * np.interp(t, [0, .22, .55, .82, 1], [root, 1, .82, .42, .02]) / 2; a = np.linspace(0, 2 * np.pi, 8, endpoint=False)
        rg = np.stack([p + S * (r * math.cos(x))[:, None] + Nn * (r * th * math.sin(x))[:, None] for x in a], 1); v, f = G.tube(rg); nn = G.normals(v, f); ct = np.repeat(p, 8, 0)
        if ((v - ct) * nn).sum(1).mean() < 0: f = [q[::-1] for q in f]; nn = -nn
        u = s.rng.uniform(0, .7) if u is None else u; s.S.append((v, f, np.stack([np.tile(u + .22 * (1 - abs(np.linspace(-1, 1, 8))), n), np.repeat(.17 + .13 * t, 8)], 1), np.zeros(len(v)), None, nn))
    def loose(s, start, dirs, length, w, sway=.8, n=8, W=None, nrm=None, curl=.12, taper=(.7, .04), xlim=None, snap=.09, back=False, raw=False): # 由起點依方向場往下垂
        p = np.array(start, float)
        for i in range(24 if back else 0): # 起點要在後腦上；太低時往上找，太靠側邊時往中間收（只往上找會一路爬到頭頂，髮片就懸空）
            h = s.tree.ray_cast(Vector((p[0], p[1], -.6)), Vector((0, 0, 1)))
            if h[0] is not None and h[0][2] < s.C[2] - .055 * s.k: p[2] = h[0][2] - .006; break
            if i % 4 == 3: p[1] += .006
            else: p[0] *= .95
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
        if raw: return np.array(pts)
        N = np.tile(nrm if nrm is not None else [0, 0, 1.], (n, 1)); s.strand(pts, w, N, sway=sway, W=W, curl=curl, taper=taper); return np.array(pts)
    def side_locks(s, length=.19, w=.0125, both=True):
        for q in (1, -1) if both else (1,):
            for j, (L, ww) in enumerate(((1, 1), (.72, .7))): p = s.surf(s.az_dir(q * (65 + j * 5), s.hairline(66) + .014), .005); s.loose(p, [[q * .25, -.7, .25], [q * .05, -1, .12], [-q * .08, -1, -.02]], length * L * s.k, w * ww * s.k, nrm=[q, 0, .5], sway=1.0, snap=.03)
    def bun(s, c, size=(.036, .034, .036), pin=True, band='belt', tilt=0):
        out = []; m, n = 14, 9; v, f = sphere(m, n); a = np.arctan2(v[:, 0], v[:, 2]); v = v * (1 + .05 * np.sin(a * 5 + v[:, 1] * 3.2))[:, None]; uv = np.stack([.05 + (np.tile(np.arange(m), n) / m) * .4, .25 + .5 * np.repeat(np.linspace(0, 1, n), m)], 1)
        R = mh.rot('x', tilt); q = v * np.array(size) * s.k @ R.T + c; out.append(Part(q, f, np.tile(one('head'), (len(q), 1)), 'hair', 'scalp', cell(np.clip(uv, .02, .97), 'hair'), name='bun'))
        if band: v, f = lathe([(.0215, -.006), (.024, -.004), (.024, .006), (.0215, .008)], 14); v = v * s.k @ R.T + np.asarray(c) - R @ np.array([0, size[1] * .92 * s.k, 0]); out.append(Part(v, f, None, band, 'cloth', bone='head'))
        if pin: k = s.k; e = np.array([.074 * k, .012 * k, -.004]); v, f = cyl(np.asarray(c) - e, np.asarray(c) + e, .0032, .0042, 8); out.append(Part(v, f, None, 'wood', 'solid', bone='head', name='pin')); v, f = sphere(8, 6); out.append(Part(v * .007 * k + np.asarray(c) + e, f, None, 'jade' if pin == 'jade' else 'wood', 'solid', bone='head', name='pin'))
        return out
    def beard_shell(s, L, skin, cz, top, m=61, locks=15):
        """連鬢長鬚：上緣沿唇下、嘴角、臉頰到鬢邊，貼著下頜往下長，離開皮膚後往中線收，下緣分成幾個筆尖。"""
        k = s.k; Q = np.linspace(-1, 1, m); ph = np.interp(np.arange(m), np.linspace(0, m - 1, locks + 1), np.arange(locks + 1) + np.concatenate([[0], s.rng.uniform(-.22, .22, locks - 1), [0]])); rid = abs(np.sin(np.pi * ph)) ** .6; N1, N2 = 8, 11; rg = np.zeros((N1 + N2, m, 3)); ln = np.array([s.rng.uniform(.86, 1.04) for _ in range(locks + 1)])[np.minimum(ph.astype(int), locks)]
        for j, q in enumerate(Q):
            a = abs(q); xt = q * .0600 * k * (1 if a > .5 else .94); yt = s.mouth[1] + k * float(np.interp(a, [0, .22, .40, .52, .70, .86, 1], [-.0150, -.0125, -.0040, .0045, .0110, .0230, .0400])); yj = s.chin + (.003 + .050 * a ** 2.0) * k; xj = q * .0540 * k; last = None
            for i in range(N1):
                t = i / (N1 - 1); x = xt + (xj - xt) * t; y = yt + (min(yj, yt - .004 * k) - yt) * t; p = skin(x, y, .5 if a < .7 else 1.1, 0)
                if p is None: p = last if last is not None else np.array([x, y, cz - .06 * k * a * a])
                last = p; o = p - s.C; o[1] *= .4; o /= np.linalg.norm(o); rg[i, j] = p + o * k * (-.0010 + .0085 * np.sin(t * np.pi / 2) ** 1.2 * (1 - .55 * a ** 2) + .0022 * (rid[j] - .5) * min(1, t * 2.5))
            p0 = rg[N1 - 1, j]; l = L * ln[j] * (1 - .66 * a ** 1.35) * (.80 + .20 * rid[j]); tip = np.array([p0[0] * max(.22, .62 - 2.2 * L * a), p0[1] - l, cz - (.004 + .050 * a * a) * k - .05 * l]); mid = p0 * .52 + tip * .48 + np.array([0, .06 * l, (.010 + .12 * l) * (1 - a)])
            for i in range(N2): t = (i + 1) / N2; c = (1 - t) ** 2 * p0 + 2 * t * (1 - t) * mid + t ** 2 * tip; o = np.array([np.sign(q) * a * .6, 0, 1.]); rg[N1 + i, j] = c + o * k * .0030 * (rid[j] - .5) * (1 - t * .6)
        if top:
            for i in range(N1 + 1, N1 + N2):
                for j in range(m):
                    h = top.ray_cast(Vector((rg[i, j, 0], rg[i, j, 1], .6)), Vector((0, 0, -1)))
                    if h[0] is not None and rg[i, j, 2] < h[0][2] + .010: rg[i, j, 2] = h[0][2] + .010 + .002 * rid[j]
        for _ in range(2): rg[1:-1, 1:-1, 2] = rg[1:-1, 1:-1, 2] * .6 + (rg[:-2, 1:-1, 2] + rg[2:, 1:-1, 2]) * .2
        v, f = G.tube(rg, closed_u=False); nn = G.normals(v, f)
        if nn[:, 2].mean() < 0: f = [q[::-1] for q in f]; nn = -nn
        tri = lambda x: 1 - abs((x % 2) - 1); s.S.append((v, f, np.stack([.03 + .94 * np.tile(tri(ph * .33), N1 + N2), np.repeat(np.linspace(.17, .30, N1 + N2), m)], 1), np.zeros(len(v)), None, nn))
    def beard(s, length=.10, full=False, must=True):
        """鬚：由下巴（或整條下頜）長出、往中線收攏的一束筆鋒；八字鬚是左右各一筆加一小筆。"""
        T = s.tree; k = s.k; top = getattr(s.r, 'top_tree', None); L = max(length, .030) * k
        def skin(x, y, az=.5, up=.0008): h = T.ray_cast(Vector((x * 1.25, y, .5)), Vector((-x * az, 0, -1)).normalized()); return None if h[0] is None else np.array(h[0]) + np.array(h[1]) * up
        cz = skin(0, s.chin + .012 * k)[2]
        if full: s.beard_shell(L, skin, cz, top)
        rows = [] if full or length <= 0 else [(8, .0150, .001, 1.0, .0090), (7, .0125, .0065, .90, .0085), (4, .0070, .0115, .78, .0070)]
        for n, span, dy, ll, w in rows:
            for i in range(n):
                q = i / (n - 1) * 2 - 1 + s.rng.uniform(-.04, .04); aq = min(1, abs(q)); p0 = skin(q * span * k, s.chin + (.004 + dy + (.046 * aq ** 1.9 if full else .002 * aq)) * k)
                if p0 is None: continue
                l = L * ll * (1 - (.60 if full else .30) * aq ** 1.7) * s.rng.uniform(.93, 1.05); tip = np.array([p0[0] * (.42 if full else .30) * max(.35, 1 - L / k * 1.6), min(p0[1] - .010 * k, s.chin + (.010 + .030 * aq ** 2 if full else .004) * k - l), cz - (.030 * aq if full else .004) * k - .06 * l]); mid = p0 * .55 + tip * .45 + np.array([0, .10 * l, (.012 + .10 * l) * (1 - .5 * aq)]); t = np.linspace(0, 1, 9)[:, None]; c = (1 - t) ** 2 * p0 + 2 * t * (1 - t) * mid + t ** 2 * tip
                if top: # 長鬚落在衣襟上，不插進去
                    for m in range(3, 9):
                        h = top.ray_cast(Vector((c[m, 0], c[m, 1], .6)), Vector((0, 0, -1)))
                        if h[0] is not None and c[m, 2] < h[0][2] + .010: c[m, 2] = h[0][2] + .010
                    c[2:-1] = c[2:-1] * .5 + (c[1:-2] + c[3:]) * .25
                s.lock(c, w * k * s.rng.uniform(.95, 1.1), [q * .8, .1, 1], root=.24, th=.55)
        if must:
            for q in (-1, 1):
                for x0, x1, y0, drop, w in ((.0020, .0225, .0104, .0060, .0105), (.0030, .0165, .0074, .0040, .0070)) if must == 'brush' else ((.0026, .0295, .0112, .0215, .0078), (.0050, .0215, .0092, .0125, .0050)):
                    t = np.linspace(0, 1, 11); x = x0 + (x1 - x0) * t ** .92; y = y0 + .0016 * np.sin(np.pi * np.minimum(1, t * 1.6)) - drop * t ** 2.1; P_ = [skin(q * a * k, s.mouth[1] + b_ * k, .2, 0) for a, b_ in zip(x, y)]; z = np.poly1d(np.polyfit(t[:9], [p[2] for p in P_[:9]], 3))(np.minimum(t, .86)) + (.0024 + .0010 * t) * k; s.lock(np.stack([q * x * k, s.mouth[1] + y * k, z], 1), w * k, [q * .35, .1, 1], th=.40, root=.42)
    def style(s, kind, seed=3, band='belt', pin=True, flat=False):
        s.flat = flat
        s.rng = rnd(seed); s.S = []; out = []; k = s.k; up = np.array([0, .86, -.52]); crown = s.surf(up, .004)
        if kind in ('topknot', 'hero', 'gu'):
            out.append(s.shell(up, seed=seed)); c = crown + up / np.linalg.norm(up) * (.029 if kind == 'topknot' else .031) * k; out += s.bun(c, (.036, .037, .035), pin=pin, band=band, tilt=-28)
            if kind != 'topknot': s.side_locks(.17 if kind == 'hero' else .22)
            if kind in ('hero', 'gu'): # 髻後垂下的長髮
                n = 9
                for i in range(20):
                    a = (i / 19 * 2 - 1); L = (.40 if kind == 'hero' else .50) * k * s.rng.uniform(.8, 1.05); st = c + np.array([a * .018, -.01, -.022 - .008 * math.cos(a)]) * k; W = np.zeros((n * 3, len(ALLJ)), np.float32); t = np.repeat(np.linspace(0, 1, n), 3) * 4 - .3
                    for m in range(4): W[:, J[TAIL[m]]] = np.clip(1 - abs(t - m - .2), 0, 1)
                    W[:, J['head']] = np.clip(1 - W.sum(1), 0, 1); W /= W.sum(1, keepdims=True); s.loose(st, [[a * .3, -.2, -1], [a * .25, -1, -.35], [a * .05, -1, .10], [-a * .1, -1, .12]], L, .026 * k, n=n, nrm=[a * .5, .1, -1], sway=.5, W=W)
                s.tail0 = c + np.array([0, -.012, -.03]) * k; s.tailL = (.36 if kind == 'hero' else .46) * k
        elif kind in ('long', 'lu'):
            out.append(s.shell(np.array([0, .55, -.84]), part=.22, seed=seed)); c = s.surf(np.array([0, .8, -.6]), .012); out += s.bun(c, (.030, .024, .028), pin='jade', band=None, tilt=-35) if kind == 'long' else s.bun(c + np.array([0, .02, 0]), (.022, .030, .022), pin='jade', band='metal', tilt=-20)
            n = 10; s.side_locks(.19 if kind == 'long' else .30, .012); sp = s.r
            for L in range(2):
                for i in range(18):
                    q = (i + .5 * L) / 17 * 2 - 1; az = 180 + q * 44; yy = s.eye[1] + (.02 - .06 * (1 - abs(q)) - L * .02); d = s.az_dir(az if az < 180 else az - 360, yy); p = s.surf(d, .010 + L * .003)
                    ln = (.46 if kind == 'long' else .62) * k * s.rng.uniform(.88, 1.05); W = np.zeros((n * 3, len(ALLJ)), np.float32); t = np.repeat(np.linspace(0, 1, n), 3) * 4 - .5
                    for m in range(4): W[:, J[TAIL[m]]] = np.clip(1 - abs(t - m - .2), 0, 1)
                    W[:, J['head']] = np.clip(1 - W.sum(1), 0, 1); W /= W.sum(1, keepdims=True); sx = d[0]; s.loose(p, [[sx * .1, -1, -.30], [-sx * .35, -1, -.30], [-sx * .45, -1, -.10], [-sx * .12, -1, .04], [0, -1, .04]], ln, .034 * k, n=n, nrm=[sx * .8, 0, -1], sway=.5, W=W, xlim=(.085 * k, .045 * k), back=True)
            s.tail0 = s.surf(np.array([0, -.1, -1]), .01); s.tailL = (.40 if kind == 'long' else .55) * k
        elif kind == 'buns':
            out += [s.shell(np.array([.75, .55, -.35]), half=1, locks=26, seed=seed), s.shell(np.array([-.75, .55, -.35]), half=-1, locks=26, seed=seed + 1)]
            for q in (1, -1): c = s.surf(np.array([q * .75, .55, -.35]), .016); out += s.bun(c, (.027, .025, .027), pin=False, band='trim', tilt=0)
            s.side_locks(.12)
        elif kind == 'low':
            t = np.array([0, .05, -1.]); out.append(s.shell(t, part=.25, seed=seed)); c = s.surf(t, .020); out += s.bun(c, (.040, .032, .026), pin=True, band=None)
        if kind == 'none': return out
        return out + getattr(s, 'fz', []) + s.flush()
    # ---------- 帽 ----------
    def scarf(s, pal='accent', knot=True, low=0):
        """包頭巾：貼著顱頂的布，髮際上一指寬，後腦打結垂兩角。low：往額頭壓低多少（頭高的比例），老人家的包法。"""
        a = np.linspace(0, 360, 36, endpoint=False); rg = []
        for t in np.linspace(0, 1, 9):
            row = []
            for x in a: az = x if x <= 180 else x - 360; y0 = max(s.hairline(az) - low * s.H * max(0, 1 - abs(az) / 100), s.eye[1] + .10 * s.H) + .012; d0 = s.az_dir(az, y0); d = d0 * (1 - t) + np.array([0, 1, -.12]) * t; row.append(s.surf(d, .013 + .003 * math.sin(math.radians(x) * 7 + t * 5) * (1 - t) + .008 * math.sin(math.pi * t) + (.004 if t < .13 else 0)))
            rg.append(row)
        v, f = G.tube(np.array(rg)); out = [Part(v, f, None, pal, 'cloth', bone='head', name='scarf')]
        if knot:
            c = s.surf(np.array([0, .05, -1]), .016); v, f = sphere(10, 7); out.append(Part(v * [.018, .014, .014] + c, f, None, pal, 'cloth', bone='head'))
            for q in (-1, 1): p = np.array([c + np.array([q * .01 + q * t * .035, -.09 * t, -.012 * math.sin(t * 3)]) for t in np.linspace(0, 1, 6)]); v, f = G.ribbon(p, np.tile([q * .3, 0, -1.], (6, 1)), np.linspace(.018, .04, 6), .002); out.append(Part(v, f, None, pal, 'cloth', bone='head', sway=np.repeat(np.linspace(0, 1, 6), 5)))
        return out
    def blindfold(s, pal='under'):
        """蒙眼布：橫過眼窩的一條布，繞到腦後打結垂兩端。布是繃直的，眼窩與鼻梁兩側不凹進去。"""
        k = s.k; az = np.linspace(0, 360, 48, endpoint=False); T_ = np.linspace(-1, 1, 6); g = []
        for t in T_:
            row = []
            for x in az: a = x if x <= 180 else x - 360; y = s.eye[1] + (.022 * t * float(np.interp(abs(a), [0, 60, 90, 180], [1, .9, .62, .8])) + float(np.interp(abs(a), [0, 42, 78, 108, 180], [0, .004, .040, .040, .012]))) * k; row.append(s.surf(s.az_dir(a, y), 0))
            g.append(row)
        g = np.array(g); d = g - s.C; r = np.linalg.norm(d[..., [0, 2]], axis=2); r = np.minimum(r, np.median([np.roll(r, i, 1) for i in range(-4, 5)], axis=0) + .002 * k) # 耳朵不算頭形
        for _ in range(5): r = np.maximum(r, (np.roll(r, 2, 1) + np.roll(r, -2, 1)) / 2 * .999)
        r = (r + np.roll(r, 1, 1) + np.roll(r, -1, 1)) / 3
        q = np.degrees(np.arctan2(d[..., 0], d[..., 2])); lift = (.0055 + .0075 * np.clip((abs(q) - 55) / 30, 0, 1) + .0022 * (1 - T_[:, None] ** 2) + .0010 * np.sin(np.radians(q) * 9 + T_[:, None] * 3)) * k; a = np.arctan2(d[..., 0], d[..., 2])
        g[..., 0] = s.C[0] + np.sin(a) * (r + lift); g[..., 2] = s.C[2] + np.cos(a) * (r + lift); v, f = G.tube(g); f = [z if np.dot(np.cross(v[z[1]] - v[z[0]], v[z[2]] - v[z[0]]), v[z[0]] - s.C) > 0 else z[::-1] for z in f]; out = [Part(v, f, None, pal, 'cloth', bone='head', name='blind')]
        c = g[2, 24] + np.array([0, 0, -.004]); v, f = sphere(10, 7); out.append(Part(v * [.017, .013, .012] + c, f, None, pal, 'cloth', bone='head'))
        for z in (-1, 1): p = np.array([c + np.array([z * .008 + z * t * .040, -.15 * t, -.010 * math.sin(t * 3)]) for t in np.linspace(0, 1, 7)]); v, f = G.ribbon(p, np.tile([z * .3, 0, -1.], (7, 1)), np.linspace(.016, .030, 7), .002); out.append(Part(v, f, None, pal, 'cloth', bone='head', sway=np.repeat(np.linspace(0, 1, 7), 5)))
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
