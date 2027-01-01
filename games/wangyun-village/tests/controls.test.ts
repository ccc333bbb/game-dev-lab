// 操作：四方向以「實際畫面」為準。用真的透視相機投影，量主角在畫面上往哪邊移，不拿公式驗公式。
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { Rig } from '../src/render/camera.ts';
import { DATA } from './helpers.ts';

const flat = () => 0, YAWS = [0, 0.7, Math.PI / 2, 2.2, Math.PI, -1.1, -2.6];
/** 鏡頭先在 yaw 站定，再看主角依輸入走一步後，投影點往畫面哪邊動。 */
function onScreen(yaw: number, x: number, y: number, lock: THREE.Vector3 | null = null) {
  const cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.15, 420), rig = new Rig(cam), hero = new THREE.Vector3(3, 0, -5), o = { lock, space: null, ground: flat, zone: DATA.zones.village!, fight: false, auto: false };
  rig.yaw = yaw; for (let i = 0; i < 90; i++) rig.update(1 / 30, hero, new THREE.Vector3(), o); cam.updateMatrixWorld(true);
  const chest = hero.clone().setY(1.1), a = chest.clone().project(cam), [dx, dz] = rig.move(x, y), b = chest.clone().add(new THREE.Vector3(dx, 0, dz).multiplyScalar(0.6)).project(cam);
  return { right: b.x - a.x, deep: b.z - a.z };
}
describe('相機相對移動', () => {
  for (const yaw of YAWS) it(`鏡頭朝 ${yaw.toFixed(2)}：右就是畫面右、左就是畫面左、前往深處、後往鏡頭`, () => {
    expect(onScreen(yaw, 1, 0).right).toBeGreaterThan(0.05); expect(onScreen(yaw, -1, 0).right).toBeLessThan(-0.05);
    const f = onScreen(yaw, 0, 1), b = onScreen(yaw, 0, -1); expect(f.deep).toBeGreaterThan(0); expect(b.deep).toBeLessThan(0); expect(Math.abs(f.right)).toBeLessThan(0.05); expect(Math.abs(b.right)).toBeLessThan(0.05);
  });
  it('鎖定對手時，前是逼近、右仍是畫面右', () => {
    for (const [lx, lz] of [[3, -9], [8, -5], [-1, -2]] as const) {
      const lock = new THREE.Vector3(lx, 0, lz), rig = new Rig(new THREE.PerspectiveCamera()), hero = new THREE.Vector3(3, 0, -5); for (let i = 0; i < 60; i++) rig.update(1 / 30, hero, new THREE.Vector3(), { lock, space: null, ground: flat, zone: DATA.zones.village!, fight: true, auto: false });
      const [dx, dz] = rig.move(0, 1), d = Math.hypot(lx - 3, lz + 5); expect((dx * (lx - 3) + dz * (lz + 5)) / d).toBeGreaterThan(0.99);
      expect(onScreen(0, 1, 0, lock).right).toBeGreaterThan(0.03); expect(onScreen(0, -1, 0, lock).right).toBeLessThan(-0.03);
    }
  });
  it('輕推搖桿保留力道', () => { const rig = new Rig(new THREE.PerspectiveCamera()); for (const yaw of YAWS) { rig.yaw = yaw; expect(Math.hypot(...rig.move(0.3, 0.4))).toBeCloseTo(0.5, 6); } });
});
