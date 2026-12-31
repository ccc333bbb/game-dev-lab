// 擋在鏡頭與主角之間的東西要讓開（交手時連對手那條視線也算）。小道具（燈籠、柱子、箱籠、家具）整件一起淡出；屋簷、橋、亭子太大，只在視線周圍化開一塊。
// 實牆與山壁不在這裡處理：由相機拉近（camera.ts）。
import * as THREE from 'three';
import { U } from './shared.ts';

export interface SeeBox { x: number; z: number; c: number; s: number; hx: number; hz: number; y0: number; y1: number; w: number; near?: number; /** 交手時離鏡頭多近就算沒擋到人也淡出，預設 1.5；平時只取六成 */ by?: number }
const DITHER = 'fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*.96+.02';
const BOXES = 'float bx=-1.; for(int i=0;i<uSeeN;i++){ vec4 a_=uSeeA[i],b_=uSeeB[i]; vec2 h_=uSeeY[i]; vec2 d_=vW.xz-a_.xy; d_=vec2(d_.x*a_.z-d_.y*a_.w,d_.x*a_.w+d_.y*a_.z); if(abs(d_.x)<b_.x&&abs(d_.y)<b_.y&&vW.y>h_.x&&vW.y<h_.y) bx=max(bx,b_.w); } if(bx>=0.) fd=bx;';
export const SEE_BOX_PARS = 'uniform vec4 uSee; uniform float uSeeK; uniform int uSeeN; uniform vec4 uSeeA[10],uSeeB[10]; uniform vec2 uSeeY[10];';
/** 只跟著所屬道具整件淡出（掛布、旗）。 */
export const SEE_BOX = /* glsl */`if(uSeeK>.01&&uSeeN>0){ float fd=0.; ${BOXES} if(fd*uSeeK>${DITHER}) discard; }`;
/** 室內：鏡頭退到牆外時，那面牆連同牆上的柱、窗、匾整面化開；地板留著。 */
export const SEE_ROOM = /* glsl */`if(vW.y>.06||vNw.y<.7){ float ct=0.; if(vW.x<uRoom.x) ct=uCut.x; if(vW.z<uRoom.y) ct=max(ct,uCut.y); if(vW.x>uRoom.z) ct=max(ct,uCut.z); if(vW.z>uRoom.w) ct=max(ct,uCut.w); if(ct>${DITHER}) discard; }`;
/** 大件：以鏡頭到主角的視線為軸化開，交手時再加上到對手、到兩人之間低處的兩條；踩得到的面不化開。落在小道具範圍內的改用整件的淡出值。 */
export const SEE = /* glsl */`if(uSeeK>.01){ vec3 e_=cameraPosition; float fd=0.; for(int k=0;k<3;k++){ if(k>0&&uSee.w<.01) break; vec3 a_=uHero+vec3(0.,1.05,0.), s_=(k==0? a_ : k==1? uSee.xyz : mix(a_,uSee.xyz,.5)-vec3(0.,.45,0.))-e_; float t_=clamp(dot(vW-e_,s_)/dot(s_,s_),0.,1.); vec3 o_=vW-e_-s_*t_; o_.y*=o_.y<0.? mix(1.,.52,uSee.w) : 1.; /* 交手時往下多化開一截，腳與地上的提示才看得到 */ fd=max(fd,(1.-smoothstep(.55,1.05,length(o_)))*smoothstep(.95,.86,t_)*(k==0? 1. : uSee.w)); }
 { float l_=length(vW-e_); fd=max(fd,max(1.-smoothstep(.45,1.2,l_),(1.-smoothstep(2.2,4.2,l_))*smoothstep(-.4,.2,vW.y-e_.y)*uSee.w)); } /* 緊貼鏡頭的一律化開；交手時鏡頭鑽到簷下，貼在上方的屋簷會蓋住半個畫面，也要讓 */
 if(vNw.y>.6&&vW.y<max(uHero.y,uSee.w>.01? uSee.y-1.05 : -99.)+.4) fd=0.; ${BOXES} if(fd*uSeeK>${DITHER}) discard; }`;

/** 由剛寫進 Kit 的頂點算出一件道具在自己座標裡的外框；太大的回傳 null，走逐點化開。 */
export function seeBox(pos: Float32Array, from: number, to: number, x: number, z: number, rot: number, min = 0.45): SeeBox | null {
  if (to <= from) return null; const c = Math.cos(rot), s = Math.sin(rot); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = from; i < to; i++) { const dx = pos[i * 3]! - x, dz = pos[i * 3 + 2]! - z, u = dx * c - dz * s, v = dx * s + dz * c, y = pos[i * 3 + 1]!; if (u < x0) x0 = u; if (u > x1) x1 = u; if (v < z0) z0 = v; if (v > z1) z1 = v; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  const hx = (x1 - x0) / 2 + 0.03, hz = (z1 - z0) / 2 + 0.03, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; if (y1 - y0 < min || Math.max(hx, hz) > 4.2 || Math.min(hx, hz) > 1.7) return null;
  return { x: x + cx * c + cz * s, z: z - cx * s + cz * c, c, s, hx, hz, y0: y0 + 0.006, y1: y1 + 0.05, w: 0 }; // 底緣略高於地面：東西淡掉時，腳下的地板不能跟著挖掉
}
const a = new THREE.Vector3(), b = new THREE.Vector3(), best: { q: SeeBox; d: number }[] = [];
/** 每格更新：離視線最近的十件，擋到就淡出，沒擋到就維持完整。 */
export function seeUpdate(boxes: SeeBox[], eye: THREE.Vector3, hero: THREE.Vector3, dt: number) {
  const see = U.uSee.value, A = U.uSeeA.value, B = U.uSeeB.value, Y = U.uSeeY.value, lines = see.w > 0.01 ? 3 : 1; best.length = 0;
  if (U.uSeeK.value > 0.01) for (const q of boxes) {
    if (Math.hypot(q.x - hero.x, q.z - hero.z) > 13 + Math.max(q.hx, q.hz)) { q.w = 0; continue; } let d = 1e9;
    for (let k = 0; k < lines; k++) { a.copy(hero); a.y += 1.0; b.set(see.x, see.y, see.z); if (k === 0) b.copy(a); else if (k === 2) { b.lerp(a, 0.5); b.y -= 0.45; }
      for (let i = 0; i <= 14; i++) { const t = 0.92 * i / 14, px = eye.x + (b.x - eye.x) * t, py = eye.y + (b.y - eye.y) * t, pz = eye.z + (b.z - eye.z) * t, dx = px - q.x, dz = pz - q.z, u = Math.abs(dx * q.c - dz * q.s) - q.hx, v = Math.abs(dx * q.s + dz * q.c) - q.hz, y = Math.max(q.y0 - py, py - q.y1); d = Math.min(d, Math.hypot(Math.max(0, u), Math.max(0, v), Math.max(0, y))); } }
    /* 貼在鏡頭旁邊的高物（告示牌、棚柱）就算沒擋到人，也會佔掉半個畫面 */ const ex = eye.x - q.x, ez = eye.z - q.z; if (q.y1 > eye.y - 0.5 && Math.hypot(Math.max(0, Math.abs(ex * q.c - ez * q.s) - q.hx), Math.max(0, Math.abs(ex * q.s + ez * q.c) - q.hz), Math.max(0, q.y0 - eye.y)) < (q.by ?? 1.5) * (0.6 + 0.4 * see.w)) d = 0;
    const to = d < (q.near ?? 0.42) ? 1 : 0; q.w += (to - q.w) * Math.min(1, dt * 7); if (Math.abs(to - q.w) < 0.01) q.w = to; if (d < 1.4 || q.w > 0) best.push({ q, d });
  }
  best.sort((p, r) => p.d - r.d); const n = (U.uSeeN.value = Math.min(10, best.length)); for (let i = 0; i < n; i++) { const q = best[i]!.q; A[i]!.set(q.x, q.z, q.c, q.s); B[i]!.set(q.hx, q.hz, 0, q.w); Y[i]!.set(q.y0, q.y1); }
}
/** 燈擋在視線上時燈體會淡掉，光暈也要跟著淡，不然空中只剩一團光霧；鏡頭湊到燈旁也一樣。 */
export function seeGlow(x: number, y: number, z: number, eye: THREE.Vector3, hero: THREE.Vector3): number {
  const near = Math.hypot(x - eye.x, y - eye.y, z - eye.z), k = Math.min(1, Math.max(0, (near - 1) / 3.6)), see = U.uSee.value, on = U.uSeeK.value; let g = k * k * (3 - 2 * k); if (on < 0.01) return g; let d = 1e9;
  for (let j = 0; j < (see.w > 0.01 ? 3 : 1); j++) { a.copy(hero); a.y += 1.05; b.set(see.x, see.y, see.z); if (j === 0) b.copy(a); else if (j === 2) { b.lerp(a, 0.5); b.y -= 0.45; } b.sub(eye); const t = Math.min(1, Math.max(0, ((x - eye.x) * b.x + (y - eye.y) * b.y + (z - eye.z) * b.z) / b.lengthSq())); if (t < 0.96) d = Math.min(d, Math.hypot(x - eye.x - b.x * t, y - eye.y - b.y * t, z - eye.z - b.z * t)); }
  const q = Math.min(1, Math.max(0, (d - 0.55) / 0.9)); return g * (1 - on * (1 - q * q * (3 - 2 * q)));
}
