"""組裝角色並輸出 GLB。用法：python build.py <輸出資料夾> [角色…] [--preview 圖檔]"""
import sys, os, numpy as np, math
sys.path.insert(0, os.path.dirname(__file__))
import mh, garment as G, parts as T, head as H, glb, preview as PV
from parts import PAL, KIND, ALLJ, J, Part, SKIRT, TAIL, SK_N, SK_S
from mathutils import Vector, bvhtree
mac = mh.macro

def E(**k): # 臉型微調的簡寫
    m = {'jaw': 'chin/chin-width', 'eye': 'eyes/*-eye-scale', 'nose_w': 'nose/nose-scale-horiz', 'nose_l': 'nose/nose-scale-vert', 'lips': 'mouth/mouth-scale-vert', 'mouth': 'mouth/mouth-scale-horiz', 'chin': 'chin/chin-height', 'cheek': 'cheek/*-cheek-bones', 'hollow': 'cheek/*-cheek-volume', 'ear': 'ears/*-ear-scale', 'eye_h': 'eyes/*-eye-height2', 'bridge': 'nose/nose-hump', 'tip': 'nose/nose-point-width', 'nvol': 'nose/nose-volume', 'flare': 'nose/nose-flaring', 'fore': 'forehead/forehead-scale-vert', 'bag': 'eyes/*-eye-bag', 'dbl': 'neck/neck-double', 'prom': 'chin/chin-prominent', 'upper': 'mouth/mouth-upperlip-volume', 'lower': 'mouth/mouth-lowerlip-volume', 'tall': 'head/head-scale-vert', 'fat': 'head/head-fat'}
    ud = {'slant': 'eyes/*-eye-corner2', 'smile': 'mouth/mouth-angles', 'ntip': 'nose/nose-point', 'browy': 'eyebrows/eyebrows-trans', 'fold': 'eyes/*-eye-eyefold'}
    out = {}
    for n, v in k.items():
        if n in ud: out[f'{ud[n]}-{"up" if v > 0 else "down"}'] = abs(v)
        elif n in m: out[f'{m[n]}-{"incr" if v > 0 else "decr"}'] = abs(v)
        else: out[f'head/head-{n}'] = v # 頭形：round、square、oval、diamond、rectangular、triangular、invertedtriangular
    return out

def assemble(rig, parts, ao=True):
    """零件清單（A 姿勢）→ 網格陣列（T 姿勢），並烘頂點 AO。"""
    V, F, N, W, U, PL, KD, SW, NM = [], [], [], [], [], [], [], [], []; off = 0; tv, tf = [], []; o2 = 0
    for p in parts:
        tv.append(p.v); tf += [[i + o2 for i in q] for q in p.f]; o2 += len(p.v)
        n = p.nrm if p.nrm is not None else G.normals(p.v, p.f); groups = {}
        for q, c, kd in zip(p.f, p.pal, p.kind): groups.setdefault((c, kd), []).append(q)
        for (c, kd), fs in groups.items():
            u = np.unique(np.concatenate([np.array(q) for q in fs])); m = -np.ones(len(p.v), int); m[u] = np.arange(len(u)) + off
            for q in fs: a = m[q]; F += [[a[0], a[1], a[2]]] + ([[a[0], a[2], a[3]]] if len(a) > 3 else [])
            V.append(p.v[u]); N.append(n[u]); W.append(p.W[u]); U.append(p.uv[u]); SW.append(p.sway[u]); PL.append(np.full(len(u), PAL[c])); KD.append(np.full(len(u), KIND[kd])); off += len(u)
    V, N, W, U = map(np.concatenate, (V, N, W, U)); SW, PL, KD = map(np.concatenate, (SW, PL, KD)); F = np.array(F); tv = np.concatenate(tv)
    A = np.ones(len(V))
    if ao and not os.environ.get('FAST'):
        t = bvhtree.BVHTree.FromPolygons([Vector(p) for p in tv], tf); k = 36; g = (1 + 5 ** .5) / 2; i = np.arange(k); z = np.sqrt(1 - (i + .5) / k); rr = np.sqrt(1 - z * z); ph = 2 * np.pi * i / g; D = np.stack([rr * np.cos(ph), rr * np.sin(ph), z], 1)
        for vi in range(len(V)):
            n = N[vi]; a = np.array([1., 0, 0]) if abs(n[0]) < .8 else np.array([0, 1., 0]); x = np.cross(a, n); x /= np.linalg.norm(x) + 1e-9; y = np.cross(n, x); s = 0; o = Vector(V[vi] + n * .003)
            for d in D:
                h = t.ray_cast(o, Vector(x * d[0] + y * d[1] + n * d[2]), .16)
                if h[0]: s += 1 - (h[3] / .16) ** .7 * .9
            A[vi] = max({KIND['eye']: .82, KIND['hair']: .52}.get(KD[vi], .12), 1 - s / k * 1.05)
    # 反蒙皮回 T-pose
    nj = len(mh.ALL); w = W[:, :nj]; ex = W[:, nj:].sum(1); R, p0, p1 = rig.R, rig.p0, rig.p1; tr = p1 - np.einsum('jab,jb->ja', R, p0); M = np.einsum('vj,jab->vab', w, R) + ex[:, None, None] * np.eye(3); t = w @ tr; Mi = np.linalg.inv(M); VT = np.einsum('vab,vb->va', Mi, V - t); NT = np.einsum('vba,vb->va', M, N); NT /= np.linalg.norm(NT, axis=1, keepdims=True) + 1e-9
    o = np.argsort(-W, axis=1)[:, :4]; ww = np.take_along_axis(W, o, 1); ww /= ww.sum(1, keepdims=True) + 1e-9
    col = np.stack([PL * 16 + 8, np.round(A * 255), KD * 16 + 8, np.round(np.clip(SW, 0, 1) * 255)], 1).clip(0, 255)
    return dict(pos=VT, nrm=NT, uv=U, col=col, joints=o, weights=ww, idx=F, _posed=V, _n=N, _pal=PL, _kind=KD, _ao=A)

def skeleton(rig, hd=None):
    b = rig.b; R = {n: mh.REST_R[n] for n in mh.ALL}; P = {n: b.pos[n] for n in mh.ALL}; par = dict(mh.PARENT)
    for k in range(SK_N):
        for i in range(SK_S): n = f'skirt_{k}_{i}'; par[n] = f'skirt_{k}_{i - 1}' if i else 'pelvis'; R[n] = np.eye(3); P[n] = rig.skirt_pos.get((k, i), b.pos['pelvis'])
    t0 = getattr(hd, 'tail0', None); L = getattr(hd, 'tailL', .3)
    for i, n in enumerate(TAIL): par[n] = TAIL[i - 1] if i else 'head'; R[n] = np.eye(3); P[n] = (t0 + np.array([0, -L * i / 4, -.03 * i]) if t0 is not None else b.pos['head'])
    return ALLJ, par, R, P

# ---------- 服裝 ----------
def finish(r, a, low, collar, inner, beltw, tails, plaque=None):
    """領緣、腰封與束腰的共同收尾。"""
    r.front = [r.tree(p.v, p.f) for p in low[:1]]; out = [a] + low + T.collars(r, collar, inner) + r.extra; b = T.belt(r, beltw, tails=tails, plaque=plaque); T.cinch(r, out, beltw * r.k); return out + b
UNDER = dict(gather=.13, wrap=False, loose=.018, low=.05, frames=20)
def robe(r, wide=1.7, droop=.05, hem=.10, r_hem=(.31, .27), collar=.052, beltw=.075, tails=.42, plaque=None, pleat=(9, .05), split=False, cuff=0, pal2='main', trim=.045, tc=.05, inner=True, bracer=None, pants=None):
    a = T.top(r, flare=wide, droop=droop, loose=.016, hem=.10, trim_cuff=tc, cuff=cuff, bracer=bracer); low = []; pants = pants or UNDER # 袍底一定要有褲管：弓步、轉身時衣襬會揚起來
    if pants: p = T.trousers(r, **pants); s = T.skirt(r, y_hem=hem, r_hem=r_hem, pleat=pleat, pal=pal2, trim=trim, split=split, over=p); low = [s, p]
    else: low = [T.skirt(r, y_hem=hem, r_hem=r_hem, pleat=pleat, pal=pal2, trim=trim, split=split)]
    return finish(r, a, low, collar, inner, beltw, tails, plaque)
def duanda(r, bracer=None, wide=.35, cuff=.85, hem=.24, sleeve=1.0, wrap=None, gather=.36, beltw=.085, tails=.26, collar=.044, r_hem=(.215, .185), loose=.03, tc=.03):
    a = T.top(r, flare=wide, cuff=0 if bracer else cuff, loose=.02, hem=.10, trim_cuff=tc, sleeve=sleeve, bracer=bracer); p = T.trousers(r, loose=loose, gather=gather, wrap=bracer is None if wrap is None else wrap); s = T.skirt(r, y_hem=(r.waist - hem) / r.k, r_hem=r_hem, pleat=(7, .04), n=8, trim=.025, frames=35, over=p); return finish(r, a, [s, p], collar, True, beltw, tails)
def ruqun(r, wide=1.5, droop=.06, r_hem=(.36, .33), tails=.55, hem=.06, high=.10, collar=.042, lu=False):
    w0 = r.waist; r.waist = w0 + high * r.k; a = T.top(r, flare=wide, droop=droop, loose=.008, hem=.10, trim_cuff=.055); p = T.trousers(r, **UNDER); s = T.skirt(r, y_hem=hem, r_hem=r_hem, pleat=(22, .045), pal='skirt', m=88, n=16, trim=.05, over=p); return finish(r, a, [s, p], collar, True, .06, tails)
def apron(r, pal='accent', L=.42, w=.17, kind='cloth'):
    """圍裙：上緣塞在腰封底下，單層布，貼著前襟垂下。"""
    n, m = 18, 19; xs = np.linspace(-1, 1, m) * w * r.k; ys = np.linspace(r.waist - .012 * r.k, r.waist - L * r.k, n); pts = np.zeros((n, m, 3)); tuck = r.waist - .034 * r.k
    for i, y in enumerate(ys): # 圍裙比衣襬長時，下緣順著上一排直直垂下
        for j, x in enumerate(xs): X = x * (1 + .10 * i / n); z = max(T._front_z(r, X, y, -.1), T._front_z(r, X, y - .03, -.1)) + .010; z = pts[i - 1, j, 2] if i and z < 0 else z; pts[i, j] = [X, y, min(z, r.belt_z(X) - .003) if y > tuck else z]
    a = pts[:, :, 2]; hi = ys <= tuck
    for _ in range(4): b = a.copy(); b[1:-1] = np.maximum(b[1:-1], (a[:-2] + a[2:]) / 2); b[:, 1:-1] = np.maximum(b[:, 1:-1], (b[:, :-2] + b[:, 2:]) / 2); a[hi] = b[hi]
    v, f = G.tube(pts, closed_u=False); f = T.outward(v, f, np.tile([0, 0, 1.], (len(v), 1))); return [Part(v, f, T.skirt_weights(r, v), pal, kind, sway=np.repeat(np.linspace(0, .5, n), m), name='apron')]
def neckscarf(r, pal='accent'):
    c = r.P['neck_01'] + [0, .012 * r.k, .004]; m, n = 28, 9; a = np.linspace(0, 2 * np.pi, m, endpoint=False); rg = []
    for i in range(n): t = i / (n - 1) * 2 * np.pi; rr = .078 + .030 * np.cos(t) * .9 + .004 * np.sin(a * 5 + t * 2); y = .030 * np.sin(t) - .022 * np.cos(a) - .004; rg.append(np.stack([np.sin(a) * rr * r.k, y * r.k, np.cos(a) * rr * r.k * 1.06], 1) + c)
    v, f = G.tube(np.stack(rg), flip=True); out = [Part(v, f, T.near_W(r, v), pal, 'cloth', name='scarf')]
    p = np.array([c + np.array([.035 + .02 * t, -.03 - .20 * t, .105 - .01 * t]) * r.k for t in np.linspace(0, 1, 7)]); v, f = G.ribbon(p, np.tile([.1, 0, 1.], (7, 1)), np.linspace(.04, .075, 7) * r.k, .003); out.append(Part(v, f, np.tile(T.one('spine_03'), (len(v), 1)), pal, 'cloth', sway=np.repeat(np.linspace(0, 1, 7), 5))); return out
def mantle(r): # 舊布披肩：一層厚布由頸根蓋過肩頭，前短後長，邊緣順著肩背垂
    c = r.P['neck_01']; tr = r.top_tree; m, n = 56, 13; A = np.linspace(0, 2 * np.pi, m, endpoint=False); g = np.zeros((n, m, 3)); ln = np.array([.33 * (1 + .10 * abs(math.sin(x)) + .26 * max(0, -math.cos(x))) for x in A]) * r.k
    for j, x in enumerate(A):
        d = np.array([math.sin(x), 0, math.cos(x) * .9]); p = c + d * .076 * r.k + [0, .026 * r.k, 0]; g[0, j] = p; st = ln[j] / (n - 1); fold = .008 * math.sin(x * 11 + math.sin(x * 3))
        for i in range(1, n):
            q = p + (d * (1 - .72 * i / n) + [0, -.26 - .95 * i / n, 0]) * st; h = tr.find_nearest(Vector(q)); lift = .020 + fold * i / n; nn = np.array(h[1]); q = np.array(h[0]) + nn * lift if h[0] is not None and (Vector(q) - h[0]).dot(h[1]) < lift else q; p = p + (q - p) / max(np.linalg.norm(q - p), 1e-6) * st; g[i, j] = p
    for _ in range(4): g[1:-1] = g[1:-1] * .5 + (np.roll(g, 1, 1) + np.roll(g, -1, 1))[1:-1] * .25
    v, f = G.tube(g); f = T.outward(v, f, v - c + [0, .1, 0]); pals = ['trim' if (i // m) >= n - 2 else 'accent' for i in range(len(f))]; return [Part(v, f, T.near_W(r, v), pals, 'cloth', sway=np.repeat(np.linspace(0, .4, n), m), name='mantle')]
def pelt(r): # 獸皮肩披：兩層毛皮由頸根順著肩背垂下，邊緣參差
    c = r.P['neck_01']; tr = r.top_tree; m, n = 52, 10; out = []; rs = np.random.RandomState(5)
    for L, lift, ph in ((.30, .016, 0), (.19, .030, 1.3)):
        A = np.linspace(0, 2 * np.pi, m, endpoint=False); g = np.zeros((n, m, 3)); ln = np.array([L * (1 + .22 * abs(math.sin(x)) + .16 * max(0, -math.cos(x))) * (1 + .06 * math.sin(x * 9 + ph) + .05 * rs.uniform(-1, 1)) for x in A]) * r.k
        for j, x in enumerate(A):
            d = np.array([math.sin(x), 0, math.cos(x) * .9]); p = c + d * .074 * r.k + [0, .022 * r.k, 0]; g[0, j] = p; st = ln[j] / (n - 1)
            for i in range(1, n):
                q = p + (d * (1 - .75 * i / n) + [0, -.28 - .9 * i / n, 0]) * st; h = tr.find_nearest(Vector(q)); nn = np.array(h[1]); q = np.array(h[0]) + nn * (lift + .010 * math.sin(math.pi * min(1, i / 4))) if h[0] is not None and (Vector(q) - h[0]).dot(h[1]) < lift + .02 else q; p = p + (q - p) / max(np.linalg.norm(q - p), 1e-6) * st; g[i, j] = p
        for _ in range(3): g[1:-1] = g[1:-1] * .5 + (np.roll(g, 1, 1) + np.roll(g, -1, 1))[1:-1] * .25
        v, f = G.tube(g); f = T.outward(v, f, v - c + [0, .1, 0]); out.append(Part(v, f, T.near_W(r, v), 'accent', 'fur', sway=np.repeat(np.linspace(0, .4, n), m), name='pelt'))
    return out

def suoyi(r): # 蓑衣：三層棕毛披肩
    out = []; c = r.P['neck_01']; tr = r.top_tree; a = np.linspace(0, 2 * np.pi, 48, endpoint=False)
    for L, (y0, y1, R0, R1) in enumerate(((-.02, -.30, .085, .30), (-.20, -.52, .20, .33), (-.42, -.78, .24, .36))):
        rg = []
        for i in range(7):
            t = i / 6; row = []
            for j, x in enumerate(a): R = (R0 + (R1 - R0) * t ** .7) * r.k * (1 + .035 * math.sin(x * 24 + L) * t); row.append(c + [math.sin(x) * R, (y0 + (y1 - y0) * t - (.03 * (j % 2) if i == 6 else 0)) * r.k + .01 * math.cos(x * 2), math.cos(x) * R * .82 - .012])
            rg.append(row)
        rg = np.array(rg); v, f = G.tube(rg); v = G.push_out(v, r.top_v, r.top_f, .02 + .008 * (3 - L)); q = np.degrees(np.arctan2(v[:, 0], v[:, 2])); f = [z for z in f if not (abs(q[z]) < 24).all()]; uv = np.stack([np.tile(a / (2 * np.pi) * 40, 7), np.repeat(np.linspace(0, 3, 7), 48)], 1); out.append(Part(v, f, T.near_W(r, v), 'hat', 'fur', uv, sway=np.repeat(np.linspace(0, .5, 7), 48), name='suoyi'))
    return out
def hood(h, r): # 霧傀的兜帽：臉藏在陰影裡
    a = np.radians(np.linspace(38, 322, 30)); rg = []; C = h.C
    for i in range(9):
        t = i / 8; row = []
        for x in a: el = math.radians(-58 + 146 * t); d = np.array([math.sin(x) * math.cos(el), math.sin(el), math.cos(x) * math.cos(el)]); R = .150 * r.k * (1 + .10 * math.sin(x * 3 + t * 4) * (1 - t)) * (1.25 if t < .2 else 1); row.append(C + d * R + [0, .01, .01])
        rg.append(row)
    v, f = G.tube(np.array(rg), closed_u=False); b = [z[::-1] for z in f]; n = len(v); return [Part(np.concatenate([v, v - (v - C) * .06]), f + [[i + n for i in z] for z in b], None, 'main', 'cloth', bone='head', name='hood', sway=.15)]

# ---------- 角色配方 ----------
def B(sex='male', age='young', hs=1.06, blend=None, extra=None, **k):
    r = mac(sex, age, extra=extra, **k)
    if blend: a2, w = blend; q = mac(sex, a2, **k); r = {n: v * (1 - w) if n.startswith('macro') else v for n, v in r.items()}; [r.__setitem__(n, r.get(n, 0) + v * w) for n, v in q.items()]
    return r, hs
slim = {'head/head-fat-decr': .5, 'head/head-oval': .35}
BODY = { # 每個有名字的人骨相都要不同：蓋住鬍子與髮型也分得出是誰
 'hero': B(height=.05, extra=E(jaw=-.45, eye=.70, eye_h=.35, slant=.30, nose_w=-.45, bridge=.15, cheek=.25, chin=-.10, lips=-.25, mouth=-.2, oval=.5, fat=-.45, prom=.15) | {'head/head-scale-horiz-decr': .2}),
 'girl': B('female', hs=1.08, extra=E(eye=.75, eye_h=.45, slant=.12, nose_w=-.55, nose_l=-.50, tip=-.4, nvol=-.3, jaw=-.45, chin=-.45, prom=-.2, hollow=.55, lips=.20, mouth=-.35, smile=.30, oval=.35, round=.30, fat=.35)),
 'innkeeper': B(blend=('old', .35), weight='max', height=-.1, extra=E(eye=-.05, cheek=.2, nvol=.55, nose_w=.45, tip=.5, fat=.75, dbl=.7, bag=.45, smile=.45, lower=.3, chin=-.35, round=.85)),
 'peddler': B(height=-.12, extra=E(jaw=-.55, cheek=.75, hollow=-.6, nose_l=.45, bridge=.65, ntip=-.4, eye=.10, eye_h=-.30, slant=.45, smile=.35, prom=.45, tall=.35, fat=-.7, diamond=.55)),
 'fubo': B(age='old', hs=1.07, extra=E(eye=.15, slant=-.55, nose_l=.35, nvol=.45, tip=.4, ear=.8, bag=.6, smile=.25, hollow=-.3, rectangular=.45)),
 'doctor': B(blend=('old', .55), height=.1, extra=E(eye=.25, jaw=-.35, nose_l=.55, nose_w=-.35, bridge=.35, fore=.65, hollow=-.25, slant=-.2, tall=.30, oval=.7, fat=-.35)),
 'achui': B(muscle='max', height=.1, extra=E(eye=.50, eye_h=.25, jaw=.30, nose_w=.45, tip=.35, nose_l=-.2, lips=.45, smile=.30, ear=.35, square=.55)),
 'smith': B(muscle='max', weight='max', blend=('old', .35), height=.15, extra=E(jaw=.65, nose_w=.55, nvol=.5, bridge=.4, browy=-.55, eye=-.10, cheek=.35, lower=.35, prom=.35, square=.85)),
 'wang': B('female', 'old', hs=1.08, weight='max', height=-.05, extra=E(eye=.20, cheek=.35, fat=.6, nose_w=.3, nose_l=-.2, slant=-.4, smile=.5, dbl=.5, bag=.3, round=.8)),
 'scholar': B(height=.12, weight='min', extra=E(eye=.55, eye_h=.2, jaw=-.7, nose_w=-.5, nose_l=.30, lips=-.35, mouth=-.3, fore=.45, chin=.15, oval=.55, fat=-.6, tall=.2)),
 'water': B('female', hs=1.07, muscle='max', blend=('old', .3), extra=E(eye=.45, cheek=.55, lips=.35, mouth=.25, nose_w=.15, jaw=.15, smile=.30, slant=.25, round=.4, square=.25)),
 'chess': B(age='old', hs=1.07, weight='min', height=-.05, extra=E(eye=.05, ear=.9, chin=.35, prom=.4, bridge=.55, nose_l=.3, hollow=-.6, slant=-.35, fore=.5, invertedtriangular=.6, fat=-.5)),
 'douzi': B('female', 'child', hs=1.10, extra=E(eye=.55, eye_h=.25, cheek=-.1, smile=.4, round=.45)),
 'farmer': B(age='old', hs=1.06, muscle='max', height=-.05, extra=E(cheek=.65, eye=-.05, nose_w=.5, flare=.4, jaw=.35, lower=.4, mouth=.3, slant=-.2, bag=.3, triangular=.45)),
 'gu': B(height=.25, blend=('old', .18), extra=E(eye=.30, eye_h=-.15, slant=.35, browy=-.35, jaw=.05, nose_l=.40, nose_w=-.35, bridge=.50, cheek=.55, hollow=-.35, lips=-.45, smile=-.3, prom=.3, fat=-.5, rectangular=.5)),
 'shiliu': B('female', hs=1.10, weight='min', height=-.35, extra=E(eye=.75, eye_h=.35, jaw=-.45, nose_w=-.3, nose_l=-.25, slant=.3, smile=-.25, diamond=.35, fat=-.3)),
 'shigan': B(muscle='max', weight='max', height=.30, extra=E(jaw=.8, nose_w=.6, nvol=.5, flare=.5, cheek=.5, browy=-.6, eye=-.15, smile=-.4, prom=.5, square=.95)),
 'lu': B('female', hs=1.06, height=.35, extra=E(eye=.65, eye_h=.10, slant=.50, jaw=-.65, nose_w=-.55, nose_l=.30, bridge=.2, cheek=.40, lips=-.10, smile=-.2, oval=.55, fat=-.5, tall=.15)),
 'zaopo': B('female', 'old', hs=1.08, weight='min', height=-.42, extra=E(eye=.15, eye_h=-.2, slant=-.55, cheek=.75, hollow=-.75, nose_l=.25, nvol=.25, bridge=.25, lips=-.55, mouth=-.15, smile=.45, chin=.15, prom=.35, bag=.55, ear=.35, fat=-.6, diamond=.35, triangular=.2)),
 'shitou': B(age='old', hs=1.06, muscle='max', height=.12, extra=E(jaw=.75, nose_w=.55, nvol=.5, flare=.45, bridge=.35, cheek=.55, hollow=-.35, browy=-.45, ear=.6, lower=.35, prom=.5, smile=-.15, square=.75, rectangular=.25)),
 'blade': B(muscle='max', height=.05, extra=E(jaw=.5, nose_w=.4, bridge=.6, cheek=.5, eye=-.2, browy=-.5, slant=.3, smile=-.4, square=.5)),
 'archer': B(height=-.05, weight='min', extra=E(jaw=-.2, cheek=.75, hollow=-.6, nose_l=.4, ntip=-.4, eye=-.1, slant=.4, diamond=.6, fat=-.6)), 'wraith': B(height=.3, weight='min', extra=slim)}
BODY['hero_mianpao'] = BODY['hero_xuanyi'] = BODY['hero']
def dress(n, r):
    r.sleeve = dict(achui=.52, smith=.50, water=.66, farmer=.70, zaopo=.72, shitou=.56).get(n, 1.0); cl = [T.skin_part(r)]
    if n == 'hero': return robe(r, wide=.55, droop=.0, hem=.30, r_hem=(.27, .23), collar=.046, beltw=.085, tails=.40, plaque='jade', split=9, bracer=.62, pants=dict(gather=.40, wrap=False, loose=.022, low=.16)) + T.shoes(r, 'boot', .36) + cl
    if n == 'hero_mianpao': return robe(r, wide=.7, droop=.0, hem=.16, r_hem=(.31, .27), collar=.055, beltw=.10, tails=.36, plaque='metal', tc=.07) + T.shoes(r, 'boot', .30) + cl
    if n == 'hero_xuanyi': return duanda(r, hem=.30, r_hem=(.24, .21), gather=.42, beltw=.095, tails=.5, collar=.046, wrap=False, bracer=.60) + T.shoes(r, 'boot', .38) + cl
    if n == 'girl': return ruqun(r) + T.shoes(r, 'cloth', .08) + cl
    if n == 'wang': return ruqun(r, wide=.9, droop=.02, r_hem=(.33, .31), tails=0, hem=.09) + apron(r) + T.shoes(r, 'cloth', .08) + cl
    if n == 'zaopo': return ruqun(r, wide=.45, droop=.0, r_hem=(.275, .26), tails=0, hem=.11, high=.05) + apron(r, L=.56, w=.155) + T.shoes(r, 'cloth', .08) + cl
    if n == 'lu': return ruqun(r, wide=2.6, droop=.16, r_hem=(.44, .46), tails=.8, hem=.02, high=.07, collar=.05) + T.shoes(r, 'cloth', .08) + cl
    if n in ('innkeeper', 'fubo', 'doctor', 'chess', 'scholar'): return robe(r, **{'innkeeper': dict(wide=.45, droop=.0, beltw=.07, r_hem=(.34, .31)), 'fubo': dict(wide=1.0, droop=.02), 'doctor': dict(wide=1.7, droop=.05), 'chess': dict(wide=2.2, droop=.09, tails=.55), 'scholar': dict(wide=1.9, droop=.07, plaque='jade', tails=.55)}[n]) + T.shoes(r, 'cloth', .08) + cl
    if n == 'gu': return robe(r, wide=1.75, droop=.07, hem=.12, r_hem=(.33, .29), beltw=.10, tails=.6, plaque='metal') + mantle(r) + T.shoes(r, 'boot', .34) + cl
    if n == 'wraith': return robe(r, wide=1.25, droop=.12, tc=0, hem=.02, r_hem=(.40, .42), pleat=(13, .10), beltw=.05, tails=.7, inner=False) + [T.skin_part(r, chest=False)]
    d = dict(peddler=dict(), achui=dict(tails=0, sleeve=.52, cuff=0, wide=.5, tc=.02), smith=dict(tails=0, sleeve=.50, cuff=0, wide=.5, tc=.02), water=dict(tails=0, sleeve=.66, cuff=0, wide=.5, loose=.035), douzi=dict(hem=.16, loose=.03), farmer=dict(sleeve=.70, cuff=0, wide=.5), shitou=dict(tails=0, sleeve=.56, cuff=0, wide=.55, tc=.02, hem=.26), shiliu=dict(loose=.03, tails=.4), shigan=dict(bracer=.62, hem=.30, r_hem=(.26, .23)), blade=dict(bracer=.64, hem=.22), archer=dict(bracer=.60, hem=.26))[n]
    out = duanda(r, **d) + T.shoes(r, 'boot' if n in ('shigan', 'blade', 'archer') else 'cloth', .32 if n in ('shigan', 'blade', 'archer') else .10) + cl
    if n in ('achui', 'smith', 'water'): out += apron(r, L=.235, w=.165, kind='leather' if n == 'smith' else 'cloth')
    if n == 'shitou': out += apron(r, L=.40, w=.170, kind='leather')
    if n in ('shigan', 'blade'): out += neckscarf(r)
    if n == 'shigan': out += pelt(r)
    return out
HEAD = {'hero': dict(p='m_young', hair='hero', pin=False), 'girl': dict(p='female', hair='long'), 'innkeeper': dict(p='m_mid', hair='topknot', hat='cap', beard=(.055, False)), 'peddler': dict(p='m_mid', hair='topknot', hat='douli', beard=(0, False, 'brush')), 'fubo': dict(p='old', hair='topknot', beard=(.09, False)), 'doctor': dict(p='old', hair='topknot', beard=(.15, True)),
 'achui': dict(p='m_young', hair='topknot', hat='scarf'), 'smith': dict(p='m_mid', hair='topknot', beard=(.07, True)), 'wang': dict(p='old', hair='low'), 'scholar': dict(p='m_young', hair='topknot', pin='jade'), 'water': dict(p='female', hair='low', hat='scarf'), 'chess': dict(p='old', hair='topknot', beard=(.22, True)), 'douzi': dict(p='child', hair='buns'), 'farmer': dict(p='old', hair='topknot', hat='douli', beard=(.06, True)),
 'gu': dict(p='m_mid', hair='gu', beard=(.018, False)), 'shiliu': dict(p='child', hair='long'), 'shigan': dict(p='m_mid', hair='topknot', beard=(.10, True)), 'lu': dict(p='female', hair='lu'), 'zaopo': dict(p='old', hair='low', hat='scarf', low=.10), 'shitou': dict(p='old', hair='topknot', beard=(.075, True), blind=True), 'blade': dict(p='m_mid', hair='topknot', hat='scarf', beard=(.04, True)), 'archer': dict(p='m_mid', hair='topknot', hat='scarf'), 'wraith': dict(p='old', hair='none', hat='hood')}
HEAD['hero_mianpao'] = HEAD['hero_xuanyi'] = HEAD['hero']
_base = dict(skin='#d9a680', main='#6d3f33', trim='#c2a06c', pants='#4c382d', shoe='#2c2723', hair='#1d1917', under='#e6dfcc', skirt='#6d3f33', belt='#3a2d25', leather='#4a3427', metal='#b79a5a', accent='#7e2d22', wood='#6d5138', hat='#b59a62', jade='#7fae94', eye='#ffffff')
def C(**k): return _base | ({'skirt': k['main']} if 'main' in k else {}) | k
COLORS = {'hero': C(skin='#dba583', main='#4f6f66', trim='#d8cfb4', pants='#48655d', belt='#2f3b3a'), 'hero_mianpao': C(skin='#dba583', main='#8c7d62', trim='#4d4a45', pants='#7d6f57', belt='#4a3a2c'), 'hero_xuanyi': C(skin='#dba583', main='#2b2d33', trim='#7e2d22', pants='#25262a', belt='#7e2d22', leather='#3a2c24'),
 'girl': C(skin='#e6b896', main='#93ae8e', trim='#96382c', pants='#cdbfa2', shoe='#7a3b30', hair='#231c19', skirt='#cdbfa2', belt='#96382c'), 'innkeeper': C(skin='#d9a680', main='#6d3f33', trim='#c2a06c', hat='#3b2a24'), 'peddler': C(skin='#c39678', main='#4f6470', trim='#c0a064', pants='#40392f'), 'fubo': C(skin='#d2a27c', main='#77705c', trim='#4d463a', hair='#b9b4aa'),
 'doctor': C(skin='#dcae88', main='#5f6f68', trim='#d2c9ae', hair='#8d8880'), 'achui': C(skin='#b98c6e', main='#7a5236', trim='#2f2620', pants='#41362b', accent='#8a7d62'), 'smith': C(skin='#ae8268', main='#584233', trim='#2a221c', pants='#3b3128', accent='#6b4a30'), 'wang': C(skin='#d8a480', main='#8a6a58', trim='#5a4336', skirt='#6d6152', accent='#b3a488', hair='#8f8a82', belt='#5a4336'),
 'scholar': C(skin='#e4b797', main='#a7b0b4', trim='#56636b', pants='#6b6f70', belt='#56636b'), 'water': C(skin='#c89a7a', main='#6f7f55', trim='#cbbd9a', pants='#50483b', accent='#8d5a45'), 'chess': C(skin='#d6a985', main='#8b8573', trim='#544d3f', hair='#d9d6cf'), 'douzi': C(skin='#e2b08a', main='#a85f42', trim='#d8bf94', pants='#62543f', shoe='#5a3a2c'), 'farmer': C(skin='#b98663', main='#75725c', trim='#bda97e', pants='#565043', hair='#a7a297'),
 'gu': C(skin='#d3a17b', main='#3a322e', trim='#9a8c74', pants='#2a2522', belt='#57352c', accent='#59382f', hair='#5b5650'), 'shiliu': C(skin='#d9a47e', main='#7e4a40', trim='#3f332b', pants='#4a4038'), 'shigan': C(skin='#a07560', main='#4a3a30', trim='#7e2d22', pants='#33291f', accent='#5f4433', belt='#6e2a22'), 'lu': C(skin='#e3c4ae', main='#d9dde0', trim='#8fa3ad', skirt='#c6cdd2', hair='#cfd4d8', belt='#8fa3ad', shoe='#c6cdd2', pants='#aeb8be'),
 'zaopo': C(skin='#cf9d79', main='#4c5661', trim='#30343a', skirt='#5a5145', accent='#a39a87', hair='#c4bfb5', belt='#30343a', pants='#403a33'), 'shitou': C(skin='#b8876a', main='#7f7a6e', trim='#4d483f', pants='#545047', accent='#6a4c34', hair='#b3aea4', belt='#3b3129', under='#d4cdbd'),
 'blade': C(skin='#ae8268', main='#54483a', trim='#3a3028', pants='#3a3228', accent='#6e2a22', hair='#1a1614'), 'archer': C(skin='#b68b70', main='#5b5a3e', trim='#3a3a2a', pants='#3d3a2c', accent='#4a4a34'), 'wraith': C(under='#66747b', skin='#5a6468', main='#3c474c', trim='#5a6a70', belt='#2c3438', hair='#8a959a')}

def make(name):
    r = T.Rig(mh.Body(*BODY[name])); ps = dress(name, r); q = HEAD[name]; h = H.Head(r, q['p']); ps += h.parts() + h.style(q['hair'], pin=q.get('pin', True), seed=len(name) * 7 + ord(name[0]), flat=q.get('hat') == 'scarf'); hat = q.get('hat')
    if hat == 'scarf': ps += h.scarf(low=q.get('low', 0))
    if hat == 'cap': ps += h.cap_hat()
    if hat == 'douli': ps += h.douli()
    if hat == 'hood': ps += hood(h, r)
    if q.get('blind'): ps = [p for p in ps if p.name not in ('eye', 'up', 'lo')] + h.blindfold()
    if 'beard' in q: h.beard(*q['beard']); ps += h.flush('beard')
    if hat in ('cap', 'douli', 'scarf'): ps = [p for p in ps if p.name not in ('bun', 'pin')]
    return r, h, ps
def show(name, meshes, x=0, atlas=None):
    """Cycles 預覽：調色盤＋圖集。"""
    import bpy
    pal = np.array([[int(COLORS[name].get(k, '#ffffff')[i:i + 2], 16) / 255 for i in (1, 3, 5)] for k in PAL]) ** 2.2
    for m in meshes:
        c = pal[m['_pal']] * (m['_ao'][:, None] * .75 + .25); o = PV.mesh('m', m['_posed'] + [x, 0, 0], m['idx'], vcol=c); me = o.data; n = me.materials[0].node_tree; b = n.nodes['Principled BSDF']; me.normals_split_custom_set_from_vertices([(p[0], -p[2], p[1]) for p in m['_n']])
        k = m['_kind']; tex = np.isin(k, [KIND['skin'], KIND['eye'], KIND['hair'], KIND['scalp']]) & (m['uv'][:, 0] >= 0); uv = me.uv_layers.new(name='uv'); li = np.array([l.vertex_index for l in me.loops]); u = m['uv'][li].copy(); u[:, 1] = 1 - u[:, 1]; uv.data.foreach_set('uv', u.astype(np.float32).ravel())
        for nm, val in (('tex', tex * (k != KIND['scalp']) * 1.), ('hair', np.isin(k, [KIND['hair'], KIND['scalp']]) * 1.), ('ha', (k == KIND['hair']) * 1.)): a = me.attributes.new(nm, 'FLOAT', 'POINT'); a.data.foreach_set('value', val.astype(np.float32))
        im = n.nodes.new('ShaderNodeTexImage'); im.image = bpy.data.images.load(atlas, check_existing=True); vc = [q for q in n.nodes if q.type == 'VERTEX_COLOR'][0]
        def at(nm): a = n.nodes.new('ShaderNodeAttribute'); a.attribute_name = nm; return a.outputs['Fac']
        def math_(op, a, b_): q = n.nodes.new('ShaderNodeMath'); q.operation = op; n.links.new(a, q.inputs[0]); n.links.new(b_, q.inputs[1]) if not isinstance(b_, float) else setattr(q.inputs[1], 'default_value', b_); return q.outputs[0]
        def mix(f, a, b_, t='MIX'): q = n.nodes.new('ShaderNodeMix'); q.data_type = 'RGBA'; q.blend_type = t; n.links.new(f, q.inputs[0]); n.links.new(a, q.inputs[6]); n.links.new(b_, q.inputs[7]); return q.outputs[2]
        f1 = math_('MULTIPLY', im.outputs['Alpha'], at('tex')); f1 = math_('MULTIPLY', f1, math_('SUBTRACT', math_('ADD', at('hair'), 1.0), at('hair'))); base = mix(math_('MULTIPLY', f1, math_('LESS_THAN', at('hair'), .5)), vc.outputs[0], im.outputs['Color']); hc = n.nodes.new('ShaderNodeVectorMath'); hc.operation = 'SCALE'; n.links.new(im.outputs['Color'], hc.inputs[0]); hc.inputs[3].default_value = 2.6; base = mix(at('hair'), base, mix(at('hair'), base, hc.outputs[0], 'MULTIPLY')); n.links.new(base, b.inputs['Base Color']); al = math_('SUBTRACT', math_('ADD', im.outputs['Alpha'], 1.0), at('ha')); one_ = math_('GREATER_THAN', math_('MAXIMUM', math_('MULTIPLY', at('ha'), im.outputs['Alpha']), math_('SUBTRACT', math_('ADD', at('ha'), 0.0), at('ha'))), .35); q = n.nodes.new('ShaderNodeMath'); q.operation = 'MAXIMUM'; n.links.new(one_, q.inputs[0]); n.links.new(math_('LESS_THAN', at('ha'), .5), q.inputs[1]); n.links.new(q.outputs[0], b.inputs['Alpha'])
if __name__ == '__main__':
    import time; out = sys.argv[1]; names = [a for a in sys.argv[2:] if not a.startswith('--') and '.' not in a]; pv = [a for a in sys.argv if a.endswith('.jpg')]; atlas = os.environ.get('ATLAS'); PV.reset(); done = []
    for n in names:
        t = time.time(); r, h, ps = make(n); m = assemble(r, ps); js, par, R, P = skeleton(r, h); m['name'] = n; os.makedirs(out, exist_ok=True); glb.write(f'{out}/{n}.glb', [m], js, par, R, P, {'pelvisScale': r.b.pelvis_scale, 'height': r.b.height}); done.append((n, m, r, h)); print(n, 'tris', len(m['idx']), 'verts', len(m['pos']), round(time.time() - t, 1), 's')
    if pv:
        for i, (n, m, r, h) in enumerate(done): show(n, [m], i * 1.15, atlas)
        w = (len(done) - 1) * 1.15 / 2; PV.render(pv[0], (w + 1.3, 1.35, 4.6), (w, .92, 0), 25 if len(done) < 2 else 32, (560 + 420 * len(done), 900), 32); PV.render(pv[0].replace('.jpg', '_b.jpg'), (w - 1.6, 1.6, -4.4), (w, .92, 0), 25 if len(done) < 2 else 32, (560 + 420 * len(done), 900), 32)
        for i, (n, m, r, h) in enumerate(done): PV.render(pv[0].replace('.jpg', f'_f{i}.jpg'), (i * 1.15 + .32, h.eye[1] + .03, 1.05), (i * 1.15, h.eye[1] - .03, 0), 20, (700, 700), 48)
