// 交手時擋在鏡頭與人之間的東西要讓開。小道具（燈籠、柵欄、箱籠）整件一起淡出；房屋、橋、亭子太大，只在視線周圍化開一塊。
import * as THREE from 'three';
import { U } from './shared.ts';

export interface SeeBox { x: number; z: number; c: number; s: number; hx: number; hz: number; y0: number; y1: number; w: number; near?: number; /** 離鏡頭多近就算沒擋到人也淡出，預設 1.5 */ by?: number }
const DITHER = 'fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*.96+.02';
const BOXES = 'float bx=-1.; for(int i=0;i<10;i++){ vec4 a_=uSeeA[i],b_=uSeeB[i]; vec2 h_=uSeeY[i]; if(b_.w<0.) continue; vec2 d_=vW.xz-a_.xy; d_=vec2(d_.x*a_.z-d_.y*a_.w,d_.x*a_.w+d_.y*a_.z); if(abs(d_.x)<b_.x&&abs(d_.y)<b_.y&&vW.y>h_.x&&vW.y<h_.y) bx=max(bx,b_.w); } if(bx>=0.) fd=bx;';
export const SEE_BOX_PARS = 'uniform vec4 uSee; uniform vec4 uSeeA[10],uSeeB[10]; uniform vec2 uSeeY[10];';
/** 只跟著所屬道具整件淡出（掛布、旗）。 */
export const SEE_BOX = /* glsl */`if(uSee.w>.01){ float fd=0.; ${BOXES} if(fd*uSee.w>${DITHER}) discard; }`;
/** 大件：以鏡頭到主角、到對手、到兩人之間低處的三條視線為軸化開；踩得到的面不化開。落在小道具範圍內的改用整件的淡出值。 */
export const SEE = /* glsl */`if(uSee.w>.01){ vec3 e_=cameraPosition; float fd=0.; for(int k=0;k<3;k++){ vec3 a_=uHero+vec3(0.,1.05,0.), s_=(k==0? a_ : k==1? uSee.xyz : mix(a_,uSee.xyz,.5)-vec3(0.,.45,0.))-e_; float t_=clamp(dot(vW-e_,s_)/dot(s_,s_),0.,1.); vec3 o_=vW-e_-s_*t_; o_.y*=o_.y<0.? .52 : 1.; /* 往下多化開一截，腳與地上的提示才看得到 */ fd=max(fd,(1.-smoothstep(.55,1.05,length(o_)))*smoothstep(.95,.86,t_)); }
 fd=max(fd,(1.-smoothstep(2.2,4.2,length(vW-e_)))*smoothstep(-.4,.2,vW.y-e_.y)); /* 鏡頭鑽到簷下時，貼在鏡頭上方的屋簷會蓋住半個畫面 */
 if(vNw.y>.6&&vW.y<max(uHero.y,uSee.y-1.05)+.4) fd=0.; ${BOXES} if(fd*uSee.w>${DITHER}) discard; }`;

/** 由剛寫進 Kit 的頂點算出一件道具在自己座標裡的外框；太大的回傳 null，走逐點化開。 */
export function seeBox(pos: Float32Array, from: number, to: number, x: number, z: number, rot: number, min = 0.45): SeeBox | null {
  if (to <= from) return null; const c = Math.cos(rot), s = Math.sin(rot); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = from; i < to; i++) { const dx = pos[i * 3]! - x, dz = pos[i * 3 + 2]! - z, u = dx * c - dz * s, v = dx * s + dz * c, y = pos[i * 3 + 1]!; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < z0) z0 = v; if (v > z1) z1 = v; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const hx = (x1 - x0) / 2 + 0.03, hz = (z1 - z0) / 2 + 0.03, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; if (y1 - y0 < min || Math.max(hx, hz) > 4.2 || Math.min(hx, hz) > 1.7) return null;
  return { x: x + cx * c + cz * s, z: z - cx * s + cz * c, c, s, hx, hz, y0: y0 - 0.05, y1: y1 + 0.05, w: 0 };
}
const a = new THREE.Vector3(), b = new THREE.Vector3(), best: { q: SeeBox; d: number }[] = [];
/** 每格更新：離視線最近的十件，擋到就淡出，沒擋到就維持完整。 */
export function seeUpdate(boxes: SeeBox[], eye: THREE.Vector3, hero: THREE.Vector3, dt: number) {
  const see = U.uSee.value, A = U.uSeeA.value, B = U.uSeeB.value, Y = U.uSeeY.value; best.length = 0;
  if (see.w > 0.01) for (const q of boxes) {
    if (Math.hypot(q.x - hero.x, q.z - hero.z) > 13 + Math.max(q.hx, q.hz)) { q.w = 0; continue; } let d = 1e9;
    for (let k = 0; k < 3; k++) { a.copy(hero); a.y += 1.0; b.set(see.x, see.y, see.z); if (k === 0) b.copy(a); else if (k === 2) { b.lerp(a, 0.5); b.y -= 0.45; }
      for (let i = 0; i <= 14; i++) { const t = 0.92 * i / 14, px = eye.x + (b.x - eye.x) * t, py = eye.y + (b.y - eye.y) * t, pz = eye.z + (b.z - eye.z) * t, dx = px - q.x, dz = pz - q.z, u = Math.abs(dx * q.c - dz * q.s) - q.hx, v = Math.abs(dx * q.s + dz * q.c) - q.hz, y = Math.max(q.y0 - py, py - q.y1); d = Math.min(d, Math.hypot(Math.max(0, u), Math.max(0, v), Math.max(0, y))); } }
    /* 貼在鏡頭旁邊的高物（告示牌、棚柱）就算沒擋到人，也會佔掉半個畫面 */ const ex = eye.x - q.x, ez = eye.z - q.z; if (q.y1 > eye.y - 0.5 && Math.hypot(Math.max(0, Math.abs(ex * q.c - ez * q.s) - q.hx), Math.max(0, Math.abs(ex * q.s + ez * q.c) - q.hz), Math.max(0, q.y0 - eye.y)) < (q.by ?? 1.5)) d = 0;
    const to = d < (q.near ?? 0.42) ? 1 : 0; q.w += (to - q.w) * Math.min(1, dt * 7); if (Math.abs(to - q.w) < 0.01) q.w = to; if (d < 1.4 || q.w > 0) best.push({ q, d });
  }
  best.sort((p, r) => p.d - r.d); for (let i = 0; i < 10; i++) { const q = best[i]?.q; if (!q) { B[i]!.w = -1; continue; } A[i]!.set(q.x, q.z, q.c, q.s); B[i]!.set(q.hx, q.hz, 0, q.w); Y[i]!.set(q.y0, q.y1); }
}
/** 燈擋在視線上時燈體會淡掉，光暈也要跟著淡，不然空中只剩一團光霧；鏡頭湊到燈旁也一樣。 */
export function seeGlow(x: number, y: number, z: number, eye: THREE.Vector3, hero: THREE.Vector3): number {
  const near = Math.hypot(x - eye.x, y - eye.y, z - eye.z), k = Math.min(1, Math.max(0, (near - 1) / 3.6)), see = U.uSee.value; let g = k * k * (3 - 2 * k); if (see.w < 0.01) return g; let d = 1e9;
  for (let j = 0; j < 3; j++) { a.copy(hero); a.y += 1.05; b.set(see.x, see.y, see.z); if (j === 0) b.copy(a); else if (j === 2) { b.lerp(a, 0.5); b.y -= 0.45; } b.sub(eye); const t = Math.min(1, Math.max(0, ((x - eye.x) * b.x + (y - eye.y) * b.y + (z - eye.z) * b.z) / b.lengthSq())); if (t < 0.96) d = Math.min(d, Math.hypot(x - eye.x - b.x * t, y - eye.y - b.y * t, z - eye.z - b.z * t)); }
  const q = Math.min(1, Math.max(0, (d - 0.55) / 0.9)); return g * (1 - see.w * (1 - q * q * (3 - 2 * q)));
}
