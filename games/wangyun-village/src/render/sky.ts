// 天光：以時辰關鍵幀驅動太陽／月亮、天幕、環境光（PMREM）、霧與調色。天幕同時畫出層層淡墨遠山。
import * as THREE from 'three';
import { SunLight } from 'three/addons/lights/SunLight.js';
import { NOISE, U } from './shared.ts';

export interface Mood { top: number[]; hor: number[]; glow: number[]; sun: number[]; sunI: number; amb: number; fog: number[]; fogSun: number[]; far: number; mist: number; mistH: number; lamp: number; exp: number; sat: number; lift: number[]; gain: number[]; stars: number; hill: number[] }
const c = (h: string) => { const q = new THREE.Color(h); return [q.r, q.g, q.b]; };
const K = (h: number, top: string, hor: string, glow: string, sun: string, sunI: number, amb: number, fog: string, fogSun: string, far: number, mist: number, mistH: number, lamp: number, exp: number, sat: number, lift: number[], gain: number[], stars: number, hill: string): [number, Mood] => [h, { top: c(top), hor: c(hor), glow: c(glow), sun: c(sun), sunI, amb, fog: c(fog), fogSun: c(fogSun), far, mist, mistH, lamp, exp, sat, lift, gain, stars, hill: c(hill) }];
// 時辰, 天頂, 天際, 日暈, 日光, 強度, 環境, 霧色, 向陽霧色, 遠霧, 地霧, 霧高, 燈, 曝光, 飽和, 暗部偏色, 亮部偏色, 星, 遠山
export const KEYS: [number, Mood][] = [
  K(0.0, '#091426', '#1c2e4a', '#4a6284', '#8fb4e8', 1.25, 0.95, '#15233a', '#2a4060', 0.0070, 0.016, 2.6, 1.0, 1.34, 0.96, [0.006, 0.014, 0.032], [0.96, 1.0, 1.10], 1, '#111d30'),
  K(4.6, '#0f1c34', '#30445e', '#6a7a98', '#8fb4e8', 1.1, 0.92, '#223349', '#3c506a', 0.0080, 0.030, 2.8, 1.0, 1.28, 0.95, [0.006, 0.013, 0.030], [0.98, 1.0, 1.08], 0.8, '#1a283a'),
  K(5.7, '#466484', '#b7a59c', '#eeb48a', '#ffc49c', 1.7, 0.85, '#8d979f', '#dcb79a', 0.0095, 0.050, 2.6, 0.8, 1.22, 1.0, [0.006, 0.008, 0.020], [1.03, 0.99, 0.99], 0.15, '#4d5a6c'),
  K(6.6, '#5f8ab0', '#f0d2b0', '#ffd09a', '#ffc88a', 5.2, 0.92, '#b9c4c4', '#ffd9a4', 0.0085, 0.050, 2.3, 0.25, 1.14, 1.04, [0.000, 0.005, 0.014], [1.05, 1.0, 0.94], 0, '#6f858f'),
  K(8.2, '#5a92c2', '#dfe6dc', '#fff0cf', '#ffe2b8', 6.4, 0.92, '#bccdd0', '#ffeac4', 0.0062, 0.026, 2.0, 0, 1.08, 1.06, [0.0, 0.003, 0.009], [1.03, 1.0, 0.96], 0, '#76909a'),
  K(12.0, '#4f8dc8', '#d2e2e6', '#fff8e4', '#fff1d8', 6.8, 0.95, '#bfd2d8', '#eceadb', 0.0046, 0.010, 1.8, 0, 1.03, 1.06, [0.0, 0.002, 0.006], [1.01, 1.0, 0.98], 0, '#7896a2'),
  K(16.0, '#5a90c0', '#e4dcc4', '#ffe9b8', '#ffdca4', 6.2, 0.92, '#c2c9c0', '#fae0ae', 0.0052, 0.013, 2.0, 0, 1.06, 1.06, [0.001, 0.002, 0.008], [1.04, 1.0, 0.94], 0, '#7d9090'),
  K(17.7, '#4a74a8', '#eec294', '#ffb868', '#ffa65c', 5.0, 0.90, '#98a2ae', '#ffbe80', 0.0070, 0.024, 2.4, 0.45, 1.12, 1.08, [0.004, 0.004, 0.018], [1.06, 0.99, 0.92], 0, '#6b7080'),
  K(18.7, '#2c4468', '#b39a90', '#f29a68', '#f0a27a', 1.9, 0.95, '#5c6a7e', '#b8957e', 0.0080, 0.030, 2.6, 0.95, 1.2, 0.86, [0.007, 0.010, 0.022], [1.02, 1.0, 0.98], 0.15, '#424e60'),
  K(19.7, '#12213e', '#3a5074', '#6a7298', '#8fb0e0', 1.0, 0.92, '#22334c', '#3c4c68', 0.0076, 0.022, 2.6, 1.0, 1.3, 0.98, [0.006, 0.013, 0.032], [0.98, 1.0, 1.08], 0.7, '#1b2a44'),
  K(21.5, '#0a1528', '#203350', '#4a6284', '#8fb4e8', 1.2, 0.95, '#16243a', '#2c4260', 0.0070, 0.016, 2.6, 1.0, 1.34, 0.96, [0.006, 0.014, 0.032], [0.96, 1.0, 1.10], 1, '#132034'),
];
export function moodAt(h: number): Mood {
  h = ((h % 24) + 24) % 24; let i = KEYS.length - 1; while (i > 0 && KEYS[i]![0] > h) i--; const [ha, a] = KEYS[i]!, [hb0, b] = KEYS[(i + 1) % KEYS.length]!, hb = i === KEYS.length - 1 ? hb0 + 24 : hb0, t0 = (h - ha) / (hb - ha), t = t0 * t0 * (3 - 2 * t0), out = {} as Record<string, number | number[]>;
  for (const k in a) { const x = a[k as keyof Mood], y = b[k as keyof Mood]; out[k] = typeof x === 'number' ? x + ((y as number) - x) * t : x.map((v, j) => v + ((y as number[])[j]! - v) * t); } return out as unknown as Mood;
}
export interface ZoneLook { mist?: number; far?: number; hills?: number; interior?: boolean; mistY?: number; tint?: number[]; sat?: number; moon?: number }
const FRAG = /* glsl */`
precision highp float; varying vec3 vD; uniform vec3 uTop,uHor,uGlow,uSunDir,uFogCol,uFogSun,uHill,uSunCol; uniform float uStars,uTime,uRain,uHills,uEnv,uIn; ${NOISE}
float ridge(float a,float s,float r){ float v=0.,w=.5,f=s; for(int i=0;i<5;i++){ float n=vn(vec2(a*f+r,r*3.7)); v+=w*(i<2? n:abs(n*2.-1.)); w*=.48; f*=2.07; } return v; }
/** 方位角在正後方由 +π 跳回 −π，靠近時與另一端各半相混，山稜才接得起來。 */
float ridgeW(float a,float s,float r){ float v=ridge(a*1.6,s,r), b=smoothstep(2.3,3.14159,abs(a))*.5; return b>0.?mix(v,ridge((a-sign(a)*6.28319)*1.6,s,r),b):v; }
void main(){
  vec3 d=normalize(vD); float y=d.y, s=max(dot(d,uSunDir),0.); float up=clamp(y,0.,1.);
  vec3 col=mix(uHor,uTop,pow(smoothstep(-.02,.62,y),.62)); float az=atan(d.x,-d.z);
  col+=uGlow*(.30*pow(s,5.)+.55*pow(s,42.))*(1.-uRain)*smoothstep(-.08,.10,y+.05);
  // 淡墨雲：橫向拉長的濃淡
  vec2 q=d.xz/(abs(y)+.22); float cl=fbm3(q*vec2(.55,.9)+uTime*.004)*.65+fbm3(q*2.3-uTime*.006)*.35; float m=smoothstep(.46-.2*uRain,.80-.12*uRain,cl)*smoothstep(.02,.22,y);
  vec3 cc=mix(uHor*1.05,uGlow,.25+.5*pow(s,3.)); col=mix(col,mix(cc,uFogCol*.92,uRain),m*(.55+.3*uRain));
  float disc=smoothstep(.9993,.9997,s)*(1.-m)*(1.-uRain); col+=uSunCol*disc*mix(3.,1.2,uStars)*step(uEnv,.5);
  if(uStars>.01&&uEnv<.5){ vec3 g=d*220.; vec3 id=floor(g); float r=h21(id.xy+id.z*17.3); vec3 f=fract(g)-.5; float st=step(.9965,r)*smoothstep(.32,.0,length(f))*(.6+.4*sin(uTime*2.+r*900.)); col+=vec3(.85,.92,1.)*st*uStars*smoothstep(.05,.3,y)*(1.-m); }
  // 遠山：五層，愈遠愈淡，山腳沒入霧
  if(uHills>0.){ vec3 fogc=mix(uFogCol,uFogSun,.45*pow(s,4.)+.40*pow(s,18.)); for(int i=0;i<5;i++){ float k=float(i), t=1.-k/4.4; float h=(ridgeW(az,1.5+k*.55,k*13.7)*(.36-.040*k)-.055+.012*k)*uHills*(.72+.28*sin(az*2.+k*1.3)); float e=.0022+.0014*t;
      if(y>h+e) continue;
      float a=1.-smoothstep(h-e,h+e,y), foot=smoothstep(-.02,max(-.01,h*.95+.01),y);
      float tex=.88+.24*fbm3(vec2(d.x*26.+d.z*11.+k*9.,y*60.));
      vec3 hc=mix(uHill*tex,fogc,.82*t+.06);
      if(uHills>1.5 && h>.10){
        // 霧散的結局才見到峰壁。從稜線兩側的高差分出向陽坡與背陰面，石脈由頂部往下分岔。
        float side=ridgeW(az-.015,1.5+k*.55,k*13.7)-ridgeW(az+.015,1.5+k*.55,k*13.7);
        vec2 face=vec2(az*28.+k*14.,y*6.);
        float split=fbm3(face+vec2(fbm3(face*.55)*1.7,0.))-.5;
        float sun=dot(vec2(cos(az),sin(az)),uSunDir.xz);
        float lit=smoothstep(-.045,.055,(side+split*.21)*sun);
        float edge=smoothstep(.16,.55,foot)*smoothstep(.10,.30,h);
        vec3 rock=uHill*mix(vec3(.59,.71,.78),vec3(1.30,1.10,.87),lit)*(.96+.36*split);
        hc=mix(hc,mix(rock,fogc,.54*t+.13),edge);
      }
      hc=mix(fogc,hc,foot*.94); col=mix(col,hc,a); } }
  col=mix(col,mix(uFogCol,uFogSun,.45*pow(s,4.)+.40*pow(s,18.)),smoothstep(.045,-.05,y)*(uHills>0.?1.:.6));
  if(uEnv>.5&&y<0.){ col=mix(col,uFogCol*vec3(.34,.33,.27),smoothstep(0.,-.35,y)); }
  if(uIn>.5) col=vec3(.012,.010,.009);
  gl_FragColor=vec4(col,1.);
}`;
export class Sky {
  dome: THREE.Mesh; sun = new SunLight(0xffffff, 3); fill = new THREE.HemisphereLight(0xffffff, 0x445040, 0); mood: Mood = moodAt(8); hour = 8; rain = 0; look: ZoneLook = {};
  private envScene = new THREE.Scene(); private pmrem: THREE.PMREMGenerator; private envRT: THREE.WebGLRenderTarget | null = null; private envKey = ''; private u: Record<string, THREE.IUniform>; private uEnv: Record<string, THREE.IUniform>; sunDir = new THREE.Vector3(); envI = 1;
  constructor(private renderer: THREE.WebGLRenderer, public scene: THREE.Scene) {
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.u = { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGlow: { value: new THREE.Color() }, uHill: { value: new THREE.Color() }, uStars: { value: 0 }, uRain: { value: 0 }, uHills: { value: 1 }, uEnv: { value: 0 }, uIn: { value: 0 }, uTime: U.uTime, uSunDir: U.uSunDir, uSunCol: U.uSunCol, uFogCol: U.uFogCol, uFogSun: U.uFogSun }; this.uEnv = { ...this.u, uEnv: { value: 1 }, uIn: { value: 0 }, uHills: { value: 0 } };
    const mk = (u: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }', fragmentShader: FRAG });
    const g = new THREE.SphereGeometry(1, 48, 24); this.dome = new THREE.Mesh(g, mk(this.u)); this.dome.frustumCulled = false; this.dome.renderOrder = 50; const em = mk(this.uEnv); em.vertexShader = 'varying vec3 vD; void main(){ vD=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }'; this.envScene.add(new THREE.Mesh(g, em));
    this.sun.castShadow = true; const sh = this.sun.shadow; sh.camera.near = 0.5; sh.camera.far = 62; sh.bias = -0.0004; sh.normalBias = 0.035; sh.radius = 1.6; scene.add(this.dome, this.sun, this.fill);
  }
  static dir(h: number, out: THREE.Vector3): boolean { const day = h > 5.4 && h < 18.75; if (day) { const a = (h - 5.4) / 13.35 * Math.PI; out.set(Math.cos(a) * 0.92, Math.sin(a) * 0.80 + 0.055, Math.sin(a) * 0.42 + 0.26).normalize(); } else { const t = h < 12 ? h + 24 : h, a = (t - 18.75) / 10.65 * Math.PI; out.set(Math.cos(a) * 0.62 + 0.18, Math.sin(a) * 0.55 + 0.42, 0.58).normalize(); } return day; }
  set(hour: number, rain: number, look: ZoneLook) {
    this.hour = hour; this.rain = rain; this.look = look; const m = (this.mood = moodAt(hour)), day = Sky.dir(hour, this.sunDir), R = rain, set = (u: { value: THREE.Color }, v: number[]) => u.value.setRGB(v[0]!, v[1]!, v[2]!);
    // 日月交替時光強歸零，避免影子跳動
    const edge = Math.min(Math.abs(hour - 5.4), Math.abs(hour - 18.75)), fadeSun = Math.min(1, edge / 0.28), grey = (a: number[]) => { const l = a[0]! * 0.3 + a[1]! * 0.55 + a[2]! * 0.15; return a.map(v => v + (l * 0.82 - v) * R * 0.72); };
    set(this.u.uTop as never, grey(m.top)); set(this.u.uHor as never, grey(m.hor)); set(this.u.uGlow as never, grey(m.glow)); set(this.u.uHill as never, m.hill); this.u.uStars!.value = m.stars * (1 - R); this.u.uRain!.value = R; this.u.uIn!.value = look.interior ? 1 : 0; this.u.uHills!.value = look.interior ? 0 : (look.hills ?? 1);
    const ti = look.tint ?? [1, 1, 1]; set(U.uFogCol, grey(m.fog).map((v, i) => v * ti[i]!)); set(U.uFogSun, grey(m.fogSun).map((v, i) => v * ti[i]!)); U.uSunDir.value.copy(this.sunDir); set(U.uSunCol, m.sun);
    this.sun.position.copy(this.sunDir); this.sun.color.setRGB(m.sun[0]!, m.sun[1]!, m.sun[2]!); const wild = 1 + ((look.moon ?? 1) - 1) * m.lamp; /* 村外沒有燈，月光要夠看清對手 */ this.sun.intensity = m.sunI * fadeSun * (1 - 0.82 * R) * wild; void day;
    this.sun.shadow.intensity = look.interior ? 1 : 1 - 0.55 * m.lamp; /* 月影淡一點，不然燈光照得到的影子會像一塊橘漬 */ const F = U.uFog.value; F.set(m.far * (look.far ?? 1) * (1 + R * 0.9), m.mist * (look.mist ?? 1) * (1 + R * 0.5), look.mistY ?? -1.2, m.mistH); if (look.interior) F.set(0.002, 0.004, 0, 3);
    U.uLamp.value = Math.max(m.lamp, R * 0.5); const dayK = 1 - m.lamp; if (look.interior) this.mood = { ...m, lift: [0.004, 0.003, 0.004], gain: [1.03, 1, 0.95], exp: 1.12 + 0.14 * m.lamp, sat: 1.02 }; this.envI = look.interior ? 0.07 + 0.43 * dayK : m.amb * wild * (1 + 0.55 * R * dayK); /* 陰雨天沒有日頭，天光反而從四面八方來：上午不該暗成黃昏 */ U.uWin.value.setRGB(0.05 + 1.5 * dayK, 0.07 + 1.5 * dayK, 0.13 + 1.42 * dayK).multiplyScalar(1 - 0.35 * R); if (look.interior) { this.fill.intensity = 0.62 + 0.78 * dayK; this.fill.color.setRGB(0.80 + 0.20 * dayK, 0.76 + 0.17 * dayK, 0.86 - 0.04 * dayK); this.fill.groundColor.setRGB(0.46 + 0.09 * dayK, 0.38 + 0.02 * dayK, 0.36 - 0.09 * dayK); } else { /* 戶外：地面把日光暖暖地彈回背光的牆面 */ this.fill.intensity = (0.10 + 0.62 * dayK) * (1 - 0.1 * R); this.fill.color.setRGB(0.72, 0.84, 1); this.fill.groundColor.setRGB(0.92, 0.74, 0.52); } this.scene.environmentIntensity = this.envI;
    const key = `${Math.round(hour * 5)}|${Math.round(R * 6)}|${look.interior ? 1 : 0}`; if (key !== this.envKey) { this.envKey = key; const old = this.envRT; this.envRT = this.pmrem.fromScene(this.envScene, 0, 0.1, 10); this.scene.environment = this.envRT.texture; old?.dispose(); }
  }
}
