// 撞到東西時的腳步：沿面滑行、正面頂到柱子與牆角會繞過去、頂著整面牆不會自己亂跑；台基與石階踩得上去。
// 畫面與碰撞對不對得上，另由 npm run walls 用實際網格比對。
import { describe, expect, it } from 'vitest';
import { nearest } from '../src/sim/door.ts';
import { baseOf, frameOf, LEDGE } from '../src/sim/house.ts';
import { layoutOf, spaceOf } from '../src/sim/layout.ts';
import { Space } from '../src/sim/space.ts';
import { BRIDGE, riverC, STEPS } from '../src/sim/terrain.ts';
import { DATA } from './helpers.ts';

const R = 0.36, V = 4.7 / 60, spaces = Object.fromEntries(Object.entries(DATA.zones).map(([k, z]) => [k, spaceOf(k, z)]));
const push = (s: Space, x: number, z: number, dx: number, dz: number, n: number) => { const l = Math.hypot(dx, dz); for (let i = 0; i < n; i++) { const m = s.glide(x, z, dx / l * V, dz / l * V, R, true); x = m.x; z = m.z; } return { x, z }; };
const free = (s: Space, x: number, z: number) => { if (!s.walkable(x, z)) return false; const m = s.move(x, z, 0, 0, R); return Math.hypot(m.x - x, m.z - z) < 0.02; };
const lab = (c: ConstructorParameters<typeof Space>[0], walk: (x: number, z: number) => boolean = () => true) => new Space(c, () => 0, walk);

describe('沿面滑行', () => {
  it('斜推長牆：沿牆的速度一分不少', () => { const s = lab([{ box: [0, 0, 20, 1] }]); for (const a of [20, 45, 70]) { const t = a * Math.PI / 180, p = push(s, -5, -0.86, Math.sin(t), Math.cos(t), 60); expect(p.x + 5).toBeGreaterThan(60 * V * Math.sin(t) * 0.99); expect(p.z).toBeCloseTo(-0.86, 3); } });
  it('正面頂著整面牆就停下，不會自己沿牆跑', () => { const s = lab([{ box: [0, 0, 20, 1] }]), p = push(s, 0, -1.5, 0, 1, 60); expect(Math.abs(p.x)).toBeLessThan(0.01); });
  it('斜的可走範圍邊緣（水邊、坡腳）也滑得動，且從不越界', () => { const walk = (x: number, z: number) => z < 0.4 * x + 0.8 * Math.sin(x * 0.8), s = lab([], walk); let x = 0, z = -0.5; for (let i = 0; i < 90; i++) { const m = s.glide(x, z, V * 0.8, V * 0.6, R); x = m.x; z = m.z; expect(walk(x, z)).toBe(true); } expect(x).toBeGreaterThan(4); });
  it('沿著兩岸往下游斜推，不會卡在水邊', () => { const s = spaces.village!, kept: number[] = []; for (let x = -44; x < 40; x += 3) for (const side of [-1, 1]) { const z = riverC(x) + side * 4; if (!free(s, x, z)) continue; const p = push(s, x, z, 0.8, -side * 0.6, 40); expect(s.walkable(p.x, p.z)).toBe(true); kept.push((p.x - x) / (40 * V * 0.8)); } kept.sort((a, b) => a - b); expect(kept.length).toBeGreaterThan(30); expect(kept[Math.floor(kept.length / 2)]).toBeGreaterThan(0.9); });
});
describe('正面頂到東西', () => {
  it('柱子、樹幹、燈籠與牆角，兩秒內繞過去的超過九成', () => {
    let n = 0, ok = 0; const round = (s: Space, x: number, z: number, dx: number, dz: number, want: number) => { let px = x, pz = z; for (let i = 0; i < 120; i++) { const m = s.glide(px, pz, dx * V, dz * V, R); px = m.x; pz = m.z; if ((px - x) * dx + (pz - z) * dz > want) return true; } return false; };
    for (const s of Object.values(spaces)) {
      for (const c of s.circles) if (c.r <= 0.65) for (const a of [0.03, 1.6, 3.17, 4.74]) { const dx = Math.sin(a), dz = Math.cos(a), d = c.r + R + 0.5, w = c.r + R + 0.1; if (!free(s, c.x - dx * d, c.z - dz * d) || !free(s, c.x + dx * d, c.z + dz * d) || (!free(s, c.x + dz * w, c.z - dx * w) && !free(s, c.x - dz * w, c.z + dx * w))) continue; n++; if (round(s, c.x - dx * d, c.z - dz * d, dx, dz, d * 2 - 0.1)) ok++; }
      for (const b of s.boxes) for (const sx of [1, -1]) for (const sz of [1, -1]) { // 身體有 0.3 米壓在牆角上
        const at = (u: number, v: number) => [b.x + u * b.c + v * b.s, b.z - u * b.s + v * b.c] as const, [x, z] = at(sx * (b.hw + R - 0.3), sz * (b.hd + R + 0.4)), [fx, fz] = at(sx * (b.hw + R + 0.1), sz * (b.hd + R - 0.8)); if (!free(s, x, z) || !free(s, fx, fz)) continue; n++; if (round(s, x, z, -sz * b.s, -sz * b.c, 1.2)) ok++; }
    }
    expect(n).toBeGreaterThan(800); expect(ok / n).toBeGreaterThan(0.9);
  });
  it('村民站在正前方，也會從旁邊繞過去；一側是牆就走另一側', () => {
    const one = lab([]); one.people = [{ x: 0, z: 0, r: 0.26 }]; expect(push(one, 0, -1.2, 0, 1, 90).z).toBeGreaterThan(2); expect(one.move(0, -1.2, 0, 2.4, R).z).toBeGreaterThan(1.1); // 翻滾與敵人不受影響
    const side = lab([{ box: [1.2, 0, 1.2, 6] }]); side.people = [{ x: 0, z: 0, r: 0.26 }]; const p = push(side, 0.2, -1.2, 0, 1, 90); expect(p.z).toBeGreaterThan(2); expect(p.x).toBeLessThan(0);
    const s = spaces.village!, w = DATA.zones.village!.places.well_side!.pos; s.people = [{ x: w[0], z: w[1], r: 0.26 }]; const q = push(s, w[0] + 6, w[1] - 0.1, -1, 0.02, 200); s.people = []; expect(q.x).toBeLessThan(w[0] - 4); // 村口往客棧的直路上，挑水嫂一早就站在井邊
  });
  it('走斜斜的步子上橋，不會被橋頭欄杆卡住', () => { const p = push(spaces.village!, BRIDGE.x - 1.5, BRIDGE.z - BRIDGE.len / 2 - 2.5, 0.16, 1, 240); expect(p.z).toBeGreaterThan(BRIDGE.z + BRIDGE.len / 2); });
});
describe('台基與石階', () => {
  const z = DATA.zones.village!, lay = layoutOf('village', z), s = spaces.village!;
  it('每一家的簷廊都踩得上去，腳落在磚面上', () => { for (const b of lay.buildings) { const f = frameOf(b); if (b.open) continue; const c = Math.cos(b.rot), q = Math.sin(b.rot), at = (u: number, v: number) => [b.x + u * c + v * q, b.z - u * q + v * c] as const, [x0, z0] = at(0, b.d / 2 + LEDGE.front + 1.6), p = push(s, x0, z0, -q, -c, 60), [dx, dz] = at(0, b.d / 2 + 0.42); expect(Math.hypot(p.x - dx, p.z - dz), `${b.id} 走不到門口`).toBeLessThan(0.45); expect(s.height(p.x, p.z), `${b.id} 沒踩上台基`).toBeCloseTo(baseOf(b, lay.terrain.ground) + f.P, 1); } });
  it('從廣場一路往北走得到祠堂門前，高度沒有跳階', () => { let x = STEPS.x, zz = STEPS.z0 + 2, y = s.height(x, zz), big = 0; for (let i = 0; i < 400; i++) { const tx = zz < -18.2 && zz > -19.3 ? 0.95 : 0, m = s.glide(x, zz, (tx ? Math.sign(tx - x) * Math.min(V, Math.abs(tx - x)) : 0), -V, R); x = m.x; zz = m.z; const h = s.height(x, zz); big = Math.max(big, Math.abs(h - y)); y = h; } expect(zz).toBeLessThan(-20.6); expect(y).toBeGreaterThan(STEPS.h + 0.9); expect(big).toBeLessThan(0.3); });
});
describe('讀檔落地', () => {
  const doors = (id: string) => Object.values(DATA.zones[id]!.spawns).map(s => s.pos);
  it('每個入口都不是死角：從那裡探得出去，或走得到另一個入口', () => { for (const [id, z] of Object.entries(DATA.zones)) for (const [k, p] of Object.entries(z.spawns)) { const others = Object.entries(z.spawns).filter(([q]) => q !== k).map(([, s]) => s.pos), small = z.kind === 'interior'; expect(spaces[id]!.open(p.pos[0], p.pos[1], R, small ? doors(id) : others), `${id}.${k}`).toBe(true); } });
  it('改版前存的站位若落進後來補上的碰撞或死角，認得出來，而且最近的入口就在附近', () => {
    for (const [id, x, z, far] of [['arena', -9.2, -14, 40], ['inn2', 6, -1.2, 10], ['smithy', -4.4, 2, 8], ['village', -10.8, 12.4, 20]] as const) { // 原版站得住、現在走不出去的點
      expect(spaces[id]!.open(x, z, R, doors(id)), id).toBe(false); const k = nearest(DATA.zones[id]!, x, z), p = DATA.zones[id]!.spawns[k]!.pos; expect(Math.hypot(p[0] - x, p[1] - z), id).toBeLessThan(far);
    }
  });
  it('只是稍微擦到牆的站位不會被移走', () => { const s = lab([{ box: [0, 0, 20, 1] }]); expect(s.open(0, 0.7, R, [])).toBe(true); expect(s.open(0, 5, R, [])).toBe(true); });
});
