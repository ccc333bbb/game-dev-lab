"""葉片圖集：每格先用 numpy 長出 3D 小枝，再以 Cycles 正交烘出顏色（含縫隙陰影）、透明度與法線。
用法：python leaves.py <輸出資料夾>  → foliage_a.png（RGBA）、foliage_n.png（法線 XY）"""
import sys, math, numpy as np, bpy
ANCHOR = {'bamboo_a': (0, .95), 'bamboo_b': (0, .95), 'grass': (0, -1), 'reed': (0, -1), 'weed': (0, -1), 'flower': (0, -1), 'willow': (0, .98)}; META = {}
N = 4; CELL = 512; rng = np.random.default_rng(7)
CELLS = ['broad_a', 'broad_b', 'pine_a', 'pine_b', 'bamboo_a', 'bamboo_b', 'willow', 'plum', 'tea', 'fern', 'grass', 'weed', 'maple', 'reed', 'bush', 'flower']
nz = lambda v: v / max(1e-9, np.linalg.norm(v))
class M:
    def __init__(s): s.v, s.f, s.c = [], [], []
    def leaf(s, o, d, up, L, W, col, fold=.25, curl=.3, peak=.4, seg=5, jag=0):
        """一片葉：中肋微折、葉尖下垂。"""
        d = nz(np.array(d, float)); side = nz(np.cross(d, up)); up = np.cross(side, d); b = len(s.v); col = np.array(col); p = np.array(o, float); dd = d.copy()
        for i in range(seg + 1):
            t = i / seg; w = W * (t / peak) ** .7 if t < peak else W * max(0, 1 - (t - peak) / (1 - peak)) ** .8; w *= 1 + (jag * (1 if i % 2 else -1))
            for q in (-1, 0, 1): s.v.append(p + side * q * w * .5 + up * abs(q) * w * fold); k = (.80 if q == 0 else 1.0) * (.82 + .3 * t) * (1 + .05 * q); s.c.append(np.clip(col * k, 0, 1))
            dd = nz(dd - up * curl / seg); p = p + dd * L / seg
        for i in range(seg):
            for j in (0, 1): a = b + i * 3 + j; s.f.append([a, a + 1, a + 4, a + 3])
    def stem(s, pts, r0, r1, col, n=5):
        pts = np.array(pts, float); b = len(s.v)
        for i, p in enumerate(pts):
            t = i / (len(pts) - 1); d = nz(pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]); x = nz(np.cross(d, [0, 0, 1.] if abs(d[2]) < .9 else [1., 0, 0])); y = np.cross(d, x)
            for k in range(n): a = 2 * math.pi * k / n; s.v.append(p + (x * math.cos(a) + y * math.sin(a)) * (r0 + (r1 - r0) * t)); s.c.append(np.array(col) * (.8 + .3 * math.cos(a)))
        for i in range(len(pts) - 1):
            for k in range(n): s.f.append([b + i * n + k, b + i * n + (k + 1) % n, b + (i + 1) * n + (k + 1) % n, b + (i + 1) * n + k])
def curve(o, d, L, n=8, wob=.12, sag=0.0):
    p = np.array(o, float); d = nz(np.array(d, float)); P = [p.copy()]
    for _ in range(n): d = nz(d + rng.normal(0, wob, 3) * [1, 1, .6] + np.array([0, -sag, 0])); p = p + d * L / n; P.append(p.copy())
    return np.array(P)
def hue(c, v=.12): c = np.array(c, float); return np.clip(c * (1 + rng.uniform(-v, v)) + rng.uniform(-v, v, 3) * .12, 0, 1)
rv = lambda s=1.: rng.normal(0, s, 3)
def twig(m, o, d, L, depth, leaf, br=(.24, .16, .11), r=.010, wob=.14, sag=.02):
    P = curve(o, d, L, 7, wob, sag); m.stem(P, r, r * .4, br)
    for i in range(1, 8):
        t = i / 7; dd = nz(P[i] - P[i - 1])
        if depth and 1 <= i <= 5:
            for q in (-1, 1):
                if rng.random() < .85: twig(m, P[i], nz(dd + np.cross(dd, [0, 0, 1.]) * q * rng.uniform(.7, 1.2) + rv(.25) * [1, 1, 1.6]), L * rng.uniform(.38, .6) * (1.1 - .5 * t), depth - 1, leaf, br, r * .6, wob, sag)
        if not depth or i > 4: leaf(m, P[i], dd, t)
def cell(name):
    m = M(); G1, G2 = (.235, .315, .125), (.40, .46, .20)
    mixg = lambda t: np.array(G1) * (1 - t) + np.array(G2) * t
    if name in ('broad_a', 'broad_b', 'bush', 'tea', 'maple'):
        sz = {'broad_a': .23, 'broad_b': .20, 'bush': .16, 'tea': .19, 'maple': .21}[name]
        def lf(m, p, d, t):
            for q in range(3 if name != 'tea' else 4):
                c = hue(mixg(rng.uniform(0, .8)), .16) if name != 'maple' else hue((.62, .26, .10) if rng.random() < .6 else (.70, .42, .14), .15)
                if name == 'tea': c = hue(mixg(.15 + .8 * (rng.random() < .3)), .10)
                m.leaf(p, nz(d + rv(.75) * [1, 1, .8]), nz(np.array([0, .35, 1.]) + rv(.35)), sz * rng.uniform(.75, 1.2), sz * rng.uniform(.42, .55), c, curl=rng.uniform(.2, .7))
        for a in ({'broad_a': (-70, -42, -16, 12, 40, 68), 'broad_b': (-84, -58, -30, 0, 28, 56, 84), 'bush': (-80, -48, -16, 16, 48, 80), 'tea': (-70, -36, 0, 36, 70), 'maple': (-55, -12, 34, 70)}[name]): twig(m, [0, -.92, 0], [math.sin(math.radians(a)), math.cos(math.radians(a)) + .1, rng.uniform(-.2, .2)], 1.45 if name.startswith('broad') or name == 'maple' else 1.3, 1, lf)
    elif name in ('pine_a', 'pine_b'):
        def tuft(m, p, d, t):
            for q in range(46): a = rng.uniform(0, 2 * math.pi); e = rng.uniform(.25, 1.25); x = nz(np.cross(d, [0, 0, 1.])); y = np.cross(d, x); dd = nz(d * math.cos(e) + (x * math.cos(a) + y * math.sin(a)) * math.sin(e) + np.array([0, .25, .15])); m.leaf(p - d * rng.uniform(0, .10), dd, nz(rv() + [0, 0, 1.5]), rng.uniform(.20, .30), .012, hue((.17, .25, .13) if rng.random() < .65 else (.29, .36, .17), .15), fold=.1, curl=.12, peak=.3, seg=2)
        for a in ((-66, -34, -4, 28, 62) if name == 'pine_a' else (-78, -46, -14, 18, 50, 80)): twig(m, [0, -.9, 0], [math.sin(math.radians(a)), math.cos(math.radians(a)), rng.uniform(-.2, .2)], rng.uniform(1.15, 1.45), 1, tuft, (.25, .17, .12), .016, .12, -.03)
    elif name.startswith('bamboo'): # 水墨竹的「个」字葉：一截細枝垂下三四簇，每簇幾片長葉，縮小後仍看得出是竹
        for a in ((-70, -34, -2, 30, 64) if name == 'bamboo_a' else (-56, -18, 16, 50, 78)): # 葉要瘦長、彼此分開；胖了、黏了，縮小就成了楓葉
            P = curve([0, .95, 0], [math.sin(math.radians(a)), -math.cos(math.radians(a)) * .8, rng.uniform(-.1, .3)], rng.uniform(.55, .95), 6, .10, .09); m.stem(P, .012, .005, (.42, .42, .20))
            for k, o in enumerate((P[-1], P[4], P[2])):
                for w in ((-30, -4, 24) if k == 0 else (-42, 38) if k == 1 else (-52, 20)): b = math.radians(w + a * .30 + rng.uniform(-9, 9)); m.leaf(o, [math.sin(b), -math.cos(b), rng.uniform(-.15, .30)], nz(np.array([rng.uniform(-.45, .45), .15, 1.])), rng.uniform(.62, .92) * (1 if k == 0 else .85), rng.uniform(.060, .078), hue((.31, .41, .16) if rng.random() < .7 else (.50, .53, .24), .18), curl=rng.uniform(.10, .40), peak=.24, seg=7)
    elif name == 'willow': # 一整條垂絲（貼圖上端是枝頭）
        for x in (-.55, -.2, .15, .5):
            P = curve([x, .98, 0], [rng.uniform(-.05, .05), -1, 0], 1.94, 22, .035); m.stem(P, .008, .003, (.36, .33, .16))
            for i in range(1, 23):
                for q in (-1, 1): m.leaf(P[i], [q * rng.uniform(.35, .7), -1, rng.uniform(-.3, .4)], [0, .2, 1], rng.uniform(.17, .25) * (1 - .3 * i / 22), .030, hue((.36, .45, .17) if rng.random() < .7 else (.52, .57, .26), .12), curl=.25, peak=.3, seg=4)
    elif name == 'plum':
        def fl(m, p, d, t):
            for q in range(2):
                if rng.random() < .30: continue
                o = p + rv(.035); n = nz(rv(.6) + [0, .2, 1.1]); x = nz(np.cross(n, rv())); y = np.cross(n, x); c = hue((.90, .66, .68) if rng.random() < .55 else (.93, .84, .82), .06); s = rng.uniform(.065, .095)
                for k in range(5): a = k * 2 * math.pi / 5; dd = x * math.cos(a) + y * math.sin(a); m.leaf(o, nz(dd + n * .35), n, s, s * .95, c, fold=.10, curl=-.3, peak=.62, seg=4)
                m.leaf(o + n * .012, n, x, .022, .024, (.72, .42, .14), seg=2)
        for a in (-58, -20, 14, 55): twig(m, [0, -.95, 0], [math.sin(math.radians(a)), math.cos(math.radians(a)), rng.uniform(-.15, .15)], 1.55, 1, fl, (.17, .12, .10), .017, .22, -.02)
    elif name == 'fern':
        for a in (-58, -24, 4, 34, 64):
            P = curve([0, -.92, 0], [math.sin(math.radians(a)), math.cos(math.radians(a)), .15], rng.uniform(1.3, 1.7), 20, .02, .035); m.stem(P, .010, .003, (.35, .36, .16))
            for i in range(2, 21):
                d = nz(P[i] - P[i - 1]); w = .30 * math.sin(math.pi * min(1, (i + 2) / 23)) ** .8
                for q in (-1, 1): m.leaf(P[i], nz(np.cross(d, [0, 0, 1.]) * q + d * .45), [0, 0, 1], w, .062, hue((.25, .36, .13) if rng.random() < .7 else (.40, .47, .20), .1), curl=.3, peak=.25, seg=4, jag=.16)
    elif name in ('grass', 'reed'):
        for i in range(64 if name == 'grass' else 30):
            x = rng.normal(0, .30); L = rng.uniform(.7, 1.85); m.leaf([x, -1.0, rng.uniform(-.2, .2)], [x * .9 + rng.normal(0, .18), 1, rng.uniform(-.2, .2)], [0, 0, 1], L, rng.uniform(.030, .052), hue((.27, .35, .13) if rng.random() < .6 else (.50, .50, .24), .14), curl=rng.uniform(.2, 1.0), peak=.25, seg=7)
        if name == 'reed':
            for i in range(7):
                x = rng.normal(0, .22); P = curve([x, -1, .1], [x * .5, 1, 0], rng.uniform(1.5, 1.8), 12, .03, .01); m.stem(P, .008, .004, (.50, .46, .26))
                for k in range(26): m.leaf(P[-1] - (P[-1] - P[-4]) * rng.uniform(0, 1), nz(P[-1] - P[-3] + rv(.4) * .1 + [.02, 0, 0]), [0, 0, 1], .10, .022, hue((.68, .60, .46), .1), seg=2)
    elif name in ('weed', 'flower'):
        for i in range(9 if name == 'weed' else 7):
            x = rng.uniform(-.55, .55); P = curve([x * .4, -1, rng.uniform(-.1, .1)], [x, 1, 0], rng.uniform(.9, 1.7), 9, .06, .0); m.stem(P, .010, .005, (.35, .38, .18))
            for k in range(1, 9):
                for q in (-1, 1): m.leaf(P[k], [q, .55, rng.uniform(-.2, .5)], [0, .4, 1], rng.uniform(.20, .34) * (1.1 - k / 11), .085, hue((.27, .37, .15), .15), curl=.5)
            if name == 'flower':
                c = [(.86, .82, .72), (.80, .62, .30), (.62, .52, .70)][i % 3]
                for k in range(11): a = k * 2 * math.pi / 11; m.leaf(P[-1], [math.cos(a), math.sin(a) * .8, .35], [0, 0, 1], .13, .050, hue(c, .06), curl=-.1, peak=.6, seg=3)
                m.leaf(P[-1] + [0, 0, .04], [0, 1, .2], [0, 0, 1], .05, .06, (.62, .44, .14), seg=2)
    v = np.array(m.v); return v, m.f, np.array(m.c)
def render(v, f, c, out, mode):
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    me = bpy.data.meshes.new('m'); me.from_pydata(v.tolist(), [], f); a = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.c_[c, np.ones(len(c))].astype(np.float32).ravel()); me.shade_smooth(); o = bpy.data.objects.new('m', me); bpy.context.collection.objects.link(o)
    mt = bpy.data.materials.new('m'); mt.use_nodes = True; n = mt.node_tree; n.nodes.clear(); out_ = n.nodes.new('ShaderNodeOutputMaterial'); em = n.nodes.new('ShaderNodeEmission'); n.links.new(em.outputs[0], out_.inputs[0])
    if mode == 'color':
        vc = n.nodes.new('ShaderNodeVertexColor'); vc.layer_name = 'c'; ao = n.nodes.new('ShaderNodeAmbientOcclusion'); ao.inputs['Distance'].default_value = .35; ao.samples = 16; mx = n.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs[0].default_value = .85; n.links.new(vc.outputs[0], mx.inputs[6]); n.links.new(ao.outputs[1], mx.inputs[7]); n.links.new(mx.outputs[2], em.inputs[0])
    else:
        g = n.nodes.new('ShaderNodeNewGeometry'); vm = n.nodes.new('ShaderNodeVectorMath'); vm.operation = 'MULTIPLY_ADD'; vm.inputs[1].default_value = (.5, .5, .5); vm.inputs[2].default_value = (.5, .5, .5); n.links.new(g.outputs['Normal'], vm.inputs[0]); n.links.new(vm.outputs[0], em.inputs[0])
    me.materials.append(mt); s = bpy.context.scene
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); cam.data.type = 'ORTHO'; cam.data.ortho_scale = 2.0; cam.location = (0, 0, 5); bpy.context.collection.objects.link(cam); s.camera = cam; s.render.engine = 'CYCLES'; s.cycles.samples = 48; s.cycles.use_denoising = False; s.render.film_transparent = True; s.render.resolution_x = s.render.resolution_y = CELL; s.view_settings.view_transform = 'Raw'; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.render.filepath = out; bpy.ops.render.render(write_still=True)
def bleed(rgb, a):
    """把葉色往透明區外擴，避免 mip 出現黑邊。"""
    from scipy.ndimage import distance_transform_edt
    i = distance_transform_edt(a < .5, return_distances=False, return_indices=True); return rgb[i[0], i[1]]
if __name__ == '__main__':
    from PIL import Image
    out = sys.argv[1]; A = np.zeros((N * CELL, N * CELL, 4), np.uint8); B = np.zeros((N * CELL, N * CELL, 3), np.uint8)
    for i, nm in enumerate(CELLS):
        v, f, c = cell(nm); y, x = divmod(i, N)
        lo, hi = v[:, :2].min(0), v[:, :2].max(0); k = 1.95 / max(hi - lo) if nm != 'willow' else 1; ctr = (lo + hi) / 2 if nm != 'willow' else np.zeros(2); v = (v - [*ctr, 0]) * k # 縮放置中，讓枝葉填滿格子
        an = (np.array(ANCHOR.get(nm, (0, -.92))) - ctr) * k; ext = (hi - lo) * k / 2 if nm != 'willow' else np.array([.75, 1]); META[nm] = {'u': [round((x + .5 - ext[0] / 2 * 1.01) / N, 5), round((x + .5 + ext[0] / 2 * 1.01) / N, 5)], 'v': [round((y + .5 - ext[1] / 2 * 1.01) / N, 5), round((y + .5 + ext[1] / 2 * 1.01) / N, 5)], 'anchor': [round(float(an[0] / ext[0] / 2 + .5), 4), round(float(.5 - an[1] / ext[1] / 2), 4)], 'aspect': round(float(ext[0] / ext[1]), 4)}
        for mode in ('color', 'normal'): render(v, f, c, f'{out}/_t_{mode}.png', mode)
        t = np.asarray(Image.open(f'{out}/_t_color.png').convert('RGBA')).astype(float) / 255; q = np.asarray(Image.open(f'{out}/_t_normal.png').convert('RGBA')).astype(float) / 255; sl = np.s_[y * CELL:(y + 1) * CELL, x * CELL:(x + 1) * CELL]
        rgb = bleed(t[..., :3], t[..., 3]); A[sl] = (np.dstack([np.clip(rgb * {'plum': 1.04, 'flower': 1.08}.get(nm, 1.32), 0, .98), t[..., 3]]) * 255).astype(np.uint8); B[sl] = (bleed(q[..., :3], q[..., 3]) * 255).astype(np.uint8); print(nm, len(f), round(float((t[..., 3] > .5).mean()), 3), flush=True)
    import json; json.dump(META, open(f'{out}/foliage.json', 'w'))
    Image.fromarray(A).save(f'{out}/foliage_a.png'); Image.fromarray(B).save(f'{out}/foliage_n.png')
