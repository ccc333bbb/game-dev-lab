// 第三人稱相機：環繞、鎖定取景、遮擋、對話與過場機位、震動。
// 規矩：俯仰只改角度，不改距離；只有實牆、大石與山壁會把鏡頭推近，柱子、樹幹、家具交給 see.ts 淡出。
// 推近也有底線：看得見自己比什麼都重要。離牆太近時鏡頭改退到牆後，那道牆（整棟房子）由 see.ts 淡掉，不擠到主角臉上。
import * as THREE from 'three';
import type { Zone } from '../data/schema.ts';
import type { Space } from '../sim/space.ts';
import { steer } from '../sim/steer.ts';

export type Mode = 'follow' | 'talk' | 'shot' | 'doll';
/** 平時俯仰的範圍（弧度，正值是由上往下看）。拖到底也只有四十度出頭，不會翻到頭頂。 */
export const PITCH: Record<'out' | 'in', readonly [number, number]> = { out: [-0.14, 0.72], in: [-0.08, 0.42] };
/** 鏡頭到主角的距離：滾輪可調的範圍、室內的上限、戶外背後是牆時最近貼到多近。 */
export const DIST = { min: 2.6, max: 7, start: 4.4, room: 3.2, near: 1.05 };
/** 背後是陡坡時鏡頭會自己抬高，連同玩家的俯仰最多到這個角度。 */
const STEEP = 0.95, LIFTS = [0, 0.12, 0.24, 0.36, 0.48, 0.6];
/** 室內的牆背面不畫，鏡頭可以退到牆外看進來：小房間裡也能維持固定距離。 */
export const OUTSIDE = 1.7;
/** 山壁的背面同樣不畫：貼著峭壁時鏡頭可以退進岩壁裡這麼深，不必擠到主角臉上。 */
const SINK = 1.5;
/** 實牆：鏡頭最近推到離主角 keep 公尺；再近就改退到牆後，最多深入 sink 公尺。 */
export const WALL = { keep: 2.4, sink: 2.1 };
const cl = THREE.MathUtils.clamp, damp = THREE.MathUtils.damp, smooth = THREE.MathUtils.smoothstep;
const angDiff = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** 機位是照橫式定的；直式照搬會切掉兩側的人物，把視野放寬到至少看得見原本一半的寬度。 */
const wider = (fov: number, aspect: number) => 2 * Math.atan(Math.tan(fov * Math.PI / 360) * Math.max(1, 0.72 / aspect)) * 180 / Math.PI;
export interface View { lock: THREE.Vector3 | null; space: Space | null; ground: (x: number, z: number) => number; zone: Pick<Zone, 'kind' | 'bounds'>; fight: boolean; auto: boolean; height?: number }
/** 從主角指向鏡頭的方向。 */
const aim = (yaw: number, pitch: number) => new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
export class Rig {
  yaw = Math.PI / 2; pitch = 0.16; /** 玩家用滾輪選的距離。 */ wantDist = DIST.start; mode: Mode = 'follow'; private pos = new THREE.Vector3(); private look = new THREE.Vector3(); private sh = 0; private seed = 0; private kick = new THREE.Vector3(); fov = 50; private fovK = 0; private snap = true; private near = 1; private room = 9; shake01 = 1; private range = PITCH.out;
  shot: { eye: THREE.Vector3; look: THREE.Vector3; fov: number; eye2?: THREE.Vector3; look2?: THREE.Vector3; dur: number; t: number } | null = null; talk: { a: THREE.Vector3; b: THREE.Vector3; speaker: 'a' | 'b' } | null = null; private side = 1; private idle = 9;
  constructor(public cam: THREE.PerspectiveCamera) {}
  /** 玩家轉動視角（弧度）。 */
  orbit(dx: number, dy: number) { this.yaw -= dx; this.pitch = cl(this.pitch + dy, this.range[0], this.range[1]); this.idle = 0; }
  zoom(d: number) { this.wantDist = cl(this.wantDist * (1 + d), DIST.min, DIST.max); }
  shake(k: number, dx = 0, dz = 0) { this.sh = Math.min(1, this.sh + k * this.shake01); this.kick.x += dx * k * 0.10 * this.shake01; this.kick.z += dz * k * 0.10 * this.shake01; }
  punch(k: number) { this.fovK = Math.max(this.fovK, k); }
  cut() { this.snap = true; }
  /** 搖桿「前」所指的方向：平時是鏡頭朝向，鎖定時是正對手。 */ get moveYaw() { return (this.facing ?? this.yaw) + (this.carry?.turn ?? 0); } private facing: number | null = null; private ls = 1; private lift = 0; private wide = false; private stuck = 0; private hold = 0;
  /** 面向移動方向的水平角：相機空間輸入 → 世界方向。 */
  move(x: number, y: number): [number, number] {
    const l = Math.hypot(x, y); if (this.fresh) { this.fresh = false; this.carry = l > 0.3 ? { x: x / l, y: y / l, turn: Math.atan2(x, y) } : null; }
    const c = this.carry; if (c && (l < 0.3 || (x * c.x + y * c.y) / l < 0.9)) this.carry = null; return steer(this.moveYaw, x, y);
  }
  /** 走進另一個地方：鏡頭站到身後。還按著的方向一律當作「往前走」，不會因為鏡頭換了邊就掉頭走回門裡；放開或換個方向才照新鏡頭算。 */
  arrive(face: number) { this.yaw = face + Math.PI; this.pitch = 0.14; this.mode = 'follow'; this.carry = null; this.fresh = true; this.cut(); } private fresh = false; private carry: { x: number; y: number; turn: number } | null = null;
  /** 布招、晾布等只擋視線的東西。 */
  veils: { x: number; y: number; z: number; rot: number; w: number; h: number }[] = []; get talkSide() { return this.side; } private back = 0.30; private off = 0.68;
  private frameOf(onB: boolean, side: number, back: number, off: number, a: THREE.Vector3, b: THREE.Vector3): [THREE.Vector3, THREE.Vector3] { const tall = back > 2; const p = onB ? a : b, q = onB ? b : a, d = b.clone().sub(a).setY(0).normalize(), n = new THREE.Vector3(d.z, 0, -d.x).multiplyScalar(side), n2 = 1.55; if (tall) { const m = a.clone().lerp(b, onB ? 0.62 : 0.38), e = m.clone().addScaledVector(n, n2).addScaledVector(d, onB ? -off * 0.7 : off * 0.7), lo = Math.min(a.y, b.y); e.y = lo + 0.34; m.y = (lo + q.y) / 2 - 0.27; return [e, m]; } const eye = p.clone().addScaledVector(d, onB ? -back : back).addScaledVector(n, off); eye.y = p.y * 0.35 + q.y * 0.65 + 0.05; const look = q.clone().addScaledVector(n, -0.12); look.y = q.y - 0.17; return [eye, look]; }
  /** 直式畫面窄，兩人塞不進同一格：正對說話的人，臉落在上面三分之一，底下留給對話框。 */
  private upright(q: THREE.Vector3, p: THREE.Vector3, side: number): [THREE.Vector3, THREE.Vector3] { const d = p.clone().sub(q).setY(0).normalize(), c = Math.cos(0.55), s = Math.sin(0.55) * side, eye = new THREE.Vector3(q.x + (d.x * c + d.z * s) * 1.95, q.y + 0.03, q.z + (d.z * c - d.x * s) * 1.95), look = q.clone(); look.y -= 0.30; return [eye, look]; }
  /** 說話的人頭頂留在畫面裡（站在台階上也一樣）；選項固定排在畫面右側，所以臉最多擺到中央附近（lim：畫面半寬的幾成）。 */
  private headroom(eye: THREE.Vector3, look: THREE.Vector3, q: THREE.Vector3, fov: number, lim: number) { const l = Math.hypot(look.x - eye.x, look.z - eye.z) || 1, fx = (look.x - eye.x) / l, fz = (look.z - eye.z) / l, dx = q.x - eye.x, dz = q.z - eye.z, t = dx * fx + dz * fz, half = Math.tan(fov * Math.PI / 360) * this.cam.aspect * t; if (t > 0.2 && dx * -fz + dz * fx > lim * half) { look.x = q.x + fz * lim * half; look.z = q.z - fx * lim * half; } const T = Math.max(0.3, Math.hypot(dx, dz)), up = Math.atan2(q.y + 0.16 - eye.y, T) - fov * Math.PI / 450; look.y = Math.max(look.y, eye.y + Math.tan(up) * Math.hypot(look.x - eye.x, look.z - eye.z)); }
  private get tallView() { return this.cam.aspect < 0.95; }
  private veiled(a: THREE.Vector3, b: THREE.Vector3): boolean { for (const v of this.veils) { const c = Math.cos(v.rot), s = Math.sin(v.rot), l = (p: THREE.Vector3) => [(p.x - v.x) * c - (p.z - v.z) * s, (p.x - v.x) * s + (p.z - v.z) * c] as const, [ax, az] = l(a), [bx, bz] = l(b); if (Math.abs(az) < 0.3 && Math.abs(ax) < v.w / 2 + 0.25 || Math.abs(bz) < 0.45 && Math.abs(bx) < v.w / 2 + 0.35) return true; if (az * bz > 0) continue; const t = az / (az - bz), x = ax + (bx - ax) * t, y = a.y + (b.y - a.y) * t; if (Math.abs(x) < v.w / 2 + 0.3 && y < v.y + 0.35 && y > v.y - v.h - 0.35) return true; } return false; }
  /** 兩人之間取側後方：左右、遠近各試一次，挑兩個方向都看得見對方的機位。 */
  startTalk(a: THREE.Vector3, b: THREE.Vector3, space: Space | null) {
    if (this.tallView) { let bs = -1e9; for (const s of [1, -1]) { let v = 0; for (const [q, p, w] of [[b, a, 2], [a, b, 1]] as const) { const [e] = this.upright(q, p, s); if (space) v += (space.raycast(q.x, q.z, e.x, e.z, 0.16, 1.2) - 1) * 4 * w; if (this.veiled(e, q)) v -= 3 * w; if (q === b) v -= Math.abs(angDiff(this.yaw, Math.atan2(e.x - b.x, e.z - b.z))) * 0.3; } if (v > bs) { bs = v; this.side = s; } } }
    else {let bs = -1e9; for (const s of [1, -1]) for (const [back, off] of [[0.30, 0.68], [0.05, 0.95], [1.15, 1.02], [0.7, 1.2], [1.5, 0.75], [3, -0.75], [3, 0.2]] as const) { let v = back === 0.30 ? 0.9 : back === 0.05 ? 0.5 : back > 2 ? (Math.abs(a.y - b.y) > 0.2 ? 1.2 : -0.6) : 0; for (const onB of [true, false]) { const [e] = this.frameOf(onB, s, back, off, a, b), t = onB ? b : a, w = onB ? 2 : 1; if (space) v += (space.raycast(t.x, t.z, e.x, e.z, 0.16, 1.2) - 1) * 4 * w + (space.raycast((a.x + b.x) / 2, (a.z + b.z) / 2, e.x, e.z, 0.1, 1.2) < 1 ? -0.8 * w : 0); /* 兩人中間杵著一根柱子也不好看 */ if (this.veiled(e, t)) v -= 3 * w; if (onB) v -= Math.abs(angDiff(this.yaw, Math.atan2(e.x - b.x, e.z - b.z))) * 0.3; } if (v > bs) { bs = v; this.side = s; this.back = back; this.off = off; } } }
    this.talk = { a: a.clone(), b: b.clone(), speaker: 'b' }; this.mode = 'talk'; }
  update(dt: number, hero: THREE.Vector3, vel: THREE.Vector3, o: View) {
    const indoor = o.zone.kind === 'interior'; let eye = new THREE.Vector3(), look = new THREE.Vector3(), fov = this.fov, rate = 14; this.idle += dt;
    if (this.mode === 'shot' && this.shot) { const s = this.shot; s.t += dt; const k0 = cl(s.t / Math.max(0.01, s.dur), 0, 1), k = k0 * k0 * (3 - 2 * k0); eye.copy(s.eye); look.copy(s.look); if (s.eye2) eye.lerp(s.eye2, k); if (s.look2) look.lerp(s.look2, k); fov = wider(s.fov, this.cam.aspect); this.pos.copy(eye); this.look.copy(look); }
    else if (this.mode === 'talk' && this.talk) {
      const { a, b, speaker } = this.talk, onB = speaker === 'b', tall = this.tallView; [eye, look] = tall ? this.upright(onB ? b : a, onB ? a : b, this.side) : this.frameOf(onB, this.side, this.back, this.off, a, b); fov = tall ? 44 : this.back > 2 ? 36 : 31; rate = 5; this.headroom(eye, look, onB ? b : a, fov, !tall && onB ? (this.back > 2 ? 0.18 : -0.1) : 9); if (o.space) { const from = onB === tall ? b : a, k = o.space.raycast(from.x, from.z, eye.x, eye.z, 0.12, 1.2); if (k < 1) { eye.x = from.x + (eye.x - from.x) * k; eye.z = from.z + (eye.z - from.z) * k; } } this.clampRoom(eye, o, indoor); this.ease(eye, look, dt, rate);
    } else {
      [eye, look] = this.follow(dt, hero, vel, o, indoor); if (indoor) fov += 6;
      /* 從對話切回來：帶著剛才的機位慢慢歸零，平時轉動視角則不拖泥帶水 */ if (this.was !== 'follow' && !this.snap && this.pos.distanceTo(eye) < 14) { this.offP.copy(this.pos).sub(eye); this.offL.copy(this.look).sub(look); } if (this.snap) { this.offP.set(0, 0, 0); this.offL.set(0, 0, 0); }
      this.offP.multiplyScalar(Math.exp(-dt * 7)); this.offL.multiplyScalar(Math.exp(-dt * 8)); this.pos.copy(eye).add(this.offP); this.look.copy(look).add(this.offL);
    }
    this.was = this.mode; this.sh = Math.max(0, this.sh - dt * 2.6); this.fovK = Math.max(0, this.fovK - dt * 4.5); this.kick.multiplyScalar(Math.exp(-dt * 9)); this.seed += dt * 34; const s2 = this.sh * this.sh, n = (i: number) => Math.sin(this.seed * (1 + i * 0.31) + i * 7.7) * Math.cos(this.seed * 0.73 + i * 3.1); const c = this.cam; c.position.copy(this.pos).add(this.kick); c.position.x += n(1) * s2 * 0.16; c.position.y += n(2) * s2 * 0.14; c.lookAt(this.look.x + n(3) * s2 * 0.12, this.look.y + n(4) * s2 * 0.12, this.look.z); c.rotateZ(n(5) * s2 * 0.03); const f = fov - this.fovK * 5; if (Math.abs(c.fov - f) > 0.01) { c.fov = this.snap ? f : damp(c.fov, f, 9, dt); c.updateProjectionMatrix(); } this.snap = false; c.updateMatrixWorld();
  }
  private was: Mode = 'follow'; private offP = new THREE.Vector3(); private offL = new THREE.Vector3();
  /** 平滑後的水平角、俯仰、距離、注視點。分開平滑，甩得再快鏡頭也沿著圓弧走，不會抄近路忽遠忽近。 */
  private sy = Math.PI / 2; private sp = 0.16; private sd = DIST.start; private at = new THREE.Vector3(); private lead = new THREE.Vector3(); private lockK = 0; private foe = new THREE.Vector3();
  private follow(dt: number, hero: THREE.Vector3, vel: THREE.Vector3, o: View, indoor: boolean): [THREE.Vector3, THREE.Vector3] {
    const R = indoor ? PITCH.in : PITCH.out, ex = (l: number) => (this.snap ? 1 : 1 - Math.exp(-dt * l)), h = o.height ?? 1.7, lk = o.lock; this.range = R; let far = Math.min(this.wantDist, indoor ? DIST.room : DIST.max);
    if (lk) far = this.duel(dt, hero, lk, o, indoor); else { this.facing = null; if (o.auto && this.idle > 1.6 && vel.length() > 1.2) { const da = angDiff(this.yaw, Math.atan2(-vel.x, -vel.z)); if (Math.abs(da) < 2.4) this.yaw += da * (1 - Math.exp(-dt * 0.9)); } }
    this.sy += angDiff(this.sy, this.yaw) * ex(28); this.sp += (cl(this.pitch, R[0], R[1]) - this.sp) * ex(28); this.sd += (far - this.sd) * ex(lk ? 2.4 : 6);
    // 注視點：水平跟得緊、上下跟得鬆；跑動時往前多看一點，交手時不加，免得閃避時晃
    this.lockK = this.snap ? +!!lk : damp(this.lockK, lk ? 1 : 0, 6, dt); if (lk) this.foe.copy(lk).setY(lk.y + 0.9); const run = lk || o.fight || indoor || vel.length() > 7 ? 0 : 0.17; this.lead.x += (vel.x * run - this.lead.x) * ex(3); this.lead.z += (vel.z * run - this.lead.z) * ex(3);
    const K = this.lockK, t = new THREE.Vector3(hero.x + this.lead.x, hero.y + h * (0.86 - 0.2 * K), hero.z + this.lead.z); if (K > 0.001) t.lerp(this.foe, 0.24 * K); const kh = this.at.distanceTo(t) > 6 ? 1 : ex(13); this.at.x += (t.x - this.at.x) * kh; this.at.z += (t.z - this.at.z) * kh; this.at.y += (t.y - this.at.y) * (kh === 1 ? 1 : ex(9));
    /* 流光那種一瞬六公尺的位移，平滑會落後到主角衝出畫面（直式尤其窄）：落後有上限，橫向留得下整個人——衝刺時身體比腳再往前探出八十幾公分 */
    { const rx = Math.cos(this.sy), rz = -Math.sin(this.sy), dx = t.x - this.at.x, dz = t.z - this.at.z, s = dx * rx + dz * rz, f = dx * -rz + dz * rx, of = f - cl(f, -1.5, 0.6), half = Math.max(1, this.sd * this.near - Math.max(0, f - of)) * Math.tan(this.cam.fov * Math.PI / 360) * this.cam.aspect, room = Math.max(Math.abs(this.beside) + 0.02, Math.min(half * 0.5, half - 0.85)), os = s - cl(s, this.beside - room, this.beside + room); this.at.x += rx * os - rz * of; this.at.z += rz * os + rx * of; }
    // 主角略偏左，看得到前方；背後沒有空間時再往旁邊讓一些、鏡頭略抬。直式畫面窄，偏得少
    const tight = cl((1 - this.room / 2.5) / 0.55, 0, 1), rx = Math.cos(this.sy), rz = -Math.sin(this.sy), a = this.at; let side = ((indoor ? 0.22 : 0.36) + 0.46 * tight) * (1 - 0.6 * K) * cl(this.cam.aspect / 1.2, 0.35, 1); side = Math.min(side, 0.45 * this.room * Math.tan(this.cam.fov * Math.PI / 360) * this.cam.aspect); /* 鏡頭貼得近時別把主角推到畫面邊上 */
    if (!indoor) { if (o.space) side = Math.max(0, Math.min(side, (side + 0.3) * o.space.sight(a.x, a.y, a.z, a.x + rx * (side + 0.3), a.y, a.z + rz * (side + 0.3), 0) - 0.3)); while (side > 0 && o.ground(a.x + rx * (side + 0.2), a.z + rz * (side + 0.2)) > a.y - 0.2) side = Math.max(0, side - 0.08); } /* 旁邊就是牆或山壁：注視點不能跑進去 */ side = this.beside = this.snap ? side : damp(this.beside, side, side < this.beside ? 14 : 4, dt);
    const p = new THREE.Vector3(a.x + rx * side, a.y + 0.16 * tight, a.z + rz * side), D = this.sd; let k = 1, sunk = 0, wall = 1;
    if (indoor) {
      /* 正對著牆退出去看不出破綻；斜著退，畫面旁邊會露出屋外的黑。越斜就越往屋裡平移，視線方向不變，只是主角偏向靠牆那一側 */
      const d = aim(this.sy, this.sp), flat = Math.hypot(d.x, d.z), [x0, z0, x1, z1] = o.zone.bounds, w = Math.tan(this.cam.fov * Math.PI / 360) * this.cam.aspect, s = w / Math.hypot(1, w); this.lift = 0;
      const inside = (at: number, q: number, lo: number, hi: number) => { const out = q > 0 ? at + q * D - hi : lo - at - q * D, over = out - OUTSIDE * smooth(Math.abs(q) / flat, s * 0.72, s * 1.15); return over > 0 ? at - Math.sign(q) * over : at; }; p.x = inside(p.x, d.x, x0, x1); p.z = inside(p.z, d.z, z0, z1);
    }
    else {
      // 背後是上坡：先抬高越過坡面；怎麼抬都過不去就挑看得最遠的角度，再拉近。背後是石壁就別抬，平平地退進去
      let up = 0, bs = -1, close = false; for (const q of LIFTS) { if (q && this.sp + q > STEEP) break; const r = this.reach(p, this.sy, this.sp + q, D, o), clear = r >= 0.98 || r >= this.wallAt - 0.02, v = r - q * 0.3; if (!q) close = this.behind; if (clear) { up = q; close = false; break; } if (v > bs) { bs = v; up = q; } } if (close) up = 0;
      this.lift = this.snap ? up : damp(this.lift, up, up > this.lift ? 6 : 1.6, dt); const pt = this.sp + this.lift; k = this.reach(p, this.sy, pt, D, o); sunk = this.sunk; wall = this.wallAt;
      /* 兩側各探兩條：快轉到牆邊時提早開始靠近，不會忽然跳進去 */ for (const q of [0.11, 0.22]) for (const s of [-1, 1]) k = Math.min(k, this.reach(p, this.sy + q * s, pt, D, o) + q * 3.2);
    }
    this.near = this.snap ? k : k < this.near ? this.near + (k - this.near) * ex(20) : damp(this.near, k, 2.4, dt); const len = Math.min(Math.max(DIST.near, D * this.near), D * wall), eye = p.clone().addScaledVector(aim(this.sy, this.sp + this.lift), len);
    /* 退進土裡時要整個在地面以下（背面不畫，看得穿）；剛好卡在地表會被草皮蓋掉半個畫面 */ const gy = indoor ? 0 : o.ground(eye.x, eye.z); eye.y = indoor ? Math.max(eye.y, 0.4) : sunk > 0.05 && gy > hero.y + 1 ? Math.max(hero.y + 0.6, Math.min(eye.y, gy - 0.35)) : Math.max(eye.y, gy + 0.35); this.room = this.snap ? len : damp(this.room, len, 5, dt); return [eye, p];
  }
  /** 從注視點朝 (水平角, 俯仰) 退 D 公尺，碰到實牆、大石或地面前能退多遠（0..1）。離牆太近、或背後是陡壁，可以再退進去一段。 */
  private reach(p: THREE.Vector3, yaw: number, pitch: number, D: number, o: View): number {
    const d = aim(yaw, pitch).multiplyScalar(D), G = o.ground, raw = o.space ? o.space.sight(p.x, p.y, p.z, p.x + d.x, p.y + d.y, p.z + d.z, 0.24) : 1, top = Math.max(raw, Math.min(1, WALL.keep / D, raw + WALL.sink / D)), low = (q: number) => p.y + d.y * q < G(p.x + d.x * q, p.z + d.z * q) + 0.35;
    this.wallAt = top; this.behind = top > raw; this.sunk = 0;
    for (let i = 1, a = 0; i <= 10; i++) { const q = Math.min(top, i / 10); if (low(q)) { let b = q; for (let j = 0; j < 4; j++) { const m = (a + b) / 2; if (low(m)) b = m; else a = m; } const x = p.x + d.x * b, z = p.z + d.z * b, g = Math.hypot(G(x + 0.4, z) - G(x - 0.4, z), G(x, z + 0.4) - G(x, z - 0.4)) / 0.8; this.sunk = Math.min(top - a, SINK / D) * smooth(g, 0.9, 1.7) * D; return a + this.sunk / D; } if (q >= top) break; a = q; } return top;
  }
  private sunk = 0; private behind = false; private beside = 0.36;
  private wallAt = 1;
  /** 鎖定對手：斜後方取景，越近讓得越開，主角才不會擋住對手。回傳想要的距離。 */
  private duel(dt: number, hero: THREE.Vector3, lk: THREE.Vector3, o: View, indoor: boolean): number {
    const dx = lk.x - hero.x, dz = lk.z - hero.z, d = Math.hypot(dx, dz), base = Math.atan2(-dx, -dz), cur = angDiff(base, this.yaw), slim = cl(this.cam.aspect / 1.3, 0.5, 1), o1 = cl(1.0 - d * 0.13, 0.24, 0.76) * slim, off = (w: boolean) => (w ? 1.2 * slim : o1), far = cl(4.7 + d * 0.16, 4.7, 6.6); this.facing = base;
    /* 往現在比較靠近的那側讓 */ this.hold -= dt; if (cur * this.ls < -0.2 && this.hold <= 0) this.ls = -this.ls;
    if (!indoor) { /* 背後是山壁：與其貼到主角臉上，不如繞到另一側，或轉到兩人的側面 */
      const p = new THREE.Vector3(hero.x, hero.y + 1.15, hero.z), clear = (y: number) => this.reach(p, y, this.pitch + 0.2, far, o), now = clear(base + off(this.wide) * this.ls); this.stuck = now < 0.6 ? this.stuck + dt : 0;
      if (this.stuck > 0.15) { let best = now + 0.15, bl = this.ls, bw = this.wide; for (const l of [this.ls, -this.ls]) for (const w of [false, true]) { const k = clear(base + off(w) * l); if (k > best) { best = k; bl = l; bw = w; } } this.ls = bl; this.wide = bw; this.hold = 1.5; this.stuck = 0; }
      else if (this.wide && this.hold <= 0 && clear(base + o1 * this.ls) > 0.9) this.wide = false;
    }
    const da = angDiff(this.yaw, base + off(this.wide) * this.ls); if (Math.abs(da) > 0.1) this.yaw += da * (1 - Math.exp(-dt * 4.2)); this.pitch = damp(this.pitch, cl(0.36 - d * 0.012, 0.18, 0.36), 2.4, dt); return far;
  }
  /** 對話機位留在屋裡。 */
  private clampRoom(e: THREE.Vector3, o: View, indoor: boolean) { if (!indoor) return; const [x0, z0, x1, z1] = o.zone.bounds; e.x = cl(e.x, x0 + 0.04, x1 - 0.04); e.z = cl(e.z, z0 + 0.04, z1 + 0.06); e.y = cl(e.y, 0.4, 2.75); }
  private ease(eye: THREE.Vector3, look: THREE.Vector3, dt: number, rate: number) { if (this.snap || this.pos.distanceTo(eye) > 14) { this.pos.copy(eye); this.look.copy(look); return; } const k = 1 - Math.exp(-dt * rate); this.pos.lerp(eye, k); this.look.lerp(look, Math.min(1, k * 1.25)); }
}
