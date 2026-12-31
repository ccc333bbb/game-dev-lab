"""MakeHuman（CC0 資產）身體 → 遊戲用 T-pose 身體。

讀基礎網格、變形目標與權重，套上體型配方，再把肢體方向對齊 Mesh2Motion 骨架的 rest pose，
這樣 Mesh2Motion（CC0）的動作可以不經重定向直接播放，只需縮放骨盆位移。
"""
import json, struct, os, numpy as np
MH = os.environ.get('MH_DATA', '/home/user/makehumancommunity/makehuman/makehuman/data')
M2M = os.environ.get('M2M_ASSETS', '/home/user/mesh2motion/mesh2motion-app/static/assets')

# ---------- glTF 讀取 ----------
def load_glb(p):
    b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); o = 20 + n
    return j, b[o + 8:o + 8 + struct.unpack('<I', b[o:o + 4])[0]]
def accessor(j, B, i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]
    dt = {5126: '<f4', 5123: '<u2', 5125: '<u4', 5121: 'u1', 5122: '<i2', 5120: 'i1'}[a['componentType']]; c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride'); sz = np.dtype(dt).itemsize * c
    r = np.stack([np.frombuffer(B, dt, c, o + k * st) for k in range(a['count'])]) if st and st != sz else np.frombuffer(B, dt, a['count'] * c, o).reshape(-1, c)
    return r / {'u1': 255, '<u2': 65535, '<i2': 32767, 'i1': 127}[dt] if a.get('normalized') else r
def q2m(q):
    x, y, z, w = q; return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
def m2q(m):
    t = np.trace(m)
    if t > 0: s = np.sqrt(t + 1) * 2; return np.array([(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, s / 4])
    i = int(np.argmax(np.diag(m))); j, k = (i + 1) % 3, (i + 2) % 3; s = np.sqrt(max(1e-12, 1 + m[i, i] - m[j, j] - m[k, k])) * 2; q = np.zeros(4)
    q[i] = s / 4; q[3] = (m[k, j] - m[j, k]) / s; q[j] = (m[j, i] + m[i, j]) / s; q[k] = (m[k, i] + m[i, k]) / s; return q
def world_of(j):
    N = j['nodes']; par = {c: i for i, n in enumerate(N) for c in n.get('children', [])}; W = {}
    def f(i):
        if i not in W:
            n = N[i]; M = np.eye(4); M[:3, :3] = q2m(n.get('rotation', [0, 0, 0, 1])) * np.array(n.get('scale', [1, 1, 1])); M[:3, 3] = n.get('translation', [0, 0, 0]); W[i] = f(par[i]) @ M if i in par else M
        return W[i]
    for i in range(len(N)): f(i)
    return W, par

# ---------- 骨架（Mesh2Motion 66 關節 + 臉部 5 關節）----------
_j, _ = load_glb(f'{M2M}/human/model.glb'); _W, _par = world_of(_j); _names = [n.get('name') for n in _j['nodes']]
JOINTS = [_names[i] for i in _j['skins'][0]['joints']]
PARENT = {n: (_names[_par[_names.index(n)]] if _names.index(n) in _par and _names[_par[_names.index(n)]] in JOINTS else None) for n in JOINTS}
REST = {n: _W[_names.index(n)] for n in JOINTS}
REST_R = {n: REST[n][:3, :3] / np.linalg.norm(REST[n][:3, :3], axis=0) for n in JOINTS}
REST_P = {n: REST[n][:3, 3].copy() for n in JOINTS}
FACE = ['jaw', 'eye_l', 'eye_r', 'lid_l', 'lid_r']
for n in FACE: PARENT[n] = 'head'; REST_R[n] = np.eye(3)
ALL = JOINTS + FACE; IDX = {n: i for i, n in enumerate(ALL)}

F = {'thumb': 1, 'index': 2, 'middle': 3, 'ring': 4, 'pinky': 5}
def bone_map(b):
    s = b[-1].lower() if b.endswith(('.L', '.R')) else ''; n = b[:-2] if s else b
    if n.startswith('finger'): f, k = n[6:].split('-'); return f"{[a for a, v in F.items() if v == int(f)][0]}_0{k}_{s}"
    if n.startswith('metacarpal') or n == 'wrist': return 'hand_' + s
    if n.startswith('lowerarm'): return 'lowerarm_' + s
    if n.startswith('upperarm'): return 'upperarm_' + s
    if n in ('shoulder01', 'clavicle'): return 'clavicle_' + s
    if n.startswith('upperleg'): return 'thigh_' + s
    if n.startswith('lowerleg'): return 'calf_' + s
    if n == 'foot': return 'foot_' + s
    if n.startswith('toe'): return 'ball_' + s
    if n == 'breast': return 'spine_03'
    if n in ('root', 'pelvis'): return 'pelvis'
    if n in ('spine05', 'spine04'): return 'spine_01'
    if n == 'spine03': return 'spine_02'
    if n in ('spine02', 'spine01'): return 'spine_03'
    if n.startswith('neck'): return 'neck_01'
    if n == 'eye': return 'eye_' + s
    if n == 'orbicularis03': return 'lid_' + s
    if n == 'jaw' or n.startswith('tongue') or n in ('oris04', 'oris06', 'special04', 'oris07'): return 'jaw'
    return 'head'
JPOS = {'pelvis': None, 'spine_01': 'spine05____head', 'spine_02': 'spine03____head', 'spine_03': 'spine02____head', 'neck_01': 'neck01____head', 'head': 'head____head', 'head_leaf': 'head____tail', 'jaw': 'jaw____head'}
for s, S in (('l', 'L'), ('r', 'R')):
    JPOS |= {f'clavicle_{s}': f'clavicle.{S}____head', f'upperarm_{s}': f'upperarm01.{S}____head', f'lowerarm_{s}': f'lowerarm01.{S}____head', f'hand_{s}': f'wrist.{S}____head',
             f'thigh_{s}': f'upperleg01.{S}____head', f'calf_{s}': f'lowerleg01.{S}____head', f'foot_{s}': f'foot.{S}____head', f'ball_{s}': f'toe2-1.{S}____head', f'ball_leaf_{s}': f'toe2-3.{S}____tail', f'eye_{s}': f'eye.{S}____head', f'lid_{s}': f'eye.{S}____head'}
    for f, k in F.items():
        for i in (1, 2, 3): JPOS[f'{f}_0{i}_{s}'] = f'finger{k}-{i}.{S}____head'
        JPOS[f'{f}_04_leaf_{s}'] = f'finger{k}-3.{S}____tail'

# ---------- 基礎網格 ----------
def _read_obj():
    V, T, F_, FT, G, g = [], [], [], [], [], ''
    for l in open(f'{MH}/3dobjs/base.obj'):
        p = l.split()
        if not p: continue
        if p[0] == 'v': V.append([float(x) for x in p[1:4]])
        elif p[0] == 'vt': T.append([float(x) for x in p[1:3]])
        elif p[0] == 'g': g = p[1]
        elif p[0] == 'f': q = [x.split('/') for x in p[1:]]; F_.append([int(x[0]) - 1 for x in q]); FT.append([int(x[1]) - 1 if len(x) > 1 and x[1] else 0 for x in q]); G.append(g)
    return np.array(V), np.array(T), F_, FT, G
BASE_V, BASE_VT, FACES, FACES_T, GROUP = _read_obj()
_sk = json.load(open(f'{MH}/rigs/default.mhskel')); _wt = json.load(open(f'{MH}/rigs/default_weights.mhw'))
WEIGHTS = np.zeros((len(BASE_V), len(ALL)), np.float32)
for b, lst in _wt['weights'].items():
    k = IDX[bone_map(b)]
    for i, w in lst: WEIGHTS[int(i), k] += w
WEIGHTS /= np.maximum(WEIGHTS.sum(1, keepdims=True), 1e-9)
def group_faces(*names): return [i for i, g in enumerate(GROUP) if g in names]

_tc = {}
def target(path):
    if path not in _tc:
        ix, d = [], []
        for l in open(f'{MH}/targets/{path}.target'):
            if l[0] == '#' or not l.strip(): continue
            p = l.split(); ix.append(int(p[0])); d.append([float(x) for x in p[1:4]])
        _tc[path] = (np.array(ix, int), np.array(d, float).reshape(-1, 3))
    return _tc[path]
def morph(recipe):
    v = BASE_V.copy()
    for t, w in recipe.items():
        for p in ([t.replace('*', 'l', 1), t.replace('*', 'r', 1)] if '*' in t else [t]):
            i, d = target(p); v[i] += d * w
    return v

def minrot(a, b):
    a, b = a / np.linalg.norm(a), b / np.linalg.norm(b); c = np.cross(a, b); s = np.linalg.norm(c); d = a @ b
    if s < 1e-9: return np.eye(3)
    k = c / s; K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]]); return np.eye(3) + s * K + (1 - d) * K @ K
def frame(x, y): # x 主軸、y 輔助
    x = x / np.linalg.norm(x); z = np.cross(x, y); z /= np.linalg.norm(z); return np.stack([x, np.cross(z, x), z], 1)
def skin(v, W, R, p0, p1):
    """線性混合蒙皮：每關節旋轉 R、原點 p0→p1。"""
    M = np.einsum('jab,jb->ja', R, p0); T = p1 - M
    A = np.einsum('vj,jab->vab', W, R); t = W @ T
    return np.einsum('vab,vb->va', A, v) + t

class Body:
    """T-pose 身體：v（公尺）、W（權重）、pos（關節位置）。"""
    def __init__(self, recipe, head_scale=1.0, height=None):
        v = morph(recipe) * 0.1
        jp = {}
        for n, key in JPOS.items():
            if key: jp[n] = v[_sk['joints'][key]].mean(0)
        jp['pelvis'] = (jp['thigh_l'] + jp['thigh_r']) / 2 + np.array([0, -0.012, -0.045]); jp['root'] = np.zeros(3)
        R = {n: np.eye(3) for n in ALL}; new = {n: jp[n].copy() for n in ALL}
        kid = {'upperarm': 'lowerarm', 'lowerarm': 'hand', 'thigh': 'calf', 'calf': 'foot'}
        for s in 'lr':
            for a in ('upperarm', 'lowerarm'):
                n, c = f'{a}_{s}', f'{kid[a]}_{s}'; P = R[PARENT[n]]; R[n] = minrot(P @ (jp[c] - jp[n]), REST_P[c] - REST_P[n]) @ P; new[n] = new[PARENT[n]] + R[PARENT[n]] @ (jp[n] - jp[PARENT[n]])
            h = f'hand_{s}'; new[h] = new[PARENT[h]] + R[PARENT[h]] @ (jp[h] - jp[PARENT[h]])
            fr = lambda q: frame(q[f'middle_01_{s}'] - q[h], q[f'index_01_{s}'] - q[f'pinky_01_{s}']); R[h] = fr(REST_P) @ fr(jp).T
            for f in F:
                for i in (1, 2, 3, 4):
                    n = f'{f}_0{i}_{s}' if i < 4 else f'{f}_04_leaf_{s}'; p = PARENT[n]; new[n] = new[p] + R[p] @ (jp[n] - jp[p])
                    if i < 4:
                        c = f'{f}_0{i + 1}_{s}' if i < 3 else f'{f}_04_leaf_{s}'; R[n] = minrot(R[p] @ (jp[c] - jp[n]), REST_P[c] - REST_P[n]) @ R[p]
                    else: R[n] = R[p]
            for a in ('thigh', 'calf'):
                n, c = f'{a}_{s}', f'{kid[a]}_{s}'; P = R[PARENT[n]]; new[n] = new[PARENT[n]] + P @ (jp[n] - jp[PARENT[n]]); R[n] = minrot(P @ (jp[c] - jp[n]), REST_P[c] - REST_P[n]) @ P
            n = f'foot_{s}'; new[n] = new[f'calf_{s}'] + R[f'calf_{s}'] @ (jp[n] - jp[f'calf_{s}']); d = jp[f'ball_{s}'] - jp[n]; d[1] = 0; e = REST_P[f'ball_{s}'] - REST_P[n]; e[1] = 0; R[n] = minrot(d, e)
            for a in ('ball', 'ball_leaf'): n = f'{a}_{s}'; new[n] = new[PARENT[n]] + R[f'foot_{s}'] @ (jp[n] - jp[PARENT[n]]); R[n] = R[f'foot_{s}']
        A = lambda d: np.stack([d[n] for n in ALL]); v = skin(v, WEIGHTS, A(R), A(jp), A(new))
        # 頭部略放大：風格化比例
        hw = WEIGHTS[:, [IDX[n] for n in ['head'] + FACE]].sum(1) + 0.35 * WEIGHTS[:, IDX['neck_01']]; c = new['head'].copy(); v += (v - c) * (hw * (head_scale - 1))[:, None]
        for n in ['head_leaf'] + FACE: new[n] = c + (new[n] - c) * head_scale
        body = np.unique(np.concatenate([FACES[i] for i in group_faces('body')])); y0 = v[body, 1].min()
        v[:, 1] -= y0
        for n in ALL:
            if n != 'root': new[n][1] -= y0
        if height: k = height / v[body, 1].max(); v *= k; new = {n: p * k for n, p in new.items()}
        self.v, self.W, self.pos = v, WEIGHTS.copy(), new; self.height = v[body, 1].max(); self.pelvis_scale = new['pelvis'][1] / REST_P['pelvis'][1]
    def pose(self, rot):
        """rot: {關節: 世界座標的 3x3 增量旋轉（相對父節點之後）}；回傳 (R, pos) 供 skin() 使用。"""
        R, P = {}, {}
        for n in ALL:
            p = PARENT[n]; Rp = R[p] if p else np.eye(3); P[n] = P[p] + Rp @ (self.pos[n] - self.pos[p]) if p else self.pos[n].copy(); R[n] = rot.get(n, np.eye(3)) @ Rp
        return np.stack([R[n] for n in ALL]), np.stack([self.pos[n] for n in ALL]), np.stack([P[n] for n in ALL])
def rot(axis, deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a); return {'x': np.array([[1, 0, 0], [0, c, -s], [0, s, c]]), 'y': np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]), 'z': np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])}[axis]
def macro(sex, age, race='asian', muscle='average', weight='average', height=0.0, extra=None):
    r = {f'macrodetails/{race}-{sex}-{age}': 1.0, f'macrodetails/universal-{sex}-{age}-{muscle}muscle-{weight}weight': 1.0}
    if height: r[f'macrodetails/height/{sex}-{age}-{muscle}muscle-{weight}weight-{"max" if height > 0 else "min"}height'] = abs(height)
    r.update(extra or {}); return r
