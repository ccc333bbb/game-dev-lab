import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Rig } from '../src/render/camera.ts';
import { exitOf, INSIDE, through } from '../src/sim/door.ts';
import { DATA } from './helpers.ts';

const rooms = Object.entries(DATA.zones).filter(([, z]) => z.kind === 'interior'), dist = (a: readonly [number, number], b: readonly [number, number]) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe('室內出口：從哪裡進來，就從哪裡出去', () => {
  it('每處室內都有出口，而且只有一條路通往外頭', () => {
    expect(rooms.length).toBeGreaterThanOrEqual(8);
    for (const [id, z] of rooms) { expect(exitOf(z), id).toBeTruthy(); expect(z.portals.filter(p => DATA.zones[p.to[0]]!.kind !== 'interior').length, id).toBeLessThanOrEqual(1); }
  });
  for (const [id, z] of rooms) it(`${z.name}：出口在南牆正中，進門時就在背後，提示已經亮著`, () => {
    const q = exitOf(z)!, d = z.size![1], from = Object.values(DATA.zones).flatMap(o => o.portals.map(p => ({ o, p }))).filter(({ o, p }) => p.to[0] === id && !p.locked && o !== z && (o.kind !== 'interior' || o.name !== z.name) && q.to[0] === Object.keys(DATA.zones).find(k => DATA.zones[k] === o));
    expect(q.pos).toEqual([0, expect.closeTo(d / 2 - 0.1, 5)]); expect(from.length).toBeGreaterThan(0);
    for (const { p } of from) { const s = z.spawns[p.to[1]]!; expect(s.pos[0]).toBe(0); expect(dist(s.pos, q.pos)).toBeCloseTo(INSIDE, 5); expect(Math.cos(s.face)).toBeLessThan(-0.99); /* 面朝屋裡 */ expect(dist(s.pos, q.pos)).toBeLessThan(q.r + 0.2); }
    expect(q.verb === '離開' || q.verb === '下樓').toBe(true); if (q.verb === '離開') expect([z.name, ...from.map(f => f.p.label)]).toContain(q.label);
  });
  it('出門後站在同一扇門外', () => { for (const [id, z] of rooms) { const q = exitOf(z)!, o = DATA.zones[q.to[0]]!, s = o.spawns[q.to[1]]!, back = o.portals.filter(p => p.to[0] === id && !p.locked); expect(Math.min(...back.map(p => dist(p.pos, s.pos))), id).toBeLessThan(1.6); } });
  it('走進門洞才算出門，沿牆擦過、背對著門都不算', () => {
    const q = exitOf(DATA.zones.inn1!)!, z = q.pos[1]; expect(through(q, 0.3, z - 0.1, 0, 1)).toBe(true); expect(through(q, 0.3, z - 0.1, 0.5, 0.8)).toBe(true); expect(through(q, 0, z - 0.1, 1, 0)).toBe(false); expect(through(q, 0, z - 0.1, 0.9, 0.5)).toBe(false); expect(through(q, 0, z - 0.1, 0, -1)).toBe(false); expect(through(q, 1.4, z, 0, 1)).toBe(false); expect(through(q, 0, z - 1.5, 0, 1)).toBe(false); expect(through(q, 0, z, 0, 0.1)).toBe(false);
  });
});

describe('換場後的方向', () => {
  const rig = () => new Rig(new THREE.PerspectiveCamera(50, 16 / 9)), dir = (v: [number, number]) => Math.atan2(v[0], v[1]), near = (a: number, b: number) => expect(Math.cos(a - b)).toBeGreaterThan(0.999);
  for (const [name, x, y] of [['後退', 0, -1], ['往前', 0, 1], ['往左', -1, 0], ['斜著', 0.7, -0.7]] as const) it(`按住「${name}」出門，出來後繼續往外走，不會掉頭`, () => { const r = rig(); r.arrive(0.7); for (let i = 0; i < 30; i++) near(dir(r.move(x, y)), 0.7); });
  it('放開或換個方向，就照鏡頭走', () => {
    const r = rig(); r.arrive(0); near(dir(r.move(0, -1)), 0); r.move(0, 0); near(dir(r.move(0, -1)), Math.PI); /* 鏡頭在背後，後退就是朝鏡頭走 */
    r.arrive(0); r.move(0, -1); near(dir(r.move(1, 0)), dir([Math.cos(Math.PI), -Math.sin(Math.PI)]));
  });
  it('進場時沒按方向，就沒有任何偏移', () => { const r = rig(); r.arrive(0); r.move(0, 0); near(dir(r.move(0, 1)), 0); });
  it('沿用方向時轉鏡頭，人也跟著轉', () => { const r = rig(); r.arrive(0); r.move(0, -1); r.orbit(0.5, 0); near(dir(r.move(0, -1)), -0.5); });
});
