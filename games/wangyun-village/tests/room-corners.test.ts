import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { DATA } from './helpers.ts';
import { newOut } from '../src/render/arch.ts';
import { OUTSIDE } from '../src/render/camera.ts';
import { Kit, FLAG_LINING } from '../src/render/kit.ts';
import { interior } from '../src/render/rooms.ts';

describe('室內貼牆退鏡', () => {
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
