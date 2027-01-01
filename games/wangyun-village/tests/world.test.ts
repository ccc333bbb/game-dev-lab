import { describe, expect, it } from 'vitest';
import { layoutOf, spaceOf } from '../src/sim/layout.ts';
import { findPath, npcPose } from '../src/sim/schedule.ts';
import type { Space } from '../src/sim/space.ts';
import { terrainOf } from '../src/sim/terrain.ts';
import { rainWindow, secondsBetween, toMin } from '../src/sim/clock.ts';
import { DATA, newGame } from './helpers.ts';

const R = 0.36, spaces: Record<string, Space> = Object.fromEntries(Object.entries(DATA.zones).map(([k, z]) => [k, spaceOf(k, z)]));
const free = (s: Space, x: number, z: number, r = R) => { const m = s.move(x, z, 0, 0, r); return s.walkable(x, z) && Math.hypot(m.x - x, m.z - z) < 0.06; };
/** 以 0.5 米格做洪水填充，等同「玩家用腳走得到的地方」。 */
function reach(zone: string): (x: number, z: number, within: number) => boolean {
  const s = spaces[zone]!, [x0, z0, x1, z1] = DATA.zones[zone]!.bounds, sp = Object.values(DATA.zones[zone]!.spawns)[0]!.pos, C = 0.5, W = Math.ceil((x1 - x0) / C) + 1; const seen = new Set<number>(); const q: [number, number][] = [[Math.round((sp[0] - x0) / C), Math.round((sp[1] - z0) / C)]];
  while (q.length) { const [i, j] = q.pop()!; const k = j * W + i; if (seen.has(k)) continue; const x = x0 + i * C, z = z0 + j * C; if (x < x0 || x > x1 || z < z0 || z > z1 || !free(s, x, z, 0.32)) continue; seen.add(k); q.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]); }
  return (x, z, within) => { for (const k of seen) { const i = k % W, j = (k - i) / W; if (Math.hypot(x0 + i * C - x, z0 + j * C - z) <= within) return true; } return false; };
}
const bad = (list: string[]) => expect(list).toEqual([]);

describe('可達性與碰撞', () => {
  for (const [id, z] of Object.entries(DATA.zones)) it(`${z.name}：出生點不卡牆；出入口、拾取物、查看點、敵人都走得到`, () => {
    const s = spaces[id]!, ok = reach(id), e: string[] = [];
    for (const [n, p] of Object.entries(z.spawns)) if (!free(s, ...p.pos)) e.push(`出生點 ${n} 卡住`);
    for (const p of z.portals) if (!ok(...p.pos, p.r)) e.push(`出入口 ${p.id} 走不到`);
    for (const p of z.pickups) if (!ok(...p.pos, 1.3)) e.push(`拾取 ${p.id} 走不到`);
    for (const p of z.inspects) if (!ok(...p.pos, p.r)) e.push(`查看 ${p.id} 走不到`);
    for (const p of z.enemies) if (DATA.enemies[p.kind]!.brain !== 'dummy' && !free(s, ...p.pos, DATA.enemies[p.kind]!.radius)) e.push(`敵人 ${p.id} 卡住`);
    for (const [n, p] of Object.entries(z.places)) if (!ok(...p.pos, 1.6)) e.push(`地點 ${n} 玩家走不近`);
    bad(e);
  });
  it('村民走的路線不穿過建築、道具與水面', () => {
    const e: string[] = [];
    for (const [id, z] of Object.entries(DATA.zones)) for (const [a, b] of z.links) {
      const p = z.places[a]!.pos, q = z.places[b]!.pos, n = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / 0.25); let hit = 0;
      for (let i = 0; i <= n; i++) { const x = p[0] + (q[0] - p[0]) * i / n, y = p[1] + (q[1] - p[1]) * i / n; const near = (w: typeof z.places[string]) => w.seat && Math.hypot(x - w.pos[0], y - w.pos[1]) < 0.75; if (!near(z.places[a]!) && !near(z.places[b]!) && !free(spaces[id]!, x, y, 0.22)) hit++; }
      if (hit > 0) e.push(`${id} ${a}→${b} 有 ${hit}/${n} 段被擋`);
    }
    bad(e);
  });
  it('大步位移不會穿牆', () => { const s = spaces.village!; const r = s.move(-12, -1, 0, -12, R); expect(r.hit).toBe(true); expect(r.z).toBeGreaterThan(-6); });
  it('河水只能從橋上過', () => { const s = spaces.village!; expect(s.walkable(-10, 17)).toBe(false); let x = 2.28, z = 10; for (let i = 0; i < 60; i++) ({ x, z } = s.move(x, z, 0, 0.3, R)); expect(z).toBeGreaterThan(24); });
  it('擺放與種子固定：兩次產生完全相同，樹不長在路上與屋裡', () => {
    const a = layoutOf('village', DATA.zones.village!), b = layoutOf('village', DATA.zones.village!); expect(JSON.stringify(a.trees)).toBe(JSON.stringify(b.trees)); expect(a.trees.length).toBeGreaterThan(30); expect(a.bamboo.length).toBeGreaterThan(150);
    for (const t of a.trees) for (const h of a.buildings) expect(Math.abs(t.x - h.x) > h.w / 2 || Math.abs(t.z - h.z) > h.d / 2 || h.rot !== 0).toBe(true);
  });
});

describe('村民作息', () => {
  it('三天內每十分鐘都有合法位置；移動連續，不瞬移', () => {
    const c = newGame(); c.state.quests = { main: 'night', thief: 'active' };
    for (const id of Object.keys(DATA.npcs)) {
      let prev: ReturnType<typeof npcPose> = null;
      for (let t = 1440; t < 1440 * 4; t += 1) { const p = npcPose(DATA, id, c.state, t); if (p && prev && p.zone === prev.zone && p.moving && prev.moving) { const d = Math.hypot(p.x - prev.x, p.z - prev.z); if (d > DATA.npcs[id]!.speed * secondsBetween(t - 1, t) * 1.6 + 0.01) throw new Error(`${id} 在 ${t} 跳了 ${d.toFixed(2)} 米`); } if (p) expect(DATA.zones[p.zone]).toBeTruthy(); prev = p; }
    }
  });
  it('同一時刻不會有兩個人站在或坐在同一處', () => {
    const c = newGame(); c.state.quests = { main: 'climb', thief: 'active' }; const e = new Set<string>();
    for (let t = 1440; t < 1440 * 4; t += 5) { const at = new Map<string, string>(); for (const id of Object.keys(DATA.npcs)) { const p = npcPose(DATA, id, c.state, t); if (!p || p.moving) continue; const k = p.zone + ':' + p.place, o = at.get(k); if (o) e.add(`${o} 與 ${id} 都在 ${k}`); at.set(k, id); } }
    bad([...e]);
  });
  it('第一日下雨時，有避雨設定的村民都離開露天處', () => {
    const c = newGame(), w = rainWindow(1)!; for (const [id, n] of Object.entries(DATA.npcs)) { if (!n.rain) continue; const p = npcPose(DATA, id, c.state, w[0] + 75)!; const under = p.zone !== 'village' || p.place.startsWith('under_eaves'); expect(under, `${id} 還在 ${p.zone}:${p.place}`).toBe(true); }
  });
  it('入夜後顧長亭在橋上，清晨離開', () => { const c = newGame(); expect(npcPose(DATA, 'gu', c.state, 1440 + toMin('21:00'))!.place).toBe('bm'); expect(npcPose(DATA, 'gu', c.state, 1440 + toMin('08:00'))!.zone).toBe('inn1'); });
  it('路網：村中任兩個用到的地點都連通', () => { const z = DATA.zones.village!, names = [...new Set(z.links.flat())]; for (const n of names) expect(findPath('village', z, 'c0', n).pts.length).toBeGreaterThan(0); });
});

describe('地形', () => {
  it('山道能走的地方沒有土稜或陡坎，腳不會被地面遮住', () => {
    const T = terrainOf('trail'), bad: string[] = [];
    for (let x = -30; x <= 28; x += 0.5) for (let z = -85; z <= 63; z += 0.5) for (const [a, b] of [[0.5, 0], [0, 0.5]] as const) if (T.walkable(x, z) && T.walkable(x + a, z + b)) { const s = Math.abs(T.ground(x + a, z + b) - T.ground(x, z)) / 0.5; if (s > 0.7) bad.push(`${x},${z} 坡度 ${s.toFixed(2)}`); }
    expect(bad).toEqual([]);
  });
});
