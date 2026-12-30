"""石頭與崖面：Poly Haven 掃描減面到遊戲可用的面數，保留高模平滑法線。輸出 rocks.glb（每塊一個網格，底面貼地、最長邊縮到 1）。
用法：python rocks.py <來源資料夾> <輸出 glb>"""
import sys, os, numpy as np, bpy
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '../chars'))
SPEC = [('rock_07', 420, 0), ('rock_09', 420, 0), ('boulder_01', 700, 0), ('stone_01', 420, 0), ('namaqualand_boulder_04', 600, 0), ('rock_moss_set_01', 420, 3), ('rock_face_01', 1100, 0), ('rock_face_02', 1100, 0)]
def parse(p):
    """自行讀 glTF 網格（只要位置與索引），不信任外部材質節點。"""
    import json, struct
    g = json.load(open(p)); d = os.path.dirname(p); bufs = [open(os.path.join(d, b['uri']), 'rb').read() for b in g['buffers']]
    def acc(i): a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]; n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride'); sz = np.dtype(t).itemsize * n; raw = bufs[v['buffer']]; return np.frombuffer(raw, t, a['count'] * n, o).reshape(-1, n) if not st or st == sz else np.stack([np.frombuffer(raw, t, n, o + k * st) for k in range(a['count'])])
    for m in g['meshes']: yield np.concatenate([acc(q['attributes']['POSITION']) for q in m['primitives'][:1]]), acc(m['primitives'][0]['indices']).reshape(-1, 3)
ms = []
for name, tris, pick in SPEC:
    P, F = sorted(parse(f'{sys.argv[1]}/{name}/m.gltf'), key=lambda q: -np.ptp(q[0], 0).max())[min(pick, 0) if False else 0 if pick == 0 else pick]
    me = bpy.data.meshes.new(name); me.from_pydata(P.tolist(), [], F.tolist()); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active = o
    w = o.modifiers.new('w', 'WELD'); w.merge_threshold = 1e-4; d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, tris / len(F)); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); v = np.array([x.co for x in e.vertices]); e.calc_loop_triangles(); f = np.array([t.vertices for t in e.loop_triangles])
    fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); n = np.zeros_like(v); [np.add.at(n, f[:, k], fn) for k in range(3)]; n /= np.linalg.norm(n, axis=1)[:, None] + 1e-9
    s = 1 / max(np.ptp(v, 0)); v = v * s; c = (v.max(0) + v.min(0)) / 2; v -= [c[0], v[:, 1].min(), c[2]]; ms.append({'name': name, 'pos': v.astype(np.float32), 'nrm': n.astype(np.float32), 'idx': f.astype(np.uint32)}); print(name, len(f), np.ptp(v, 0).round(2), flush=True)
import glb; glb.write(sys.argv[2], ms)
