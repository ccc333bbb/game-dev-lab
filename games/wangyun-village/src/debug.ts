// 開發用：角色動作接觸表。網址加 ?debug 才會載入，正式版不含。
import * as THREE from 'three';
import { DATA } from './data/index.ts';
import { Beast, Human, loadChars, type CharLib } from './render/actors.ts';
import type { Assets } from './render/assets.ts';
import type { Gfx } from './render/gfx.ts';
import { U } from './render/shared.ts';
import type { ZoneView } from './render/zoneview.ts';

let cl: CharLib | null = null; let made: { dispose(): void }[] = [];
export async function sheet(assets: Assets, gfx: Gfx, view: ZoneView, o: { who: string[]; anim: string; ts: number[]; at?: [number, number]; gap?: number; hour?: number; cam?: { d: number; h: number; look: number; fov?: number; yaw?: number }; sword?: string; face?: number; wear?: string[]; lodge?: boolean; look?: boolean; lo?: boolean; shells?: number }) {
  cl ??= await loadChars(assets, []); for (const m of made) m.dispose(); made = []; const [ox, oz] = o.at ?? [0, 0], gap = o.gap ?? 1.1, G = view.layout.terrain.ground, n = o.who.length * o.ts.length; U.uWet.value = 0; gfx.sky.set(o.hour ?? 9, 0, view.look);
  const c = gfx.camera, yaw = o.cam?.yaw ?? 0; let i = 0;
  for (const w of o.who) { const g = await cl.get(w); if (o.wear) for (const x of o.wear) await cl.get(x); for (const t of o.ts) {
    const dx = (i - (n - 1) / 2) * gap, x = ox + dx * Math.cos(yaw), z = oz - dx * Math.sin(yaw); i++; const d = { x, z, y: G(x, z), face: (o.face ?? 0) + yaw, vx: 0, vz: 0 }; const beast = /wolf|boar|dog|cat/.test(w); const h = beast ? new Beast(cl, w, g, o.shells ?? 10) : new Human(cl, w, g); gfx.scene.add(h.body.root); made.push(h);
    if (h instanceof Human) { if (o.sword) { h.equipSword(o.sword); h.wantArmed = true; h.armed = 1; h.held.get('hand')!.visible = true; h.held.get('hip')!.visible = false; } for (const x of o.wear ?? []) h.body.wear(cl.have(x)!, true, x); if (o.look) h.body.look = c.position; }
    const [kind, name] = o.anim.includes(':') ? o.anim.split(':') as [string, string] : ['clip', o.anim]; const steps = kind === 'live' ? 40 : 24; for (let k = 0; k < steps; k++) {
      if (kind === 'clip') { h.body.root.position.set(x, d.y, z); h.body.root.rotation.set(0, d.face, 0); (h as Human).lib.sample(name!, t * (h as Human).lib.dur(name!), h.body.pose, 1, true); h.body.apply(1 / 60, null); }
      else if (kind === 'live') (h as Human).live(d, name!, 1 / 30, G); else if (kind === 'move') { const m = DATA.moves[name!]!; const T = m.startup + m.active + m.recovery; h.fight({ id: w, state: 'attack', move: m, moveId: name, t: t * T, startup: m.startup, freeze: 0, stun: 0, kx: 0, kz: 0 } as never, d, 1 / 60, G, true); } else if (kind === 'state') h.fight({ id: w, state: name, move: null, moveId: null, t: t * 30, startup: 0, freeze: 0, stun: 20, kx: 0, kz: 0, dodgeDir: [0, 1] } as never, d, t / steps, G, true); else if (kind === 'go') { const v = +name!; d.vx = Math.sin(d.face) * v; d.vz = Math.cos(d.face) * v; h.fight({ id: w, state: 'free', move: null, t: 0, freeze: 0 } as never, d, (0.4 + t) / steps, G, false); }
    } if (o.lo) h.body.setLod(true); } }
  const k = o.cam ?? { d: 3 + n * gap * 0.62, h: 1.35, look: 0.95 }; c.fov = k.fov ?? 34; const y = G(ox, oz); c.position.set(ox + Math.sin(yaw) * k.d, y + k.h, oz + Math.cos(yaw) * k.d); c.lookAt(ox, y + k.look, oz); c.updateProjectionMatrix(); c.updateMatrixWorld(); view.update(c, new THREE.Vector3(ox, 0, oz), 0, 1 / 60, true); gfx.render(); return { ...gfx.stats, dbg: (made as unknown as { body: { by: Map<string, THREE.Object3D> } }[]).map(m => ['neck_01', 'head', 'tail_0', 'tail_1', 'tail_2', 'tail_3'].map(n => { const o = m.body.by.get(n); if (!o) return n; const v = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld); return `${n} ${v.y.toFixed(2)} ${o.position.length().toFixed(3)}`; }).join(' | ')) };
}
