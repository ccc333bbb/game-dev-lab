import * as THREE from 'three';
import { DATA } from './data/index.ts';
import { Assets } from './render/assets.ts';
import { Gfx } from './render/gfx.ts';
import { Sky } from './render/sky.ts';
import { U } from './render/shared.ts';
import { LampPool, loadLib, ZoneView } from './render/zoneview.ts';

const cv = document.createElement('canvas'); document.body.style.cssText = 'margin:0;overflow:hidden;background:#111'; cv.style.cssText = 'width:100vw;height:100vh;display:block'; document.body.append(cv);
const gfx = new Gfx(cv); gfx.sky = new Sky(gfx.renderer, gfx.scene); gfx.setTier('high'); gfx.resize(innerWidth, innerHeight);
const assets = new Assets(gfx.renderer); const lib = await loadLib(assets, gfx); const lamps = new LampPool(gfx.scene, gfx); let view: ZoneView | null = null;
(window as never as Record<string, unknown>).shoot = (zone: string, shot: string | (typeof DATA.zones)[string]['shots'][string], hour: number, rain = 0, time = 12) => {
  const t0 = performance.now(); if (view?.id !== zone) { view?.dispose(); view = new ZoneView(zone, DATA.zones[zone]!, lib, gfx); gfx.scene.add(view.group); } const s = typeof shot === 'string' ? view.zone.shots[shot]! : shot; const t1 = performance.now();
  U.uTime.value = time; U.uWind.value.w = time; U.uBlow.value = time * 0.8; U.uWet.value = rain; gfx.sky.set(hour, rain, view.look); const c = gfx.camera; c.fov = s.fov ?? 50; c.position.set(...s.eye); c.lookAt(...s.look); c.updateProjectionMatrix(); c.updateMatrixWorld(); const dir = new THREE.Vector3(); c.getWorldDirection(dir); const hero = s.player ? new THREE.Vector3(s.player[0], 0, s.player[1]) : c.position.clone().addScaledVector(dir, 6); U.uHero.value.set(0, -99, 0); view.update(c, hero, rain, 1 / 60, true); lamps.update(view.lamps, c.position, hero, 1, true); gfx.render(); return { build: Math.round(t1 - t0), ...gfx.stats, lamps: view.lamps.length };
};
(window as never as Record<string, unknown>).shots = () => Object.fromEntries(Object.entries(DATA.zones).map(([k, z]) => [k, Object.keys(z.shots).map(n => [n, z.kind === 'interior' ? 10 : 9])]));
(window as never as Record<string, unknown>).sheet = async (o: Parameters<typeof import('./debug.ts')['sheet']>[3]) => { const m = await import('./debug.ts'); (window as never as { shoot(z: string, s: string, h: number): void }).shoot('arena', 'wide', 9); return m.sheet(assets, gfx, view!, o); };
(window as never as Record<string, unknown>).ready = true;
