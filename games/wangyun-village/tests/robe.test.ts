import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Robe } from '../src/render/robe.ts';

/** 一圈及踝長裙：上緣跟骨盆，下緣半跟大腿。 */
function skirt() {
  const U = 32, V = 14, p: number[] = [], n: number[] = [], leg: number[] = [], si: number[] = [], sw: number[] = [], ix: number[] = [];
  for (let j = 0; j <= V; j++) for (let i = 0; i < U; i++) { const a = i / U * Math.PI * 2, t = j / V, r = 0.14 + 0.12 * t; p.push(Math.sin(a) * r, 0.95 - 0.85 * t, Math.cos(a) * r); n.push(Math.sin(a), 0, Math.cos(a)); leg.push(1, Math.round(Math.min(1, t * 2) * 255)); const k = 0.55 * Math.min(1, t * 1.6), l = 0.5 + 0.5 * Math.max(-1, Math.min(1, Math.sin(a) * 1.6)); si.push(0, 1, 2, 0); sw.push(1 - k, k * l, k * (1 - l), 0); }
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j * U + i, b = j * U + (i + 1) % U; ix.push(a, a + U, b, b, a + U, b + U); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aLeg', new THREE.BufferAttribute(new Uint8Array(leg), 2)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setIndex(ix);
  const bones = [new THREE.Bone(), new THREE.Bone(), new THREE.Bone()]; bones[1]!.position.set(0.09, 0.8, 0); bones[2]!.position.set(-0.09, 0.8, 0); const m = new THREE.SkinnedMesh(g, new THREE.MeshBasicMaterial()); m.add(...bones); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(bones)); return { m, ix, rest: p, /** 大腿擺到弓步的角度；k＝0 是站直。 */ pose: (k: number) => { bones[1]!.rotation.x = -0.96 * k; bones[2]!.rotation.x = 0.56 * k; m.updateMatrixWorld(true); } };
}
const skirtLike = (m: THREE.SkinnedMesh) => { const q = new THREE.SkinnedMesh(m.geometry, m.material); q.bind(m.skeleton, m.bindMatrix); return q; };
/** 弓步：左腿往前跨、膝蓋彎，右腿往後蹬。 */
const LUNGE = [0.09, 0.80, 0, 0.12, 0.52, 0.40, 0.12, 0.09, 0.42, -0.09, 0.80, 0, -0.11, 0.45, -0.22, -0.12, 0.12, -0.62, 0.12, 0.03, 0.56, -0.12, 0.03, -0.50], R = [0.095, 0.075, 0.06, 0.058, 0.045, 0.1], fwd = new THREE.Vector3(0, 0, 1);
const out = (m: THREE.SkinnedMesh) => { const a = m.geometry.getAttribute('aRobe'), o: number[][] = []; for (let i = 0; i < a.count; i++) o.push([a.getX(i), a.getY(i), a.getZ(i)]); return o; };

describe('衣襬', () => {
  it('弓步時布不撕開、不穿腿、不穿地', () => {
    const { m, ix, rest, pose } = skirt(), r = new Robe(m, 1); pose(1); expect(r.ok).toBe(true); r.solve(new Float32Array(LUNGE), new Float32Array(R), fwd, 0, 0, 0, 0); const x = out(m); expect(x.flat().every(Number.isFinite)).toBe(true);
    const strain = (x: number[][]) => { const q: number[] = []; for (let t = 0; t < ix.length; t += 3) for (let k = 0; k < 3; k++) { const a = ix[t + k]!, b = ix[t + (k + 1) % 3]!, L = Math.hypot(...[0, 1, 2].map(j => rest[a * 3 + j]! - rest[b * 3 + j]!)); q.push(Math.hypot(...[0, 1, 2].map(j => x[a]![j]! - x[b]![j]!)) / L); } q.sort((a, b) => a - b); return { p95: q[Math.floor(q.length * 0.95)]!, max: q.at(-1)! }; };
    // 對照：只把每個點推出腿外、不沿布面抹勻也不收緊，正是以前會撕成碎片的做法
    const s = strain(x), raw = new Robe(skirtLike(m), 1); Object.assign(raw, { smooth() { /* 停用 */ }, taut() { /* 停用 */ } }); raw.solve(new Float32Array(LUNGE), new Float32Array(R), fwd, 0, 0, 0, 0); const w = strain(out((raw as unknown as { m: THREE.SkinnedMesh }).m));
    expect(s.p95).toBeLessThan(1.7); expect(s.max).toBeLessThan(w.max * 0.6);
    let deep = 0; for (const [o, r0, r1] of [[0, R[0]!, R[2]!], [3, R[2]!, R[4]!], [9, R[0]!, R[2]!], [12, R[2]!, R[4]!]] as const) { const a = new THREE.Vector3().fromArray(LUNGE, o), b = new THREE.Vector3().fromArray(LUNGE, o + 3), d = b.clone().sub(a); for (let i = 32 * 4; i < x.length; i++) { const q = new THREE.Vector3().fromArray(x[i]!), t = Math.max(0, Math.min(1, q.clone().sub(a).dot(d) / d.lengthSq())); deep = Math.max(deep, r0 + (r1 - r0) * t - q.distanceTo(a.clone().addScaledVector(d, t))); } } expect(deep).toBeLessThan(0.04);
    expect(Math.min(...x.map(q => q[1]!))).toBeGreaterThan(0);
  });
  it('沒有累積狀態：中間擺過別的姿勢，回到同一姿勢結果相同', () => {
    const { m, pose } = skirt(), r = new Robe(m, 1), L = new Float32Array(LUNGE), S = new Float32Array(LUNGE.map((v, i) => (i % 3 === 2 ? v * 0.1 : v))); pose(1); r.solve(L, new Float32Array(R), fwd, 0, 0, 0, 0); const a = out(m); pose(0.1); r.solve(S, new Float32Array(R), fwd, 0.6, 0, 0, 0); pose(1); r.solve(L, new Float32Array(R), fwd, 0, 0, 0, 0); expect(out(m)).toEqual(a);
  });
  it('站著不動時隔格重算，腿一動就立刻重算', () => {
    const { m } = skirt(), r = new Robe(m, 1), L = new Float32Array(LUNGE); expect(r.still(L, 0)).toBe(false); r.solve(L, new Float32Array(R), fwd, 0, 0, 0, 0); expect(r.still(L, 0)).toBe(true); expect(r.still(L, 0)).toBe(false); r.solve(L, new Float32Array(R), fwd, 0, 0, 0, 0); L[5] = L[5]! + 0.01; expect(r.still(L, 0)).toBe(false);
  });
});
