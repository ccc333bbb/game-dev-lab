"""樹、竹、灌木：枝幹用樹皮層、葉子用葉片圖集的卡片。每株輸出 <名>.glb，內含 trunk / leaf 兩個網格與低模 leaf_lo / trunk_lo。
頂點色：R 天光遮蔽、G 色調變化、B 風的相位、A 擺幅。用法：python plants.py <圖集資料夾> <輸出>"""
import sys, os, math, json, numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '../chars'))
nz = lambda v: v / max(1e-9, np.linalg.norm(v)); META = json.load(open(sys.argv[1] + '/foliage.json')) if len(sys.argv) > 1 else {}
class Mesh:
    def __init__(s): s.p, s.n, s.u, s.c, s.i = [], [], [], [], []
    def add(s, p, n, u, c, i): b = len(s.p); s.p += list(p); s.n += list(n); s.u += list(u); s.c += list(c); s.i += [[q + b for q in t] for t in i]
    def out(s, name): return {'name': name, 'pos': np.array(s.p, np.float32), 'nrm': np.array(s.n, np.float32), 'uv': np.array(s.u, np.float32), 'col': np.clip(np.array(s.c) * 255, 0, 255).astype(np.uint8), 'idx': np.array(s.i, np.uint32)}
class Plant:
    def __init__(s, seed): s.r = np.random.default_rng(seed); s.T, s.L, s.Tl, s.Ll = Mesh(), Mesh(), Mesh(), Mesh(); s.cards = []; s.limbs = []
    def rv(s, k=1.): return s.r.normal(0, k, 3)
    def path(s, o, d, L, n=8, wob=.12, lift=0.0, taper=None):
        p = np.array(o, float); d = nz(np.array(d, float)); P = [p.copy()]
        for i in range(n): d = nz(d + s.rv(wob) + np.array([0, lift, 0])); p = p + d * L / n; P.append(p.copy())
        return np.array(P)
    def limb(s, P, r0, r1, n=7, rough=.12, root=0.0, sway=0.0, sway1=0.0, uv=1.0):
        s.limbs.append((np.array(P), r0, r1, sway, sway1, root)); s._limb(s.T, P, r0, r1, n, rough, root, sway, sway1)
        if r0 > .05: Q = np.array(P)[:: max(1, len(P) // 4)] if len(P) > 5 else np.array(P); Q = np.vstack([Q, P[-1]]) if not np.allclose(Q[-1], P[-1]) else Q; s._limb(s.Tl, Q, r0, r1, 4, 0, root, sway, sway1)
    def _limb(s, M, P, r0, r1, n, rough, root, sway, sway1):
        P = np.array(P, float); m = len(P); ps, ns, us, cs, ix = [], [], [], [], []; L = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]); x = None; ph = s.r.uniform(0, 1)
        for i in range(m):
            t = i / (m - 1); d = nz(P[min(i + 1, m - 1)] - P[max(i - 1, 0)]); x = nz(np.cross(d, [0, 0, 1.] if abs(d[2]) < .9 else [1., 0, 0])) if x is None else nz(x - d * (x @ d)); y = np.cross(d, x); r = r0 + (r1 - r0) * t ** .8
            for k in range(n + 1):
                a = 2 * math.pi * (k % n) / n; q = x * math.cos(a) + y * math.sin(a); rr = r * (1 + rough * math.sin(a * 3 + i * 1.7 + ph * 9) * (1 - t)); 
                if root: rr *= 1 + root * max(0, 1 - L[i] / (r0 * 3.2)) ** 2 * (1 + .55 * math.sin(a * 5 + ph * 7))
                ps.append(P[i] + q * rr); ns.append(q); us.append([k / n * max(1, round(2 * math.pi * r0 * 1.2)), L[i]]); cs.append([.55 + .45 * min(1, P[i][1] / 1.2) if root else .8, .5, ph, (sway + (sway1 - sway) * t)])
        for i in range(m - 1):
            for k in range(n): a = i * (n + 1) + k; b = a + n + 1; ix += [[a, a + 1, b + 1], [a, b + 1, b]]
        M.add(ps, ns, us, cs, ix)
    def card(s, cell, o, d, n, size, ao, ctr, sway=.5, lo=False, only_lo=False, seg=1, droop=0.0, tone=None):
        """以枝基為錨點的一張葉片卡。d 生長方向、n 卡面法線、ctr 用來把法線揉圓的樹冠中心。"""
        m = META[cell]; d = nz(np.array(d, float)); n = nz(np.array(n, float) - d * (np.array(n, float) @ d)); x = np.cross(d, n); H = size / max(1, m['aspect']); W = H * m['aspect']; au, av = m['anchor']; tone = s.r.uniform() if tone is None else tone; ph = s.r.uniform(); down = 1 if av < .5 else 0
        def put(M, k=1.0):
            ps, ns, us, cs, ix = [], [], [], [], []; o_ = np.array(o, float)
            for j in range(seg + 1):
                v = j / seg; h = (av - v) if not down else (v - av)
                for q in (0, 1):
                    p = o_ + x * ((q - au) * W * k) + d * (h * H * k) + np.array([0, -droop * max(0, h) ** 2 * H, 0]); ps.append(p); w = nz(p - ctr); ns.append(nz(w * .8 + n * (.45 if n @ w > 0 else -.45) + np.array([0, .25, 0]))); us.append([m['u'][q], m['v'][0] + (m['v'][1] - m['v'][0]) * v]); cs.append([ao, tone, ph, sway * (.35 + .65 * min(1, abs(h)))])
            for j in range(seg): a = j * 2; ix += [[a, a + 1, a + 3], [a, a + 3, a + 2]]
            M.add(ps, ns, us, cs, ix)
        if not only_lo: put(s.L)
        if lo: put(s.Ll, 1.45)
    def ball(s, c, r, k, cells, size, ctr, flat=.8, up=.25, lo_every=4, aomin=.35, sway=.55):
        """一團葉：卡片由團心往外長。"""
        for i in range(k):
            y = 1 - 2 * (i + .5) / k; a = i * 2.39996 + s.r.uniform(-.3, .3); d = np.array([math.cos(a) * math.sqrt(1 - y * y), y, math.sin(a) * math.sqrt(1 - y * y)]); o = c + d * [r * .45, r * .45 * flat, r * .45] + s.rv(r * .08); dd = nz(d * [1, flat, 1] + [0, up, 0] + s.rv(.25)); h = nz(o - ctr); ao = np.clip(aomin + (1 - aomin) * (.55 + .5 * d[1]) * (.75 + .25 * h[1]), .2, 1)
            s.card(cells[s.r.integers(len(cells))], o, dd, nz(np.cross(dd, s.rv())), size * s.r.uniform(.85, 1.2), ao, ctr, sway, lo=i % lo_every == 0)
    def write(s, path, name, bark):
        import glb; ms = [m.out(n) for n, m in (('trunk', s.T), ('leaf', s.L), ('trunk_lo', s.Tl), ('leaf_lo', s.Ll)) if m.p]; glb.write(f'{path}/{name}.glb', ms, extras={'bark': bark}); print(name.ljust(10), ' '.join(f"{m['name']}:{len(m['idx'])}" for m in ms), 'h', round(float(max(m['pos'][:, 1].max() for m in ms)), 2), flush=True)
def broad(seed, H, R, limbs, blob, cells, size, k=26, lean=.12, fork=.42, tw=.055, **kw):
    q = Plant(seed); tr = q.path([0, -.3, 0], [lean * q.r.uniform(-1, 1), 1, lean * q.r.uniform(-1, 1)], H * .74, 9, .09); q.limb(tr, H * tw, H * .014, 9, .10, root=.55, sway1=.10); ctr = np.array([tr[-1][0], H * .60, tr[-1][2]]); tips = [tr[-1]]
    for i in range(limbs):
        a = i * 2.4 + q.r.uniform(-.4, .4); j = min(8, int(9 * (fork + (1 - fork) * i / limbs))); o = tr[j]; L = R * q.r.uniform(.75, 1.05) * (1 - .35 * i / limbs); P = q.path(o, [math.cos(a), .55 + .5 * i / limbs, math.sin(a)], L, 6, .14, .05); q.limb(P, H * tw * .42 * (1 - .4 * i / limbs), .02, 6, .06, sway=.05, sway1=.25); tips.append(P[-1])
        for z in range(2): b = a + (z * 2 - 1) * q.r.uniform(.5, 1.0); S = q.path(P[3], [math.cos(b), .5, math.sin(b)], L * .55, 4, .12, .04); q.limb(S, H * tw * .2, .015, 5, 0, sway=.1, sway1=.3); tips.append(S[-1])
    for t in tips: q.ball(t, blob * q.r.uniform(.85, 1.2), k, cells, size, ctr, **kw)
    return q
def ancient(seed, cells, size=1.55):
    """廣場古樹：合抱的老幹自腰際分岔，粗枝平展再上揚，葉團壓成一層層，枝幹露在下面。"""
    q = Plant(seed); tr = q.path([0, -.35, 0], [.10, 1, .04], 3.1, 6, .05); q.limb(tr, .86, .56, 13, .16, root=.75, uv=1.0); ctr = np.array([tr[-1][0], 4.6, tr[-1][2]]); pads = []
    for i in range(5): # 盤在主幹外的老根與攀附的幹
        a = i * 1.257 + .5; r0 = np.array([math.cos(a) * .62, -.2, math.sin(a) * .62]); q.limb(np.array([r0 * [2.1, 1, 2.1] + [0, -.12, 0], r0 * [1.35, 1, 1.35] + [0, .22, 0], r0 + [0, .95, 0], tr[4] + r0 * [.62, 0, .62]]), .15, .20, 7, .10, sway1=.0)
    n = 7
    for i in range(n + 2):
        top = i >= n; a = i * 2 * math.pi / n + q.r.uniform(-.22, .22); L = (3.3 if not top else 1.7) * q.r.uniform(.88, 1.15); up = .62 + .5 * (i % 2) if not top else 2.6; o = tr[4 + i % 3 - (0 if top else 1)] + np.array([0, .25, 0]); P = q.path(o, [math.cos(a), up, math.sin(a)], L, 7, .15, .035); q.limb(P, .30 if not top else .34, .07, 8, .10, sway=.0, sway1=.10); pads.append((P[-1], 1.45))
        for z in range(3): b = a + (z - 1) * q.r.uniform(.75, 1.05); S = q.path(P[3 + z], [math.cos(b), .55 + .25 * z, math.sin(b)], L * (.62 - .07 * z), 5, .15, .05); q.limb(S, .12, .025, 6, .05, sway=.06, sway1=.22); pads.append((S[-1], 1.15 + .25 * (z == 1)))
    for c, r in pads:
        r *= q.r.uniform(.9, 1.15); k = int(15 * r)
        for j in range(k): # 扁平葉團：頂面朝天、邊緣下垂
            b = j * 2.39996; f = math.sqrt((j + .5) / k); d = nz(np.array([math.cos(b) * f * 1.1, .85 - .75 * f + q.r.uniform(-.1, .15), math.sin(b) * f * 1.1])); o = c + np.array([math.cos(b) * f * r * .72, .30 * r * (1 - f * f) - .10, math.sin(b) * f * r * .72]) + q.rv(.06); h = min(1, max(0, (o[1] - 3.4) / 4.2)); q.card(cells[q.r.integers(len(cells))], o, d, nz(np.array([0, 1., 0]) + q.rv(.5)), size * q.r.uniform(.8, 1.2), .34 + .66 * (.35 + .65 * (1 - f * .55)) * (.55 + .45 * h), c - np.array([0, r * 1.0, 0]), .5, lo=j % 4 == 0)
    return q
def pine(seed, H, pads, lean=.25, crown=1.0, cells=('pine_a', 'pine_b'), dead=False, size=.95):
    """松：主幹 S 形，枝條近水平，針葉壓成一層層雲片。"""
    q = Plant(seed); tr = q.path([0, -.3, 0], [lean, 1, lean * .3], H * .92, 12, .13, .10); q.limb(tr, H * .040, H * .012, 9, .10, root=.5, sway1=.08); ctr = np.array([tr[8][0], H * .55, tr[8][2]])
    for i in range(pads + 1):
        t = .42 + .58 * i / pads; j = min(12, int(12 * t)); a = i * 2.25 + q.r.uniform(-.4, .4); L = H * .34 * crown * (1.18 - .85 * (t - .42) / .58) * q.r.uniform(.8, 1.15) if i < pads else .1; P = q.path(tr[j], [math.cos(a), .10 + .3 * (t - .4), math.sin(a)], L, 6, .16, .02); q.limb(P, H * .016 * (1.35 - t), .015, 6, .05, sway=.04, sway1=.16)
        if dead:
            for z in range(3): S = q.path(P[2 + z], nz(np.array([math.cos(a + (z - 1) * 1.0), q.r.uniform(-.1, .5), math.sin(a + (z - 1) * 1.0)])), L * .5, 4, .2); q.limb(S, H * .007, .008, 4, 0, sway=.05, sway1=.1)
            continue
        for e in ([P[-1], P[4] + q.rv(.15) * [1, .2, 1]] + ([P[3] + np.array([math.cos(a + 1.3), 0, math.sin(a + 1.3)]) * L * .25] if L > H * .2 else [])):
            r = H * .115 * crown * q.r.uniform(.85, 1.2); n = 15
            for c in range(n): # 雲片：由中心往外平鋪、中央隆起
                b = c * 2.4; f = math.sqrt((c + .5) / n); d = nz(np.array([math.cos(b) * f, .62 - .55 * f + q.r.uniform(-.08, .12), math.sin(b) * f])); o = e + np.array([math.cos(b) * f * r * .5, .04 - .10 * f, math.sin(b) * f * r * .5]); q.card(cells[c % len(cells)], o, d, nz(np.array([0, 1., 0]) + q.rv(.35)), size * H / 8 * q.r.uniform(.8, 1.15), .55 + .45 * (1 - f * .5) * (.7 + .3 * t), e - np.array([0, r * 1.2, 0]), .35, lo=c % 5 == 0)
    return q
def willow(seed, H=7.0):
    """垂柳：主幹在一人多高處分岔，粗枝先上揚再向外拱，柳條分四層繞冠一圈垂下，長短參差，露得出幹與枝。"""
    q = Plant(seed); tr = q.path([0, -.3, 0], [.28, 1, .1], H * .46, 7, .11, .05); q.limb(tr, H * .064, H * .038, 10, .18, root=.6, sway1=.05); top = tr[-1]; ctr = np.array([top[0], H * .66, top[2]])
    def strand(o, out, h, w, ao, lo): # 柳條：離枝先往外拱，再直直垂下
        m = META['willow']; x = nz(np.array([-out[2], 0, out[0]]) + q.rv(.45) * [1, 0, 1]); tone, ph = q.r.uniform(), q.r.uniform(); seg = 5; W = w * m['aspect'] * 2.2
        for M, sg, k in ((q.L, seg, 1.0),) + (((q.Ll, 2, 1.9),) if lo else ()):
            ps, ns, us, cs, ix = [], [], [], [], []
            for a in range(sg + 1):
                t = a / sg; c = o + out * (.42 * (1 - math.exp(-3.2 * t))) + np.array([0, .10 * math.sin(math.pi * min(1, t * 3)) - h * t ** 1.12, 0])
                for e in (0, 1): p_ = c + x * ((e - .5) * W * k); ps.append(p_); ns.append(nz(nz(p_ - ctr) * .8 + out * .5 + np.array([0, .3, 0]))); us.append([m['u'][e], m['v'][0] + (m['v'][1] - m['v'][0]) * t]); cs.append([ao, tone, ph, .25 + .75 * t])
            for a in range(sg): b = a * 2; ix += [[b, b + 1, b + 3], [b, b + 3, b + 2]]
            M.add(ps, ns, us, cs, ix)
    n = 11; c = 0
    for i in range(n):
        a = i * 2.39996 + q.r.uniform(-.25, .25); up = i >= 7; L = H * (q.r.uniform(.36, .50) if not up else q.r.uniform(.30, .40)); P = q.path(tr[-1 - i % 3], [math.cos(a) * (.8 if not up else .4), 1.5, math.sin(a) * (.8 if not up else .4)], L, 8, .10, -.155 if not up else -.06); q.limb(P, H * .021, .012, 6, .06, sway=.04, sway1=.22)
        for z in (3, 5): # 細枝把柳條帶開，不只掛在粗枝上
            b = a + (1 if z == 3 else -1) * q.r.uniform(.6, 1.0); S = q.path(P[z], [math.cos(b), .45, math.sin(b)], L * q.r.uniform(.38, .55), 4, .14, -.12); q.limb(S, H * .009, .008, 4, 0, sway=.12, sway1=.28)
            for o in S[1:]:
                for _ in range(2): out = nz(np.array([math.cos(b), 0, math.sin(b)]) + q.rv(.5) * [1, 0, 1]); h = min(H * q.r.uniform(.16, .46), o[1] - q.r.uniform(.7, 2.6)); strand(o + q.rv(.07), out, max(.5, h), q.r.uniform(.16, .24), .6 + .4 * q.r.uniform(), c % 3 == 0); c += 1
        for j in range(2, 9):
            for z in range(2):
                o = P[j] + q.rv(.10); b = a + q.r.uniform(-1.3, 1.3); out = np.array([math.cos(b), 0, math.sin(b)]); r = q.r.uniform(); h = min(H * (.14 + .46 * r ** 1.3) * (.65 + .35 * j / 8), o[1] - q.r.uniform(.55, 2.8)); strand(o, out, max(.45, h), q.r.uniform(.16, .25), .45 + .55 * q.r.uniform(), c % 3 == 0); c += 1
    return q
def plum(seed, H=3.9, flowers=True):
    q = Plant(seed); tr = q.path([0, -.2, 0], [.45, 1, .1], H * .5, 7, .20, .05); q.limb(tr, H * .055, H * .030, 8, .16, root=.6); ctr = np.array([tr[-1][0], H * .62, tr[-1][2]])
    for i in range(7):
        a = i * 2.4 + q.r.uniform(-.5, .5); P = q.path(tr[-1 - i % 4], [math.cos(a), .55, math.sin(a)], H * q.r.uniform(.32, .48), 6, .24, .05); q.limb(P, H * .019, .010, 6, .08, sway1=.12)
        for j in range(2, 7):
            for z in range(2): d = nz(nz(P[j] - P[j - 1]) + q.rv(.55) + [0, .25, 0]); q.card('plum', P[j], d, q.rv(), H * q.r.uniform(.24, .34), .8, ctr, .35, lo=j % 2 == 0 and z == 0)
    return q
def bamboo(seed, H):
    q = Plant(seed); a = q.r.uniform(0, 6.28); P = []; p = np.array([0, -.2, 0.]); d = np.array([math.cos(a) * .05, 1, math.sin(a) * .05]); n = 13
    for i in range(n + 1): P.append(p.copy()); d = nz(d + np.array([math.cos(a), 0, math.sin(a)]) * (.010 + .040 * (i / n) ** 2 + .30 * (i / n) ** 7)); p = p + d * H / n
    P = np.array(P); r = .042 + H * .0016; ps, ns, us, cs, ix = [], [], [], [], []; m = 6; row = 0 # 竹節：節點處微凸
    for i in range(n + 1):
        t = i / n
        for o, k in (((-.012, 1.0), (0, 1.22), (.012, 1.0)) if 0 < i < n else ((0, 1.0),)):
            c = P[i] + np.array([0, o, 0]); rr = r * (1 - .72 * t) * k
            for j in range(m): b = 2 * math.pi * j / m; e = np.array([math.cos(b), 0, math.sin(b)]); ps.append(c + e * rr); ns.append(e); us.append([j / m, 1.0 if o == 0 and 0 < i < n else 0.0]); cs.append([.55 + .45 * min(1, t * 2), .5 + (.35 if o == 0 else 0), .5, t ** 2 * .9])
            row += 1
    for i in range(row - 1):
        for j in range(m): a_ = i * m + j; b_ = i * m + (j + 1) % m; ix += [[a_, b_, b_ + m], [a_, b_ + m, a_ + m]]
    q.T.add(ps, ns, us, cs, ix); keep = [0, 4, 8, n]; q._limb(q.Tl, P[keep], r, r * .3, 3, 0, 0, 0, .6); ctr = P[int(n * .6)]
    for i in range(int(n * .36), n + 1): # 每節錯開抽兩三根細枝，葉簇小、往下垂，竿子到梢都看得見
        t = i / n; k = 3 if i < n else 2
        for z in range(k):
            b = i * 2.4 + z * 2 * math.pi / k + q.r.uniform(-.45, .45); L = (1.05 - .62 * t) * q.r.uniform(.7, 1.15); S = q.path(P[i], [math.cos(b), .85, math.sin(b)], L, 3, .10, -.22); q._limb(q.T, S[[0, -1]], .009, .004, 3, 0, 0, t ** 2 * .9, t ** 2 * .9 + .15); c = P[i] + (S[-1] - P[i]) * .5 - np.array([0, .55, 0])
            for e, o in enumerate((S[1], S[2], S[3])):
                if e == 0 and t > .8: continue
                w = b + q.r.uniform(-.9, .9); h_ = q.r.uniform(.25, 1.05); d = nz(np.array([math.cos(w) * h_, -1, math.sin(w) * h_])); q.card(('bamboo_a', 'bamboo_b')[(e + z) % 2], o, d, [math.cos(w) + q.r.uniform(-.6, .6), .2, math.sin(w) + q.r.uniform(-.6, .6)], q.r.uniform(.70, 1.0) * (1.08 - .3 * t), .42 + .58 * t * q.r.uniform(.8, 1), c, .85, lo=e == 2, seg=1)
    return q
def tuft(seed, cells, k, size, spread, flat=.25, sway=.8, lo=2):
    q = Plant(seed); ctr = np.array([0, -size * .6, 0.])
    for i in range(k): a = i * math.pi / k * (1 if spread < .12 else 2) + q.r.uniform(-.25, .25); o = np.array([math.cos(a * 2.4) * spread * q.r.uniform(.2, 1), -.03, math.sin(a * 2.4) * spread * q.r.uniform(.2, 1)]); q.card(cells[i % len(cells)], o, nz(np.array([math.cos(a + 1.57) * flat * q.r.uniform(-1, 1), 1, math.sin(a + 1.57) * flat * q.r.uniform(-1, 1)])), [math.cos(a), .15, math.sin(a)], size * q.r.uniform(.8, 1.2), .9, ctr, sway, lo=i % lo == 0)
    return q
def dome(seed, cells, R, k, size, h=.8, sway=.35):
    q = Plant(seed); ctr = np.array([0, -R * .3, 0.])
    for i in range(k): y = (i + .5) / k; a = i * 2.39996; s_ = math.sqrt(1 - y * y); d = np.array([math.cos(a) * s_, y, math.sin(a) * s_]); o = d * [R * .45, R * .45 * h, R * .45]; dd = nz(d * [1, h, 1] + [0, .35, 0] + q.rv(.15)); q.card(cells[i % len(cells)], o, dd, q.rv(), size * q.r.uniform(.85, 1.15), .42 + .58 * y ** .6, ctr, sway, lo=i % 3 == 0)
    return q
if __name__ == '__main__':
    out = sys.argv[2]; os.makedirs(out, exist_ok=True); W = lambda n, q, b='bark': q.write(out, n, b)
    W('tree_a', broad(3, 7.2, 2.5, 6, 1.25, ('broad_a', 'broad_b'), 1.25, 20)); W('tree_b', broad(11, 6.4, 2.9, 7, 1.15, ('broad_a', 'broad_b', 'broad_a'), 1.2, 18, lean=.3, fork=.34))
    W('old_tree', ancient(29, ('broad_a', 'broad_b'))); W('maple', broad(17, 6.0, 2.4, 6, 1.15, ('maple',), 1.2, 18, fork=.36))
    W('pine_a', pine(5, 8.6, 9), 'bark_pine'); W('pine_b', pine(8, 7.4, 8, lean=.5, crown=1.15), 'bark_pine'); W('dead_pine', pine(21, 5.4, 7, lean=.5, dead=True), 'bark_pine')
    W('willow', willow(4)); W('plum', plum(6)); [W(f'bamboo_{i}', bamboo(40 + i, h_), 'bamboo') for i, h_ in enumerate((8.6, 7.4, 6.4))]
    W('bush_a', dome(50, ('bush', 'broad_b'), .62, 22, .62)); W('bush_b', dome(51, ('bush',), .45, 16, .5, 1.0)); W('tea', dome(52, ('tea',), .50, 24, .46, .62)); W('fern', tuft(53, ('fern',), 5, .75, .10, .7)); W('weed', tuft(54, ('weed', 'grass'), 5, .55, .22)); W('flower', tuft(55, ('flower', 'grass', 'flower'), 5, .60, .24)); W('reed', tuft(56, ('reed', 'grass'), 7, 1.7, .32)); W('grass_a', tuft(57, ('grass',), 3, .42, .10)); W('grass_b', tuft(58, ('grass', 'weed', 'grass'), 4, .50, .20))
