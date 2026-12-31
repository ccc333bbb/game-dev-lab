// 動作庫：解析 .anim、展開成 30fps 等距姿勢，並量出每個走跑動作的自然步速（腳貼地時的後退速度），用來消除滑步。
import * as THREE from 'three';

export interface BoneDef { n: string; p: number; t: THREE.Vector3; q: THREE.Quaternion }
export class Pose { q: Float32Array; p = new Float32Array(3); constructor(n: number) { this.q = new Float32Array(n * 4); } copy(o: Pose) { this.q.set(o.q); this.p.set(o.p); } }
const FPS = 30;
interface Raw { dur: number; tr: [number, number, number, number, number][] }
interface Clip { dur: number; n: number; q: Float32Array; p: Float32Array }
export class AnimLib {
  bones: BoneDef[]; index = new Map<string, number>(); private raw = new Map<string, Raw>(); private clips = new Map<string, Clip>(); private T: Uint16Array; private Q: Int16Array; private P: Float32Array; private speeds = new Map<string, number>(); rest: Pose;
  constructor(buf: ArrayBuffer, public root: string, private feet: string[]) {
    const len = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))) as { bones: [string, number, number[], number[]][]; clips: [string, number, number[]][]; nt: number; nq: number; np: number }; const al = (x: number) => (x + 3) & ~3; let o = al(4 + len);
    this.T = new Uint16Array(buf, o, h.nt); o = al(o + h.nt * 2); this.Q = new Int16Array(buf, o, h.nq); o = al(o + h.nq * 2); this.P = new Float32Array(buf, o, h.np);
    this.bones = h.bones.map(b => ({ n: b[0], p: b[1], t: new THREE.Vector3(...b[2]), q: new THREE.Quaternion(...b[3]).normalize() })); this.bones.forEach((b, i) => this.index.set(b.n, i)); this.rest = new Pose(this.bones.length); this.bones.forEach((b, i) => b.q.toArray(this.rest.q, i * 4)); const r = this.index.get(root)!; this.bones[r]!.t.toArray(this.rest.p);
    let t = 0, q = 0, p = 0; for (const [n, dur, tr] of h.clips) { const out: Raw['tr'] = []; for (let i = 0; i < tr.length; i += 3) { const c = tr[i + 2]!; out.push([tr[i]!, tr[i + 1]!, c, t, tr[i + 1] ? p : q]); t += c; if (tr[i + 1]) p += c * 3; else q += c * 4; } this.raw.set(n, { dur, tr: out }); }
  }
  has(n: string) { return this.raw.has(n); }
  dur(n: string) { return this.raw.get(n)?.dur ?? 1; }
  clip(name: string): Clip {
    let c = this.clips.get(name); if (c) return c; const R = this.raw.get(name); if (!R) throw new Error('沒有動作 ' + name); const nb = this.bones.length, n = Math.max(2, Math.round(R.dur * FPS) + 1), q = new Float32Array(n * nb * 4), p = new Float32Array(n * 3), root = this.index.get(this.root)!; for (let f = 0; f < n; f++) { q.set(this.rest.q, f * nb * 4); p.set(this.rest.p, f * 3); }
    for (const [b, kind, cnt, ti, vi] of R.tr) { let k = 0; for (let f = 0; f < n; f++) { const t = Math.min(R.dur, f * R.dur / (n - 1)) * 1920; while (k < cnt - 2 && this.T[ti + k + 1]! < t) k++; const a = Math.min(k, cnt - 1), d = Math.min(k + 1, cnt - 1), ta = this.T[ti + a]!, tb = this.T[ti + d]!, u = tb > ta ? Math.max(0, Math.min(1, (t - ta) / (tb - ta))) : 0;
      if (kind) { if (b === root) for (let i = 0; i < 3; i++) p[f * 3 + i] = this.P[vi + a * 3 + i]! * (1 - u) + this.P[vi + d * 3 + i]! * u; } else nlerp(q, (f * nb + b) * 4, this.Q, vi + a * 4, this.Q, vi + d * 4, u); } }
    c = { dur: R.dur, n, q, p }; this.clips.set(name, c); return c;
  }
  /** 取樣到 out；w<1 時與 out 既有內容混合；mask 可逐骨調整權重。 */
  sample(name: string, t: number, out: Pose, w = 1, loop = true, mask?: Float32Array) {
    const c = this.clip(name), nb = this.bones.length; let x = (loop ? ((t / c.dur) % 1 + 1) % 1 : Math.max(0, Math.min(1, t / c.dur))) * (c.n - 1); const f = Math.min(c.n - 2, Math.floor(x)); x -= f; const A = f * nb * 4, B = A + nb * 4;
    for (let b = 0; b < nb; b++) { const k = w * (mask ? mask[b]! : 1); if (k <= 0) continue; const i = b * 4; if (k >= 1) nlerp(out.q, i, c.q, A + i, c.q, B + i, x); else { nlerp(tmp, 0, c.q, A + i, c.q, B + i, x); nlerp(out.q, i, out.q, i, tmp, 0, k); } }
    const k = w * (mask ? mask[this.index.get(this.root)!]! : 1); for (let i = 0; i < 3; i++) { const v = c.p[f * 3 + i]! * (1 - x) + c.p[f * 3 + 3 + i]! * x; out.p[i] = out.p[i]! * (1 - k) + v * k; }
  }
  /** 自然步速（公尺／秒，原骨架比例）。只看貼地的影格，取水平後退速度的中位數；騰空的影格不算。 */
  speed(name: string): number {
    let s = this.speeds.get(name); if (s !== undefined) return s; const c = this.clip(name), nb = this.bones.length, m = this.bones.map(() => new THREE.Matrix4()), L = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), root = this.index.get(this.root)!, F = this.feet.map(n => this.index.get(n)!), hist: THREE.Vector3[][] = [];
    for (let f = 0; f < c.n; f++) { for (let b = 0; b < nb; b++) { const d = this.bones[b]!; Q.fromArray(c.q, (f * nb + b) * 4); if (b === root) P.fromArray(c.p, f * 3); else P.copy(d.t); L.compose(P, Q, one); d.p < 0 ? m[b]!.copy(L) : m[b]!.multiplyMatrices(m[d.p]!, L); } hist.push(F.map(i => new THREE.Vector3().setFromMatrixPosition(m[i]!))); }
    const v: number[] = [], dt = c.dur / (c.n - 1); F.forEach((_, k) => { const lo = Math.min(...hist.map(h => h[k]!.y)) + 0.06; for (let f = 1; f < c.n; f++) { const a = hist[f - 1]![k]!, q = hist[f]![k]!; if (a.y < lo && q.y < lo) { const d = (a.z - q.z) / dt; if (d > 0.05) v.push(d); } } }); v.sort((a, b) => a - b); s = Math.max(0.2, v[v.length >> 1] ?? 1); this.speeds.set(name, s); let best = -9, at = 0; for (let f = 0; f < c.n; f++) { const d = hist[f]![0]!.z - hist[f]![F.length - 1]!.z; if (d > best) { best = d; at = f; } } this.ph0.set(name, at / (c.n - 1)); return s;
  }
  /** 走跑混合 r（0 走、1 跑）時，一個完整步伐循環能走多遠。混合後的步幅不是兩者的線性內插，所以直接量。 */
  stride(walk: string, run: string, r: number): number {
    const x = Math.max(0, Math.min(1, r)) * 8, i = Math.min(7, Math.floor(x)), u = x - i; return this.strideAt(walk, run, i) * (1 - u) + (u > 0 ? this.strideAt(walk, run, i + 1) * u : 0);
  }
  private strides = new Map<string, number>();
  private strideAt(walk: string, run: string, i: number): number {
    const key = `${walk}|${run}|${i}`, was = this.strides.get(key); if (was !== undefined) return was; const N = 48, nb = this.bones.length, pose = new Pose(nb), m = this.bones.map(() => new THREE.Matrix4()), L = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), root = this.index.get(this.root)!, F = this.feet.map(n => this.index.get(n)!), h: number[][] = [], pw = this.phase0(walk), pr = this.phase0(run);
    for (let f = 0; f <= N; f++) { this.sample(walk, (f / N + pw) * this.dur(walk), pose); if (i) this.sample(run, (f / N + pr) * this.dur(run), pose, i / 8); for (let b = 0; b < nb; b++) { const d = this.bones[b]!; Q.fromArray(pose.q, b * 4); if (b === root) P.fromArray(pose.p); else P.copy(d.t); L.compose(P, Q, one); d.p < 0 ? m[b]!.copy(L) : m[b]!.multiplyMatrices(m[d.p]!, L); } h.push(F.flatMap(k => { const e = m[k]!.elements; return [e[13]!, e[14]!]; })); }
    const v: number[] = []; F.forEach((_, k) => { const lo = Math.min(...h.map(q => q[k * 2]!)) + 0.05; for (let f = 1; f <= N; f++) if (h[f - 1]![k * 2]! < lo && h[f]![k * 2]! < lo) { const d = (h[f - 1]![k * 2 + 1]! - h[f]![k * 2 + 1]!) * N; if (d > 0.05) v.push(d); } }); v.sort((a, b) => a - b); const s = Math.max(0.2, v[v.length >> 1] ?? 1); this.strides.set(key, s); return s;
  }
  private ph0 = new Map<string, number>();
  /** 左腳最前時的相位，讓走與跑可以同步混合。 */
  phase0(name: string): number { this.speed(name); return this.ph0.get(name)!; }
}
const tmp = new Float32Array(4);
export function nlerp(o: Float32Array, oi: number, a: ArrayLike<number>, ai: number, b: ArrayLike<number>, bi: number, u: number) {
  const s = a[ai]! * b[bi]! + a[ai + 1]! * b[bi + 1]! + a[ai + 2]! * b[bi + 2]! + a[ai + 3]! * b[bi + 3]! < 0 ? -u : u, k = 1 - u; const x = a[ai]! * k + b[bi]! * s, y = a[ai + 1]! * k + b[bi + 1]! * s, z = a[ai + 2]! * k + b[bi + 2]! * s, w = a[ai + 3]! * k + b[bi + 3]! * s, l = 1 / (Math.hypot(x, y, z, w) || 1); o[oi] = x * l; o[oi + 1] = y * l; o[oi + 2] = z * l; o[oi + 3] = w * l;
}
