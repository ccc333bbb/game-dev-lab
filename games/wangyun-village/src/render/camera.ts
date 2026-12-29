// 第三人稱相機：環繞、鎖定取景、遮擋回拉、室內夾在房內、震動、過場機位。
import * as THREE from 'three';
import type { Zone } from '../data/schema.ts';
import type { Space } from '../sim/space.ts';

export type Mode = 'follow' | 'talk' | 'shot' | 'doll';
const cl = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp;
const angDiff = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
export class Rig {
  yaw = Math.PI / 2; pitch = 0.16; dist = 4.4; wantDist = 4.4; mode: Mode = 'follow'; target = new THREE.Vector3(); private pos = new THREE.Vector3(); private look = new THREE.Vector3(); private sh = 0; private seed = 0; private kick = new THREE.Vector3(); fov = 50; private fovK = 0; private snap = true; private near = 1; shake01 = 1;
  shot: { eye: THREE.Vector3; look: THREE.Vector3; fov: number; eye2?: THREE.Vector3; look2?: THREE.Vector3; dur: number; t: number } | null = null; talk: { a: THREE.Vector3; b: THREE.Vector3; speaker: 'a' | 'b' } | null = null; private side = 1; private idle = 9;
  constructor(public cam: THREE.PerspectiveCamera) {}
  /** 玩家轉動視角（弧度）。 */
  orbit(dx: number, dy: number) { this.yaw -= dx; this.pitch = cl(this.pitch + dy, -0.42, 1.05); this.idle = 0; }
  zoom(d: number) { this.wantDist = cl(this.wantDist * (1 + d), 2.4, 8); }
  shake(k: number, dx = 0, dz = 0) { this.sh = Math.min(1, this.sh + k * this.shake01); this.kick.x += dx * k * 0.10 * this.shake01; this.kick.z += dz * k * 0.10 * this.shake01; }
  punch(k: number) { this.fovK = Math.max(this.fovK, k); }
  cut() { this.snap = true; }
  /** 面向移動方向的水平角：相機空間輸入 → 世界方向。 */
  move(x: number, y: number): [number, number] { const s = Math.sin(this.yaw), c = Math.cos(this.yaw); return [-x * c - y * s, x * s - y * c]; }
  startTalk(a: THREE.Vector3, b: THREE.Vector3, space: Space | null) { // 兩人之間取側後方，挑沒有遮擋的一側
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1; let best = 1, bs = -1; for (const s of [1, -1]) { const ex = a.x - dx / l * 1.25 + dz / l * 1.15 * s, ez = a.z - dz / l * 1.25 - dx / l * 1.15 * s; const r = space ? space.raycast((a.x + b.x) / 2, (a.z + b.z) / 2, ex, ez, 0.2, 1.4) : 1; const cur = Math.abs(angDiff(this.yaw, Math.atan2(ex - b.x, ez - b.z))); const v = r * 3 - cur * 0.4; if (v > bs) { bs = v; best = s; } } this.side = best; this.talk = { a: a.clone(), b: b.clone(), speaker: 'b' }; this.mode = 'talk'; }
  update(dt: number, hero: THREE.Vector3, vel: THREE.Vector3, o: { lock: THREE.Vector3 | null; space: Space | null; ground: (x: number, z: number) => number; zone: Zone; fight: boolean; auto: boolean; height?: number }) {
    const indoor = o.zone.kind === 'interior'; let eye = new THREE.Vector3(), look = new THREE.Vector3(), fov = this.fov, rate = 14; this.idle += dt;
    if (this.mode === 'shot' && this.shot) { const s = this.shot; s.t += dt; const k0 = cl(s.t / Math.max(0.01, s.dur), 0, 1), k = k0 * k0 * (3 - 2 * k0); eye.copy(s.eye); look.copy(s.look); if (s.eye2) eye.lerp(s.eye2, k); if (s.look2) look.lerp(s.look2, k); fov = s.fov; this.pos.copy(eye); this.look.copy(look); }
    else if (this.mode === 'talk' && this.talk) {
      const { a, b, speaker } = this.talk, d = b.clone().sub(a).setY(0), l = d.length() || 1; d.divideScalar(l); const n = new THREE.Vector3(d.z, 0, -d.x).multiplyScalar(this.side), onB = speaker === 'b'; const back = indoor ? 0.95 : 1.15;
      if (onB) { eye.copy(a).addScaledVector(d, -back).addScaledVector(n, 0.62); eye.y = a.y + 0.04; look.copy(b).addScaledVector(n, 0.10); look.y = b.y - 0.14; } else { eye.copy(b).addScaledVector(d, back * 0.9).addScaledVector(n, 0.66); eye.y = b.y + 0.06; look.copy(a).addScaledVector(n, 0.10); look.y = a.y - 0.14; } fov = 36; rate = 5; if (o.space) { const from = onB ? a : b, k = o.space.raycast(from.x, from.z, eye.x, eye.z, 0.12, 1.4); if (k < 1) { eye.x = from.x + (eye.x - from.x) * k; eye.z = from.z + (eye.z - from.z) * k; } } this.clampRoom(eye, o, indoor); this.ease(eye, look, dt, rate);
    } else {
      const h = (o.height ?? 1.7), lk = o.lock; if (lk) { const dx = lk.x - hero.x, dz = lk.z - hero.z, d = Math.hypot(dx, dz), want = Math.atan2(-dx, -dz) + 0.22 * this.side; const da = angDiff(this.yaw, want); if (Math.abs(da) > 0.1) this.yaw += da * (1 - Math.exp(-dt * 4.2)); this.pitch = damp(this.pitch, cl(0.24 - d * 0.008, 0.10, 0.3), 2.4, dt); this.wantDist = damp(this.wantDist, cl(4.2 + d * 0.16, 4.2, 6.2), 2, dt); }
      else if (o.auto && this.idle > 1.6 && vel.length() > 1.2) { const want = Math.atan2(-vel.x, -vel.z), da = angDiff(this.yaw, want); if (Math.abs(da) < 2.4) this.yaw += da * (1 - Math.exp(-dt * 0.9)); }
      const base = indoor ? Math.min(3.1, this.wantDist) : this.wantDist, t = hero.clone(); t.y += h * 0.86; if (lk) { const m = lk.clone(); m.y += 1.1; t.lerp(m, cl(0.22, 0, 0.4)); } const cp = Math.cos(this.pitch), right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); t.addScaledVector(right, (indoor ? 0.22 : 0.36) * (lk ? 0.4 : 1)); const dir = new THREE.Vector3(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp); let k = 1;
      if (o.space) { const e = t.clone().addScaledVector(dir, base); k = o.space.raycast(t.x, t.z, e.x, e.z, 0.24, 1.7); }
      for (let i = 1; i <= 8; i++) { const q = i / 8; if (q > k) break; const p = t.clone().addScaledVector(dir, base * q); if (p.y < o.ground(p.x, p.z) + 0.35) { k = Math.max(0.16, (i - 1) / 8); break; } }
      this.near = k < this.near ? k : damp(this.near, k, 2.6, dt); eye.copy(t).addScaledVector(dir, Math.max(0.9, base * this.near)); eye.y = Math.max(eye.y, o.ground(eye.x, eye.z) + 0.35); this.clampRoom(eye, o, indoor); look.copy(t); look.y += this.near < 0.45 ? 0.12 : 0; if (indoor) fov += 6; this.ease(eye, look, dt, o.fight ? 11 : 13);
    }
    this.sh = Math.max(0, this.sh - dt * 2.6); this.fovK = Math.max(0, this.fovK - dt * 4.5); this.kick.multiplyScalar(Math.exp(-dt * 9)); this.seed += dt * 34; const s2 = this.sh * this.sh, n = (i: number) => Math.sin(this.seed * (1 + i * 0.31) + i * 7.7) * Math.cos(this.seed * 0.73 + i * 3.1); const c = this.cam; c.position.copy(this.pos).add(this.kick); c.position.x += n(1) * s2 * 0.16; c.position.y += n(2) * s2 * 0.14; c.lookAt(this.look.x + n(3) * s2 * 0.12, this.look.y + n(4) * s2 * 0.12, this.look.z); c.rotateZ(n(5) * s2 * 0.03); const f = fov - this.fovK * 5; if (Math.abs(c.fov - f) > 0.01) { c.fov = this.snap ? f : damp(c.fov, f, 9, dt); c.updateProjectionMatrix(); } this.snap = false; c.updateMatrixWorld();
  }
  private clampRoom(e: THREE.Vector3, o: { zone: Zone }, indoor: boolean) { if (!indoor) return; const [x0, z0, x1, z1] = o.zone.bounds; e.x = cl(e.x, x0 + 0.28, x1 - 0.28); e.z = cl(e.z, z0 + 0.28, z1 - 0.28); e.y = cl(e.y, 0.4, 2.75); }
  private ease(eye: THREE.Vector3, look: THREE.Vector3, dt: number, rate: number) { if (this.snap || this.pos.distanceTo(eye) > 14) { this.pos.copy(eye); this.look.copy(look); return; } const k = 1 - Math.exp(-dt * rate); this.pos.lerp(eye, k); this.look.lerp(look, Math.min(1, k * 1.25)); }
}
