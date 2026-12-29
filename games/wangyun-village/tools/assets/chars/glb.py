"""最小 GLB 寫出器：蒙皮網格＋骨架（或靜態網格）。壓縮交給 tools/assets/pack.mjs。"""
import json, struct, numpy as np
import mh
def write(path, meshes, joints=None, parents=None, world_R=None, world_P=None, extras=None):
    """meshes: [{name, pos, nrm, uv, col(u8x4), joints(u8x4), weights(f32x4), idx}]"""
    B = bytearray(); views, accs = [], []
    def add(a, comp, typ, norm=False, target=34962, mm=False):
        while len(B) % 4: B.append(0)
        a = np.ascontiguousarray(a); views.append({'buffer': 0, 'byteOffset': len(B), 'byteLength': a.nbytes, **({'target': target} if target else {})}); B.extend(a.tobytes()); d = {'bufferView': len(views) - 1, 'componentType': comp, 'count': len(a), 'type': typ}
        if norm: d['normalized'] = True
        if mm: d['min'], d['max'] = a.min(0).tolist(), a.max(0).tolist()
        accs.append(d); return len(accs) - 1
    ms = []
    for m in meshes:
        at = {'POSITION': add(m['pos'].astype('<f4'), 5126, 'VEC3', mm=True), 'NORMAL': add(m['nrm'].astype('<f4'), 5126, 'VEC3')}
        if m.get('uv') is not None: at['TEXCOORD_0'] = add(m['uv'].astype('<f4'), 5126, 'VEC2')
        if m.get('col') is not None: at['COLOR_0'] = add(m['col'].astype('u1'), 5121, 'VEC4', True)
        if joints is not None and m.get('joints') is not None: at['JOINTS_0'] = add(m['joints'].astype('u1'), 5121, 'VEC4'); at['WEIGHTS_0'] = add(m['weights'].astype('<f4'), 5126, 'VEC4')
        n = len(m['pos']); ms.append({'name': m['name'], 'primitives': [{'attributes': at, 'indices': add(m['idx'].astype('<u2' if n < 65535 else '<u4').ravel(), 5123 if n < 65535 else 5125, 'SCALAR', target=34963)}], **({'extras': m['extras']} if m.get('extras') else {})})
    nodes = []; g = {'asset': {'version': '2.0', 'generator': 'wangyun-village asset pipeline'}, 'scene': 0, 'meshes': ms}
    if joints:
        ix = {n: i for i, n in enumerate(joints)}
        for n in joints:
            p = parents[n]; Rp = world_R[p] if p else np.eye(3); Pp = world_P[p] if p else np.zeros(3); q = mh.m2q(Rp.T @ world_R[n]); nodes.append({'name': n, 'translation': (Rp.T @ (world_P[n] - Pp)).tolist(), 'rotation': (q / np.linalg.norm(q)).tolist(), 'children': [ix[c] for c in joints if parents[c] == n]})
        for d in nodes:
            if not d['children']: del d['children']
        ibm = np.zeros((len(joints), 16), '<f4')
        for i, n in enumerate(joints): M = np.eye(4); M[:3, :3] = world_R[n].T; M[:3, 3] = -world_R[n].T @ world_P[n]; ibm[i] = M.T.ravel()
        g['skins'] = [{'joints': list(range(len(joints))), 'inverseBindMatrices': add(ibm, 5126, 'MAT4', target=None), 'skeleton': 0}]; roots = [ix[n] for n in joints if not parents[n]]
    else: roots = []
    for i, m in enumerate(meshes): nodes.append({'name': m['name'], 'mesh': i, **({'skin': 0} if joints else {})}); roots.append(len(nodes) - 1)
    g |= {'nodes': nodes, 'scenes': [{'nodes': roots, **({'extras': extras} if extras else {})}], 'accessors': accs, 'bufferViews': views}
    while len(B) % 4: B.append(0)
    g['buffers'] = [{'byteLength': len(B)}]; j = json.dumps(g, separators=(',', ':'), ensure_ascii=False).encode(); j += b' ' * (-len(j) % 4)
    open(path, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(B)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(B), 0x004E4942) + bytes(B))
