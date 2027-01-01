// 衣襬貼腿：布料鏈只有八股三節，兩節之間大腿仍會穿出來。這裡在蒙皮之後，把裙、圍裙、垂帶的頂點逐一推到褲腿外側。
import * as THREE from 'three';
import type { Prop } from '../sim/layout.ts';

const logCache = new WeakMap<Prop[], Prop[]>();
/** 取離人最近的倒木軸點。長度、旋向、離地高度同 decor.ts 的 log。 */
export function nearestLog(props: Prop[], ground: (x: number, z: number) => number, x: number, z: number, out: THREE.Vector4) {
  let logs = logCache.get(props);
  if (!logs) { logs = props.filter(p => p.k === 'log'); logCache.set(props, logs); }
  out.set(0, 0, 0, 0);
  let best = 0.9;
  for (const p of logs) {
    const s = p.s ?? 1, l = (typeof p.l === 'number' ? p.l : 2.2) * 0.5 * s;
    const c = Math.cos(p.rot ?? 0), sn = Math.sin(p.rot ?? 0);
    const t = THREE.MathUtils.clamp((x - p.x) * c - (z - p.z) * sn, -l, l);
    const px = p.x + c * t, pz = p.z - sn * t;
    const gap = Math.hypot(x - px, z - pz) - 0.24 * s;
    if (gap >= best) continue;
    best = gap;
    out.set(px, ground(p.x, p.z) + (p.y ?? 0) + 0.2 * s, pz, 0.24 * s);
  }
}


const PANTS = /^(thigh|calf|foot|ball)_/, SK = /^skirt_/;
/** 每個頂點標記：x＝1 裙、2 圍裙、3 垂帶、4 褲與鞋；y＝腰際淡入。另量出褲腿五處半徑（公尺，靜止姿勢）。 */
export function tagLegs(m: THREE.SkinnedMesh): number[] {
  const g = m.geometry; if (g.userData.legR) return g.userData.legR as number[];
  const c = g.getAttribute('color'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight'), p = g.getAttribute('position'), n = p.count, out = new Uint8Array(n * 2), bs = m.skeleton.bones;
  // 骨頭先分好類：一萬多個頂點逐一比對名字，人物第一次走近時畫面會頓一下
  const skirt = bs.map(b => SK.test(b.name)), pants = bs.map(b => PANTS.test(b.name)), thigh = bs.map(b => b.name.startsWith('thigh')), kids = bs.map((b, k) => (thigh[k] || b.name.startsWith('calf') ? bs.find(q => q.name === (thigh[k] ? 'calf' : 'foot') + b.name.slice(-2)) ?? null : null));
  const R = [0.095, 0.085, 0.062, 0.058, 0.048, 0], bins: number[][] = [[], [], [], [], []], q = new THREE.Vector3(), a = new THREE.Vector3(); let skirts = false; const hem = new Float32Array(12).fill(1e9); let cx = 0, cz = 0, cn = 0; /* 十二個方位各自的衣襬高度 */ for (let i = 0; i < n; i += 7) { cx += p.getX(i); cz += p.getZ(i); cn++; } cx /= cn; cz /= cn;
  for (let i = 0; i < n; i++) {
    let sk = 0, best = -1, bw = 0; for (let j = 0; j < 4; j++) { const w = sw.getComponent(i, j); if (!w) continue; const b = si.getComponent(i, j); if (skirt[b]) sk += w; if (w > bw) { bw = w; best = b; } }
    const pal = Math.floor(c.getX(i) * 255 / 16 + 0.01); if (sk > 0.02) { skirts = true; const zh = Math.floor((Math.atan2(p.getX(i) - cx, p.getZ(i) - cz) / 6.28319 + 1) * 12) % 12; if (pal !== 11 && pal !== 8) hem[zh] = Math.min(hem[zh]!, p.getY(i)); out[i * 2] = pal === 11 ? 2 : pal === 8 ? 3 : 1; out[i * 2 + 1] = Math.max(0, Math.min(255, (sk - 0.36) * 2.4 * 255)); continue; }
    if (best < 0 || !pants[best] || pal === 0) continue; out[i * 2] = 4; out[i * 2 + 1] = 255;
    const kid = kids[best], th = thigh[best]; if (!kid || bw < 0.55) continue;
    q.fromBufferAttribute(p as THREE.BufferAttribute, i).applyMatrix4(m.bindMatrix).applyMatrix4(m.skeleton.boneInverses[best]!); a.copy(kid.position); const L2 = a.lengthSq(), t = q.dot(a) / L2, d = q.addScaledVector(a, -t).length(), k = th ? (t < 0.32 ? 0 : t < 0.7 ? 1 : 2) : t < 0.2 ? 2 : t < 0.62 ? 3 : 4; if (t > -0.1 && t < 1) bins[k]!.push(d);
  }
  bins.forEach((b, i) => { if (b.length < 6) return; b.sort((x, y) => x - y); R[i] = b[Math.floor(b.length * 0.86)]!; });
  R[5] = Math.max(...hem); /* 第六格：衣襬最高處，仍是壓縮座標，由 body.ts 還原成公尺 */ g.setAttribute('aLeg', new THREE.BufferAttribute(out, 2)); return (g.userData.legR = skirts ? R : []) as number[];
}
export const DRAPE_PARS = /* glsl */`uniform vec4 uLog; attribute vec2 aLeg; uniform vec3 uLeg[8]; uniform float uLegR[6]; uniform vec3 uFwd; uniform float uSit; uniform float uRobe; attribute vec3 aRobe,aRobeN;
void legPush(inout vec3 wp,inout vec3 nn,vec3 N,vec3 a,vec3 b,float r0,float rm,float r1,float m,float k){
  vec3 ab=b-a; float L2=max(dot(ab,ab),1e-5),t=clamp(dot(wp-a,ab)/L2,0.,1.),R=(t<.5?mix(r0,rm,t*2.):mix(rm,r1,t*2.-1.))+m; vec3 q=wp-a-ab*t,ax=ab*inversesqrt(L2); float d=length(q); if(d>=R) return;
  vec3 e=normalize(N-ax*dot(N,ax)*.8+(aLeg.x>2.5? 0. : .45)*q/max(d,1e-4)); /* 垂帶只往前讓：左右緣各被一條腿推開會撐成一片葉子 */ float qe=dot(q,e),s=-qe+sqrt(max(qe*qe-d*d+R*R,0.)); if(qe<0.) s*=smoothstep(R,R*.62,d); s*=k; wp+=e*s; nn=mix(nn,normalize(q+e*s),clamp(s/.05,0.,1.)*.55); }
/* 腿整條邁出裙外時，上面的推擠找不到它。改從腰的正中往外看：同一高度上腿伸到哪裡，裙就至少要到哪裡；腿以下的布順著垂。 */
float legReach(float r,vec3 w,vec2 c,vec2 u,vec3 a,vec3 b,float ra,float rb){ bool f=a.y<b.y; vec3 lo=f? a : b,hi=f? b : a; float t=clamp((w.y-lo.y)/max(hi.y-lo.y,1e-3),0.,1.),R=mix(f? ra : rb,f? rb : ra,t);
  vec2 o=mix(lo,hi,t).xz-c; float al=dot(o,u),tn=abs(o.x*u.y-o.y*u.x)/R; /* 兩側與上方都要緩緩收掉，不然相鄰的頂點一個推、一個不推，裙邊會撕開 */
  return max(al+R*sqrt(max(1.-tn*tn,0.))+.014-r,0.)*smoothstep(2.6,.9,tn)*smoothstep(0.,.05,al)*smoothstep(.12,0.,w.y-hi.y); }`;
export const DRAPE_MAIN = /* glsl */`if(uRobe>.5&&aLeg.x>.5&&aLeg.x<3.5){ transformed=(bindMatrixInverse*vec4(aRobe,1.)).xyz; /* 近處的人由 robe.ts 解好 */
#ifndef FLAT_SHADED
  vNormal=normalize(mat3(viewMatrix)*aRobeN);
#endif
 } else if(uLegR[0]>0.&&aLeg.x>.5&&aLeg.x<3.5){ vec3 w=(modelMatrix*vec4(transformed,1.)).xyz,N=normalize(mat3(modelMatrix)*objectNormal); vec3 rf=aLeg.x<1.5? vec3(w.x-.5*(uLeg[0].x+uLeg[3].x),0.,w.z-.5*(uLeg[0].z+uLeg[3].z)) : uFwd; float fl=dot(N,rf)<0.? -1. : 1.; N*=fl; if(aLeg.x>2.5) N=uFwd; float fo=aLeg.x<1.5? 1. : fl; vec3 nn=N*fl*fo; float ky=aLeg.y/255.,m=aLeg.x<1.5? .012 : aLeg.x<2.5? .022 : .032;
  if(uSit>0.){ vec3 c=.5*(uLeg[0]+uLeg[3]),kn=.5*(uLeg[1]+uLeg[4]),o=w-c,sd=normalize(vec3(uFwd.z,0.,-uFwd.x)); float s=max(c.y+.05-w.y,0.),Lt=dot(kn-c,uFwd),lat=dot(o,sd),fr=smoothstep(-.03,.10,dot(o,uFwd)+.02*(aLeg.x-1.))*smoothstep(0.,.05,s)*uSit,r=.085+.010*aLeg.x,u=s/max(Lt+.10,.01),e=.10;
    float t=clamp((s-Lt+e*.3)/(e*1.6),0.,1.); vec3 up=vec3(0.,1.,0.),lap=c+uFwd*min(s,Lt+.02)+up*(r-.02*min(u,1.)),dr=kn+uFwd*(r+.012)-up*(max(s-Lt-.06,0.)); vec3 q=mix(lap,dr,t*t*(3.-2.*t))+sd*clamp(lat,-.24,.24)*mix(1.,.94,t); w=mix(w,q,fr); vec3 ln=normalize(mix(up,uFwd,t)+sd*lat*1.6); nn=normalize(mix(nn,ln*fl*fo*(aLeg.x<1.5? fl : 1.),fr*.8));
    vec2 rt=w.xz-modelMatrix[3].xz; float rl=length(rt),k=(1.-fr)*uSit*smoothstep(.50,.42,w.y-modelMatrix[3].y); if(rl<.275&&k>0.) w.xz+=rt/max(rl,1e-3)*(.275-rl)*k; }
  legPush(w,nn,N,uLeg[0],uLeg[1],uLegR[0],uLegR[1],uLegR[2],m,ky); legPush(w,nn,N,uLeg[3],uLeg[4],uLegR[0],uLegR[1],uLegR[2],m,ky); legPush(w,nn,N,uLeg[1],uLeg[2],uLegR[2],uLegR[3],uLegR[4],m,ky); legPush(w,nn,N,uLeg[4],uLeg[5],uLegR[2],uLegR[3],uLegR[4],m,ky);
  if(aLeg.x<1.5&&uLegR[5]<.2){ for(int i=0;i<2;i++){ vec3 a_=uLeg[i*3+2],f_=uLeg[6+i]-a_; legPush(w,nn,N,a_-f_*.42,a_+f_*1.45,.052,.050,.040,.016,ky); } } /* 抬起的鞋跟也要由裙襬包住 */
  if(aLeg.x<1.5&&uSit<.5){ vec2 c=.5*(uLeg[0]+uLeg[3]).xz,o=w.xz-c; float r=length(o); vec2 u=o/max(r,1e-3); float s=0.; for(int i=0;i<2;i++){ vec3 h=uLeg[i*3],k=uLeg[i*3+1],f=uLeg[i*3+2],b=uLeg[6+i]; s=max(s,legReach(r,w,c,u,h,k,uLegR[0],uLegR[2])); s=max(s,legReach(r,w,c,u,k,f,uLegR[2],uLegR[4]+.018)); s=max(s,legReach(r,w,c,u,f-(b-f)*.35,b,.062,.050)); } s=min(s,.24)*ky*(1.-uSit*2.); w.xz+=u*s; nn=normalize(mix(nn,vec3(u.x,.12,u.y),clamp(s*3.,0.,.35))); }
  float gy=modelMatrix[3].y+.012+.010*aLeg.x; if(w.y<gy&&uLeg[0].y-modelMatrix[3].y<.68){ float dn=gy-w.y; vec3 o=vec3(rf.x,0.,rf.z); w.y=gy; float an=atan(o.x,o.z),fo_=sin(an*13.)*.6+sin(an*29.+1.)*.4; w+=normalize(o+1e-4)*min(dn,.5)*(.26+.07*fo_); w.y+=min(dn,.22)*(.20+.16*fo_); nn=normalize(mix(nn,vec3(o.z*cos(an*13.)*1.5,1.,-o.x*cos(an*13.)*1.5)+rf*.6,clamp(dn*9.,0.,.8))); }
  transformed=(bindMatrixInverse*vec4(w,1.)).xyz;
#ifndef FLAT_SHADED
  vNormal=normalize(mat3(viewMatrix)*nn*fo);
#endif
 }
 // 倒木的近側切平面，布料沿同一方向退讓，避免相鄰頂點分到木頭兩側。
 // 在兩種求解之後處理，低畫質不開 CPU 布料也能用。
 if (uLog.w > 0. && aLeg.x > .5 && aLeg.x < 3.5) {
   vec3 w = (modelMatrix * vec4(transformed, 1.)).xyz;
   vec2 dir = modelMatrix[3].xz - uLog.xz;
   dir /= max(length(dir), .0001);
   float h = abs(w.y-uLog.y) / uLog.w;
   float edge = uLog.w * (1.-.32 * smoothstep(.28, 1., h));
   float push = max(0., edge-dot(w.xz-uLog.xz,dir));
   w.xz += dir * push * (1.-smoothstep(1., 1.52, h)) * smoothstep(0., 85., aLeg.y);
   transformed = (bindMatrixInverse * vec4(w,1.)).xyz;
 }`;
/** 褲與鞋在深度上略往後退：殘餘的一兩公分穿插由衣襬蓋住。貼地的鞋底不退，免得陷進地面。 */
export const DRAPE_POST = /* glsl */`if(uLegR[0]>0.&&(aLeg.x>3.5||aLeg.x>1.5)){ float hy=(modelMatrix*vec4(transformed,1.)).y-modelMatrix[3].y,b=aLeg.x<3.5? -.034*aLeg.y/255. : .032*smoothstep(.10,.30,vR.y)+.045*smoothstep(.18,.34,hy)+.10*smoothstep(.16,.08,vR.y)*smoothstep(.10,.20,hy)+min(.36*max(uLegR[5]<.2? smoothstep(uLegR[5]+.03,uLegR[5]+.09,vR.y) : smoothstep(uLegR[5]+.08,uLegR[5]+.26,vR.y),uLegR[5]<.2? smoothstep(.07,.13,hy) : 0.)*(1.-uSit),(uLegR[5]<.2? .75*max(hy-.045,0.) : .45*max(hy-.10,0.))/clamp(-dot(normalize((modelMatrix*vec4(transformed,1.)).xyz-cameraPosition),vec3(0.,1.,0.)),.05,1.)) /* 衣襬以上的褲腿、長裙裡抬起的鞋一律退到布後；倒地時不能退到地面下 */,z=mvPosition.z-b; /* 垂帶略往前、抬起的鞋跟往後，走路時不互相穿插 */ gl_Position.z=(projectionMatrix[2][2]*z+projectionMatrix[3][2])/(-z)*gl_Position.w; }`;
