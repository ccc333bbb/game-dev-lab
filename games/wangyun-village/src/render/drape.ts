// 衣襬貼腿：布料鏈只有八股三節，兩節之間大腿仍會穿出來。這裡在蒙皮之後，把裙、圍裙、垂帶的頂點逐一推到褲腿外側。
import * as THREE from 'three';

const PANTS = /^(thigh|calf|foot|ball)_/, SK = /^skirt_/;
/** 每個頂點標記：x＝1 裙、2 圍裙、3 垂帶、4 褲與鞋；y＝腰際淡入。另量出褲腿五處半徑（公尺，靜止姿勢）。 */
export function tagLegs(m: THREE.SkinnedMesh): number[] {
  const g = m.geometry; if (g.userData.legR) return g.userData.legR as number[];
  const c = g.getAttribute('color'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight'), p = g.getAttribute('position'), n = p.count, out = new Uint8Array(n * 2), bs = m.skeleton.bones, names = bs.map(b => b.name), pel = names.indexOf('pelvis');
  const R = [0.095, 0.085, 0.062, 0.058, 0.048], bins: number[][] = [[], [], [], [], []], q = new THREE.Vector3(), a = new THREE.Vector3(); let skirts = false;
  for (let i = 0; i < n; i++) {
    let sk = 0, hip = 0, best = -1, bw = 0; for (let j = 0; j < 4; j++) { const w = sw.getComponent(i, j), b = si.getComponent(i, j); if (!w) continue; if (SK.test(names[b]!)) sk += w; if (b === pel) hip += w; if (w > bw) { bw = w; best = b; } }
    const pal = Math.floor(c.getX(i) * 255 / 16 + 0.01); if (sk > 0.02) { skirts = true; out[i * 2] = pal === 11 ? 2 : pal === 8 ? 3 : 1; out[i * 2 + 1] = Math.max(0, Math.min(255, (sk - 0.36) * 2.4 * 255)); continue; }
    if (best < 0 || !PANTS.test(names[best]!) || pal === 0) continue; out[i * 2] = 4; out[i * 2 + 1] = 255;
    const nm = names[best]!, th = nm.startsWith('thigh'), kid = th || nm.startsWith('calf') ? bs.find(b => b.name === (th ? 'calf' : 'foot') + nm.slice(-2)) : null; if (!kid || bw < 0.55) continue;
    q.fromBufferAttribute(p as THREE.BufferAttribute, i).applyMatrix4(m.bindMatrix).applyMatrix4(m.skeleton.boneInverses[best]!); a.copy(kid.position); const L2 = a.lengthSq(), t = q.dot(a) / L2, d = q.addScaledVector(a, -t).length(), k = th ? (t < 0.32 ? 0 : t < 0.7 ? 1 : 2) : t < 0.2 ? 2 : t < 0.62 ? 3 : 4; if (t > -0.1 && t < 1) bins[k]!.push(d);
  }
  bins.forEach((b, i) => { if (b.length < 6) return; b.sort((x, y) => x - y); R[i] = b[Math.floor(b.length * 0.86)]!; });
  g.setAttribute('aLeg', new THREE.BufferAttribute(out, 2)); return (g.userData.legR = skirts ? R : []) as number[];
}
export const DRAPE_PARS = /* glsl */`attribute vec2 aLeg; uniform vec3 uLeg[6]; uniform float uLegR[5]; uniform vec3 uFwd; uniform float uSit;
void legPush(inout vec3 wp,inout vec3 nn,vec3 N,vec3 a,vec3 b,float r0,float rm,float r1,float m,float k){
  vec3 ab=b-a; float L2=max(dot(ab,ab),1e-5),t=clamp(dot(wp-a,ab)/L2,0.,1.),R=(t<.5?mix(r0,rm,t*2.):mix(rm,r1,t*2.-1.))+m; vec3 q=wp-a-ab*t,ax=ab*inversesqrt(L2); float d=length(q); if(d>=R) return;
  vec3 e=normalize(N-ax*dot(N,ax)*.8+(aLeg.x>2.5? 0. : .45)*q/max(d,1e-4)); /* 垂帶只往前讓：左右緣各被一條腿推開會撐成一片葉子 */ float qe=dot(q,e),s=-qe+sqrt(max(qe*qe-d*d+R*R,0.)); if(qe<0.) s*=smoothstep(R,R*.62,d); s*=k; wp+=e*s; nn=mix(nn,normalize(q+e*s),clamp(s/.05,0.,1.)*.55); }`;
export const DRAPE_MAIN = /* glsl */`if(uLegR[0]>0.&&aLeg.x>.5&&aLeg.x<3.5){ vec3 w=(modelMatrix*vec4(transformed,1.)).xyz,N=normalize(mat3(modelMatrix)*objectNormal); vec3 rf=aLeg.x<1.5? vec3(w.x-.5*(uLeg[0].x+uLeg[3].x),0.,w.z-.5*(uLeg[0].z+uLeg[3].z)) : uFwd; float fl=dot(N,rf)<0.? -1. : 1.; N*=fl; if(aLeg.x>2.5) N=uFwd; float fo=aLeg.x<1.5? 1. : fl; vec3 nn=N*fl*fo; float ky=aLeg.y/255.,m=aLeg.x<1.5? .012 : aLeg.x<2.5? .022 : .032;
  if(uSit>0.){ vec3 c=.5*(uLeg[0]+uLeg[3]),kn=.5*(uLeg[1]+uLeg[4]),o=w-c,sd=normalize(vec3(uFwd.z,0.,-uFwd.x)); float s=max(c.y+.05-w.y,0.),Lt=dot(kn-c,uFwd),lat=dot(o,sd),fr=smoothstep(-.03,.10,dot(o,uFwd)+.02*(aLeg.x-1.))*smoothstep(0.,.05,s)*uSit,r=.085+.010*aLeg.x,u=s/max(Lt+.10,.01),e=.10;
    float t=clamp((s-Lt+e*.3)/(e*1.6),0.,1.); vec3 up=vec3(0.,1.,0.),lap=c+uFwd*min(s,Lt+.02)+up*(r-.02*min(u,1.)),dr=kn+uFwd*(r+.012)-up*(max(s-Lt-.06,0.)); vec3 q=mix(lap,dr,t*t*(3.-2.*t))+sd*clamp(lat,-.24,.24)*mix(1.,.94,t); w=mix(w,q,fr); vec3 ln=normalize(mix(up,uFwd,t)+sd*lat*1.6); nn=normalize(mix(nn,ln*fl*fo*(aLeg.x<1.5? fl : 1.),fr*.8));
    vec2 rt=w.xz-modelMatrix[3].xz; float rl=length(rt),k=(1.-fr)*uSit*smoothstep(.50,.42,w.y-modelMatrix[3].y); if(rl<.275&&k>0.) w.xz+=rt/max(rl,1e-3)*(.275-rl)*k; }
  legPush(w,nn,N,uLeg[0],uLeg[1],uLegR[0],uLegR[1],uLegR[2],m,ky); legPush(w,nn,N,uLeg[3],uLeg[4],uLegR[0],uLegR[1],uLegR[2],m,ky); legPush(w,nn,N,uLeg[1],uLeg[2],uLegR[2],uLegR[3],uLegR[4],m,ky); legPush(w,nn,N,uLeg[4],uLeg[5],uLegR[2],uLegR[3],uLegR[4],m,ky);
  float gy=modelMatrix[3].y+.012+.010*aLeg.x; if(w.y<gy&&uLeg[0].y-modelMatrix[3].y<.68){ float dn=gy-w.y; vec3 o=vec3(rf.x,0.,rf.z); w.y=gy; float an=atan(o.x,o.z),fo_=sin(an*13.)*.6+sin(an*29.+1.)*.4; w+=normalize(o+1e-4)*min(dn,.5)*(.26+.07*fo_); w.y+=min(dn,.22)*(.20+.16*fo_); nn=normalize(mix(nn,vec3(o.z*cos(an*13.)*1.5,1.,-o.x*cos(an*13.)*1.5)+rf*.6,clamp(dn*9.,0.,.8))); }
  transformed=(bindMatrixInverse*vec4(w,1.)).xyz;
#ifndef FLAT_SHADED
  vNormal=normalize(mat3(viewMatrix)*nn*fo);
#endif
 }`;
/** 褲與鞋在深度上略往後退：殘餘的一兩公分穿插由衣襬蓋住。貼地的鞋底不退，免得陷進地面。 */
export const DRAPE_POST = /* glsl */`if(uLegR[0]>0.&&(aLeg.x>3.5||aLeg.x>1.5)){ float hy=(modelMatrix*vec4(transformed,1.)).y-modelMatrix[3].y,b=aLeg.x<3.5? -.034*aLeg.y/255. : .032*smoothstep(.10,.30,vR.y)+.045*smoothstep(.18,.34,hy)+.10*smoothstep(.16,.08,vR.y)*smoothstep(.10,.20,hy),z=mvPosition.z-b; /* 垂帶略往前、抬起的鞋跟往後，走路時不互相穿插 */ gl_Position.z=(projectionMatrix[2][2]*z+projectionMatrix[3][2])/(-z)*gl_Position.w; }`;
