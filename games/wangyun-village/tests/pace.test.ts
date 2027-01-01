// 不會走一走頓一下：每一幀要做的事有上限。數查了幾次地形，不量時間，機器快慢都一樣。
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Flora } from '../src/render/flora.ts';
import { Guide } from '../src/sim/guide.ts';
import { layoutOf, spaceOf } from '../src/sim/layout.ts';
import { DATA } from './helpers.ts';

const OUTDOOR = Object.entries(DATA.zones).filter(([, z]) => z.kind !== 'interior');

describe('每一幀的份量', () => {
  it('箭頭找路分在很多幀裡算', () => {
    for (const [id, z] of OUTDOOR) {
      const s = spaceOf(id, z), real = s.walkable; let n = 0, most = 0; Object.assign(s, { walkable: (x: number, y: number) => { n++; return real(x, y); } });
      const g = new Guide(s, z.bounds), doors = Object.values(z.spawns).map(p => p.pos), to = doors[doors.length - 1]!; let [x, y] = doors[0]!;
      for (let i = 0; i < 400; i++) { n = 0; const w = g.step(x, y, to[0], to[1], 1 / 60); most = Math.max(most, n); const l = Math.hypot(w.x - x, w.z - y) || 1; ({ x, z: y } = s.glide(x, y, (w.x - x) / l * 0.08, (w.z - y) / l * 0.08, 0.36)); }
      expect(most, id).toBeLessThan(4500);
    }
  });
  it('草一點一點種，走動、轉身時一幀最多補一格；種完跟一次種齊一樣密', () => {
    for (const [id, z] of OUTDOOR) {
      const lay = layoutOf(id, z), T = lay.terrain; let n = 0, most = 0; const slow = { ...lay, terrain: { ...T, ground: (x: number, y: number) => { n++; return T.ground(x, y); } } };
      const sp = new Proxy({}, { get: () => ({}) }), make = () => new Flora(sp, {} as never, (() => ({ grass: 1, tree: 30 })) as never, z, slow, 3), cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 400), [x0, y0] = Object.values(z.spawns)[0]!.pos, at = new THREE.Vector3(x0, T.ground(x0, y0), y0);
      const look = (yaw: number) => { cam.position.set(at.x - Math.sin(yaw) * 4, at.y + 2, at.z - Math.cos(yaw) * 4); cam.lookAt(at.x, at.y + 1.4, at.z); cam.updateMatrixWorld(true); }, f = make(); look(0); f.update(cam, at);
      for (let i = 1; i <= 240; i++) { look(i * 0.05); at.x += Math.sin(i * 0.05) * 0.06; n = 0; f.update(cam, at); most = Math.max(most, n); }
      expect(most, id).toBeLessThan(2000); // 一格最多試 210 株，一株最多查九次
      for (let i = 0; i < 1200; i++) f.update(cam, at); const all = make(); all.update(cam, at, true); const count = (q: Flora) => [...(q as never as { cells: Map<number, unknown[]> }).cells], mine = new Map(count(f)); expect(count(all).every(([k, c]) => mine.get(k)?.length === c.length)).toBe(true);
    }
  });
});
