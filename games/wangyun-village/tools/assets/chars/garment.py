"""漢服打版：以 MakeHuman 緊身衣網格為底，放寬、開袖、接下襬，用 Blender 布料模擬垂墜後取回頂點。

全部在「A 姿勢」（手臂自然垂下）裡做，最後由 build.py 反蒙皮回 T-pose。座標：Y 上、+Z 前、公尺。
"""
import bpy, numpy as np, math
from mathutils import Vector, bvhtree
import mh
B2 = lambda v: np.stack([v[:, 0], -v[:, 2], v[:, 1]], 1)      # 遊戲 → Blender
G2 = lambda v: np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)

def compact(v, faces, W=None):
    u = np.unique(np.concatenate([np.asarray(f) for f in faces])); m = -np.ones(len(v), int); m[u] = np.arange(len(u))
    return v[u], [list(m[np.asarray(f)]) for f in faces], (W[u] if W is not None else None), u
def normals(v, faces):
    n = np.zeros_like(v)
    for f in faces:
        a = v[f[0]]; c = np.cross(v[f[1]] - a, v[f[2]] - a); c = c + (np.cross(v[f[2]] - a, v[f[3]] - a) if len(f) > 3 else 0)
        n[f] += c
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
def subdivide(v, faces, W):
    """Catmull–Clark 的簡化版（用 Blender 修飾器），權重一起插值。"""
    m = bpy.data.meshes.new('s'); m.from_pydata(v.tolist(), [], [list(map(int, f)) for f in faces]); o = bpy.data.objects.new('s', m); bpy.context.scene.collection.objects.link(o)
    used = np.nonzero(W.sum(0) > 1e-4)[0]
    for k in used:
        g = o.vertex_groups.new(name=str(k)); idx = np.nonzero(W[:, k] > 1e-4)[0]
        for i in idx: g.add([int(i)], float(W[i, k]), 'REPLACE')
    md = o.modifiers.new('s', 'SUBSURF'); md.levels = md.render_levels = 1
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh(); V = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3)
    F = [list(p.vertices) for p in me.polygons]; W2 = np.zeros((len(V), W.shape[1]), np.float32)
    for i, x in enumerate(me.vertices):
        for g in x.groups: W2[i, used[g.group]] = g.weight
    e.to_mesh_clear(); bpy.data.objects.remove(o); return V, F, W2 / np.maximum(W2.sum(1, keepdims=True), 1e-9)

def simulate(v, faces, pin, colliders, frames=45, stiff=8.0, bend=0.6, mass=0.25, pressure=0.0, thickness=0.006, shrink=0.0, gravity=1.0, self_col=False):
    """布料模擬；pin 0–1（1＝釘住）。回傳新的頂點位置。"""
    sc = bpy.context.scene; made = []
    m = bpy.data.meshes.new('cloth'); m.from_pydata(B2(v).tolist(), [], [list(map(int, f)) for f in faces]); o = bpy.data.objects.new('cloth', m); sc.collection.objects.link(o); made.append(o)
    g = o.vertex_groups.new(name='pin')
    for i, w in enumerate(pin):
        if w > 1e-3: g.add([i], float(w), 'REPLACE')
    c = o.modifiers.new('c', 'CLOTH'); s = c.settings; s.quality = 8; s.mass = mass; s.tension_stiffness = s.compression_stiffness = stiff; s.shear_stiffness = stiff * 0.6; s.bending_stiffness = bend; s.tension_damping = s.compression_damping = 8; s.air_damping = 2.0
    s.vertex_group_mass = 'pin'; s.pin_stiffness = 2; s.shrink_min = shrink; s.effector_weights.gravity = gravity
    if pressure: s.use_pressure = True; s.uniform_pressure_force = pressure
    c.collision_settings.collision_quality = 4; c.collision_settings.distance_min = thickness; c.collision_settings.use_self_collision = self_col; c.collision_settings.self_distance_min = 0.004
    for cv, cf in colliders:
        cm = bpy.data.meshes.new('col'); cm.from_pydata(B2(cv).tolist(), [], [list(map(int, f)) for f in cf]); co = bpy.data.objects.new('col', cm); sc.collection.objects.link(co); co.modifiers.new('k', 'COLLISION'); co.collision.thickness_outer = thickness; co.collision.cloth_friction = 12; made.append(co)
    sc.frame_start, sc.frame_end = 1, frames; c.point_cache.frame_start, c.point_cache.frame_end = 1, frames
    for f in range(1, frames + 1): sc.frame_set(f)
    e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh(); V = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', V); e.to_mesh_clear()
    for x in made: bpy.data.objects.remove(x)
    sc.frame_set(1); return G2(V.reshape(-1, 3))
def push_out(v, cv, cf, d=0.005):
    """保險：任何掉進身體裡的頂點推回表面外 d。"""
    t = bvhtree.BVHTree.FromPolygons([Vector(p) for p in cv], [list(map(int, f)) for f in cf]); out = v.copy()
    for i, p in enumerate(v):
        q, n, _, dist = t.find_nearest(Vector(p))
        if q is None: continue
        s = (Vector(p) - q).dot(n)
        if s < d and dist < 0.08: out[i] = np.array(q + n * d)
    return out
def ring_radius(cv, cf, center, dirs, far=1.0):
    """從外往內打射線量外輪廓半徑。"""
    t = bvhtree.BVHTree.FromPolygons([Vector(p) for p in cv], [list(map(int, f)) for f in cf]); r = np.zeros(len(dirs))
    for i, d in enumerate(dirs):
        h = t.ray_cast(Vector(center + d * far), Vector(-d)); r[i] = far - h[3] if h[0] is not None and h[3] < far else 0
    return r

def tube(rings, closed_u=True, flip=False):
    """rings: (n, m, 3) → 頂點、四邊形、uv（u 沿周長公尺、v 沿長度公尺）。"""
    n, m = rings.shape[:2]; v = rings.reshape(-1, 3); f = []
    for i in range(n - 1):
        for k in range(m if closed_u else m - 1):
            a, b = i * m + k, i * m + (k + 1) % m; q = [a, b, b + m, a + m]; f.append(q[::-1] if flip else q)
    return v, f
def skirt_rings(body, bf, y_top, y_hem, n=16, m=56, r_hem=(0.30, 0.27), pleat=(0, 0.0), ease=0.02, power=1.15, cz=-0.01):
    """腰到下襬的筒：腰圍貼身，往下以 power 曲線放寬，pleat=(數量, 幅度)。"""
    a = np.linspace(0, 2 * np.pi, m, endpoint=False); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); top = np.array([0, y_top, cz]); r0 = ring_radius(body, bf, top, d) + ease; out = []
    hipy = y_top - 0.2; rh = np.maximum(ring_radius(body, bf, np.array([0, hipy, cz]), d), r0) + ease
    hem = 1 / np.sqrt((np.sin(a) / r_hem[0]) ** 2 + (np.cos(a) / r_hem[1]) ** 2)
    for i in range(n):
        t = i / (n - 1); y = y_top + (y_hem - y_top) * t; r = r0 + (hem - r0) * t ** power; k = max(0, 1 - abs(y - hipy) / 0.25); r = np.maximum(r, rh * k + r * (1 - k))
        r = r * (1 + pleat[1] * min(1, t * 2.2) * np.cos(a * pleat[0] + 0.7 * np.sin(a * 3))) if pleat[0] else r
        out.append(np.stack([np.sin(a) * r, np.full(m, y), np.cos(a) * r + cz], 1))
    return np.stack(out)
def ribbon(path, normal, width, thick=0.004, side=None):
    """沿曲線的扁帶（領緣、襟邊、繫帶）：path (n,3)、normal (n,3)、width 純量或 (n,)。回傳有厚度的帶子。"""
    path = np.asarray(path); n = len(path); T = np.gradient(path, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); N = normal / np.linalg.norm(normal, axis=1, keepdims=True)
    S = np.cross(N, T) if side is None else side; S /= np.linalg.norm(S, axis=1, keepdims=True); w = np.broadcast_to(np.asarray(width, float), (n,))[:, None] / 2
    prof = [(-1, 0), (-0.92, 1), (0, 1.25), (0.92, 1), (1, 0)]; rings = np.stack([path + S * w * x + N * thick * y for x, y in prof], 1); return tube(rings, closed_u=False)
