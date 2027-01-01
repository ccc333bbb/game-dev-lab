import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { layoutOf } from '../src/sim/layout.ts';
import { DATA } from './helpers.ts';
import { newOut } from '../src/render/arch.ts';
import { OUTSIDE } from '../src/render/camera.ts';
import { Kit, FLAG_LINING } from '../src/render/kit.ts';
import { PROPS, type Ctx } from '../src/render/props.ts';
import { SIDE_CUT, wallCut } from '../src/render/see.ts';
import { interior } from '../src/render/rooms.ts';

describe('室內貼牆退鏡', () => {
  it('側牆退去時，切線要在客棧酒甕外、柱腳內', () => {
    const z = DATA.zones.inn1!, k = new Kit();
    layoutOf('inn1', z).props.forEach((p, i) => {
      if (p.k === 'jar') k.in(p.x, 0, p.z, p.rot ?? 0, () => PROPS.jar!(k, {} as Ctx, p, i), 0, 0, p.s ?? 1);
    });
    expect(k.n).toBeGreaterThan(0);
    for (let i = 0; i < k.n; i++) expect(Math.abs(k.pos[i * 3]!)).toBeLessThan(z.bounds[2] + SIDE_CUT);
    expect(SIDE_CUT).toBeLessThan(0.35 - 0.21);
  });
  it('鏡頭停在淡出的任一位置，不會留下半透明網點', () => {
    for (const start of [0, 0.5, 1]) for (let over = 0; over <= 0.35; over += 0.01) {
      let q = start;
      for (let i = 0; i < 15; i++) q = wallCut(over, q, 1 / 120);
      expect([0, 1]).toContain(q);
      if (over > 0.2) expect(q).toBe(1);
      if (over < 0.16) expect(q).toBe(0);
    }
  });
  for (const [id, zone] of Object.entries(DATA.zones)) {
    if (zone.kind !== 'interior') continue;
    it(id + ' 四角退到最遠，斜視時每一道視線都落在房殼裡', () => {
      const k = new Kit();
      interior(k, zone, newOut()).dispose();
      // 撤去牆面後的最壞情形，只留下牆外接續的面。檢查正面與繞序，不能靠畫背面補洞。
      const indices = k.idx.filter(i => k.at[i * 4]! & FLAG_LINING);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(k.pos.subarray(0, k.n * 3), 3));
      geo.setIndex(indices);
      const lining = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
      const [x0, z0, x1, z1] = zone.bounds;
      const ray = new THREE.Raycaster();
      for (const x of [x0 - OUTSIDE, x1 + OUTSIDE]) for (const z of [z0 - OUTSIDE, z1 + OUTSIDE]) {
        for (const y of [1.2, 2.8]) for (const yaw of [0.25, 0.75, 1.25]) {
          const cam = new THREE.PerspectiveCamera(56, 21 / 9, 0.15, 100);
          cam.position.set(x, y, z);
          cam.lookAt(x - Math.sign(x) * Math.sin(yaw), y - 0.35, z - Math.sign(z) * Math.cos(yaw));
          cam.updateMatrixWorld();
          for (const u of [-1, -0.5, 0, 0.5, 1]) for (const v of [-1, 0, 1]) {
            ray.setFromCamera(new THREE.Vector2(u, v), cam);
            expect(ray.intersectObject(lining).length, `鏡頭 ${x},${y},${z}，角度 ${yaw}，畫面 ${u},${v}`).toBeGreaterThan(0);
          }
        }
      }
      geo.dispose(); lining.material.dispose();
    });
  }
});
