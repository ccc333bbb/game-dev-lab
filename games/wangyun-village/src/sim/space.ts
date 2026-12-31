// 空間查詢：碰撞滑行與高度。模擬與渲染共用同一份擺放資料，碰撞不會和畫面脫節。
import type { Collider } from '../data/schema.ts';

export interface Obb { x: number; z: number; hw: number; hd: number; c: number; s: number; h: number }
export interface Circle { x: number; z: number; r: number; h: number }
export interface MoveResult { x: number; z: number; hit: boolean }

const SLIDE = [0.52, -0.52, 1.05, -1.05, 1.4, -1.4];

export class Space {
  readonly boxes: Obb[] = []; readonly circles: Circle[] = [];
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
      const o: Obb = { x, z, hw: w / 2, hd: d / 2, c: Math.cos(a), s: Math.sin(a), h: c.h ?? 4 };
      this.boxes.push(o); this.insert(x, z, Math.hypot(w, d) / 2, g => g.b.push(o));
    } else {
      const [x, z, r] = c.circle; const o: Circle = { x, z, r, h: c.h ?? 4 };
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

  /** 移動並沿障礙滑行；只移除朝向障礙的分量。大位移自動切分，避免穿牆。 */
  move(x: number, z: number, dx: number, dz: number, r: number): MoveResult {
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (r * 0.6))); let hit = false;
    for (let i = 0; i < steps; i++) {
      const px = x, pz = z; x += dx / steps; z += dz / steps;
      for (let pass = 0; pass < 2; pass++) {
        const g = this.near(x, z); if (!g) break;
        for (const b of g.b) {
          const lx = (x - b.x) * b.c - (z - b.z) * b.s, lz = (x - b.x) * b.s + (z - b.z) * b.c;
          const qx = Math.max(-b.hw, Math.min(b.hw, lx)), qz = Math.max(-b.hd, Math.min(b.hd, lz));
          let ox = lx - qx, oz = lz - qz; const d = Math.hypot(ox, oz);
          if (d >= r) continue;
          hit = true;
          if (d > 1e-6) { const p = (r - d) / d; ox *= p; oz *= p; }
          else { // 圓心已在盒內：往最近的邊推出
            const ex = b.hw - Math.abs(lx), ez = b.hd - Math.abs(lz);
            if (ex < ez) { ox = Math.sign(lx || 1) * (ex + r); oz = 0; } else { oz = Math.sign(lz || 1) * (ez + r); ox = 0; }
          }
          x += ox * b.c + oz * b.s; z += -ox * b.s + oz * b.c;
        }
        for (const c of g.c) {
          const ox = x - c.x, oz = z - c.z, d = Math.hypot(ox, oz), m = c.r + r;
          if (d >= m) continue; hit = true;
          if (d < 1e-6) { x += m; continue; }
          x += ox / d * (m - d); z += oz / d * (m - d);
        }
      }
      if (!this.walkable(x, z)) {
        hit = true;
        // 沿著斜的邊界滑：依序試偏 30、60、80 度的方向，都不行才停住
        const ux = dx / steps, uz = dz / steps; let ok = false;
        for (const a of SLIDE) { const c = Math.cos(a), s = Math.sin(a), nx = px + (ux * c - uz * s) * c, nz = pz + (ux * s + uz * c) * c; if (this.walkable(nx, nz) && !this.solid(nx, nz, r)) { x = nx; z = nz; ok = true; break; } }
        if (!ok) { x = px; z = pz; }
      }
    }
    return { x, z, hit };
  }
  /** 這個圓是否壓在障礙上（容許貼著）。 */
  private solid(x: number, z: number, r: number): boolean {
    const g = this.near(x, z); if (!g) return false; const m = r - 0.02;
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
  /** 視線：給弓手瞄準、鎖定與相機遮擋用。回傳 0..1 的可達比例。minH 以下的矮物不擋。 */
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
