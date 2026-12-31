// 第三人稱相機：環繞、鎖定取景、遮擋回拉、室內夾在房內、震動、過場機位。
import * as THREE from 'three';
import type { Zone } from '../data/schema.ts';
import type { Space } from '../sim/space.ts';
import { steer } from '../sim/steer.ts';

export type Mode = 'follow' | 'talk' | 'shot' | 'doll';
const cl = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp;
const angDiff = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** 機位是照橫式定的；直式照搬會切掉兩側的人物，把視野放寬到至少看得見原本一半的寬度。 */
const wider = (fov: number, aspect: number) => 2 * Math.atan(Math.tan(fov * Math.PI / 360) * Math.max(1, 0.72 / aspect)) * 180 / Math.PI;
export class Rig {
  yaw = Math.PI / 2; pitch = 0.16; dist = 4.4; wantDist = 4.4; mode: Mode = 'follow'; target = new THREE.Vector3(); private pos = new THREE.Vector3(); private look = new THREE.Vector3(); private sh = 0; private seed = 0; private kick = new THREE.Vector3(); fov = 50; private fovK = 0; private snap = true; private near = 1; private room = 9; shake01 = 1;
  shot: { eye: THREE.Vector3; look: THREE.Vector3; fov: number; eye2?: THREE.Vector3; look2?: THREE.Vector3; dur: number; t: number } | null = null; talk: { a: THREE.Vector3; b: THREE.Vector3; speaker: 'a' | 'b' } | null = null; private side = 1; private idle = 9;
  constructor(public cam: THREE.PerspectiveCamera) {}
  /** 玩家轉動視角（弧度）。 */
  orbit(dx: number, dy: number) { this.yaw -= dx; this.pitch = cl(this.pitch + dy, -0.42, 1.05); this.idle = 0; }
  zoom(d: number) { this.wantDist = cl(this.wantDist * (1 + d), 2.4, 8); }
  shake(k: number, dx = 0, dz = 0) { this.sh = Math.min(1, this.sh + k * this.shake01); this.kick.x += dx * k * 0.10 * this.shake01; this.kick.z += dz * k * 0.10 * this.shake01; }
  punch(k: number) { this.fovK = Math.max(this.fovK, k); }
  cut() { this.snap = true; }
  /** 搖桿「前」所指的方向：平時是鏡頭朝向，鎖定時是正對手。 */ get moveYaw() { return this.facing ?? this.yaw; } private facing: number | null = null; private ls = 1; private lift = 0; private wide = false; private stuck = 0; private hold = 0;
  /** 面向移動方向的水平角：相機空間輸入 → 世界方向。 */
  move(x: number, y: number): [number, number] { return steer(this.moveYaw, x, y); }
  /** 布招、晾布等只擋視線的東西。 */
  veils: { x: number; y: number; z: number; rot: number; w: number; h: number }[] = []; get talkSide() { return this.side; } private back = 0.30; private off = 0.68;
  private frameOf(onB: boolean, side: number, back: number, off: number, a: THREE.Vector3, b: THREE.Vector3): [THREE.Vector3, THREE.Vector3] { const tall = back > 2; const p = onB ? a : b, q = onB ? b : a, d = b.clone().sub(a).setY(0).normalize(), n = new THREE.Vector3(d.z, 0, -d.x).multiplyScalar(side), n2 = 1.55; if (tall) { const m = a.clone().lerp(b, onB ? 0.62 : 0.38), e = m.clone().addScaledVector(n, n2).addScaledVector(d, onB ? -off * 0.7 : off * 0.7), lo = Math.min(a.y, b.y); e.y = lo + 0.34; m.y = (lo + q.y) / 2 - 0.27; return [e, m]; } const eye = p.clone().addScaledVector(d, onB ? -back : back).addScaledVector(n, off); eye.y = p.y * 0.35 + q.y * 0.65 + 0.05; const look = q.clone().addScaledVector(n, -0.12); look.y = q.y - 0.17; return [eye, look]; }
  /** 直式畫面窄，兩人塞不進同一格：正對說話的人，臉落在上面三分之一，底下留給對話框。 */
  private upright(q: THREE.Vector3, p: THREE.Vector3, side: number): [THREE.Vector3, THREE.Vector3] { const d = p.clone().sub(q).setY(0).normalize(), c = Math.cos(0.55), s = Math.sin(0.55) * side, eye = new THREE.Vector3(q.x + (d.x * c + d.z * s) * 1.95, q.y + 0.03, q.z + (d.z * c - d.x * s) * 1.95), look = q.clone(); look.y -= 0.30; return [eye, look]; }
  private get tallView() { return this.cam.aspect < 0.95; }
  private veiled(a: THREE.Vector3, b: THREE.Vector3): boolean { for (const v of this.veils) { const c = Math.cos(v.rot), s = Math.sin(v.rot), l = (p: THREE.Vector3) => [(p.x - v.x) * c - (p.z - v.z) * s, (p.x - v.x) * s + (p.z - v.z) * c] as const, [ax, az] = l(a), [bx, bz] = l(b); if (Math.abs(az) < 0.3 && Math.abs(ax) < v.w / 2 + 0.25 || Math.abs(bz) < 0.45 && Math.abs(bx) < v.w / 2 + 0.35) return true; if (az * bz > 0) continue; const t = az / (az - bz), x = ax + (bx - ax) * t, y = a.y + (b.y - a.y) * t; if (Math.abs(x) < v.w / 2 + 0.3 && y < v.y + 0.35 && y > v.y - v.h - 0.35) return true; } return false; }
  /** 兩人之間取側後方：左右、遠近各試一次，挑兩個方向都看得見對方的機位。 */
  startTalk(a: THREE.Vector3, b: THREE.Vector3, space: Space | null) {
    if (this.tallView) { let bs = -1e9; for (const s of [1, -1]) { let v = 0; for (const [q, p, w] of [[b, a, 2], [a, b, 1]] as const) { const [e] = this.upright(q, p, s); if (space) v += (space.raycast(q.x, q.z, e.x, e.z, 0.16, 1.2) - 1) * 4 * w; if (this.veiled(e, q)) v -= 3 * w; if (q === b) v -= Math.abs(angDiff(this.yaw, Math.atan2(e.x - b.x, e.z - b.z))) * 0.3; } if (v > bs) { bs = v; this.side = s; } } }
    else {let bs = -1e9; for (const s of [1, -1]) for (const [back, off] of [[0.30, 0.68], [0.05, 0.95], [1.15, 1.02], [0.7, 1.2], [1.5, 0.75], [3, -0.75], [3, 0.2]] as const) { let v = back === 0.30 ? 0.9 : back === 0.05 ? 0.5 : back > 2 ? (Math.abs(a.y - b.y) > 0.2 ? 1.2 : -0.6) : 0; for (const onB of [true, false]) { const [e] = this.frameOf(onB, s, back, off, a, b), t = onB ? b : a, w = onB ? 2 : 1; if (space) v += (space.raycast(t.x, t.z, e.x, e.z, 0.16, 1.2) - 1) * 4 * w; if (this.veiled(e, t)) v -= 3 * w; if (onB) v -= Math.abs(angDiff(this.yaw, Math.atan2(e.x - b.x, e.z - b.z))) * 0.3; } if (v > bs) { bs = v; this.side = s; this.back = back; this.off = off; } } }
    this.talk = { a: a.clone(), b: b.clone(), speaker: 'b' }; this.mode = 'talk'; }
  update(dt: number, hero: THREE.Vector3, vel: THREE.Vector3, o: { lock: THREE.Vector3 | null; space: Space | null; ground: (x: number, z: number) => number; zone: Zone; fight: boolean; auto: boolean; height?: number }) {
    const indoor = o.zone.kind === 'interior'; let eye = new THREE.Vector3(), look = new THREE.Vector3(), fov = this.fov, rate = 14; this.idle += dt;
    if (this.mode === 'shot' && this.shot) { const s = this.shot; s.t += dt; const k0 = cl(s.t / Math.max(0.01, s.dur), 0, 1), k = k0 * k0 * (3 - 2 * k0); eye.copy(s.eye); look.copy(s.look); if (s.eye2) eye.lerp(s.eye2, k); if (s.look2) look.lerp(s.look2, k); fov = wider(s.fov, this.cam.aspect); this.pos.copy(eye); this.look.copy(look); }
    else if (this.mode === 'talk' && this.talk) {
      const { a, b, speaker } = this.talk, onB = speaker === 'b', tall = this.tallView; [eye, look] = tall ? this.upright(onB ? b : a, onB ? a : b, this.side) : this.frameOf(onB, this.side, this.back, this.off, a, b); fov = tall ? 44 : this.back > 2 ? 36 : 31; rate = 5; if (o.space) { const from = onB === tall ? b : a, k = o.space.raycast(from.x, from.z, eye.x, eye.z, 0.12, 1.2); if (k < 1) { eye.x = from.x + (eye.x - from.x) * k; eye.z = from.z + (eye.z - from.z) * k; } } this.clampRoom(eye, o, indoor); this.ease(eye, look, dt, rate);
    } else {
      const h = (o.height ?? 1.7), lk = o.lock; if (lk) { const dx = lk.x - hero.x, dz = lk.z - hero.z, d = Math.hypot(dx, dz), base0 = Math.atan2(-dx, -dz), cur = angDiff(base0, this.yaw); /* 斜後方取景，越近讓得越開，主角才不會擋住對手；往現在比較靠近的那側讓 */ this.hold -= dt; if (cur * this.ls < -0.2 && this.hold <= 0) this.ls = -this.ls; this.facing = base0; const o1 = cl(1.16 - d * 0.17, 0.24, 0.94), off = (w: boolean) => w ? 1.2 : o1;
        if (o.space && !indoor) { /* 背後是山壁：與其貼到主角臉上，不如繞到另一側，或轉到兩人的側面 */
          const sp = o.space, clear = (y: number) => { const p = this.pitch + 0.28, dx = Math.sin(y) * Math.cos(p) * this.wantDist, dz = Math.cos(y) * Math.cos(p) * this.wantDist, dy = Math.sin(p) * this.wantDist; let k = sp.raycast(hero.x, hero.z, hero.x + dx, hero.z + dz, 0.24, 1.7); for (let i = 1; i <= 6; i++) if (hero.y + 1.15 + dy * i / 6 < o.ground(hero.x + dx * i / 6, hero.z + dz * i / 6) + 0.35) { k = Math.min(k, (i - 1) / 6); break; } return k; };
          const now = clear(base0 + off(this.wide) * this.ls); this.stuck = now < 0.6 ? this.stuck + dt : 0;
          if (this.stuck > 0.15) { let best = now + 0.15, bl = this.ls, bw = this.wide; for (const l of [this.ls, -this.ls]) for (const w of [false, true]) { const k = clear(base0 + off(w) * l); if (k > best) { best = k; bl = l; bw = w; } } this.ls = bl; this.wide = bw; this.hold = 1.5; this.stuck = 0; }
          else if (this.wide && this.hold <= 0 && clear(base0 + o1 * this.ls) > 0.9) this.wide = false;
        }
        const want = base0 + off(this.wide) * this.ls; const da = angDiff(this.yaw, want); if (Math.abs(da) > 0.1) this.yaw += da * (1 - Math.exp(-dt * 4.2)); this.pitch = damp(this.pitch, cl(0.36 - d * 0.012, 0.18, 0.36), 2.4, dt); this.wantDist = damp(this.wantDist, cl(4.7 + d * 0.16, 4.7, 6.6), 2, dt); }
      else this.facing = null; if (!lk && o.auto && this.idle > 1.6 && vel.length() > 1.2) { const want = Math.atan2(-vel.x, -vel.z), da = angDiff(this.yaw, want); if (Math.abs(da) < 2.4) this.yaw += da * (1 - Math.exp(-dt * 0.9)); }
      const base = indoor ? Math.min(3.1, this.wantDist) : this.wantDist, t = hero.clone(); t.y += h * (lk ? 0.66 : 0.86); if (lk) { const m = lk.clone(); m.y += 0.9; t.lerp(m, 0.24); } const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); /* 背後沒有空間時改成越肩：人往左讓、鏡頭略抬，前方才看得見 */ const tight = cl((1 - this.room / 2.5) / 0.55, 0, 1); t.y += 0.16 * tight; t.addScaledVector(right, ((indoor ? 0.22 : 0.36) + 0.46 * tight) * (lk ? 0.4 : 1)); const aim = (p: number) => new THREE.Vector3(Math.sin(this.yaw) * Math.cos(p), Math.sin(p), Math.cos(this.yaw) * Math.cos(p)); let dir = aim(this.pitch + this.lift), k = 1;
      if (o.space) { const e = t.clone().addScaledVector(dir, base); k = o.space.raycast(t.x, t.z, e.x, e.z, 0.24, 1.7); }
      const rise = (d: THREE.Vector3) => { for (let i = 1; i <= 8; i++) { const q = i / 8; if (q > k) break; const p = t.clone().addScaledVector(d, base * q); if (p.y < o.ground(p.x, p.z) + 0.35) return Math.max(0.16, (i - 1) / 8); } return k; };
      if (!indoor) { /* 背後是上坡：先把鏡頭抬高越過坡面，真的抬不過去才拉近，腳才不會出鏡 */ let up = 0; for (const a of [0, 0.14, 0.28, 0.42, 0.56]) { up = a; if (rise(aim(this.pitch + a)) >= Math.min(k, 0.98)) break; } this.lift = damp(this.lift, up, up > this.lift ? 6 : 1.6, this.snap ? 9 : dt); dir = aim(this.pitch + this.lift); } else this.lift = 0;
      k = rise(dir);
      this.near = k < this.near || this.snap ? k : damp(this.near, k, 2.6, dt); eye.copy(t).addScaledVector(dir, Math.max(0.9, base * this.near)); eye.y = Math.max(eye.y, o.ground(eye.x, eye.z) + 0.35); this.clampRoom(eye, o, indoor); this.room = damp(this.room, eye.distanceTo(t), this.snap ? 1e3 : 5, dt + 1e-3); look.copy(t); look.y += this.near < 0.45 ? 0.12 : 0; if (indoor) fov += 6; this.ease(eye, look, dt, o.fight ? 11 : 13);
    }
    this.sh = Math.max(0, this.sh - dt * 2.6); this.fovK = Math.max(0, this.fovK - dt * 4.5); this.kick.multiplyScalar(Math.exp(-dt * 9)); this.seed += dt * 34; const s2 = this.sh * this.sh, n = (i: number) => Math.sin(this.seed * (1 + i * 0.31) + i * 7.7) * Math.cos(this.seed * 0.73 + i * 3.1); const c = this.cam; c.position.copy(this.pos).add(this.kick); c.position.x += n(1) * s2 * 0.16; c.position.y += n(2) * s2 * 0.14; c.lookAt(this.look.x + n(3) * s2 * 0.12, this.look.y + n(4) * s2 * 0.12, this.look.z); c.rotateZ(n(5) * s2 * 0.03); const f = fov - this.fovK * 5; if (Math.abs(c.fov - f) > 0.01) { c.fov = this.snap ? f : damp(c.fov, f, 9, dt); c.updateProjectionMatrix(); } this.snap = false; c.updateMatrixWorld();
  }
  private clampRoom(e: THREE.Vector3, o: { zone: Zone }, indoor: boolean) { if (!indoor) return; const [x0, z0, x1, z1] = o.zone.bounds; e.x = cl(e.x, x0 + 0.04, x1 - 0.04); e.z = cl(e.z, z0 + 0.04, z1 + 0.06); e.y = cl(e.y, 0.4, 2.75); }
  private ease(eye: THREE.Vector3, look: THREE.Vector3, dt: number, rate: number) { if (this.snap || this.pos.distanceTo(eye) > 14) { this.pos.copy(eye); this.look.copy(look); return; } const k = 1 - Math.exp(-dt * rate); this.pos.lerp(eye, k); this.look.lerp(look, Math.min(1, k * 1.25)); }
}
