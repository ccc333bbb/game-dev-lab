// 裝備欄的即時 3D 紙娃娃：獨立影棚，宣紙背景與遠山淡墨，換裝立即反映；拖曳可轉身。
import * as THREE from 'three';
import type { GameCore } from '../sim/core.ts';
import { type CharLib, Human } from './actors.ts';
import { dressHuman } from './director.ts';
import type { Gfx } from './gfx.ts';
import { NOISE, U } from './shared.ts';

export const DOLL_MOOD = { lift: [0.004, 0.003, 0.0], gain: [1.02, 1.0, 0.97], exp: 1.02, sat: 1.0 };
export class Doll {
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(24, 1, 0.1, 40); human: Human | null = null; private skin = ''; yaw = -0.22; private vyaw = 0; private key = ''; private act = ''; private actT = 0; focus = 'all'; private cy = 0.92; private cd = 5.85; private env: THREE.Texture | null = null; side = -0.02;
  constructor(private gfx: Gfx) {
    const sun = new THREE.DirectionalLight(0xfff2dd, 2.7); sun.position.set(2.6, 4.2, 3.4); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -1.4, right: 1.4, top: 2.2, bottom: -1.2, near: 0.5, far: 12 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; const rim = new THREE.DirectionalLight(0xbcd6de, 1.6); rim.position.set(-3, 2.6, -3.2); const hemi = new THREE.HemisphereLight(0xf4efe4, 0x8d8068, 1.25); this.scene.add(sun, rim, hemi);
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthWrite: false, depthTest: false, uniforms: { uTime: U.uTime, uA: { value: 1.7 } }, vertexShader: 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,.9999,1.); }', fragmentShader: `varying vec2 v; uniform float uTime,uA; ${NOISE}
float hill(float x,float s,float b,float a){ return b+a*(fbm3(vec2(x*s,s*3.))-.5)+a*.35*(fbm3(vec2(x*s*3.7,s))-.5); }
void main(){ vec2 p=vec2(v.x*uA,v.y); vec3 c=vec3(.70,.655,.545); float n=fbm3(p*3.); c*=.90+.18*n; float fb=vn(p*vec2(380.,90.))*.5+vn(p*vec2(70.,420.))*.5; c*=.965+.07*fb;
 for(int i=0;i<4;i++){ float f=float(i); float h=hill(p.x+f*3.1+uTime*.0016*(1.+f),1.15+f*.55,.68-f*.115,.36-f*.03); float d=h-p.y; float wash=smoothstep(0.,.006,d)*exp(-max(d,0.)*(6.5+f*1.6)); c=mix(c,vec3(.115,.13,.135),wash*(.16+.13*f)*(.65+.7*fbm3(p*vec2(5.,14.)+f*7.))); }
 float mist=smoothstep(.30,.02,p.y); c=mix(c,vec3(.72,.68,.58),mist*.72); float r=length((p-vec2(uA*.5,.50))*vec2(1.,1.)); float ring=smoothstep(.016,.0,abs(r-.375+(n-.5)*.02)-.010*smoothstep(-.6,1.,sin(atan(p.y-.5,p.x-uA*.5)+2.3))); float dry=smoothstep(.30,.55,vn(vec2(atan(p.y-.5,p.x-uA*.5)*46.,r*260.))+.25*sin(atan(p.y-.5,p.x-uA*.5)+1.2)); c=mix(c,vec3(.10,.10,.105),ring*dry*.62);
 vec2 e=v-.5; c*=1.-dot(e,e)*.55; gl_FragColor=vec4(c,1.); }` })); bg.frustumCulled = false; bg.renderOrder = -10; this.scene.add(bg); this.bg = bg.material as THREE.ShaderMaterial;
    const fl = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 v; void main(){ v=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec2 v; ${NOISE} void main(){ float r=length(v*vec2(1.,1.25)); float a=smoothstep(1.15,.10,r+(fbm3(v*3.)-.5)*.5)*.62; gl_FragColor=vec4(vec3(.07,.075,.08),a); }` })); fl.position.y = 0.002; this.scene.add(fl);
  }
  private bg: THREE.ShaderMaterial;
  sync(core: GameCore, cl: CharLib) { const e = core.state.equipment, skin = e.body === 'mianpao' ? 'hero_mianpao' : e.body === 'xuanyi' ? 'hero_xuanyi' : 'hero', key = JSON.stringify(e); if (key === this.key) return; const g = cl.have(skin); if (!g || (e.back === 'suoyi' && !cl.have('gear_suoyi')) || (e.head === 'douli' && !cl.have('gear_douli'))) return; const first = !this.key; this.key = key; if (skin !== this.skin) { this.human?.dispose(); this.human = new Human(cl, skin, g); this.skin = skin; this.scene.add(this.human.body.root); } dressHuman(this.human!, cl, e); if (!first) { this.act = 'show'; this.actT = 0; } }
  /** 暖機那次不算「換過裝」，不然第一次打開裝備欄就會擺換裝的架勢。 */
  forget() { this.key = ''; }
  private turn = 0;
  spin(dx: number) { this.vyaw = dx * 9; this.yaw += dx; }
  render(dt: number) {
    const h = this.human; if (!h) return; this.vyaw *= Math.exp(-dt * 4); this.yaw += this.vyaw * dt * 0.4; this.actT += dt; const show = this.act === 'show' && this.actT < 1.5; h.body.leanF = 0; h.armed = 0; h.live({ x: 0, y: 0, z: 0, face: this.yaw + this.turn, vx: 0, vz: 0 }, show ? 'guard' : this.focus === 'hand' ? 'stand' : 'idle', dt, null); h.body.look = this.camera.position; const [ty, td] = this.focus === 'head' || this.focus === 'acc' ? [this.focus === 'head' ? 1.42 : 1.0, 3.6] : this.focus === 'feet' ? [0.5, 4.0] : this.focus === 'hand' ? [1.0, 5.0] : [0.90, 5.85]; const k = Math.min(1, dt * 4); this.turn += ((show ? 0.95 : this.focus === 'hand' ? 0.3 : 0) - this.turn) * k; this.cy += (ty - this.cy) * k; this.cd += (td - this.cd) * k;
    const c = this.camera, a = this.gfx.w / this.gfx.h, wide = a > 1.1; c.aspect = a; c.position.set(0, this.cy + 0.12, wide ? this.cd : this.cd * 2.05); c.lookAt(0, this.cy, 0); if (wide) c.setViewOffset(1000 * a, 1000, this.side * 1000 * a, 0, 1000 * a, 1000); else c.setViewOffset(1000 * a, 1000, 0, 245, 1000 * a, 1000); c.updateProjectionMatrix(); this.bg.uniforms.uA!.value = a; const e = this.gfx.scene.environment; this.scene.environment = this.env = e; this.scene.environmentIntensity = 0.35; U.uFog.value.set(0, 0, 0, 1); U.uWet.value = 0; U.uWind.value.z = 0.35; this.gfx.render({ scene: this.scene, camera: c, mood: DOLL_MOOD });
  }
}
