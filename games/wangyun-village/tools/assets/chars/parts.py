"""角色零件：上衣、下襬、褲、鞋、腰封、領緣、頭臉、髮型、帽。每個函式回傳 Part 清單（A 姿勢座標）。"""
import numpy as np, math
from mathutils import Vector, bvhtree
import mh, garment as G
PAL = {k: i for i, k in enumerate(['skin', 'main', 'trim', 'pants', 'shoe', 'hair', 'under', 'skirt', 'belt', 'leather', 'metal', 'accent', 'wood', 'hat', 'jade', 'eye'])}
KIND = {k: i for i, k in enumerate(['skin', 'cloth', 'hair', 'leather', 'metal', 'eye', 'solid', 'trim', 'straw', 'fur', 'scalp'])}
SK_N, SK_S = 8, 3
SKIRT = [f'skirt_{k}_{i}' for k in range(SK_N) for i in range(SK_S)]; TAIL = [f'tail_{i}' for i in range(4)]
EXTRA = SKIRT + TAIL; ALLJ = mh.ALL + EXTRA; J = {n: i for i, n in enumerate(ALLJ)}

class Part:
    def __init__(s, v, f, W=None, pal='main', kind='cloth', uv=None, bone=None, sway=0.0, nrm=None, name=''):
        s.v = np.asarray(v, float); s.f = [list(map(int, q)) for q in f]; n = len(s.v)
        if W is None: W = np.zeros((n, len(ALLJ)), np.float32); W[:, J[bone or 'head']] = 1
        elif W.shape[1] < len(ALLJ): W = np.concatenate([W, np.zeros((n, len(ALLJ) - W.shape[1]), np.float32)], 1)
        s.W = W; s.pal = [pal] * len(s.f) if isinstance(pal, str) else pal; s.kind = [kind] * len(s.f) if isinstance(kind, str) else kind; s.uv = np.zeros((n, 2)) if uv is None else np.asarray(uv, float); s.sway = np.broadcast_to(np.asarray(sway, float), (n,)).copy(); s.nrm = nrm; s.name = name
def cut(v, f, field, arrs):
    """沿 field=0 切開多邊形，讓配色與剪裁的邊界乾淨。arrs 為要一起內插的逐頂點陣列。回傳 (v, f, field, arrs)。"""
    v, field, arrs = list(v), list(field), [list(a) for a in arrs]; cache, out = {}, []
    def mid(a, b):
        k = (min(a, b), max(a, b))
        if k not in cache:
            t = field[a] / (field[a] - field[b]); cache[k] = len(v); v.append(v[a] + (v[b] - v[a]) * t); field.append(0.0)
            for q in arrs: q.append(q[a] + (q[b] - q[a]) * t)
        return cache[k]
    for q in f:
        sg = [1 if field[i] > 1e-6 else -1 if field[i] < -1e-6 else 0 for i in q]
        if min(sg) >= 0 or max(sg) <= 0: out.append(list(q)); continue
        pos, neg = [], []
        for i in range(len(q)):
            a, b = q[i], q[(i + 1) % len(q)]
            if sg[i] >= 0: pos.append(a)
            if sg[i] <= 0: neg.append(a)
            if sg[i] * sg[(i + 1) % len(q)] < 0: m = mid(a, b); pos.append(m); neg.append(m)
        for poly in (pos, neg):
            for k in range(1, len(poly) - 1, 2): out.append([poly[0], poly[k], poly[k + 1]] + ([poly[k + 2]] if k + 2 < len(poly) else []))
    return np.array(v), out, np.array(field), [np.array(a) for a in arrs]
def one(b): w = np.zeros(len(ALLJ), np.float32); w[J[b]] = 1; return w

class Rig:
    """一副擺成 A 姿勢的身體。"""
    ARM = 60
    def __init__(s, body):
        s.b = body; a = s.ARM
        s.R, s.p0, s.p1 = body.pose({'upperarm_l': mh.rot('z', -a), 'upperarm_r': mh.rot('z', a), 'lowerarm_l': mh.rot('y', -14), 'lowerarm_r': mh.rot('y', 14)})
        s.v = s.drape_chest(mh.skin(body.v, body.W, s.R, s.p0, s.p1), body); s.P = {n: s.p1[mh.IDX[n]] for n in mh.ALL}; s.k = body.height / 1.75
        s.tights = [mh.FACES[i] for i in mh.group_faces('helper-tights')]; s.cv, s.cf, s.cW, _ = G.compact(s.v, s.tights, body.W)
        col = lambda *n: body.W[:, [mh.IDX[x] for x in n]].sum(1)
        s.arm = col(*[f'{x}_{q}' for x in ('upperarm', 'lowerarm', 'hand') for q in 'lr']); s.leg = col(*[f'{x}_{q}' for x in ('thigh', 'calf', 'foot', 'ball') for q in 'lr'])
        s.tf = [f for f in s.tights if s.arm[f].max() < .5]; s.waist = s.P['spine_01'][1] + 0.03 * s.k
        s.skirt_pos = {}
    def drape_chest(s, v, body):
        """交領袍服會把胸前撐平：前胸的起伏壓到鎖骨與腰之間的斜面附近，衣服才不會貼出身形。"""
        ix = lambda n: mh.IDX[n]; yn = s.p1[ix('neck_01')][1]; yw = s.p1[ix('spine_01')][1]; H = yn - yw; arm = body.W[:, [ix(f'{x}_{q}') for x in ('upperarm', 'lowerarm', 'hand') for q in 'lr']].sum(1); t = np.clip((v[:, 1] - yw) / H, 0, 1); band = lambda a, b: v[(abs(v[:, 0]) < .03) & (arm < .1) & (v[:, 1] > yw + a * H) & (v[:, 1] < yw + b * H), 2].max()
        lim = np.interp(t, [0, .25, .80, 1], [band(.0, .10), band(.18, .28), band(.80, .88), band(.92, 1.0)]) + .006; w = np.clip(np.minimum(t / .12, (.92 - t) / .10), 0, 1) * (arm < .4); o = np.maximum(0, v[:, 2] - lim); v = v.copy(); v[:, 2] -= o * w * .82; return v
    def tree(s, v, f): return bvhtree.BVHTree.FromPolygons([Vector(p) for p in v], f)

def seg(a, b, p): d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1); return a + t[:, None] * d, t

def smooth_v(v, f, mask, it=4):
    v = v.copy()
    for _ in range(it):
        s = np.zeros_like(v); c = np.zeros(len(v))
        for q in f:
            for a, b in zip(q, q[1:] + q[:1]): s[a] += v[b]; s[b] += v[a]; c[a] += 1; c[b] += 1
        v += (s / np.maximum(c, 1)[:, None] - v) * (.6 * mask)[:, None]
    return v
def spread_W(v, f, w, mask, it=24):
    """把權重沿網格抹勻：肩頭從軀幹交給手臂的過程拉長，放下手臂時布面才不會折成一道硬邊。"""
    e = np.array(sorted({(min(a, b), max(a, b)) for q in f for a, b in zip(q, list(q[1:]) + [q[0]])})); c = np.bincount(e.ravel(), minlength=len(v)).astype(float); w = w.astype(np.float64).copy(); m = mask[:, None] * .7
    for _ in range(it):
        s = np.zeros_like(w); np.add.at(s, e[:, 0], w[e[:, 1]]); np.add.at(s, e[:, 1], w[e[:, 0]]); w += (s / np.maximum(c, 1)[:, None] - w) * m
    return (w / np.maximum(w.sum(1, keepdims=True), 1e-9)).astype(np.float32)
def top(r, flare=1.0, cuff=0.0, sleeve=1.0, loose=0.02, hem=0.10, frames=40, trim_cuff=0.05, vneck=True, droop=0.0, bracer=None):
    """交領上衣。flare 袖口放寬倍率、sleeve 袖長（1＝到腕）、hem 腰下長度、droop 廣袖下垂量（公尺）、bracer 護腕起點（沿臂 0–1）。"""
    P, k = r.P, r.k; y0 = r.waist - hem; W = r.b.W
    sel = [f for f in r.tights if (r.v[f, 1].min() > y0 and r.leg[f].max() < .75) or r.arm[f].min() > .5]
    v, f, w, _ = G.compact(r.v, sel, W); v, f, w = G.subdivide(v, f, w); I = mh.IDX
    A = w[:, [I[f'{x}_{q}'] for x in ('upperarm', 'lowerarm', 'hand') for q in 'lr']].sum(1); torso = np.clip(1 - A * 2, 0, 1)
    chest = torso * np.clip((P['neck_01'][1] - .07 * k - v[:, 1]) / .05, 0, 1) * np.clip((v[:, 1] - r.waist) / .04, 0, 1); v0 = v; v = G.push_out(smooth_v(v, f, chest, 14), r.cv, r.cf, .003)
    n = G.normals(v, f); off = v + n * 0.011; T = np.zeros(len(v)); L = 1.0; br = np.zeros(len(v))
    for q, sg in (('l', 1), ('r', -1)):
        S, E, H = P['upperarm_' + q], P['lowerarm_' + q], P['hand_' + q]; m = (v[:, 0] * sg > 0) & (A > .25); c1, t1 = seg(S, E, v); c2, t2 = seg(E, H, v); L1, L2 = np.linalg.norm(E - S), np.linalg.norm(H - E)
        use = np.linalg.norm(v - c2, axis=1) < np.linalg.norm(v - c1, axis=1); c = np.where(use[:, None], c2, c1); d = (H - E) / L2; ext = np.where(use, np.maximum(0, (v - H) @ d), 0); t = np.where(use, L1 + t2 * L2 + ext, t1 * L1) / (L1 + L2); T = np.where(m, t, T); L = L1 + L2
        k1 = np.clip((A - .25) / .5, 0, 1) * m; rr = off - c; fl = 1 + k1 * (0.30 * min(1, flare + .4) + flare * np.clip(t - .30, 0, 1) ** 1.25)
        if cuff: fl = fl * (1 - k1 * np.clip((t - .78) / .16, 0, 1) * cuff)
        if bracer: g = np.clip((t - bracer + .05) / .05, 0, 1) * k1; fl = fl * (1 - g) + g; br = np.maximum(br, g)
        o2 = c + rr * np.maximum(fl, 1.0)[:, None]; dn = np.clip(-rr[:, 1] / 0.05, 0, 1) * k1 * np.clip((t - .25) / .7, 0, 1) ** 1.2; o2[:, 1] -= droop * dn; off = np.where(m[:, None], o2, off)
    low = np.clip((P['spine_03'][1] - off[:, 1]) / .22, 0, 1) * np.clip((off[:, 1] - r.waist - .01) / .06, .15, 1); off += n * (torso * low * loose)[:, None]
    pin = np.clip((r.waist + 0.01 - off[:, 1]) / .05, 0, 1) * torso + np.clip((off[:, 1] - (P['neck_01'][1] - .03 * k)) / .03, 0, 1) * torso
    if cuff: pin = np.maximum(pin, np.clip((T - .82) / .06, 0, 1) * .9)
    if bracer: pin = np.maximum(pin, np.clip((br - .6) / .4, 0, 1))
    s = G.simulate(off, f, np.clip(pin, 0, 1), [(r.cv, r.cf)], frames=frames, stiff=9, bend=0.9); s = G.push_out(s, r.cv, r.cf, 0.007)
    sh = np.clip(A / .12, 0, 1) * np.clip((.42 - T) / .16, 0, 1); s = G.push_out(smooth_v(s, f, sh, 16), r.cv, r.cf, 0.007) # 肩頭的褶子在放下手臂後會疊成一道硬邊，先撫平
    dS = np.min([np.linalg.norm(s - P['upperarm_' + q], axis=1) for q in 'lr'], 0); w = spread_W(s, f, w, np.clip((.21 * k - dS) / (.08 * k), 0, 1))
    r.full_tree = r.tree(s, f)
    if vneck: # 剪掉 V 領口與領圍以上
        fld = np.array([-1 if A[i] > .3 else np.clip(s[i, 1] - neck_line(r, s[i]), -.05, .05) for i in range(len(s))]); s, f, fld, (w, T, A, br) = cut(s, f, fld, (w, T, A, br)); cen = [fld[q].mean() for q in f]; f = [q for q, c in zip(f, cen) if c <= 0]
    yb = r.waist - .045 * k; s, f, fld, (w, T, A, br) = cut(s, f, np.where(A < .3, yb - s[:, 1], -1.), (w, T, A, br)); f = [q for q in f if fld[q].mean() <= 1e-9]
    end = min(sleeve, 1.03); s, f, fld, (w, T, A, br) = cut(s, f, np.where(A > .5, T - end, -1.), (w, T, A, br)); f = [q for q in f if fld[q].mean() <= 1e-9]
    lines = [bracer + .015] if bracer else ([end - trim_cuff / L] if trim_cuff else [])
    for t0 in lines: s, f, _, (w, T, A, br) = cut(s, f, np.where(A > .5, T - t0, -1.), (w, T, A, br))
    hi = lambda q: bool(lines) and T[q].mean() > lines[0] and A[q].mean() > .6; pal = [('leather' if bracer else 'trim') if hi(q) else 'main' for q in f]; kd = ['leather' if bracer and hi(q) else 'cloth' for q in f]
    r.top_v, r.top_f, r.top_W = s, f, w; r.top_tree = r.tree(s, f); r.arm_len = L
    out = Part(s, f, w, pal, kd, sway=np.clip(T - .5, 0, 1) * min(1, flare) * .8, name='top'); r.extra = []
    if bracer: # 護腕綁繩
        for q, sg in (('l', 1), ('r', -1)):
            E, H = P['lowerarm_' + q], P['hand_' + q]; d = (H - E) / np.linalg.norm(H - E); x = np.cross(d, [0, 0, 1.]); x /= np.linalg.norm(x); y = np.cross(d, x); an = np.linspace(0, 2 * np.pi, 18, endpoint=False); D = np.outer(np.cos(an), x) + np.outer(np.sin(an), y); L2 = np.linalg.norm(H - E); t0 = (bracer * L - (L - L2)) / L2
            for u in (t0 + .06, t0 + .30, .84):
                rg = []
                for o, l in ((-.012, .000), (-.009, .0045), (.009, .0045), (.012, .000)): c = E + d * (u * L2 + o); rr = np.array([(r.top_tree.ray_cast(Vector(c), Vector(z))[3] or .035) for z in D]); rr = np.minimum(rr, np.median(rr) * 1.25); rg.append(c + D * (rr + l)[:, None])
                vv, ff = G.tube(np.stack(rg)); ff = ff if sg < 0 else ff; r.extra.append(Part(vv, ff, near_W(r, vv), 'belt', 'leather', name='strap'))
    elif not cuff and flare >= .8: # 寬袖裡露出一截內袖，抬手時袖口才不是空的
        for q in 'lr':
            E, H = P['lowerarm_' + q], P['hand_' + q]; d = (H - E) / np.linalg.norm(H - E); x = np.cross(d, [0, 0, 1.]); x /= np.linalg.norm(x); y = np.cross(d, x); an = np.linspace(0, 2 * np.pi, 16, endpoint=False); D = np.outer(np.cos(an), x) + np.outer(np.sin(an), y); L2 = np.linalg.norm(H - E); rg = [E + d * (u * L2) + D * (rr * k * (1 + .05 * np.sin(an * 3 + u * 9))[:, None]) for u, rr in ((.40, .030), (.44, .036), (.58, .037), (.70, .036), (.84, .034), (.93, .033), (.94, .028))]
            vv, ff = G.tube(np.stack(rg)); ff = outward(vv, ff, D[np.tile(np.arange(16), len(rg))]); W2 = np.zeros((len(vv), len(ALLJ)), np.float32); W2[:, J['lowerarm_' + q]] = 1; r.extra.append(Part(vv, ff, W2, 'under', 'cloth', name='inner_sleeve'))
    return out

def lapel(r, side, d=0.0):
    """領緣中心線：由頸後繞到頸側，再斜下到對側腰。side=+1 為左襟（在上層）。回傳 (n,3) 目標點與外法線方向。"""
    P, k = r.P, r.k; nk = P['neck_01']; pts, dirs = [], []
    R = 0.078 * k; yb = nk[1] + 0.022 * k; ys = nk[1] - 0.004 * k; cz = nk[2] - 0.004
    for a in np.linspace(180, 62, 9): # 繞頸（角度 0 為正前）
        t = (180 - a) / 118; x, z = math.sin(math.radians(a)) * side, math.cos(math.radians(a)); pts.append([x * R, yb + (ys - yb) * t ** 1.5, cz + z * R]); dirs.append([x, 0.35, z])
    x0, y0 = pts[-1][0], pts[-1][1]; x1, y1 = -side * 0.105 * k, r.waist + 0.02 * k
    for t in np.linspace(0, 1, 15)[1:]:
        x = x0 + (x1 - x0) * (t ** 0.92); y = y0 + (y1 - y0) * (0.12 * t + 0.88 * t ** 1.12); pts.append([x, y, 0]); dirs.append([x * 1.5, 0.15 * (1 - t), 1])
    return np.array(pts, float), np.array(dirs, float)
def neck_line(r, c):
    """衣身在 c 處該被剪掉的高度（兩襟交會的 V 口以上、頸圍以上）。"""
    nk = r.P['neck_01']; k = r.k; base = nk[1] + (0.012 if c[2] < nk[2] else -0.004) * k; hw = 0.074 * k
    if c[2] < nk[2] + 0.015: return base if abs(c[0]) < 0.12 * k else 9
    if abs(c[0]) > hw: return 9
    return base - 0.006 - (1 - abs(c[0]) / hw) * 0.135 * k
def project(r, pts, dirs, lift):
    out, nr = [], []
    for p, d in zip(pts, dirs):
        d = Vector(d).normalized()
        if p[2] == 0: h = r.full_tree.ray_cast(Vector((p[0], p[1], 0.6)), Vector((0, 0, -1))); q, n = (h[0], h[1]) if h[0] else (Vector(p), d)
        else:
            q, n, _, dist = r.full_tree.find_nearest(Vector(p)); q = Vector(p) if (Vector(p) - q).dot(d) > 0 else q; n = d
        if n.dot(d) < 0: n = -n
        n = (n * .5 + d).normalized(); out.append(np.array(q + n * lift)); nr.append(np.array(n))
    o, nr = np.array(out), np.array(nr)
    for _ in range(3): o[1:-1] = o[1:-1] * .5 + (o[:-2] + o[2:]) * .25; nr[1:-1] = nr[1:-1] * .5 + (nr[:-2] + nr[2:]) * .25
    return o, nr
def near_W(r, v, src=None, sW=None):
    """取最近身體點的權重（平滑）。"""
    src = r.cv if src is None else src; sW = r.cW if sW is None else sW; from scipy.spatial import cKDTree
    d, i = cKDTree(src).query(v, k=6); w = 1 / (d + 1e-3) ** 2; w /= w.sum(1, keepdims=True); return np.einsum('nk,nkj->nj', w, sW[i])
def hug(r, v, lifts):
    """帶子的每個頂點都貼在衣面上方 lifts 處，避免與衣身互穿。"""
    o = v.copy()
    for i, p in enumerate(v):
        q, n, _, d = r.full_tree.find_nearest(Vector(p))
        if q is None or d > .04 or p[1] > r.P['neck_01'][1] - .01: continue
        s = (Vector(p) - q).dot(n); t = lifts[i]
        if s < t: o[i] = np.array(Vector(p) + n * (t - s))
    for i, p in enumerate(o): # 肩頸處再對剪好的衣身量一次：領子一定壓在衣面上
        q, n, _, d = r.top_tree.find_nearest(Vector(p))
        if q is None or d > .022: continue
        s = (Vector(p) - q).dot(n); t = lifts[i]
        if s < t: o[i] = np.array(Vector(p) + n * (t - s))
    return o
def refine(p, k=3):
    t = np.linspace(0, len(p) - 1, (len(p) - 1) * k + 1); return np.stack([np.interp(t, np.arange(len(p)), p[:, i]) for i in range(3)], 1)
def cloth_W(r, v):
    """貼在衣身上的帶子跟著衣身最近點走，動起來才不會互穿。"""
    return near_W(r, v, r.top_v, r.top_W)
def collars(r, width=0.05, inner=True, pal='trim'):
    out = []
    for side, lift, cut in ((-1, .005, 14), (1, .010, None)):
        p, d = lapel(r, side); p, n = project(r, p, d, lift); p, n = refine(p[:cut]), refine(n[:cut]); v, f = G.ribbon(p, n, width * r.k, .004); v = hug(r, v, np.tile(np.array([.001, .005, .006, .005, .001]) + lift, len(p))); L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]); uv = np.stack([np.repeat(L, 5), np.tile([0, .04, .5, .96, 1], len(p))], 1)
        out.append(Part(v, f, cloth_W(r, v), pal, 'trim', uv, name='collar'))
        if inner: # 內領：白邊露在外領內側
            m = len(q := p.copy()); sg = -np.sign(q[:, 0] + 1e-6); S = np.stack([sg * .012, np.full(m, .016), np.zeros(m)], 1) * r.k; h = 34; S[h:] *= np.linspace(1, .55, m - h)[:, None]; e = min(m, 43); q = q + S - n * .0055; ww = .034 * r.k * np.interp(np.arange(e), [0, h - 8, e - 1], [1, 1, .08])
            v, f = G.ribbon(q[:e], n[:e], ww, .003); out.append(Part(v, f, cloth_W(r, v), 'under', 'cloth', name='inner'))
    return out
def outward(v, f, ref):
    """整片的面朝向與 ref（逐頂點參考方向）一致；朝內的布在陰影貼圖會自己遮自己。"""
    return f if (G.normals(v, f) * ref).sum() >= 0 else [q[::-1] for q in f]
def skirt_weights(r, v, y_top=None, y_hem=None):
    y_top, y_hem = getattr(r, 'chain', (y_top, y_hem))
    W = np.zeros((len(v), len(ALLJ)), np.float32); a = (np.arctan2(v[:, 0], v[:, 2] + .01) / (2 * np.pi) * SK_N) % SK_N; k0 = np.floor(a).astype(int) % SK_N; fr = a - np.floor(a); fr = fr * fr * (3 - 2 * fr); t = np.clip((y_top - v[:, 1]) / (y_top - y_hem), 0, 1)
    g = t * SK_S; hip = np.clip(1 - t / .16, 0, 1); W[:, J['pelvis']] = hip; s0 = np.clip(np.floor(g - .5), 0, SK_S - 1).astype(int); s1 = np.minimum(s0 + 1, SK_S - 1); fs = np.clip(g - .5 - s0, 0, 1)
    for kk, wk in ((k0, 1 - fr), ((k0 + 1) % SK_N, fr)):
        for ss, ws in ((s0, 1 - fs), (s1, fs)): np.add.at(W, (np.arange(len(v)), np.array([[J[f'skirt_{a}_{b}'] for b in range(SK_S)] for a in range(SK_N)])[kk, ss]), (1 - hip) * wk * ws)
    return W
def skirt(r, y_hem=0.10, r_hem=(.32, .28), pleat=(9, .05), m=56, n=16, pal='main', trim=0.045, y_top=None, ease=.022, frames=45, bones=True, split=False, lift=0.0, over=None):
    k = r.k; yt = (y_top or r.waist) + 0.012; y_hem = max(.05, y_hem * k); rg = G.skirt_rings(r.cv, [f for f in _tors(r)], yt, y_hem, n, m, (r_hem[0] * k, r_hem[1] * k), pleat, ease + lift); v, f = G.tube(rg); pin = np.zeros(len(v)); pin[:m] = 1; pin[m:2 * m] = .5
    s = G.simulate(v, f, pin, [(r.cv, r.cf)], frames=frames, bend=1.4, stiff=9); s = G.push_out(s, r.cv, r.cf, .008); s = s if over is None else G.push_out(s, over.v, over.f, .007); s[:, 1] = np.maximum(s[:, 1], .02)
    pals = [('trim' if (i // m) >= n - 1 - max(1, round(trim / ((yt - y_hem) / n))) and trim else pal) for i in range(len(f))]
    if split: # 前後開衩：拿掉正前方與正後方的一條，走路露出褲子
        a = np.degrees(np.arctan2(s[:, 0], s[:, 2])); keep = [not ((i // m) > 1 and abs(a[q]).mean() < split) for i, q in enumerate(f)]; f = [q for q, z in zip(f, keep) if z]; pals = [q for q, z in zip(pals, keep) if z]
    f = outward(s, f, s * [1, 0, 1] + [0, 0, .01])
    if bones and not r.skirt_pos:
        yc = max(.06 * k, min(y_hem, yt - .54 * k)); r.chain = (yt, yc); rings = s.reshape(n, m, 3)
        for kk in range(SK_N):
            an = kk / SK_N * 2 * np.pi
            for i in range(SK_S + 1):
                y = yt + (yc - yt) * i / SK_S; z = (yt - y) / (yt - y_hem) * (n - 1); j = int(round(kk / SK_N * m)) % m; q = rings[min(n - 1, round(z)), j]; r.skirt_pos[(kk, i)] = np.array([q[0], y, q[2]])
    return Part(s, f, skirt_weights(r, s, yt, y_hem) if bones else near_W(r, s), pals, 'cloth', sway=np.clip((yt - s[:, 1]) / (yt - y_hem), 0, 1) * .6, name='skirt')
def _tors(r):
    if not hasattr(r, '_t'):
        I = mh.IDX; a = r.cW[:, [I[f'{x}_{q}'] for x in ('upperarm', 'lowerarm', 'hand', 'clavicle') for q in 'lr']].sum(1); r._t = [f for f in r.cf if a[f].max() < .4]
    return r._t
def cinch(r, parts, band):
    """把腰封高度內的衣料收到腰封以內。"""
    y = r.waist + .005; R = np.array(r.belt_r)
    for p in parts:
        if p.name not in ('top', 'skirt', 'pants', 'collar', 'inner'): continue
        d = p.v - [0, 0, -.01]; rr = np.hypot(d[:, 0], d[:, 2]); a = (np.arctan2(d[:, 0], d[:, 2]) / (2 * np.pi) * len(R)) % len(R); i = np.floor(a).astype(int) % len(R); lim = R[i] * (1 - a % 1) + R[(i + 1) % len(R)] * (a % 1) - {'collar': -.001, 'pants': .010, 'top': .008}.get(p.name, .003); arm = p.W[:, [J[f'{x}_{q}'] for x in ('upperarm', 'lowerarm', 'hand') for q in 'lr']].sum(1)
        k = np.clip(1.6 - abs(p.v[:, 1] - y) / (band * .5), 0, 1) * (arm < .3); k = np.where((p.v[:, 1] < y) & (arm < .3), 1, k) if p.name == 'top' else k; t = np.where(rr > lim, 1 + (lim / np.maximum(rr, 1e-6) - 1) * k, 1); p.v[:, 0] = d[:, 0] * t; p.v[:, 2] = d[:, 2] * t - .01
def belt(r, width=0.075, pal='belt', lift=.017, knot=True, plaque=None, tails=.42):
    k = r.k; y = r.waist + .005; m = 48; a = np.linspace(0, 2 * np.pi, m, endpoint=False); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); rings = []
    base = np.maximum.reduce([G.ring_radius(r.cv, _tors(r), np.array([0, y + o, -.01]), d) for o in (-width * .5 * k, 0, width * .5 * k)])
    for _ in range(4): base = np.maximum(base, (np.roll(base, 1) + np.roll(base, -1)) / 2) * .5 + (np.roll(base, 1) + np.roll(base, -1)) * .25
    base = base + lift
    for yy, o in ((-.5, -.006), (-.46, .001), (-.2, .0035), (.2, .0035), (.46, .001), (.5, -.006)): rr = base + o; rings.append(np.stack([np.sin(a) * rr, np.full(m, y + yy * width * k), np.cos(a) * rr - .01], 1))
    v, f = G.tube(np.stack(rings), flip=True); W = np.tile(one('pelvis') * .55 + one('spine_01') * .45, (len(v), 1)); out = [Part(v, f, W, pal, 'cloth', name='belt')]; r.belt_r = base
    fz = float(np.interp(0, [0, 1], [base[0], base[1]])) - .01
    if plaque: v, f = lathe([(0, .004), (.012, .0055), (.017, .004), (.019, 0)], 16, axis='z'); v = v * [1.5, 1.1, 1] * k + [0, y, fz + .006]; out.append(Part(v, f, np.tile(W[0], (len(v), 1)), plaque, 'metal'))
    if tails: # 垂帶
        for sx, ln in ((-.012, tails), (.02, tails * .82)):
            x0 = -.055 * k; n = 8; yy = np.linspace(y, y - ln * k, n); zz = [_front_z(r, x0 + sx, yv, fz) + .012 for yv in yy]; p = np.stack([x0 + sx + np.sin(np.linspace(0, 2, n)) * .012, yy, zz], 1); v, f = G.ribbon(p, np.tile([0, 0, 1.], (n, 1)), .034 * k, .0025); out.append(Part(v, f, skirt_weights(r, v, r.waist, .1), pal, 'cloth', sway=np.clip((y - v[:, 1]) / (ln * k), 0, 1), name='tail'))
        if knot: v, f = sphere(12, 8); v = v * [.024, .02, .016] * k + [-.05 * k, y, _front_z(r, -.05 * k, y, fz) + .012]; out.append(Part(v, f, np.tile(W[0], (len(v), 1)), pal, 'cloth'))
    def belt_z(x):
        R = float(base[0])
        for _ in range(3): q = math.asin(max(-.95, min(.95, x / R))) / (2 * math.pi) * m; i0 = math.floor(q); R = float(base[i0 % m] * (1 - q + i0) + base[(i0 + 1) % m] * (q - i0))
        return math.sqrt(max(R * R - x * x, 1e-6)) - .01
    r.belt_z = belt_z
    return out
def _front_z(r, x, y, d):
    z = d
    for t in getattr(r, 'front', []):
        h = t.ray_cast(Vector((x, y, .8)), Vector((0, 0, -1)))
        if h[0]: z = max(z, h[0].z)
    return z
def trousers(r, loose=.03, gather=.34, wrap=True, low=.12, frames=35, pal='pants'):
    """褲：小腿以下收進綁腿。gather 為綁腿上緣高度（公尺，1.75 m 身高時）。"""
    k = r.k; I = mh.IDX; sel = [f for f in r.tights if r.arm[f].max() < .2 and r.v[f, 1].max() < r.waist + .06 and r.v[f, 1].min() > low * k]; v, f, w, _ = G.compact(r.v, sel, r.b.W); v, f, w = G.subdivide(v, f, w); n = G.normals(v, f); g = gather * k; y = v[:, 1]
    fat = np.clip((y - g) / .05, 0, 1) * np.clip((r.P['thigh_l'][1] - .10 * k - y) / .14, .0, 1); off = v + n * (.008 + loose * fat)[:, None]
    pin = np.clip((y - (r.waist - .02)) / .03, 0, 1) + np.clip((g - y) / .02, 0, 1); s = G.simulate(off, f, np.clip(pin, 0, 1), [(r.cv, r.cf)], frames=frames, bend=.9); s = G.push_out(s, r.cv, r.cf, .007)
    if wrap: # 綁腿：螺旋纏帶的凹凸
        a = np.arctan2(s[:, 0] - np.sign(s[:, 0]) * abs(r.P['calf_l'][0]), s[:, 2]); m = (y < g); s += G.normals(s, f) * (m * (.0035 + .003 * np.sign(np.sin(y * 130 / k + a))))[:, None]
    s, f, _, (w,) = cut(s, f, s[:, 1] - g, (w,))
    return Part(s, f, w, ['belt' if wrap and s[q, 1].mean() < g else pal for q in f], 'cloth', nrm=None, name='pants')
def shoes(r, kind='cloth', top_y=.13):
    k = r.k; sel = [f for f in r.tights if r.leg[f].min() > .6 and r.v[f, 1].min() < top_y * k]; v, f, w, _ = G.compact(r.v, sel, r.b.W); v, f, w = G.subdivide(v, f, w); n = G.normals(v, f); o = v + n * (.009 if kind != 'sandal' else .006) + (n * (.009 * np.clip((v[:, 1] / k - top_y + .12) / .06, 0, 1))[:, None] if kind == 'boot' else 0); lo = o[:, 1] < .035 * k
    # 趾頭撫平：鞋面取外包
    for sg in (1, -1):
        m = o[:, 0] * sg > 0; foot = m & (o[:, 1] < .07 * k); c = o[foot].mean(0); fx = o[foot]; t = (fx[:, 2] - fx[:, 2].min()) / np.ptp(fx[:, 2]); toe = np.clip((t - .72) / .28, 0, 1); x = fx[:, 0] - c[0]; lim = .045 * k * np.sqrt(np.clip(1 - toe ** 2.4 * .75, 0, 1)); fx[:, 0] = c[0] + np.clip(x, -lim, lim); fx[:, 1] += toe * .004; o[foot] = fx
    for _ in range(3): # 拉普拉斯平滑腳掌
        s = np.zeros_like(o); c = np.zeros(len(o))
        for q in f:
            for a, b in zip(q, q[1:] + q[:1]): s[a] += o[b]; s[b] += o[a]; c[a] += 1; c[b] += 1
        z = (o[:, 1] < .09 * k); o[z] = o[z] * .5 + (s[z] / c[z, None]) * .5
    y = o[:, 1]; o[:, 1] = np.where(y < .02 * k, np.maximum(y * .3 + .010, .010), y); hem = (top_y - .035) * k
    if kind == 'boot': o, f, _, (w,) = cut(o, f, o[:, 1] - hem, (w,))
    out = [Part(o, f, w, ['trim' if kind == 'boot' and o[q, 1].mean() > hem else 'shoe' for q in f], 'leather' if kind == 'boot' else 'cloth', name='shoes')]
    from scipy.spatial import ConvexHull
    for q, sg in (('l', 1), ('r', -1)): # 千層底：腳掌外包輪廓往下擠出
        p = o[(o[:, 0] * sg > 0) & (o[:, 1] < .04 * k)][:, [0, 2]]; h = p[ConvexHull(p).vertices]; c = h.mean(0); d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(np.vstack([h, h[:1]]), axis=0), axis=1))]); t = np.linspace(0, d[-1], 28, endpoint=False); h = np.stack([np.interp(t, d, np.append(h[:, i], h[0, i])) for i in (0, 1)], 1)
        for _ in range(2): h = (h * 2 + np.roll(h, 1, 0) + np.roll(h, -1, 0)) / 4
        rg = [np.stack([c[0] + (h[:, 0] - c[0]) * z, np.full(28, yy), c[1] + (h[:, 1] - c[1]) * z], 1) for z, yy in ((.02, .0), (.98, .0), (1.05, .003), (1.05, .014), (.96, .019))]; vv, ff = G.tube(np.stack(rg)); ww = np.zeros((len(vv), len(ALLJ)), np.float32); bz = r.P['ball_' + q][2]; kb = np.clip((vv[:, 2] - bz + .02) / .04, 0, 1); ww[:, J['ball_' + q]] = kb; ww[:, J['foot_' + q]] = 1 - kb; out.append(Part(vv, ff, ww, 'under' if kind != 'boot' else 'shoe', 'cloth', name='sole'))
    return out
def skin_normals(r):
    if not hasattr(r, '_sn'): r._sn = G.normals(r.v, [mh.FACES[i] for i in mh.group_faces('body')])
    return r._sn
def skin_part(r, chest=True, hands=True, neck=True):
    I = mh.IDX; W = r.b.W; hn = W[:, [i for n, i in I.items() if n.startswith(('hand', 'thumb', 'index', 'middle', 'ring', 'pinky'))]].sum(1); wr = W[:, [I['lowerarm_l'], I['lowerarm_r']]].sum(1); hw = W[:, [I[q] for q in ('head', 'jaw', 'eye_l', 'eye_r', 'lid_l', 'lid_r')]].sum(1); out = []; bf = [mh.FACES[i] for i in mh.group_faces('body')]; nk = r.P['neck_01']; sel = []; sl = getattr(r, 'sleeve', 1.0)
    def armt(c):  # 沿手臂的位置（0 肩、1 腕）：短袖露出前臂
        q = 'l' if c[0] > 0 else 'r'; S, E, H = r.P['upperarm_' + q], r.P['lowerarm_' + q], r.P['hand_' + q]; a, b = np.linalg.norm(E - S), np.linalg.norm(H - E); t1 = np.dot(c - S, E - S) / a; t2 = np.dot(c - E, H - E) / b; return (t1 if t2 < 0 else a + t2) / (a + b)
    for f in bf:
        c = r.v[f].mean(0)
        if hands and (hn[f].min() > .25 or (wr[f].max() > .5 and np.linalg.norm(c - r.P['hand_l' if c[0] > 0 else 'hand_r']) < .075 * r.k)): sel.append(f)
        elif sl < .95 and r.arm[f].min() > .6 and armt(c) > sl - .16: sel.append(f)
        elif chest and c[2] > nk[2] and abs(c[0]) < .098 * r.k and nk[1] - .21 * r.k < c[1] and W[f][:, I['head']].max() < .3 and r.arm[f].max() < .05: sel.append(f)
        elif neck and c[1] > nk[1] - .03 * r.k and W[f][:, I['neck_01']].max() > .25 and hw[f].max() < .5 and (c[1] > nk[1] + .05 * r.k or abs(c[0]) < .078 * r.k): sel.append(f) # 斜方肌那片藏在衣下，頭一轉會從領後穿出來
    v, f, w, u = G.compact(r.v, sel, W); return Part(v, f, w, 'skin', 'skin', np.full((len(v), 2), -1.0), nrm=skin_normals(r)[u], name='skin')

# ---------- 基本形 ----------
def lathe(prof, m=16, axis='y'):
    a = np.linspace(0, 2 * np.pi, m, endpoint=False); rg = np.stack([np.stack([np.sin(a) * rr, np.full(m, y), np.cos(a) * rr], 1) for rr, y in [(max(r, 1e-4), y) for r, y in prof]]); v, f = G.tube(rg, flip=prof[-1][1] < prof[0][1])
    if axis == 'z': v = np.stack([v[:, 0], v[:, 2], v[:, 1]], 1); f = [q[::-1] for q in f]
    return v, f
def sphere(m=14, n=9): return lathe([(math.sin(math.pi * i / (n - 1)), -math.cos(math.pi * i / (n - 1))) for i in range(n)], m)
def cyl(a, b, r0, r1=None, m=10):
    a, b = np.asarray(a, float), np.asarray(b, float); r1 = r0 if r1 is None else r1; v, f = lathe([(0, 0), (r0, 0), (r1, 1), (0, 1)], m); d = b - a; L = np.linalg.norm(d); v[:, 1] *= L; R = mh.minrot(np.array([0, 1., 0]), d) if abs(d[1] / L + 1) > 1e-6 else np.diag([1, -1, -1.]); return v @ R.T + a, f
