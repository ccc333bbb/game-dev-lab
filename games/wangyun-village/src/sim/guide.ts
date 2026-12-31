// 帶路：從去處往外算出每一格的實際路程，箭頭指向最短路上看得見的最遠一點。
// 直直指著去處的箭頭會把人帶到牆邊、河裡；照這個走一定走得到，新地圖也不必另外畫路線。
import type { Space } from './space.ts';

/** 格子邊長；玩家的身寬；離去處多近就算到了（櫃台後、石碑裡的去處站不進去）；窄縫當成幾倍遠，有寬的路就走寬的。 */
const CELL = 0.6, BODY = 0.36, NEAR = 2.2, TIGHT = 3;
const SIDE = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
/** far：每一格離去處幾格遠（窄縫加計）。bins：依路程分組、等著往外擴的格子。 */
interface Field { x: number; z: number; far: Float32Array; bins: number[][]; q: number }

export class Guide {
  readonly space: Space; private readonly x0: number; private readonly z0: number; private readonly w: number; private readonly h: number;
  /** 0 還沒看過、1 格心四周寬敞、2 站得下但要讓開一點（窄縫也接得起來）、3 不行。px、pz 是實際落腳的地方；link 記住往八方跨得過去的格子。 */
  private readonly kind: Uint8Array; private readonly px: Float32Array; private readonly pz: Float32Array; private readonly link: Int16Array; private field: Field | null = null; private next: Field | null = null;
  constructor(space: Space, [x0, z0, x1, z1]: readonly [number, number, number, number]) {
    this.space = space; this.x0 = x0 - CELL; this.z0 = z0 - CELL; this.w = Math.ceil((x1 - x0) / CELL) + 3; this.h = Math.ceil((z1 - z0) / CELL) + 3;
    const n = this.w * this.h; this.kind = new Uint8Array(n); this.px = new Float32Array(n); this.pz = new Float32Array(n); this.link = new Int16Array(n).fill(-1);
  }
  private look(k: number): number {
    if (this.kind[k]) return this.kind[k]!; const i = k % this.w, j = Math.floor(k / this.w); if (i < 1 || j < 1 || i > this.w - 2 || j > this.h - 2) return this.kind[k] = 3;
    const x = this.x0 + i * CELL, z = this.z0 + j * CELL, wide = this.space.free(x, z, BODY + 0.06), m = wide ? { x, z } : this.space.move(x, z, 0, 0, BODY); this.px[k] = m.x; this.pz[k] = m.z;
    return this.kind[k] = wide ? 1 : Math.hypot(m.x - x, m.z - z) < CELL / 2 && this.space.free(m.x, m.z, BODY) ? 2 : 3;
  }
  /** 照直線走這一小段，到得了嗎。 */
  private walk(x: number, z: number, a: number, b: number): boolean { const q = this.space.move(x, z, a - x, b - z, BODY); return Math.hypot(q.x - a, q.z - b) < 0.08; }
  /** 從這一格跨得過去的鄰格：四周寬敞就算通，貼著東西的實際走一步看看。 */
  private links(k: number): number {
    if (this.link[k]! >= 0) return this.link[k]!; let bits = 0; const wide = (m: number) => this.look(m) === 1;
    SIDE.forEach(([a, b], i) => { const m = k + a + b * this.w; if (this.look(m) === 3) return; const easy = wide(k) && wide(m) && (!a || !b || (wide(k + a) && wide(k + b * this.w))); if (easy || this.walk(this.px[k]!, this.pz[k]!, this.px[m]!, this.pz[m]!)) bits |= 1 << i; });
    return this.link[k] = bits;
  }
  private each(k: number, f: (m: number, cost: number) => void): void { const bits = this.links(k); for (let i = 0; i < 8; i++) if (bits >> i & 1) { const m = k + SIDE[i]![0] + SIDE[i]![1] * this.w; f(m, (i < 4 ? 1 : Math.SQRT2) * (this.kind[m] === 2 || this.kind[k] === 2 ? TIGHT : 1)); } }
  /** (x,z) 四周 r 公尺內站得下的格子，與離它幾格遠。 */
  private round(x: number, z: number, r: number): [number, number][] {
    const ci = Math.round((x - this.x0) / CELL), cj = Math.round((z - this.z0) / CELL), n = Math.ceil(r / CELL), out: [number, number][] = [];
    for (let j = Math.max(1, cj - n); j <= Math.min(this.h - 2, cj + n); j++) for (let i = Math.max(1, ci - n); i <= Math.min(this.w - 2, ci + n); i++) { const k = j * this.w + i; if (this.look(k) === 3) continue; const d = Math.hypot(this.px[k]! - x, this.pz[k]! - z); if (d < r) out.push([k, d / CELL]); } return out;
  }
  private way = { x: 0, z: 0, d: 0 }; private wait = 0;
  /** 每一幀問一次：人在 (x,z)、要去 (gx,gz)，箭頭該指哪一點、還有幾公尺。隔零點二秒、或快走到上一個點時才重看。 */
  step(x: number, z: number, gx: number, gz: number, dt: number): { x: number; z: number; d: number } {
    this.aim(gx, gz); this.work(600); const f = this.next; if (f && f !== this.field && this.round(x, z, 1.5).some(([k]) => f.far[k]! < f.q - 1)) { this.field = f; this.wait = 0; } // 路程算到腳下了就先用，更遠的慢慢補
    if ((this.wait -= dt) <= 0 || Math.hypot(this.way.x - x, this.way.z - z) < 0.6) { this.wait = 0.2; this.way = this.lead(x, z, gx, gz); } return this.way;
  }
  /** 定下去處。換了地方、或對方走開了才重算；算好之前先用舊的那份。 */
  aim(x: number, z: number): void {
    const off = (f: Field | null) => (f ? Math.hypot(f.x - x, f.z - z) : Infinity); if (this.next ? off(this.next) < 6 : off(this.field) < 1) return;
    const f: Field = this.next = { x, z, far: new Float32Array(this.kind.length).fill(Infinity), bins: [], q: 0 }; for (const [k, d] of this.round(x, z, NEAR)) { f.far[k] = d; (f.bins[Math.floor(d)] ??= []).push(k); }
  }
  /** 往外多算 n 格。每一幀算一點，不會頓；第一次探的格子要四處碰碰看，一格當三格算。 */
  work(n: number): void {
    const f = this.next; if (!f) return; const { far, bins } = f;
    for (; f.q < bins.length; f.q++) for (const b = bins[f.q] ?? []; b.length;) {
      const k = b.pop()!, d = far[k]!; if (Math.floor(d) !== f.q) continue; n -= this.link[k]! < 0 ? 3 : 1; this.each(k, (m, c) => { if (d + c < far[m]! - 1e-4) { far[m] = d + c; (bins[Math.floor(d + c)] ??= []).push(m); } }); if (n <= 0) return;
    }
    this.field = f; this.next = null;
  }
  /** 兩點間直直走得過去嗎：腳下這一公尺實際走走看，再過去沿線四周的格子都要寬敞。 */
  private see(x: number, z: number, a: number, b: number): boolean {
    const l = Math.hypot(a - x, b - z), s = Math.min(1, 0.9 / l), n = Math.ceil(l / 0.3), w = this.w; if (!this.walk(x, z, x + (a - x) * s, z + (b - z) * s)) return false; if (s === 1) return true;
    for (let i = 2; i <= n; i++) { const p = Math.floor((x + (a - x) * i / n - this.x0) / CELL), q = Math.floor((z + (b - z) * i / n - this.z0) / CELL), k = q * w + p; if (p < 0 || q < 0 || p > w - 2 || q > this.h - 2) return false; for (const m of [k, k + 1, k + w, k + w + 1]) if (this.look(m) !== 1) return false; } return true;
  }
  /** 從 (x,z) 去 (gx,gz)，眼前該往哪一點走、整段還有多遠。還沒算好或沒有路，就直直指過去。 */
  lead(x: number, z: number, gx: number, gz: number): { x: number; z: number; d: number } {
    const d = Math.hypot(gx - x, gz - z), t = 1 - NEAR / d, f = this.field, straight = { x: gx, z: gz, d }; if (!f || t <= 0 || Math.hypot(f.x - gx, f.z - gz) > 3 || this.see(x, z, x + (gx - x) * t, z + (gz - z) * t)) return straight;
    const by = this.round(x, z, 1.5).map(([m, e]) => [m, f.far[m]! + e] as const).filter(q => q[1] < Infinity).sort((a, b) => a[1] - b[1]), on = by.find(q => this.walk(x, z, this.px[q[0]]!, this.pz[q[0]]!)) ?? by[0]; if (!on) return straight; // 牆另一邊的格子不算腳下
    let k = on[0]; const path = [k]; while (path.length < 600) { let to = -1, low = Infinity; this.each(k, (m, c) => { if (f.far[m]! < f.far[k]! && f.far[m]! + c < low) { low = f.far[m]! + c; to = m; } }); if (to < 0) break; path.push(k = to); }
    const clear = (i: number) => this.see(x, z, this.px[path[i]!]!, this.pz[path[i]!]!); let lo = 0, hi = path.length; for (let i = 1; i < path.length; i *= 2) if (clear(i)) lo = i; else { hi = i; break; } // 先加倍往前跳，看不見了再對半找
    while (hi - lo > 1) { const i = (lo + hi) >> 1; if (clear(i)) lo = i; else hi = i; }
    let all = 0, x0 = x, z0 = z; for (const m of path) { const a = this.px[m]!, b = this.pz[m]!; all += Math.hypot(a - x0, b - z0); x0 = a; z0 = b; }
    return { x: this.px[path[lo]!]!, z: this.pz[path[lo]!]!, d: all + Math.hypot(gx - x0, gz - z0) };
  }
}
