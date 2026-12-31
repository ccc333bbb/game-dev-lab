// 殘影：把某一刻的骨架凍住，照原樣再畫一次，只留墨色輪廓與一層薄薄的風色，從腳往上散掉。
import * as THREE from 'three';
import type { Body } from './body.ts';
import { DRAPE_MAIN, DRAPE_PARS } from './drape.ts';
import { FOG, NOISE, U } from './shared.ts';

const VS = /* glsl */`#include <common>
#include <skinning_pars_vertex>
attribute vec4 color; varying vec4 vC; varying vec2 vT; varying vec3 vW,vE,vNormal; ${DRAPE_PARS}
void main(){
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <defaultnormal_vertex>
 vNormal=normalize(transformedNormal);
#include <begin_vertex>
#include <skinning_vertex>
 ${DRAPE_MAIN}
 vC=color; vT=uv*2.-1.; vec4 w=modelMatrix*vec4(transformed,1.); vW=w.xyz; vec4 m=viewMatrix*w; vE=-m.xyz; gl_Position=projectionMatrix*m; }`;
const FS = /* glsl */`uniform sampler2D tAtlas; uniform vec4 uC; uniform float uT,uFoot,uLamp; varying vec4 vC; varying vec2 vT; varying vec3 vW,vE,vNormal; ${NOISE} ${FOG}
void main(){ float kd=floor(vC.b*255./16.+.01); if((kd==2.||kd==10.)&&vT.x>=0.&&texture2D(tAtlas,vT).a<.42) discard; /* 髮片照原樣鏤空，不然頭上是幾塊板子 */
 float nv=abs(dot(normalize(vNormal),normalize(vE))),h=clamp((vW.y-uFoot)/1.75,0.,1.),n=fbm3(vW.xy*vec2(6.,2.6)+vW.zz*5.);
 float gone=smoothstep(-.10,.16,n*.55+h*.55-uT*1.18+.10), ed=smoothstep(.62,.16,nv), a=(.16+.70*ed)*gone*uC.a*smoothstep(1.5,3.2,length(vE)); /* 貼近鏡頭的影子先化掉，不擋視線 */ if(a<.004) discard;
 vec3 c=mix(uC.rgb*mix(.90,.62,uLamp),vec3(.014,.024,.024),smoothstep(.22,.85,ed)*.90); gl_FragColor=vec4(applyMist(c,vW)*a,a); }`;
interface Shade { m: THREE.SkinnedMesh; sk: THREE.Skeleton; mat: THREE.ShaderMaterial; t: number; dur: number }

export class Ghosts {
  group = new THREE.Group(); private pool: Shade[] = []; /** 收回來的材質：丟掉的話，編好的著色器也跟著沒了，下一次流光得重編。 */ private mats: THREE.ShaderMaterial[] = [];
  /** 留下此刻的樣子。骨架矩陣只抄一次，之後本尊怎麼動都不影響它。 */
  snap(b: Body, c: readonly [number, number, number], al: number, dur: number) {
    const src = b.lod0, sk0 = src.skeleton; let s = this.pool.find(x => x.t >= x.dur && x.m.geometry === src.geometry);
    if (!s) {
      const sk = new THREE.Skeleton(sk0.bones, sk0.boneInverses); sk.update = () => undefined; sk.computeBoneTexture();
      const mat = this.mats.pop() ?? new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation, vertexShader: VS, fragmentShader: FS,
        uniforms: { ...U, tAtlas: { value: null }, uC: { value: new THREE.Vector4() }, uT: { value: 0 }, uFoot: { value: 0 }, uLeg: { value: new Float32Array(24) }, uLegR: { value: null }, uFwd: { value: new THREE.Vector3() }, uSit: { value: 0 }, uRobe: { value: 0 } } as never });
      const m = new THREE.SkinnedMesh(src.geometry, mat); m.skeleton = sk; m.bindMatrix.copy(src.bindMatrix); m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.frustumCulled = false; m.renderOrder = 7; s = { m, sk, mat, t: 9, dur: 0 }; this.pool.push(s); this.group.add(m);
    }
    s.m.matrixWorld.copy(src.matrixWorld); s.m.bindMatrixInverse.copy(src.bindMatrixInverse); sk0.update(); s.sk.boneMatrices!.set(sk0.boneMatrices!); s.sk.boneTexture!.needsUpdate = true;
    const u = s.mat.uniforms; u.tAtlas!.value = b.atlas; u.uLegR!.value = b.cm.legR.value; (u.uC!.value as THREE.Vector4).set(c[0], c[1], c[2], al); (u.uLeg!.value as Float32Array).set(b.cm.leg.value); (u.uFwd!.value as THREE.Vector3).copy(b.cm.fwd.value); u.uFoot!.value = b.root.position.y; u.uT!.value = 0; s.t = 0; s.dur = dur; s.m.visible = true;
  }
  update(dt: number) { for (const s of this.pool) { if (!s.m.visible) continue; s.t += dt; s.mat.uniforms.uT!.value = Math.min(1, s.t / s.dur); if (s.t >= s.dur) s.m.visible = false; } }
  /** 換場景或換衣服時全部收掉。 */
  clear() { for (const s of this.pool) { s.m.removeFromParent(); s.sk.dispose(); this.mats.push(s.mat); } this.pool = []; }
}
