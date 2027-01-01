// 空間查詢：碰撞滑動與高度。模擬與渲染共用同一份擺放資料，碰撞不會和畫面脫節。
import type { Collider } from '../data/schema.ts';

/** wall：鏡頭穿不過、也淡不掉的實牆與大石；其餘（柱、樹、道具）擋到主角時改由畫面淡出。top 是頂面的世界高度。 */
export interface Obb { x: number; z: number; hw: number; hd: number; c: number; s: number; h: number; wall: boolean; top: number }
export interface Circle { x: number; z: number; r: number; h: number; wall: boolean; top: number }
export interface MoveResult { x: number; z: number; hit: boolean }

/** 找邊界法線時往四周探的十六個方向。 */
const RING = Array.from({ length: 16 }, (_, i) => [Math.sin(i * Math.PI / 8), Math.cos(i * Math.PI / 8)] as const);
/** 繞過柱子與牆角時，往側邊最多探多遠；圓柱可以探得寬一點，牆面不行，否則會自己沿牆跑。 */
const ROUND = { box: 0.62, circle: 1.0, ahead: 0.5 };

export class Space {
  readonly boxes: Obb[] = []; readonly circles: Circle[] = [];
  /** 站著、走動的村民：只擋玩家走路，不擋翻滾與敵人。每一格由遊戲更新。 */
  people: readonly { x: number; z: number; r: number }[] = []; private among = false;
  readonly height: (x: number, z: number) => number;
  readonly walkable: (x: number, z: number) => boolean;
  private grid = new Map<number, { b: Obb[]; c: Circle[] }>();
  private static CELL = 6;

  constructor(colliders: Collider[], height: (x: number, z: number) => number, walkable: (x: number, z: number) => boolean) {
    this.height = height; this.walkable = walkable;
    for (const c of colliders) this.add(c);
  }
  add(c: Collider): void {
    if ('box' in c) {
      const [x, z, w, d] = c.box, a = c.rot ?? 0;
      const o: Obb = { x, z, hw: w / 2, hd: d / 2, c: Math.cos(a), s: Math.sin(a), h: c.h ?? 4, wall: !!c.wall, top: this.height(x, z) + (c.h ?? 4) };
      this.boxes.push(o); this.insert(x, z, Math.hypot(w, d) / 2, g => g.b.push(o));
    } else {
      const [x, z, r] = c.circle; const o: Circle = { x, z, r, h: c.h ?? 4, wall: !!c.wall, top: this.height(x, z) + (c.h ?? 4) };
      this.circles.push(o); this.insert(x, z, r, g => g.c.push(o));
    }
  }
  private key = (i: number, j: number) => (i + 512) * 4096 + (j + 512);
  private insert(x: number, z: number, r: number, f: (g: { b: Obb[]; c: Circle[] }) => void): void {
    const C = Space.CELL, m = r + 1.2;
    for (let i = Math.floor((x - m) / C); i <= Math.floor((x + m) / C); i++) for (let j = Math.floor((z - m) / C); j <= Math.floor((z + m) / C); j++) {
      const k = this.key(i, j); let g = this.grid.get(k); if (!g) this.grid.set(k, g = { b: [], c: [] }); f(g);
    }
  }
  private near(x: number, z: number) { return this.grid.get(this.key(Math.floor(x / Space.CELL), Math.floor(z / Space.CELL))); }

  /** 移動並沿著接觸面滑行：只拿掉朝向障礙的分量，沿面的分量原封不動。大位移自動切分，避免穿牆。 */
  move(x: number, z: number, dx: number, dz: number, r: number): MoveResult {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (r * 0.5))); let hit = false; this.touched = null;
    for (let i = 0; i < steps; i++) {
      const px = x, pz = z, p = this.push(x + dx / steps, z + dz / steps, r); if (p.hit) hit = true;
      if (this.walkable(p.x, p.z)) { x = p.x; z = p.z; } else { hit = true; [x, z] = this.edge(px, pz, p.x, p.z, r); }
    }
    return { x, z, hit };
  }
  /** 走路的腳步：除了沿面滑行，正面頂到柱子、樹幹、牆角這些繞得過去的東西時，順勢從較近的一側滑過去，不必自己退開重走。among：村民也算在內（玩家用）。 */
  glide(x: number, z: number, dx: number, dz: number, r: number, among = false): MoveResult { this.among = among && this.people.length > 0; const m = this.around(x, z, dx, dz, r); this.among = false; return m; }
  private around(x: number, z: number, dx: number, dz: number, r: number): MoveResult {
    const m = this.move(x, z, dx, dz, r), want = Math.hypot(dx, dz); if (!m.hit || want < 1e-5 || Math.hypot(m.x - x, m.z - z) > want * 0.5) return m;
    const ux = dx / want, uz = dz / want, side = (m.x - x) * uz - (m.z - z) * ux, first = side < -1e-6 ? -1 : 1, max = this.touched === 'circle' ? ROUND.circle : ROUND.box;
    for (let o = 0.1; o <= max; o += 0.1) for (const s of [first, -first]) {
      const lx = uz * s, lz = -ux * s, qx = x + lx * o, qz = z + lz * o; if (!this.free(qx, qz, r) || !this.free(qx + ux * ROUND.ahead, qz + uz * ROUND.ahead, r) || !this.free(x + lx * o / 2, z + lz * o / 2, r)) continue;
      const k = Math.min(want * 0.85, o + 0.02), q = this.move(x, z, lx * k, lz * k, r); return { x: q.x, z: q.z, hit: true };
    }
    return m;
  }
  /** 上一次移動碰到的是哪一類障礙。 */
  private touched: 'box' | 'circle' | null = null;
  /** 把圓推出所有障礙。夾在兩件東西之間時多推幾輪；真的塞不下就停在推得最開的地方。 */
  private push(x: number, z: number, r: number): MoveResult {
    let hit = false;
    for (let pass = 0; pass < 4; pass++) {
      const g = this.near(x, z), cs = this.among ? [...(g?.c ?? []), ...this.people] : g?.c; if (!cs) break; let moved = false;
      for (const b of g?.b ?? []) {
        const lx = (x - b.x) * b.c - (z - b.z) * b.s, lz = (x - b.x) * b.s + (z - b.z) * b.c;
        const qx = Math.max(-b.hw, Math.min(b.hw, lx)), qz = Math.max(-b.hd, Math.min(b.hd, lz));
        let ox = lx - qx, oz = lz - qz; const d = Math.hypot(ox, oz);
        if (d >= r - 1e-9) continue;
        moved = true; this.touched = 'box';
        if (d > 1e-6) { const p = (r - d) / d; ox *= p; oz *= p; }
        else { // 圓心已在盒內：往最近的邊推出
          const ex = b.hw - Math.abs(lx), ez = b.hd - Math.abs(lz);
          if (ex < ez) { ox = Math.sign(lx || 1) * (ex + r); oz = 0; } else { oz = Math.sign(lz || 1) * (ez + r); ox = 0; }
        }
        x += ox * b.c + oz * b.s; z += -ox * b.s + oz * b.c;
      }
      for (const c of cs) {
        const ox = x - c.x, oz = z - c.z, d = Math.hypot(ox, oz), m = c.r + r;
        if (d >= m - 1e-9) continue; moved = true; this.touched = 'circle';
        if (d < 1e-6) { x += m; continue; }
        x += ox / d * (m - d); z += oz / d * (m - d);
      }
      if (!moved) break; hit = true;
    }
    return { x, z, hit };
  }
  /** 可走範圍的邊緣（水邊、陡坡、台緣）沒有現成的面：在邊上取樣找出法線，剩下的位移沿著邊緣走完。 */
  private edge(px: number, pz: number, x: number, z: number, r: number): [number, number] {
    if (!this.walkable(px, pz)) { const n = this.inward(px, pz, 0.35); return n ? [px + n[0] * 0.05, pz + n[1] * 0.05] : [px, pz]; } // 已經在外面：慢慢拉回來
    let a = 0, b = 1; for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (this.walkable(px + (x - px) * m, pz + (z - pz) * m)) a = m; else b = m; }
    const qx = px + (x - px) * a, qz = pz + (z - pz) * a; let rx = (x - px) * (1 - a), rz = (z - pz) * (1 - a);
    const n = this.inward(qx, qz, 0.1); if (n) {
      const into = rx * n[0] + rz * n[1]; if (into < 0) { rx -= into * n[0]; rz -= into * n[1]; }
      for (const k of [1, 0.5]) for (let j = 0; j < 5; j++) { // 往外彎的邊緣要順勢往內讓一點
        const cx = qx + rx * k + n[0] * 0.008 * j * j, cz = qz + rz * k + n[1] * 0.008 * j * j; if (!this.walkable(cx, cz)) continue;
        const s = this.push(cx, cz, r); if (this.walkable(s.x, s.z) && !this.solid(s.x, s.z, r)) return [s.x, s.z]; break;
      }
    }
    return this.solid(qx, qz, r) ? [px, pz] : [qx, qz];
  }
  /** 從邊緣指向可走範圍的方向：四周還走得到的方向加總。 */
  private inward(x: number, z: number, e: number): readonly [number, number] | null {
    let nx = 0, nz = 0; for (const [a, b] of RING) if (this.walkable(x + a * e, z + b * e)) { nx += a; nz += b; }
    const l = Math.hypot(nx, nz); return l < 1e-3 ? null : [nx / l, nz / l];
  }
  /** 這裡站得下嗎。 */
  free(x: number, z: number, r: number): boolean { return this.walkable(x, z) && !this.solid(x, z, r); }
  /** 從這裡走得出去嗎：照平常的腳步一步三十公分往八方探，走得到任一個入口，或走得滿三十六平方公尺，才算。 */
  open(x: number, z: number, r: number, doors: readonly (readonly [number, number])[]): boolean {
    const a = this.move(x, z, 0, 0, r), C = 0.3, seen = new Set<number>(), todo = [a]; if (!this.walkable(a.x, a.z)) return false;
    for (let q = todo.shift(); q; q = todo.shift()) {
      const { x: X, z: Z } = q; if (seen.size > 400 || doors.some(d => Math.hypot(d[0] - X, d[1] - Z) < 0.5)) return true;
      for (const [u, v] of RING.filter((_, i) => i % 2 === 0)) { const m = this.move(X, Z, u * C, v * C, r), k = Math.round(m.x / C) * 4096 + Math.round(m.z / C); if (!seen.has(k)) { seen.add(k); todo.push(m); } }
    }
    return false;
  }
  /** 這個圓是否壓在障礙上（容許貼著）。 */
  private solid(x: number, z: number, r: number): boolean {
    const m = r - 0.02; if (this.among) for (const c of this.people) if (Math.hypot(x - c.x, z - c.z) < c.r + m) return true; const g = this.near(x, z); if (!g) return false;
    for (const c of g.c) if (Math.hypot(x - c.x, z - c.z) < c.r + m) return true;
    for (const b of g.b) { const lx = (x - b.x) * b.c - (z - b.z) * b.s, lz = (x - b.x) * b.s + (z - b.z) * b.c; if (Math.hypot(lx - Math.max(-b.hw, Math.min(b.hw, lx)), lz - Math.max(-b.hd, Math.min(b.hd, lz))) < m) return true; }
    return false;
  }
  /** 兩點間能不能直直走過去：沒有障礙，也不越出可走範圍。 */
  clear(ax: number, az: number, bx: number, bz: number): boolean {
    if (this.raycast(ax, az, bx, bz) < 1) return false; const n = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.4);
    for (let i = 1; i < n; i++) if (!this.walkable(ax + (bx - ax) * i / n, az + (bz - az) * i / n)) return false; return true;
  }
  /** 朝 (tx,tz) 走到相距 dist 為止；桌子、欄杆擋著就停在前面。已經夠近就不動。 */
  approach(x: number, z: number, tx: number, tz: number, dist: number, r: number): { x: number; z: number } {
    for (let i = 0; i < 40; i++) {
      const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz), s = Math.min(0.12, d - dist); if (s < 0.005) break;
      const m = this.move(x, z, dx / d * s, dz / d * s, r); if (Math.hypot(tx - m.x, tz - m.z) > d - s * 0.3) break;
      x = m.x; z = m.z;
    }
    return { x, z };
  }
  /** 鏡頭的視線：從 a 往 b 拉開，碰到實牆或大石前能退多遠（0..1）。越過頂面就不算擋。起點已經貼進緩衝範圍時改以實體的面為準：往外走不擋，往裡走照樣擋下。 */
  sight(ax: number, ay: number, az: number, bx: number, by: number, bz: number, pad: number): number {
    let best = 1; const dx = bx - ax, dy = by - ay, dz = bz - az;
    const hit = (t0: number, t1: number, top: number, p: number) => { if (t0 > t1 || t1 <= 0) return true; if (t0 <= 0) return false; if (t0 >= best) return true; if (ay + dy * t0 < top + p) best = p < pad ? Math.max(0, t0 - 0.05 / Math.max(0.05, Math.hypot(dx, dz))) : t0; else if (ay + dy * t1 < top + p) best = Math.min(best, (top + p - ay) / dy); return true; }, pads = pad > 0 ? [pad, 0] : [0];
    for (const b of this.boxes) {
      if (!b.wall) continue; const ox = (ax - b.x) * b.c - (az - b.z) * b.s, oz = (ax - b.x) * b.s + (az - b.z) * b.c, vx = dx * b.c - dz * b.s, vz = dx * b.s + dz * b.c;
      for (const r of pads) { let t0 = -1e9, t1 = 1e9; for (const [o, v, h] of [[ox, vx, b.hw + r], [oz, vz, b.hd + r]] as const) { if (Math.abs(v) < 1e-9) { if (Math.abs(o) > h) t1 = -1e9; continue; } const p = (-h - o) / v, q = (h - o) / v; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); } if (hit(t0, t1, b.top, r)) break; }
    }
    for (const c of this.circles) { if (!c.wall) continue; const fx = ax - c.x, fz = az - c.z, a = dx * dx + dz * dz, h = fx * dx + fz * dz; if (a < 1e-9) continue; for (const r of pads) { const disc = h * h - a * (fx * fx + fz * fz - (c.r + r) ** 2); if (disc < 0) break; const q = Math.sqrt(disc); if (hit((-h - q) / a, (-h + q) / a, c.top, r)) break; } }
    return best;
  }
  /** 視線：給弓手瞄準、鎖定與對話取景用。回傳 0..1 的可達比例。minH 以下的矮物不擋。 */
  raycast(ax: number, az: number, bx: number, bz: number, pad = 0, minH = 0): number {
    let best = 1; const dx = bx - ax, dz = bz - az;
    for (const b of this.boxes) {
      if (b.h < minH) continue;
      const ox = (ax - b.x) * b.c - (az - b.z) * b.s, oz = (ax - b.x) * b.s + (az - b.z) * b.c;
      const vx = dx * b.c - dz * b.s, vz = dx * b.s + dz * b.c;
      let t0 = 0, t1 = best;
      for (const [o, v, h] of [[ox, vx, b.hw + pad], [oz, vz, b.hd + pad]] as const) {
        if (Math.abs(v) < 1e-9) { if (Math.abs(o) > h) t1 = -1; continue; }
        let a = (-h - o) / v, c = (h - o) / v; if (a > c) [a, c] = [c, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, c);
      }
      if (t0 <= t1 && t0 > 0) best = Math.min(best, t0);
    }
    for (const c of this.circles) {
      if (c.r < 0.35 || c.h < minH) continue;
      const fx = ax - c.x, fz = az - c.z, a = dx * dx + dz * dz, h = fx * dx + fz * dz, q = fx * fx + fz * fz - (c.r + pad) ** 2, disc = h * h - a * q;
      if (disc < 0 || a < 1e-9) continue; const t = (-h - Math.sqrt(disc)) / a; if (t > 0 && t < best) best = t;
    }
    return best;
  }
}
