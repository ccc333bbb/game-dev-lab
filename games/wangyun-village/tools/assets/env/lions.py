"""石匠村的石獅：用距離場（SDF）雕出來，等值面取網格、減面，再從距離場取平滑法線與遮蔽。自製，不用外部模型。
每件底面貼地、正面 +z、高約 1；崖上那尊（colossus）背後連著一片山壁。頂點色 R 是遮蔽。
用法：python lions.py <輸出 glb> [件名…] [--preview 圖檔]；需要 numpy、scikit-image、bpy。"""
import sys, os, math, numpy as np, bpy
from skimage import measure
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '../chars'))
V = lambda *a: np.array(a, float)
ln = lambda p: np.sqrt((p * p).sum(-1))
def ell(p, c, r, R=None):
    q = p - V(*c); q = q @ R if R is not None else q; r = V(*r); a = ln(q / r); b = ln(q / (r * r)); return a * (a - 1) / np.maximum(b, 1e-9)
def cap(p, a, b, ra, rb=None):
    a, b = V(*a), V(*b); d = b - a; t = np.clip(((p - a) @ d) / (d @ d), 0, 1); return ln(p - a - t[..., None] * d) - (ra + ((rb if rb is not None else ra) - ra) * t)
def box(p, c, h, r=0, R=None):
    q = p - V(*c); q = q @ R if R is not None else q; q = abs(q) - V(*h) + r; return ln(np.maximum(q, 0)) + np.minimum(q.max(-1), 0) - r
def tor(p, c, n, R_, r):
    n = V(*n) / np.linalg.norm(n); q = p - V(*c); h = q @ n; return np.hypot(np.sqrt(np.maximum((q * q).sum(-1) - h * h, 0)) - R_, h) - r
def smin(a, b, k): h = np.maximum(k - abs(a - b), 0) / k; return np.minimum(a, b) - h * h * k * .25
def smax(a, b, k): return -smin(-a, -b, k)
def rot(ax, deg):
    a = math.radians(deg); c, s = math.cos(a), math.sin(a); return {'x': np.array([[1, 0, 0], [0, c, -s], [0, s, c]]), 'y': np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]), 'z': np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])}[ax]
def near(p, d, c, R, f): # 小零件只算附近的點，其餘沿用原值
    m = ((p - V(*c)) ** 2).sum(-1) < (R * 1.9 + .03) ** 2
    if m.any(): d[m] = f(p[m], d[m])
    return d
FINE = False
def curl(p, d, c, n, r, k=.012): # 螺髻：一顆圓髻；大件上再旋進去一道溝，小件減面後溝會變成尖刺，不刻
    n = V(*n) / np.linalg.norm(n); c = V(*c)
    def f(q, e):
        a = ln(q - c) - r
        if FINE: a = smax(a, -tor(q, c + n * r * .80, n, r * .50, r * .13), r * .12); a = smax(a, -(ln(q - c - n * r * 1.06) - r * .20), r * .10)
        return smin(e, a, k)
    return near(p, d, c, r, f)
def hash3(i): return np.random.default_rng(i)
def fbm3(p, f, seed, n=3):
    out = np.zeros(p.shape[:-1]); a = .5
    for o in range(n):
        g = hash3(seed + o); T = g.uniform(-1, 1, 4096); q = p * f; i = np.floor(q).astype(int); w = q - i; w = w * w * (3 - 2 * w)
        def h(dx, dy, dz): return T[((i[..., 0] + dx) * 73856093 ^ (i[..., 1] + dy) * 19349663 ^ (i[..., 2] + dz) * 83492791) & 4095]
        x = [[h(0, y, z) * (1 - w[..., 0]) + h(1, y, z) * w[..., 0] for z in (0, 1)] for y in (0, 1)]; y = [x[0][z] * (1 - w[..., 1]) + x[1][z] * w[..., 1] for z in (0, 1)]; out += a * (y[0] * (1 - w[..., 2]) + y[1] * w[..., 2]); a *= .5; f *= 2.1
    return out

# ---------- 坐獅 ----------
def head(p, o=(0, 0, 0), eyes=True, mane=True, mouth=1.0):
    """獅頭：闊口、蒜頭鼻、捲眉、突眼，鬃毛是一圈圈螺髻。"""
    p = p - V(*o); d = ell(p, (0, .755, .075), (.160, .150, .150))
    d = smin(d, ell(p, (0, .700, .205), (.112, .062, .088)), .035); d = smin(d, ell(p, (0, .628, .170), (.088, .036, .086)), .030)
    for s in (1, -1):
        d = smin(d, ell(p, (s * .105, .690, .150), (.062, .062, .064)), .03); d = smin(d, ell(p, (s * .047, .692, .262), (.056, .043, .044)), .014)
    d = smax(d, -ell(p, (0, .652, .262), (.082, .0215 * mouth, .110)), .010); d = smin(d, ell(p, (0, .636, .205), (.046, .012, .060)), .008)
    d = smin(d, ell(p, (0, .738, .282), (.050, .034, .032)), .012); d = smin(d, cap(p, (0, .745, .262), (0, .830, .195), .024, .020), .02)
    for s in (1, -1):
        near(p, d, (s * .024, .727, .310), .02, lambda q, e: smax(e, -ell(q, (s * .024, .727, .312), (.012, .010, .014)), .006))
        d = np.minimum(d, cap(p, (s * .058, .672, .262), (s * .056, .634, .268), .0095, .003)); d = np.minimum(d, cap(p, (s * .046, .636, .245), (s * .046, .660, .252), .007, .003))
        near(p, d, (s * .070, .786, .205), .06, lambda q, e: smax(e, -ell(q, (s * .070, .786, .222), (.047, .036, .034)), .012))
        d = np.minimum(d, ln(p - V(s * .069, .785, .196)) - .0400)
        if eyes: near(p, d, (s * .072, .785, .232), .03, lambda q, e: smax(e, -(ln(q - V(s * .073, .784, .240)) - .0145), .004))
        d = smin(d, cap(p, (s * .026, .832, .232), (s * .114, .860, .172), .020, .026), .012); near(p, d, (s * .135, .846, .128), .04, lambda q, e: curl(q, e, (s * .135, .846, .130), (s * .7, .2, .7), .036, .010))
        R = rot('z', s * -38) @ rot('y', s * 20); d = smin(d, smax(ell(p, (s * .168, .845, .020), (.030, .058, .042), R), -ell(p, (s * .180, .840, .048), (.018, .040, .030), R), .008), .014)
    if mane:
        C = V(0, .735, .020); A = V(.190, .185, .160); r = .043
        for i, (el, n, off) in enumerate(((84, 1, 0), (62, 7, 0), (38, 11, .5), (14, 13, 0), (-10, 12, .5), (-34, 11, 0))):
            for j in range(n):
                az = (j + off) / n * 360 if n > 1 else 180; az = (az + 180) % 360 - 180
                if abs(az) < {84: 0, 62: 30, 38: 58, 14: 70, -10: 74, -34: 64}[el]: continue
                e, a = math.radians(el), math.radians(az); u = V(math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e)); d = curl(p, d, C + u * A, u / A, r * (1 if el > -20 else .92))
        for x, y, z in ((-.074, .588, .190), (0, .576, .212), (.074, .588, .190), (-.120, .612, .135), (.120, .612, .135)): d = curl(p, d, (x, y, z), (x * 3, -.5, 1), .034, .010)
    return d
def body(p, ball=0):
    d = cap(p, (0, .235, -.120), (0, .560, .010), .160, .140); d = smin(d, ell(p, (0, .195, -.185), (.185, .180, .175)), .05); d = smin(d, ell(p, (0, .455, .060), (.150, .165, .115)), .05)
    for s in (1, -1):
        d = smin(d, ell(p, (s * .160, .175, -.070), (.080, .155, .175)), .028); lift = .12 if ball == s else 0 # 踩繡球的那隻前腳抬起來
        d = smin(d, cap(p, (s * .098, .400, .080), (s * .112, .090 + lift, .150 + lift * .25), .064, .050), .030); z = .195 + lift * .3
        d = smin(d, ell(p, (s * .118, .046 + lift, z), (.066, .046, .080)), .020)
        for j in range(4): d = smin(d, ell(p, (s * .118 + (j - 1.5) * .032, .038 + lift, z + .064), (.0185, .031, .030)), .007)
        d = smin(d, ell(p, (s * .178, .040, .050), (.060, .040, .105)), .016)
        for j in range(4): d = smin(d, ell(p, (s * .178 + (j - 1.5) * .029, .033, .138), (.0165, .028, .027)), .007)
        for y, z_ in ((.300, .035), (.225, .060)): d = curl(p, d, (s * .165, y, z_), (s, 0, -.3), .030, .012) # 肘後捲毛
        if lift: c = (s * .118, .082, .235); d = np.minimum(d, smax(ln(p - V(*c)) - .082, -np.min([tor(p, c, n, .080, .005) for n in ((1, 0, 0), (0, 1, 0), (0, 0, 1), (1, 1, 0), (0, 1, 1))], axis=0), .005))
    # 頸圈、鈴、纓
    t = tor((p - V(0, .545, .035)) @ rot('x', 24), (0, 0, 0), (0, 1, 0), .150, .0165); d = np.minimum(d, t); d = np.minimum(d, ln(p - V(0, .470, .190)) - .038); d = smax(d, -box(p, (0, .452, .215), (.030, .004, .03)), .004)
    for s in (1, -1): d = np.minimum(d, cap(p, (s * .092, .500, .160), (s * .098, .420, .175), .013, .020))
    # 火焰尾：貼著背往上捲
    for x, y0, y1, r in ((0, .30, .640, .042), (.062, .27, .520, .034), (-.062, .27, .520, .034)): d = smin(d, cap(p, (x * .6, y0, -.300), (x, y1, -.225), r, r * .45), .014); d = curl(p, d, (x * 1.1, y1, -.225), (x, .3, -1), r * .95, .010)
    return smax(d, -p[..., 1], .004)
def lion(p, ball=0, eyes=True): return smin(body(p, ball), head(p, eyes=eyes), .022)
def rough(p): # 沒開眼
    """刻到一半：頭與胸已經出來，下半與背後還困在石塊裡，留著一刀刀的鑿面。"""
    g = hash3(11); env = np.full(p.shape[:-1], -9.); F = lion(p, 0, False)
    for _ in range(34): n = g.normal(size=3); n /= np.linalg.norm(n); s = .235 * abs(n[0]) + .470 * abs(n[1]) + .275 * abs(n[2]) + g.uniform(-.045, .012); env = np.maximum(env, (p - V(0, .46, -.02)) @ n - s)
    chis = .0035 * np.sin(p[..., 1] * 150 + 4 * np.sin(p[..., 0] * 14) + p[..., 2] * 60); env = env + chis
    line = .47 + .10 * np.sin(p[..., 0] * 9 + 1) - 1.1 * p[..., 2]; keep = smax(env, p[..., 1] - line, .03); return smax(smin(F, keep, .012), -p[..., 1], .004)
def cat(p):
    """石敢家刻的獅子：圓臉、尖耳、尾巴繞到腳邊。說是獅子，像貓。"""
    d = ell(p, (0, .260, -.060), (.200, .270, .220)); d = smin(d, ell(p, (0, .395, .030), (.145, .190, .130)), .07); d = smin(d, ell(p, (0, .725, .040), (.205, .175, .175)), .035)
    for s in (1, -1):
        d = smin(d, cap(p, (s * .078, .330, .110), (s * .082, .060, .170), .055, .046), .028); d = smin(d, ell(p, (s * .084, .040, .200), (.058, .040, .070)), .014)
        for j in (-1, 1): near(p, d, (s * .084, .05, .265), .05, lambda q, e: smax(e, -cap(q, (s * .084 + j * .017, .075, .262), (s * .084 + j * .017, .010, .280), .0045), .005))
        R = rot('z', s * -16); q = (p - V(s * .125, .880, .020)) @ R; d = smin(d, smax(np.maximum(abs(q[..., 0]) * .88 + (q[..., 1] - .115) * .47, abs(q[..., 2]) - .030), -(q[..., 1] + .075), .02) - .006, .016)
        d = smin(d, ell(p, (s * .046, .672, .195), (.060, .042, .042)), .016); near(p, d, (s * .086, .765, .200), .05, lambda q, e: smax(e, -ell(q, (s * .086, .765, .206), (.036, .030, .026)), .010)); d = np.minimum(d, ell(p, (s * .084, .764, .178), (.034, .032, .031))); near(p, d, (s * .087, .764, .206), .03, lambda q, e: smax(e, -ell(q, (s * .088, .764, .214), (.0075, .021, .014)), .003))
        for i in range(3): near(p, d, (s * .13, .67, .19), .07, lambda q, e: smax(e, -cap(q, (s * .100, .690 - i * .026, .222), (s * .180, .706 - i * .040, .150), .0042), .004))
        d = smin(d, ell(p, (s * .165, .115, -.010), (.075, .115, .150)), .03)
    d = smin(d, ell(p, (0, .700, .232), (.026, .018, .016)), .006); near(p, d, (0, .665, .24), .05, lambda q, e: smax(e, -cap(q, (0, .690, .250), (0, .655, .246), .0042), .004))
    for i in range(13): a = math.radians(-150 + i * 25); d = curl(p, d, (math.sin(a) * .212, .712 + .182 * math.cos(a), -.030), (math.sin(a), math.cos(a), -.2), .036, .012) # 一圈稀稀的鬃
    t = np.array([(.0, .10, -.27), (.13, .055, -.25), (.225, .045, -.12), (.240, .042, .03), (.180, .045, .165), (.085, .050, .235)])
    for a, b in zip(t[:-1], t[1:]): d = smin(d, cap(p, a, b, .036, .034), .012)
    return smax(d, -p[..., 1], .004)
def colossus(p):
    """崖上的大獅：前半身已經出來，後半還是山。眼睛沒有開。"""
    q = p * V(1, 1, 1); F = smin(smin(cap(q, (0, .20, -.12), (0, .56, -.02), .185, .150), ell(q, (0, .430, .045), (.175, .200, .125)), .05), head(q, eyes=False, mouth=.75), .024)
    for s in (1, -1):
        F = smin(F, cap(q, (s * .125, .400, .050), (s * .140, .085, .150), .078, .062), .034); F = smin(F, ell(q, (s * .146, .048, .200), (.082, .050, .095)), .022)
        for j in range(4): F = smin(F, ell(q, (s * .146 + (j - 1.5) * .039, .042, .278), (.0225, .035, .034)), .008)
        F = curl(q, F, (s * .215, .300, .000), (s, 0, .1), .040, .014); F = curl(q, F, (s * .222, .210, .020), (s, 0, .1), .036, .014)
    F = np.minimum(F, tor((q - V(0, .520, .010)) @ rot('x', 26), (0, 0, 0), (0, 1, 0), .176, .018)); F = np.minimum(F, ln(q - V(0, .438, .190)) - .042)
    # 山壁：一階一階採下去的斷面，每階由大小不一的石塊組成，塊與塊之間留著楔縫；越靠近獅子越退進去
    X, Y = q[..., 0] + .02 * np.sin(q[..., 1] * 9), q[..., 1]; st = np.floor(Y / .205); hh = lambda a, b: np.modf(np.abs(np.sin(a * 127.1 + b * 311.7) * 43758.5453))[0]; w = .15 + .10 * hh(st, 3.); t = X / w + hh(st, 7.) * 5; c = np.floor(t); r1, r2, r3 = hh(c, st), hh(c + 9, st), hh(c, st + 5)
    edge = np.minimum(np.minimum(t - c, 1 - t + c) * w, np.minimum(Y / .205 - st, 1 - Y / .205 + st) * .205); n = fbm3(q, 5.0, 5); face = .030 * st + .038 * r1 + .10 * (r2 - .5) * (t - c - .5) * w + .12 * (r3 - .5) * (Y - (st + .5) * .205) + .016 * n + .022 * np.clip(1 - edge / .013, 0, 1)
    wall = (q[..., 2] + .075 + face - .055 * np.clip(abs(q[..., 0]) - .28, 0, 1)) * .9; wall = np.maximum(wall, Y - np.minimum(1.216, 1.13 + .06 * np.round(3 * hh(c, 21.)) / 3 * 2 - .22 * np.clip(abs(q[..., 0]) - .25, 0, 1))); # 頂不過第六階的楔縫，過了會留下一片浮著的薄石
    wall = np.maximum(wall, abs(q[..., 0]) - .72 - .05 * n); d = smin(F, wall, .028)
    back = -(q[..., 2] + .34); return np.maximum(np.maximum(d, back), -(q[..., 1] + .02))

SPEC = { # 函數、範圍、格距、三角形數
 'lion': (lambda p: lion(p, 1), ((-.30, -.01, -.38), (.30, 1.02, .36)), .0050, 5600), 'lion_rough': (rough, ((-.34, -.01, -.40), (.34, 1.02, .38)), .0050, 4800),
 'lion_cat': (cat, ((-.32, -.01, -.36), (.32, 1.05, .32)), .0050, 2600), 'colossus': (colossus, ((-.84, -.03, -.36), (.84, 1.34, .36)), .0060, 16000)}
def sample(f, P, n=400000): return np.concatenate([f(P[i:i + n]) for i in range(0, len(P), n)])
def sculpt(name):
    global FINE; FINE = name == 'colossus'; f, (lo, hi), h, tris = SPEC[name]; ax = [np.arange(a, b + h, h) for a, b in zip(lo, hi)]; sh = tuple(len(a) for a in ax); G = np.stack(np.meshgrid(*ax, indexing='ij'), -1).reshape(-1, 3); D = sample(f, G).reshape(sh); D = np.pad(D, 1, constant_values=.05)
    v, t, _, _ = measure.marching_cubes(D, 0, spacing=(h, h, h)); v = v + V(*lo) - h; me = bpy.data.meshes.new(name); me.from_pydata(v.tolist(), [], t[:, ::-1].tolist()); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o)
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, tris / len(t)); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); v = np.array([x.co for x in e.vertices]); e.calc_loop_triangles(); t = np.array([x.vertices for x in e.loop_triangles])
    e_ = .0022 if name != 'colossus' else .004; n = np.stack([sample(f, v + V(*u) * e_) - sample(f, v - V(*u) * e_) for u in np.eye(3)], 1); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9 # 法線取自距離場：減面後仍留著雕工
    fn = np.cross(v[t[:, 1]] - v[t[:, 0]], v[t[:, 2]] - v[t[:, 0]]); flip = (fn * n[t].mean(1)).sum(1) < 0; t[flip] = t[flip][:, ::-1]
    ao = np.zeros(len(v)); hs = np.array([.008, .02, .04, .07, .11, .16]) # 沿法線與六個側偏方向量距離場，合起來當遮蔽
    a = np.where(abs(n[:, :1]) < .8, V(1, 0, 0), V(0, 1, 0)); x = np.cross(a, n); x /= np.linalg.norm(x, axis=1, keepdims=True); y = np.cross(n, x)
    for k in range(7): u = n if k == 0 else n * .6 + (x * math.cos(k * 1.047) + y * math.sin(k * 1.047)) * .8; ao += sum(np.clip(1 - np.maximum(sample(f, v + u * q), 0) / q, 0, 1) * w for q, w in zip(hs, (.10, .16, .20, .20, .18, .16)))
    ao = np.clip(1.16 - ao / 7 * 1.25, .16, 1); col = np.stack([ao * 255] * 3 + [np.full(len(v), 255.)], 1).round(); print(name, '三角形', len(t), '頂點', len(v), '遮蔽', ao.min().round(2), ao.mean().round(2), flush=True)
    bpy.data.objects.remove(o); return dict(name=name, pos=v.astype(np.float32), nrm=n.astype(np.float32), col=col, idx=t.astype(np.uint32))
if __name__ == '__main__':
    import glb; names = [a for a in sys.argv[2:] if a in SPEC] or list(SPEC); pv = [a for a in sys.argv if a.endswith('.jpg')]; ms = [sculpt(n) for n in names]; glb.write(sys.argv[1], ms)
    if pv:
        import preview as PV; PV.reset(); x = 0
        for m in ms: w = np.ptp(m['pos'][:, 0]); x += w / 2; c = (m['col'][:, :3] / 255) ** 1.5 * V(.62, .60, .54); o = PV.mesh(m['name'], m['pos'] + [x, 0, 0], m['idx'], vcol=c, rough=.9); o.data.normals_split_custom_set_from_vertices([(q[0], -q[2], q[1]) for q in m['nrm']]); x += w / 2 + .18
        PV.render(pv[0], (x / 2 + .9, .95, 1.4 + x * .95), (x / 2 - .05, .52, 0), 34, (520 * max(1, round(x)), 760), 40); PV.render(pv[0].replace('.jpg', '_b.jpg'), (x / 2 - 1.2, 1.2, -1.4 - x * .95), (x / 2 - .05, .52, 0), 34, (520 * max(1, round(x)), 760), 32)
