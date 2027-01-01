// 近處人物的衣襬在 CPU 上解。著色器裡每個頂點各自躲開腿，相鄰的點一個躲、一個不躲，蹲下或跨步時下襬會撕成碎片；
// 這裡把同一塊布的頂點連起來：先躲腿，再把位移沿布面抹勻、把拉太長的邊收回來，來回幾次，布就保持完整。
// 每一格都從蒙皮後的位置重新解，沒有累積狀態，所以不會抖，也不影響重播。
import * as THREE from 'three';

interface Topo { v: Int32Array; at: Int32Array; n: number; n1: number; pos: Float32Array; nor: Float32Array; kind: Uint8Array; ky: Float32Array; b: Uint16Array; w: Float32Array; e: Int32Array; L: Float32Array; tri: Int32Array; lo: number; hi: number; near: Int32Array; gap: Float32Array; deg: Float32Array }
/** 把下襬（1）、圍裙（2）、垂帶（3）的頂點按位置接合成節點，建出布邊與三角面。 */
function topo(m: THREE.SkinnedMesh, scale: number): Topo | null {
  const g = m.geometry; if (g.userData.robe !== undefined) return g.userData.robe as Topo | null;
  const leg = g.getAttribute('aLeg'), p = g.getAttribute('position'), nr = g.getAttribute('normal'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight'), ix = g.index; if (!leg || !ix) return (g.userData.robe = null);
  const key = new Map<number, number>(), snap = (x: number) => Math.round(x * 1e4) + 65536, first: number[] = [], of = new Int32Array(p.count).fill(-1), v: number[] = [], at: number[] = [];
  for (const k0 of [1, 2, 3]) for (let i = 0; i < p.count; i++) { const k = leg.getX(i); if (k !== k0) continue; const s = ((snap(p.getX(i)) * 131072 + snap(p.getY(i))) * 131072 + snap(p.getZ(i))) * 4 + k; let q = key.get(s); if (q === undefined) { q = first.length; key.set(s, q); first.push(i); } of[i] = q; v.push(i); at.push(q); }
  const n = first.length; if (n < 12) return (g.userData.robe = null); const T: Topo = { v: Int32Array.from(v), at: Int32Array.from(at), n, n1: 0, pos: new Float32Array(n * 3), nor: new Float32Array(n * 3), kind: new Uint8Array(n), ky: new Float32Array(n), b: new Uint16Array(n * 4), w: new Float32Array(n * 4), e: new Int32Array(0), L: new Float32Array(0), tri: new Int32Array(0), lo: 1e9, hi: 0, near: new Int32Array(n), gap: new Float32Array(n), deg: new Float32Array(n) };
  const a = new THREE.Vector3(); for (const i of v) { T.lo = Math.min(T.lo, i); T.hi = Math.max(T.hi, i); }
  first.forEach((i, q) => { a.fromBufferAttribute(p as THREE.BufferAttribute, i).applyMatrix4(m.bindMatrix); T.pos.set([a.x, a.y, a.z], q * 3); T.kind[q] = leg.getX(i); T.ky[q] = leg.getY(i) / 255; if (T.kind[q] === 1) T.n1 = q + 1; for (let j = 0; j < 4; j++) { T.b[q * 4 + j] = si.getComponent(i, j); T.w[q * 4 + j] = sw.getComponent(i, j); } });
  v.forEach((i, k) => { const q = at[k]!; T.nor[q * 3] = T.nor[q * 3]! + nr.getX(i); T.nor[q * 3 + 1] = T.nor[q * 3 + 1]! + nr.getY(i); T.nor[q * 3 + 2] = T.nor[q * 3 + 2]! + nr.getZ(i); });
  const es = new Set<number>(), tri: number[] = []; for (let t = 0; t < ix.count; t += 3) { const a = of[ix.getX(t)]!; if (a < 0) continue; const b = of[ix.getX(t + 1)]!, c = of[ix.getX(t + 2)]!; if (b < 0 || c < 0 || a === b || b === c || a === c) continue; tri.push(a, b, c); es.add(Math.min(a, b) * 65536 + Math.max(a, b)); es.add(Math.min(b, c) * 65536 + Math.max(b, c)); es.add(Math.min(c, a) * 65536 + Math.max(c, a)); }
  T.tri = Int32Array.from(tri); T.e = new Int32Array(es.size * 2); T.L = new Float32Array(es.size); let c = 0; for (const h of es) { const x = Math.floor(h / 65536), y = h % 65536; T.e[c * 2] = x; T.e[c * 2 + 1] = y; T.L[c++] = Math.hypot(T.pos[x * 3]! - T.pos[y * 3]!, T.pos[x * 3 + 1]! - T.pos[y * 3 + 1]!, T.pos[x * 3 + 2]! - T.pos[y * 3 + 2]!) * scale; T.deg[x]!++; T.deg[y]!++; }
  const P = T.pos, m1 = T.n1; for (let q = m1; q < n; q++) { const x = P[q * 3]!, y = P[q * 3 + 1]!, z = P[q * 3 + 2]!; let bd = 1e9, at1 = 0; for (let r = 0; r < m1; r++) { const dx = x - P[r * 3]!, dy = y - P[r * 3 + 1]!, dz = z - P[r * 3 + 2]!, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; at1 = r; } } T.near[q] = at1; }
  return (g.userData.robe = T);
}
const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Math.hypot 在內層迴圈裡慢得多，量過之後改用平方根。 */
const len2 = (x: number, y: number) => Math.sqrt(x * x + y * y), len3 = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
export class Robe {
  private T: Topo | null; private x: Float32Array; private x0: Float32Array; private x1: Float32Array; private N: Float32Array; private d: Float32Array; private t: Float32Array; private buf: THREE.InterleavedBuffer | null = null; private M = new Float32Array(16);
  constructor(private m: THREE.SkinnedMesh, scale: number) {
    this.T = topo(m, scale); const n = (this.T?.n ?? 0) * 3; this.x = new Float32Array(n); this.x0 = new Float32Array(n); this.x1 = new Float32Array(n); this.N = new Float32Array(n); this.d = new Float32Array(n); this.t = new Float32Array(n); if (!this.T) return;
    // 每個人自己一份位移緩衝，其餘頂點資料共用
    const src = m.geometry, g = new THREE.BufferGeometry(); for (const k of Object.keys(src.attributes)) g.setAttribute(k, src.attributes[k]!); g.setIndex(src.index); g.userData = src.userData; g.boundingSphere = src.boundingSphere; g.boundingBox = src.boundingBox; this.buf = new THREE.InterleavedBuffer(new Float32Array(src.getAttribute('position').count * 6), 6); this.buf.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aRobe', new THREE.InterleavedBufferAttribute(this.buf, 3, 0)); g.setAttribute('aRobeN', new THREE.InterleavedBufferAttribute(this.buf, 3, 3)); m.geometry = g;
  }
  get ok() { return !!this.T; }
  private px = 0; private py = 0; private pz = 0;
  /** 膠囊：端點、軸、軸長平方、三處半徑、包圍盒，每個 17 個數。 */
  private caps = new Float32Array(6 * 17); private nc = 0;
  private cap(a: number[], b: number[], r0: number, rm: number, r1: number, m: number, e0 = 0, e1 = 0) {
    const C = this.caps, o = this.nc++ * 17, vx = b[0]! - a[0]!, vy = b[1]! - a[1]!, vz = b[2]! - a[2]!, ax = a[0]! - vx * e0, ay = a[1]! - vy * e0, az = a[2]! - vz * e0, bx = a[0]! + vx * (1 + e1), by = a[1]! + vy * (1 + e1), bz = a[2]! + vz * (1 + e1), R = Math.max(r0, rm, r1) + m;
    C[o] = ax; C[o + 1] = ay; C[o + 2] = az; C[o + 3] = bx - ax; C[o + 4] = by - ay; C[o + 5] = bz - az; C[o + 6] = Math.max((bx - ax) ** 2 + (by - ay) ** 2 + (bz - az) ** 2, 1e-5); C[o + 7] = r0 + m; C[o + 8] = rm + m; C[o + 9] = r1 + m;
    C[o + 10] = Math.min(ax, bx) - R; C[o + 11] = Math.max(ax, bx) + R; C[o + 12] = Math.min(ay, by) - R; C[o + 13] = Math.max(ay, by) + R; C[o + 14] = Math.min(az, bz) - R; C[o + 15] = Math.max(az, bz) + R;
  }
  /** 點在圓錐膠囊裡面時，沿布面朝外的方向推到膠囊外。 */
  private out(q: number, o: number) {
    const C = this.caps, px = this.px, py = this.py, pz = this.pz; if (px < C[o + 10]! || px > C[o + 11]! || pz < C[o + 14]! || pz > C[o + 15]! || py < C[o + 12]! || py > C[o + 13]!) return;
    const N = this.N, dx = C[o + 3]!, dy = C[o + 4]!, dz = C[o + 5]!, L2 = C[o + 6]!; let t = ((px - C[o]!) * dx + (py - C[o + 1]!) * dy + (pz - C[o + 2]!) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; const rm = C[o + 8]!, R = t < 0.5 ? C[o + 7]! + (rm - C[o + 7]!) * t * 2 : rm + (C[o + 9]! - rm) * (t * 2 - 1), qx = px - C[o]! - dx * t, qy = py - C[o + 1]! - dy * t, qz = pz - C[o + 2]! - dz * t, d2 = qx * qx + qy * qy + qz * qz; if (d2 >= R * R) return;
    const d = Math.sqrt(d2);
    const nx = N[q]!, ny = N[q + 1]!, nz = N[q + 2]!, k = (nx * dx + ny * dy + nz * dz) / L2 * 0.8, h = 0.45 / Math.max(d, 1e-4); let ex = nx - dx * k + qx * h, ey = ny - dy * k + qy * h, ez = nz - dz * k + qz * h; const l = 1 / Math.max(len3(ex, ey, ez), 1e-5); ex *= l; ey *= l; ez *= l; const qe = qx * ex + qy * ey + qz * ez; let s = -qe + Math.sqrt(Math.max(qe * qe - d * d + R * R, 0)); if (qe < 0) s *= ss(R, R * 0.62, d); this.px += ex * s; this.py += ey * s; this.pz += ez * s;
  }
  private reach(r: number, ux: number, uz: number, cx: number, cz: number, a: number[], b: number[], ra: number, rb: number): number {
    const f = a[1]! < b[1]!, lo = f ? a : b, hi = f ? b : a, t = Math.max(0, Math.min(1, (this.py - lo[1]!) / Math.max(hi[1]! - lo[1]!, 1e-3))), R = f ? ra + (rb - ra) * t : rb + (ra - rb) * t, ox = lo[0]! + (hi[0]! - lo[0]!) * t - cx, oz = lo[2]! + (hi[2]! - lo[2]!) * t - cz, al = ox * ux + oz * uz, tn = Math.abs(ox * uz - oz * ux) / R;
    return Math.max(al + R * Math.sqrt(Math.max(1 - tn * tn, 0)) + 0.014 - r, 0) * ss(2.6, 0.9, tn) * ss(0, 0.05, al) * ss(0.12, 0, this.py - hi[1]!);
  }
  /** 位移減掉最初位置之後沿布邊平均，讓一處被腿頂起時整片跟著起來。 */
  private smooth(k: number, from: number, to: number) {
    const T = this.T!, { x, x1, d, t } = this, e = T.e, a0 = from * 3, b0 = to * 3; for (let i = a0; i < b0; i++) { d[i] = x[i]! - x1[i]!; t[i] = 0; }
    for (let c = 0; c < e.length; c += 2) { const a = e[c]! * 3, b = e[c + 1]! * 3; if (a < a0 || b >= b0) continue; t[a]! += d[b]!; t[a + 1]! += d[b + 1]!; t[a + 2]! += d[b + 2]!; t[b]! += d[a]!; t[b + 1]! += d[a + 1]!; t[b + 2]! += d[a + 2]!; }
    for (let q = from; q < to; q++) { const ky = T.ky[q]!, g = T.deg[q]!; if (!g || !ky) continue; const w = k * ky / g, u = 1 - k * ky, i = q * 3; x[i] = x1[i]! + d[i]! * u + t[i]! * w; x[i + 1] = x1[i + 1]! + d[i + 1]! * u + t[i + 1]! * w; x[i + 2] = x1[i + 2]! + d[i + 2]! * u + t[i + 2]! * w; }
  }
  private taut(from: number, to: number) {
    const T = this.T!, x = this.x, e = T.e; for (let c = 0; c < e.length; c += 2) { const a = e[c]!, b = e[c + 1]!; if (a < from || b >= to) continue; const i = a * 3, j = b * 3, dx = x[j]! - x[i]!, dy = x[j + 1]! - x[i + 1]!, dz = x[j + 2]! - x[i + 2]!, l2 = dx * dx + dy * dy + dz * dz, L = T.L[c >> 1]! * 1.08; if (l2 <= L * L) continue; const l = Math.sqrt(l2); const wa = T.ky[a]! + 0.02, wb = T.ky[b]! + 0.02, s = (l - L) / l / (wa + wb) * 0.9; x[i]! += dx * s * wa; x[i + 1]! += dy * s * wa; x[i + 2]! += dz * s * wa; x[j]! -= dx * s * wb; x[j + 1]! -= dy * s * wb; x[j + 2]! -= dz * s * wb; }
  }
  private last = new Float32Array(25).fill(1e9); private age = 0;
  /** 兩腿與坐姿從上次求解到現在都沒動超過一公釐半，就不必重算；隔一格仍算一次，衣襬才跟得上風。 */
  still(leg: Float32Array, sit: number) { const l = this.last; if (++this.age > 1 || Math.abs(l[24]! - sit) > 0.004) return false; for (let i = 0; i < 24; i++) if (Math.abs(leg[i]! - l[i]!) > 0.0015) return false; return true; }
  stale() { this.last[24] = 1e9; }
  /** leg：兩腿的胯、膝、踝與兩個腳掌；R：五處半徑與衣襬最高處；y0：腳下地面。 */
  solve(leg: Float32Array, R: Float32Array, fwd: THREE.Vector3, sit: number, ox: number, y0: number, oz: number) {
    this.last.set(leg); this.last[24] = sit; this.age = 0;
    const T = this.T!; const { x, x1, N } = this, BM = this.m.skeleton.boneMatrices!, M = this.M, n1 = T.n1; this.m.skeleton.update();
    for (let q = 0; q < T.n; q++) {
      M.fill(0); for (let j = 0; j < 4; j++) { const w = T.w[q * 4 + j]!; if (!w) continue; const o = T.b[q * 4 + j]! * 16; for (let k = 0; k < 15; k++) M[k]! += BM[o + k]! * w; } const px = T.pos[q * 3]!, py = T.pos[q * 3 + 1]!, pz = T.pos[q * 3 + 2]!, nx = T.nor[q * 3]!, ny = T.nor[q * 3 + 1]!, nz = T.nor[q * 3 + 2]!;
      x[q * 3] = M[0]! * px + M[4]! * py + M[8]! * pz + M[12]!; x[q * 3 + 1] = M[1]! * px + M[5]! * py + M[9]! * pz + M[13]!; x[q * 3 + 2] = M[2]! * px + M[6]! * py + M[10]! * pz + M[14]!; const a = M[0]! * nx + M[4]! * ny + M[8]! * nz, b = M[1]! * nx + M[5]! * ny + M[9]! * nz, c = M[2]! * nx + M[6]! * ny + M[10]! * nz, l = 1 / Math.max(len3(a, b, c), 1e-6); N[q * 3] = a * l; N[q * 3 + 1] = b * l; N[q * 3 + 2] = c * l;
    }
    this.x0.set(x); const P = (i: number) => [leg[i * 3]!, leg[i * 3 + 1]!, leg[i * 3 + 2]!], J = [0, 1, 2, 3, 4, 5, 6, 7].map(P), cx = (J[0]![0]! + J[3]![0]!) / 2, cy = (J[0]![1]! + J[3]![1]!) / 2, cz = (J[0]![2]! + J[3]![2]!) / 2, long = R[5]! < 0.2, gy = y0 + 0.022;
    if (sit > 0) { const kx = (J[1]![0]! + J[4]![0]!) / 2, ky = (J[1]![1]! + J[4]![1]!) / 2, kz = (J[1]![2]! + J[4]![2]!) / 2, Lt = (kx - cx) * fwd.x + (kz - cz) * fwd.z, sx = fwd.z, sz = -fwd.x;
      for (let q = 0; q < n1; q++) { const i = q * 3, dx = x[i]! - cx, dz = x[i + 2]! - cz, s = Math.max(cy + 0.05 - x[i + 1]!, 0), lat = dx * sx + dz * sz, fr = ss(-0.03, 0.10, dx * fwd.x + dz * fwd.z) * ss(0, 0.05, s) * sit, r = 0.095, u = Math.min(s / Math.max(Lt + 0.10, 0.01), 1), t0 = Math.max(0, Math.min(1, (s - Lt + 0.03) / 0.16)), t = t0 * t0 * (3 - 2 * t0), f1 = Math.min(s, Lt + 0.02), L2 = Math.max(-0.24, Math.min(0.24, lat)) * (1 - 0.06 * t0);
        const lx = cx + fwd.x * f1, ly = cy + r - 0.02 * u, lz = cz + fwd.z * f1, ex = kx + fwd.x * (r + 0.012), ey = ky - Math.max(s - Lt - 0.06, 0), ez = kz + fwd.z * (r + 0.012); x[i]! += (lx + (ex - lx) * t + sx * L2 - x[i]!) * fr; x[i + 1]! += (ly + (ey - ly) * t - x[i + 1]!) * fr; x[i + 2]! += (lz + (ez - lz) * t + sz * L2 - x[i + 2]!) * fr;
        const ux = 1 - t0, nn = [N[i]! * (1 - fr) + (fwd.x * t0 + sx * lat * 1.6) * fr, N[i + 1]! * (1 - fr) + ux * fr, N[i + 2]! * (1 - fr) + (fwd.z * t0 + sz * lat * 1.6) * fr], l = 1 / Math.max(len3(nn[0]!, nn[1]!, nn[2]!), 1e-6); N[i] = nn[0]! * l; N[i + 1] = nn[1]! * l; N[i + 2] = nn[2]! * l;
        const gx = x[i]! - ox, gz = x[i + 2]! - oz, rl = len2(gx, gz), k = (1 - fr) * sit * ss(0.50, 0.42, x[i + 1]! - y0); if (rl < 0.275 && k > 0) { x[i]! += gx / Math.max(rl, 1e-3) * (0.275 - rl) * k; x[i + 2]! += gz / Math.max(rl, 1e-3) * (0.275 - rl) * k; } } }
    this.nc = 0; const heel = (f: number[], b: number[]) => [f[0]! - (b[0]! - f[0]!) * 0.35, f[1]! - (b[1]! - f[1]!) * 0.35, f[2]! - (b[2]! - f[2]!) * 0.35];
    for (const o of [0, 3]) { const h = J[o]!, k = J[o + 1]!, f = J[o + 2]!, b = J[o / 3 + 6]!; this.cap(h, k, R[0]!, R[1]!, R[2]!, 0.020); this.cap(k, f, R[2]!, R[3]!, R[4]!, 0.026); if (long) this.cap(f, b, 0.052, 0.050, 0.040, 0.016, 0.42, 0.45); }
    const nc = this.nc, H = [heel(J[2]!, J[6]!), heel(J[5]!, J[7]!)]; x1.set(x); const push = (first: boolean) => { for (let q = 0; q < n1; q++) { const ky = T.ky[q]!; if (ky < 0.01) continue; const i = q * 3; this.px = x[i]!; this.py = x[i + 1]!; this.pz = x[i + 2]!;
      for (let c = 0; c < nc; c++) this.out(i, c * 17);
      if (first && sit < 0.5) { const wx = this.px - cx, wz = this.pz - cz, r = len2(wx, wz), ux = wx / Math.max(r, 1e-3), uz = wz / Math.max(r, 1e-3); let s = 0; for (const o of [0, 3]) { const h = J[o]!, k = J[o + 1]!, f = J[o + 2]!, b = J[o / 3 + 6]!; s = Math.max(s, this.reach(r, ux, uz, cx, cz, h, k, R[0]!, R[2]!), this.reach(r, ux, uz, cx, cz, k, f, R[2]!, R[4]! + 0.018), this.reach(r, ux, uz, cx, cz, H[o / 3]!, b, 0.062, 0.050)); } s = Math.min(s, long ? 0.30 : 0.24) * (1 - sit * 2); this.px += ux * s; this.pz += uz * s; }
      x[i]! += (this.px - x[i]!) * ky; x[i + 1]! += (this.py - x[i + 1]!) * ky; x[i + 2]! += (this.pz - x[i + 2]!) * ky; } };
    const floor = (from: number, to: number, spread: boolean) => { for (let q = from; q < to; q++) { const i = q * 3; if (x[i + 1]! >= gy) continue; const dn = gy - x[i + 1]!; x[i + 1] = gy; if (!spread) continue; const wx = x[i]! - cx, wz = x[i + 2]! - cz, r = Math.max(len2(wx, wz), 1e-3), s = Math.min(dn, 0.5) * 0.3; x[i]! += wx / r * s; x[i + 2]! += wz / r * s; x[i + 1]! += Math.min(dn, 0.22) * (0.10 + 0.08 * Math.sin(Math.atan2(wx, wz) * 13)); } };
    push(true); floor(0, n1, true); for (let k = 0; k < 3; k++) { this.smooth(0.55, 0, n1); this.taut(0, n1); this.taut(0, n1); push(false); floor(0, n1, false); } this.smooth(0.25, 0, n1); floor(0, n1, false);
    this.normals(0, n1); // 圍裙與垂帶跟著底下最近的裙面走，再墊高一層
    if (T.n > n1) { for (let q = n1; q < T.n; q++) { const r = T.near[q]! * 3, i = q * 3, k = T.ky[q]!; for (let j = 0; j < 3; j++) x[i + j]! += (x[r + j]! - this.skin0(r, j)) * k; } for (let k = 0; k < 2; k++) { this.smooth(0.5, n1, T.n); this.taut(n1, T.n); for (let q = n1; q < T.n; q++) { const r = T.near[q]! * 3, i = q * 3, g = T.kind[q] === 2 ? 0.012 : 0.020, h = (x[i]! - x[r]!) * N[r]! + (x[i + 1]! - x[r + 1]!) * N[r + 1]! + (x[i + 2]! - x[r + 2]!) * N[r + 2]!; if (h < g) for (let j = 0; j < 3; j++) x[i + j]! += N[r + j]! * (g - h) * T.ky[q]!; } } floor(n1, T.n, false); this.normals(n1, T.n); }
    const o = this.buf!.array as Float32Array; for (let k = 0; k < T.v.length; k++) { const v = T.v[k]! * 6, q = T.at[k]! * 3; o[v] = x[q]!; o[v + 1] = x[q + 1]!; o[v + 2] = x[q + 2]!; o[v + 3] = N[q]!; o[v + 4] = N[q + 1]!; o[v + 5] = N[q + 2]!; } this.buf!.clearUpdateRanges(); this.buf!.addUpdateRange(T.lo * 6, (T.hi - T.lo + 1) * 6); this.buf!.needsUpdate = true;
  }
  /** 共用的頂點資料先拿掉再釋放，只刪自己那份位移緩衝與頂點陣列。 */
  dispose() { const g = this.m.geometry; if (!this.buf) return; for (const k of Object.keys(g.attributes)) if (k !== 'aRobe' && k !== 'aRobeN') g.deleteAttribute(k); g.setIndex(null); g.dispose(); this.buf = null; }
  /** 坐姿會先把裙面整片搬到大腿上，垂帶也要跟著搬，所以拿最初蒙皮的位置來比。 */
  private skin0(i: number, j: number) { return this.x0[i + j]!; }
  private normals(from: number, to: number) {
    const T = this.T!, { x, N, t } = this, f = T.tri; t.fill(0, from * 3, to * 3); for (let c = 0; c < f.length; c += 3) { const a = f[c]!, b = f[c + 1]!, d = f[c + 2]!; if (a < from || a >= to) continue; const i = a * 3, j = b * 3, k = d * 3, ux = x[j]! - x[i]!, uy = x[j + 1]! - x[i + 1]!, uz = x[j + 2]! - x[i + 2]!, vx = x[k]! - x[i]!, vy = x[k + 1]! - x[i + 1]!, vz = x[k + 2]! - x[i + 2]!, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const q of [i, j, k]) { t[q]! += nx; t[q + 1]! += ny; t[q + 2]! += nz; } }
    for (let q = from; q < to; q++) { const i = q * 3, l = len3(t[i]!, t[i + 1]!, t[i + 2]!); if (l < 1e-9) continue; for (let j = 0; j < 3; j++) N[i + j] = t[i + j]! / l; }
  }
}
