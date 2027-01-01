// 雨。四樣東西各一次繪製：身邊的細絲、十來公尺外的雨幕、地上濺起的水花、簷口的滴水。
// 線要短、要細、要淡、要多：長而亮的幾根線看起來是鏡頭的刮痕，不是雨。屋簷與亭子底下不下雨。
import * as THREE from 'three';
import { billboard, pt } from './ambient.ts';
import type { Cover } from './kit.ts';
import { U } from './shared.ts';

export interface RainSpec { /** 近處雨絲數 */ n: number; /** 雨幕層數 */ veils: number; /** 同時存在的水花數 */ splash: number; drips: number }
export const RAIN: Record<'high' | 'mid' | 'low', RainSpec> = { high: { n: 5200, veils: 2, splash: 260, drips: 900 }, mid: { n: 3600, veils: 2, splash: 180, drips: 600 }, low: { n: 1500, veils: 1, splash: 90, drips: 260 } };
/** 雨絲被風帶著走的水平速度（乘上風力）與落下的速度，公尺／秒；斜度就是兩者的比，線的方向才和它移動的方向一致。 */
const BLOW = 1.35, FALL = 8.6;
/** 遮雨圖：每格記著頭頂屋簷的高度，沒有屋頂的地方是 −99。 */
export function coverMap(covers: Cover[], cell = 0.3, max = 256): { tex: THREE.DataTexture; r: THREE.Vector4; at: (x: number, z: number) => number } {
  let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const q of covers) { const ex = Math.abs(q.c) * q.w + Math.abs(q.s) * q.d, ez = Math.abs(q.s) * q.w + Math.abs(q.c) * q.d; x0 = Math.min(x0, q.x - ex); x1 = Math.max(x1, q.x + ex); z0 = Math.min(z0, q.z - ez); z1 = Math.max(z1, q.z + ez); }
  if (!covers.length) { x0 = z0 = 0; x1 = z1 = 1; } x0 -= 1; z0 -= 1; x1 += 1; z1 += 1; const W = Math.min(max, Math.ceil((x1 - x0) / cell)), H = Math.min(max, Math.ceil((z1 - z0) / cell)), data = new Float32Array(W * H).fill(-99), px = (x1 - x0) / W, pz = (z1 - z0) / H;
  for (const q of covers) for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const dx = x0 + (i + 0.5) * px - q.x, dz = z0 + (j + 0.5) * pz - q.z; if (Math.abs(dx * q.c - dz * q.s) < q.w - 0.06 && Math.abs(dx * q.s + dz * q.c) < q.d - 0.06) data[j * W + i] = Math.max(data[j * W + i]!, q.y); }
  const tex = new THREE.DataTexture(data, W, H, THREE.RedFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
  return { tex, r: new THREE.Vector4(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0)), at: (x, z) => { const i = Math.floor((x - x0) / px), j = Math.floor((z - z0) / pz); return i < 0 || j < 0 || i >= W || j >= H ? -99 : data[j * W + i]!; } };
}
/** 沿著簷口排滴水的位置：前後簷，歇山與四坡再加兩側；翹角處跟著抬高。 */
export function drips(covers: Cover[], ground: (x: number, z: number) => number, at: (x: number, z: number) => number, gap = 0.42): { x: number; y: number; z: number; g: number }[] {
  const out: { x: number; y: number; z: number; g: number }[] = []; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const q of covers) for (const [side, half, off] of [[0, q.w, q.d], [1, q.w, -q.d], ...(q.hip ? [[2, q.d, q.w], [3, q.d, -q.w]] : [])] as [number, number, number][]) {
    const n = Math.floor(half * 2 / gap); for (let i = 0; i < n; i++) { const a = -half + (i + 0.5 + (rnd() - 0.5) * 0.7) * half * 2 / n, e = Math.min(1, Math.abs(a) / half), t = Math.max(0, Math.min(1, (e - 0.42) / 0.58)), lift = q.up * (t * t * (3 - 2 * t)) ** 1.7, u = side < 2 ? a : off, v = side < 2 ? off : a, x = q.x + u * q.c + v * q.s, z = q.z - u * q.s + v * q.c, y = q.y + lift - 0.04, g = ground(x, z); if (y - g < 1.2 || at(x, z) > y + 0.4) continue; /* 上面還有更高的屋簷，雨到不了這裡 */ out.push({ x, y, z, g }); }
  } return out;
}
/**
 * 把兩端點拉成一條線，回傳 clip 座標。粗細以視角計；細過一個像素時面片仍撐到一個多像素寬、改成變淡（vK），線才不會斷成虛線。
 * 面片邊緣的取樣點會落在面片外，插值出來的 vU.x 可能超過 1：剖面函數不能算出負的透明度，否則白線會鑲一道黑邊，看起來就是刮痕。
 */
const LINE = /* glsl */`uniform float uPx; varying float vK; vec4 line(vec3 a_,vec3 b_,vec2 q,float w){ vec4 A=projectionMatrix*viewMatrix*vec4(a_,1.),B=projectionMatrix*viewMatrix*vec4(b_,1.); vK=0.; if(A.w<.3||B.w<.3) return vec4(2.,2.,2.,1.); float asp=projectionMatrix[1][1]/projectionMatrix[0][0]; vec2 d=normalize((B.xy/B.w-A.xy/A.w)*vec2(asp,1.)+vec2(0.,1e-6)); float want=(w+.0007/A.w)*projectionMatrix[1][1],wide=max(want,uPx*1.6); vK=min(1.,want/wide*1.5); vec4 g=mix(A,B,q.y*.5+.5); g.xy+=vec2(-d.y,d.x)*q.x*wide/vec2(asp,1.)*g.w; return g; }`;
const PROFILE = 'exp(-vU.x*vU.x*3.2)*vK';
/** 雨的顏色跟著霧色走：背後是天就幾乎看不見，背後是暗處才顯出來；燈下的雨是暖的。 */
const TINT = /* glsl */`uniform vec4 uLP[8]; uniform vec4 uLC[8]; vec3 tint(vec3 p){ vec3 L=vec3(0.); for(int i=0;i<8;i++){ vec3 e=uLP[i].xyz-p; L+=uLC[i].rgb*uLC[i].w/(1.+dot(e,e)*1.3); } return uFogCol*1.12+vec3(.020,.022,.024)+min(L*.42,vec3(.55)); }`;

export class Rain {
  group = new THREE.Group(); private own: { dispose(): void }[] = []; private sp: THREE.InstancedBufferAttribute | null = null; private spN = 0; private head = 0; private due = 0; private dr: { x: number; z: number; g: number }[]; private wet: THREE.Object3D[] = []; private cover: ReturnType<typeof coverMap>; private px = { value: 0.002 };
  constructor(covers: Cover[], spec: RainSpec, private ground: (x: number, z: number) => number, private gfx: { lampPos: THREE.Vector4[]; lampCol: THREE.Vector4[]; h: number }) {
    const cov = (this.cover = coverMap(covers)), ex = { uLP: { value: gfx.lampPos }, uLC: { value: gfx.lampCol }, uPx: this.px, uCov: { value: cov.tex }, uCovR: { value: cov.r } }; this.own.push(cov.tex);
    const R = (n: number) => Array.from({ length: n * 4 }, () => Math.random()), add = (m: THREE.Mesh, order: number) => { m.frustumCulled = false; m.renderOrder = order; (m.material as THREE.ShaderMaterial).side = THREE.DoubleSide; this.group.add(m); this.own.push(m.geometry, m.material as THREE.Material); return m; };
    // 近處：拖影長二、三十公分，粗細約一個像素
    add(new THREE.Mesh(billboard(spec.n, { aR: [4, R(spec.n)] }), pt(/* glsl */`attribute vec4 aR; uniform vec3 uEye,uFogCol; uniform float uWet,uBlow; uniform sampler2D uCov; uniform vec4 uCovR; varying vec2 vU; varying float vF; varying vec3 vC; ${LINE} ${TINT}
void main(){ vec3 B=vec3(17.,10.,17.); float r2=fract(aR.x*91.7+aR.z*37.3),fall=${FALL.toFixed(1)}+2.2*aR.w; vec3 q=aR.xyz*B; q.y-=uTime*fall; q.xz+=uWind.xy*uBlow*${BLOW}; vec3 c=uEye-B*vec3(.5,.46,.5),p=c+mod(q-c,B);
  vec3 dir=normalize(vec3(uWind.x*uWind.z*${BLOW},-fall,uWind.y*uWind.z*${BLOW})); float far=length(p.xz-uEye.xz),cov=texture(uCov,(p.xz-uCovR.xy)*uCovR.zw).r;
  gl_Position=line(p,p+dir*(.17+.17*r2),position.xy,.00060); vU=position.xy; vF=step(r2,uWet)*smoothstep(1.1,2.8,far)*smoothstep(8.4,5.6,far)*step(cov,p.y)*(.55+.45*fract(r2*17.)); if(vF<=0.) gl_Position=vec4(2.,2.,2.,1.); vC=tint(p); }`,
      `varying vec2 vU; varying float vF,vK; varying vec3 vC; void main(){ float t=clamp(vU.y*.5+.5,0.,1.); gl_FragColor=vec4(vC,${PROFILE}*smoothstep(0.,.75,t)*smoothstep(1.,.88,t)*vF*.42); }`, { extra: ex })), 12);
    // 遠處：不畫一根一根的線，畫成兩層隨視線走的雨幕
    for (let i = 0; i < spec.veils; i++) { const rad = i ? 17 : 8.5, N = i ? 420 : 250, g = new THREE.CylinderGeometry(rad, rad, 26, 40, 1, true); add(new THREE.Mesh(g, pt(/* glsl */`uniform vec3 uEye; varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*viewMatrix*vec4(uEye+position,1.); }`, /* glsl */`varying vec3 vD; uniform vec4 uWind; uniform float uWet;
void main(){ vec2 h=normalize(vD.xz); float y=vD.y+uEye.y, lean=dot(uWind.xy,vec2(h.y,-h.x))*uWind.z*${(BLOW / FALL).toFixed(3)}; float u=(atan(vD.x,vD.z)/6.28318+y*lean/${(6.28318 * rad).toFixed(2)})*${N}.; float a=0.,pw=fwidth(u),w=max(.075,pw*1.1),kw=.075/w;
  for(int k=0;k<2;k++){ float fk=float(k),c=floor(u+fk*.5),f=fract(u+fk*.5)-.5,s=h21(vec2(c+fk*57.,3.1+${i}.)); float v=y*.62+uTime*(5.3+1.5*s)+s*41.,g=floor(v),t=fract(v),s2=h21(vec2(c*1.7+fk*9.,mod(g,997.)+s*13.)); a+=exp(-pow((f+(s2-.5)*.6)/w,2.)*2.)*smoothstep(0.,.05,t)*smoothstep(.16+.40*s2,.03,t)*step(1.-uWet*.80,fract(s2*7.7)); } a*=kw;
  a*=smoothstep(12.5,6.,abs(vD.y))*${i ? '.36' : '.40'}; if(a<.004) discard; gl_FragColor=vec4(uFogCol*1.10+vec3(.02),a); }`)), 10); }
    // 水花：每一朵濺起幾滴，貼地一圈
    { const n = (this.spN = spec.splash), m = add(new THREE.Mesh(billboard(n, { aS: [4, Array.from({ length: n * 4 }, (_, i) => (i % 4 === 3 ? -99 : 0))] }), pt(/* glsl */`attribute vec4 aS; uniform vec3 uFogCol; varying vec2 vU; varying float vT,vS; varying vec3 vC; ${TINT} void main(){ vS=fract(aS.x*7.13+aS.z*3.71); vT=(uTime-aS.w)/(.20+.10*vS); float s=.040+.045*vS; vec4 v=viewMatrix*vec4(aS.xyz+vec3(0.,s*.72,0.),1.); v.xy+=position.xy*s; gl_Position=vT>1.||vT<0.||-v.z<1.6?vec4(2.,2.,2.,1.):projectionMatrix*v; vU=position.xy; vC=tint(aS.xyz)*1.1; }`,
      /* glsl */`varying vec2 vU; varying float vT,vS; varying vec3 vC; void main(){ float a=0.; /* 濺起來的是幾道往外彎的細線，不是圓點 */ for(int i=0;i<4;i++){ float k=(float(i)-1.5)*.70+(vS-.5)*.6,h0=vT*(1.05+.35*sin(float(i)*2.1+vS*9.)); vec2 d=vec2(sin(k),cos(k)),p0=vec2(0.,-.78)+d*vec2(.9,1.9)*h0-vec2(0.,vT*vT*1.7),p1=p0-d*.34*(1.-vT); vec2 e=p1-p0,q=vU-p0; float t=clamp(dot(q,e)/dot(e,e),0.,1.); a+=smoothstep(.11,.02,length(q-e*t))*(1.-.7*t); } float r=length(vec2(vU.x,(vU.y+.78)*4.)); a=min(a,1.)*.75+smoothstep(.15,.0,abs(r-vT*.95))*.55; a*=(1.-vT)*.55; if(a<.01) discard; gl_FragColor=vec4(vC,a); }`, { extra: ex })), 12); this.sp = m.geometry.getAttribute('aS') as THREE.InstancedBufferAttribute; this.sp.setUsage(THREE.DynamicDrawUsage); this.wet.push(m); }
    // 簷口滴水：雨停了還會再滴一陣
    { const all = drips(covers, ground, cov.at), step = Math.max(1, all.length / spec.drips), d = Array.from({ length: Math.min(all.length, spec.drips) }, (_, i) => all[Math.floor(i * step)]!); this.dr = d; if (d.length) this.wet.push(add(new THREE.Mesh(billboard(d.length, { aD: [4, d.flatMap(q => [q.x, q.y, q.z, q.g])] }), pt(/* glsl */`attribute vec4 aD; uniform vec3 uEye,uFogCol; uniform float uWet; varying vec2 vU; varying float vF; varying vec3 vC; ${LINE} ${TINT} void main(){ float s=h21(aD.xz*3.7),T=.62+1.1*s,t=fract(uTime/T+s*9.)*T,y=aD.y-4.9*t*t,v=9.8*t; vec3 p=vec3(aD.x,y,aD.z); float far=length(aD.xyz-uEye); gl_Position=line(p+vec3(0.,.02+v*.024,0.),p,position.xy,.00078); vU=position.xy; vF=step(aD.w,y)*step(fract(s*31.),uWet*1.05)*smoothstep(24.,12.,far)*smoothstep(.7,1.8,far); if(vF<=0.) gl_Position=vec4(2.,2.,2.,1.); vC=tint(p); }`,
      `varying vec2 vU; varying float vF,vK; varying vec3 vC; void main(){ float t=clamp(vU.y*.5+.5,0.,1.); gl_FragColor=vec4(vC*1.1,${PROFILE}*smoothstep(0.,.6,t)*vF*.6); }`, { extra: ex })), 12)); }
  }
  /** rain：雨勢 0..1。水花散在主角四周，三成落在附近的滴水線下。 */
  update(dt: number, rain: number, hero: THREE.Vector3) {
    const wet = U.uWet.value; this.px.value = 2 / this.gfx.h; for (const o of this.group.children) o.visible = this.wet.includes(o) ? wet > 0.03 : rain > 0.02 && wet > 0.01; if (!this.sp || rain <= 0.02) return;
    this.due += dt * rain * this.spN / 0.26; const near = this.dr.length ? this.dr.filter(q => Math.abs(q.x - hero.x) < 9 && Math.abs(q.z - hero.z) < 9) : [], from = this.head; let n = Math.min(this.spN, Math.floor(this.due)); this.due -= Math.floor(this.due);
    for (; n > 0; n--) { let x: number, z: number, y: number; if (near.length && Math.random() < 0.3) { const q = near[Math.floor(Math.random() * near.length)]!; x = q.x + (Math.random() - 0.5) * 0.14; z = q.z + (Math.random() - 0.5) * 0.14; y = q.g; } else { const a = Math.random() * 6.283, r = 10 * Math.sqrt(Math.random()); x = hero.x + Math.cos(a) * r; z = hero.z + Math.sin(a) * r; y = this.ground(x, z); if (y < -0.5 || this.cover.at(x, z) > y) continue; /* 河面自己有雨圈 */ } this.sp.setXYZW(this.head, x, y + 0.01, z, U.uTime.value - Math.random() * dt); this.head = (this.head + 1) % this.spN; }
    if (this.head !== from) this.sp.needsUpdate = true;
  }
  dispose() { for (const o of this.own) o.dispose(); this.group.removeFromParent(); }
}
