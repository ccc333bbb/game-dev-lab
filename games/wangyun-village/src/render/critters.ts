// 環境動物：巷口的狗、牆根的貓、會被驚飛的烏鴉與白鷺。純演出，不進存檔。
import * as THREE from 'three';
import { Beast, type CharLib } from './actors.ts';
import { AnimLib, Pose } from './anim.ts';
import type { ZoneView } from './zoneview.ts';

interface Walker { id: 'dog' | 'cat'; b: Beast | null; x: number; z: number; face: number; tx: number; tz: number; wait: number; clip: string; home: [number, number]; r: number; v: number }
interface Bird { id: 'crow' | 'egret'; o: THREE.Object3D | null; bones: (THREE.Bone | null)[]; pose: Pose; home: THREE.Vector3; p: THREE.Vector3; v: THREE.Vector3; mode: 'ground' | 'up' | 'away' | 'down'; t: number; face: number; s: number }
const angDiff = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const WALK: Record<string, [Walker['id'], number, number, number][]> = { village: [['dog', -3, 3.2, 7], ['cat', 17.5, -2.6, 3.5], ['cat', -14.5, 8.2, 3]], mason: [['cat', -19.6, -6.0, 2.6]], trail: [], arena: [] };
const BIRDS: Record<string, [Bird['id'], number, number, number][]> = { village: [['egret', -16, 16.4, 1], ['egret', 13.5, 17.6, 1], ['egret', 15.2, 16.8, 0.9], ['crow', -26, 24, 1], ['crow', -24.8, 25.2, 1], ['crow', 6.5, -9.5, 1], ['crow', 9.8, -28.6, 1], ['crow', 25, 9.8, 1]], mason: [['crow', 13.4, 8.8, 1], ['crow', -5.8, 11.2, 1], ['crow', -28.6, 8.6, 1], ['crow', 12.6, -14.6, 1], ['crow', 27.6, -5.2, 1]], trail: [['crow', -22, 36, 1], ['crow', -14, -2, 1], ['crow', 8, -30, 1]], arena: [['crow', -8, 9, 1], ['crow', 7.5, 10.2, 1], ['crow', -11, -6, 1], ['crow', 10, -9, 1]] };
export class Critters {
  group = new THREE.Group(); private walkers: Walker[]; private birds: Bird[]; private time = 0;
  constructor(private cl: CharLib, private v: ZoneView, private want: (id: string) => void) {
    const k = v.zone.kind; this.walkers = (WALK[k] ?? []).map(([id, x, z, r]) => ({ id, b: null, x, z, face: Math.random() * 6, tx: x, tz: z, wait: 2 + Math.random() * 4, clip: 'idle', home: [x, z], r, v: 0 })); const L = cl.bird;
    this.birds = (BIRDS[k] ?? []).map(([id, x, z, s]) => { const y = v.space.height(x, z), p = new THREE.Vector3(x, id === 'egret' ? Math.max(y, -0.92) : y, z); return { id, o: null, bones: [], pose: new Pose(L.bones.length), home: p, p: p.clone(), v: new THREE.Vector3(), mode: 'ground', t: Math.random() * 6, face: Math.random() * 6, s }; });
  }
  private model(id: string) { const g = this.cl.have(id); if (!g) this.want(id); return g; }
  update(dt: number, hero: THREE.Vector3, hour: number, rain: number, cam: THREE.Camera) {
    this.time += dt; const night = hour < 5.2 || hour > 19.4;
    for (const w of this.walkers) {
      if (!w.b) { if (Math.hypot(w.x - hero.x, w.z - hero.z) > 42) continue; const g = this.model(w.id); if (!g) continue; w.b = new Beast(this.cl, w.id, g, 7); this.group.add(w.b.body.root); } const root = w.b.body.root, d = Math.hypot(w.x - hero.x, w.z - hero.z); root.visible = d < 40 && !(rain > 0.3 && w.id === 'cat'); if (!root.visible) continue; let vx = 0, vz = 0; const go = Math.hypot(w.tx - w.x, w.tz - w.z);
      if (w.id === 'cat' && d < 1.7 && w.wait > 0) { const a = Math.atan2(w.x - hero.x, w.z - hero.z); w.tx = w.x + Math.sin(a) * 4; w.tz = w.z + Math.cos(a) * 4; w.wait = 0; w.v = 2.6; } if (w.wait > 0) { w.wait -= dt; if (w.wait <= 0) { const a = Math.random() * 6.283, r = Math.random() * w.r; const follow = w.id === 'dog' && d < 9 && Math.random() < 0.55; w.tx = follow ? hero.x + Math.sin(a) * 1.6 : w.home[0] + Math.sin(a) * r; w.tz = follow ? hero.z + Math.cos(a) * 1.6 : w.home[1] + Math.cos(a) * r; w.v = follow ? 2 : w.id === 'dog' ? 1.0 : 0.8; } }
      else if (go > 0.25) { const a = Math.atan2(w.tx - w.x, w.tz - w.z); w.face += angDiff(w.face, a) * Math.min(1, dt * 5); const q = this.v.space.move(w.x, w.z, Math.sin(w.face) * w.v * dt, Math.cos(w.face) * w.v * dt, 0.28); vx = (q.x - w.x) / Math.max(dt, 1e-4); vz = (q.z - w.z) / Math.max(dt, 1e-4); if (q.hit) w.tx = w.x; w.x = q.x; w.z = q.z; } else { w.wait = 3 + Math.random() * 7; w.clip = night && Math.random() < 0.7 ? 'sleep' : ['idle', 'sit', 'sit', 'scratch-ear', 'idle-alert', w.id === 'cat' ? 'sleep' : 'shake-off'][Math.floor(Math.random() * 6)]!; }
      const near = Math.hypot(w.x - hero.x, w.z - hero.z); if (near < 0.95) { const f = Math.min(0.95 - near, dt * 5) / Math.max(near, 0.01), q = this.v.space.move(w.x, w.z, (w.x - hero.x) * f, (w.z - hero.z) * f, 0.28); w.x = q.x; w.z = q.z; } // 不把頭伸進人的腿裡
      const still = vx * vx + vz * vz < 0.01; if (still && d < 5 && w.id === 'dog' && w.clip === 'sit') w.face += angDiff(w.face, Math.atan2(hero.x - w.x, hero.z - w.z)) * dt * 2; w.b.live({ x: w.x, y: this.v.space.height(w.x, w.z), z: w.z, face: w.face, vx, vz }, w.clip, dt, this.v.space.height);
    }
    for (const b of this.birds) this.bird(b, dt, hero, night || rain > 0.35, cam);
  }
  private bird(b: Bird, dt: number, hero: THREE.Vector3, gone: boolean, cam: THREE.Camera) {
    const L: AnimLib = this.cl.bird, d = Math.hypot(b.p.x - hero.x, b.p.z - hero.z); if (!b.o) { if (d > 45 || gone) return; const g = this.model(b.id); if (!g) return; b.o = SkeletonClone(g.scene); b.o.scale.setScalar(b.s); b.o.traverse(q => { const m = q as THREE.Mesh; if (m.isMesh) { m.castShadow = true; m.frustumCulled = false; m.material = birdMat; } }); b.bones = L.bones.map(q => (b.o!.getObjectByName(q.n) as THREE.Bone) ?? null); this.group.add(b.o); }
    b.t += dt; let c = 'idle', t = b.t; const flush = b.id === 'egret' ? 6 : 4.4; if (b.mode === 'ground') { const cyc = (b.t * 0.23 + b.home.x) % 1; if (cyc > 0.86 && b.id === 'crow') { c = 'hop'; b.p.x += Math.sin(b.face) * dt * 0.35; b.p.z += Math.cos(b.face) * dt * 0.35; } if (Math.random() < dt * 0.25) b.face += (Math.random() - 0.5) * 2; if (d < flush || gone) { b.mode = 'up'; b.t = 0; b.face = Math.atan2(b.p.x - hero.x, b.p.z - hero.z) + (Math.random() - 0.5); b.v.set(Math.sin(b.face) * 2.4, 2.6, Math.cos(b.face) * 2.4); } }
    else if (b.mode === 'up') { b.p.addScaledVector(b.v, dt); b.v.y += dt * 0.5; b.v.x *= 1 + dt * 0.35; b.v.z *= 1 + dt * 0.35; c = 'flap'; t = b.t * 1.5; if (b.t > 7) { b.mode = 'away'; b.t = 0; } } else if (b.mode === 'away') { b.o.visible = false; const hd = Math.hypot(b.home.x - hero.x, b.home.z - hero.z); if (!gone && b.t > 22 && hd > 12) { b.mode = 'down'; b.t = 0; b.o.visible = true; b.p.copy(b.home).add(new THREE.Vector3(9, 7, 9)); } return; } else { const k = Math.min(1, b.t / 5), e = 1 - (1 - k) * (1 - k); b.p.copy(b.home).add(new THREE.Vector3(9, 7, 9).multiplyScalar(1 - e)); b.face = Math.atan2(-1, -1); c = k < 0.75 ? 'glide' : 'flap'; if (k >= 1) { b.mode = 'ground'; b.t = 0; } }
    b.o.visible = d < 60 && cam.position.distanceToSquared(b.p) > (b.mode === 'ground' ? 6 : 196); /* 貼著鏡頭飛過只會變成一片黑 */ if (!b.o.visible) return; L.sample(c, t, b.pose, 1, true); for (let i = 0; i < b.bones.length; i++) b.bones[i]?.quaternion.fromArray(b.pose.q, i * 4); b.o.position.copy(b.p); if (b.mode === 'ground' && b.id === 'crow') b.o.position.y = this.v.space.height(b.p.x, b.p.z); b.o.rotation.set(b.mode === 'up' ? -0.3 : 0, b.face, 0, 'YXZ');
  }
  dispose() { for (const w of this.walkers) w.b?.dispose(); this.group.removeFromParent(); }
}
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { patch } from './shared.ts';
const SkeletonClone = (o: THREE.Object3D) => SkeletonUtils.clone(o);
const birdMat = patch(new THREE.MeshStandardMaterial({ roughness: 0.7, side: THREE.DoubleSide }), { key: 'bird', vPars: 'attribute vec4 color; varying vec4 vC;', vMain: 'vC=color;', fPars: 'varying vec4 vC;', fMap: 'diffuseColor=vec4(pow(vC.rgb,vec3(2.2)),1.);' });
