// 全場共用的 uniform 與 GLSL：霧、風、燈光脈動、濕度。所有材質都經過 patch()，天色一變全部同步。
import * as THREE from 'three';

// 點光貼近時不讓亮度衝到無限大：以 1/(d^k+0.8) 取代 1/d^k，爐口與燈籠旁的臉不會燒白。
THREE.ShaderChunk.lights_pars_begin = THREE.ShaderChunk.lights_pars_begin.replace('1.0 / max( pow( lightDistance, decayExponent ), 0.01 )', '1.25 / ( pow( lightDistance, decayExponent ) + 0.8 )');
export const U = {
  uTime: { value: 0 }, uWind: { value: new THREE.Vector4(0.8, 0.6, 1, 0) }, // 風向 xz、強度、陣風相位
  uBlow: { value: 0 },   // 風走過的路（強度對時間累加）：飄落物與雨照它位移。直接拿「強度×總時間」算，風一變整片就橫掃過去
  uSunDir: { value: new THREE.Vector3(0.5, 0.6, 0.4) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
  uFogCol: { value: new THREE.Color(0.7, 0.75, 0.78) }, uFogSun: { value: new THREE.Color(1, 0.85, 0.7) },
  uFog: { value: new THREE.Vector4(0.008, 0.05, 0, 3.5) },   // 遠霧密度、地霧密度、地霧底高、地霧衰減高
  uFogMax: { value: 0.96 }, uLamp: { value: 0 }, uWet: { value: 0 }, uMoss: { value: 0.2 }, uFade: { value: new THREE.Vector4(0, 0, 0, 0) },
  uWin: { value: new THREE.Color(0, 0, 0) }, uEye: { value: new THREE.Vector3() }, uHero: { value: new THREE.Vector3() },
  uSeeK: { value: 0 }, uSeeN: { value: 0 },   // 擋住主角的東西要化開：強度（固定機位與對話時為 0）、整件淡出的道具數
  uSee: { value: new THREE.Vector4(0, 0, 0, 0) },   // 交手時多顧一條到對手的視線：xyz 對手胸口、w 強度
  uRoom: { value: new THREE.Vector4(-99, -99, 99, 99) }, uCut: { value: new THREE.Vector4() },   // 室內四面牆的內緣（西北東南）與各自化開的程度
  uSeeA: { value: Array.from({ length: 10 }, () => new THREE.Vector4()) }, uSeeB: { value: Array.from({ length: 10 }, () => new THREE.Vector4(0, 0, 0, -1)) }, uSeeY: { value: Array.from({ length: 10 }, () => new THREE.Vector2()) },   // 整件淡出的小道具外框，見 see.ts
  uRim: { value: new THREE.Vector4(0.34, 0.52, 0.86, 0) },   // 夜裡替人物勾邊的月光：rgb、w 強度
  uFoes: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -99, 0, 0)) },   // 敵人腳邊的草要伏下去：xyz 位置、w 強度
};
export type Shared = typeof U;

export const NOISE = /* glsl */`
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
float fbm3(vec2 p){ return vn(p)*.55+vn(p*2.17+7.1)*.3+vn(p*4.6+3.7)*.15; }`;
export const FOG = /* glsl */`
uniform vec4 uFog; uniform vec3 uFogCol,uFogSun,uSunDir,uEye; uniform float uFogMax,uTime;
// 高度霧：遠霧均勻、地霧隨高度指數衰減並有緩慢流動的濃淡
float mistAmt(vec3 w){
  vec3 d=w-uEye; float L=length(d), H=uFog.w, a=max(uEye.y-uFog.z,-1.), b=max(w.y-uFog.z,-1.), dy=b-a;
  float ea=exp(-a/H), eb=exp(-b/H), avg=abs(dy)>.02? H*(ea-eb)/dy : ea;
  float patchy=.55+.9*vn(w.xz*.045+vec2(uTime*.018,uTime*.011));
  return min(uFogMax,1.-exp(-L*uFog.x-min(L,140.)*uFog.y*avg*patchy));
}
vec3 mistCol(vec3 dir){ float s=max(dot(dir,uSunDir),0.); return mix(uFogCol,uFogSun,.45*pow(s,4.)+.40*pow(s,18.)); }
vec3 applyMist(vec3 c,vec3 w){ return mix(c,mistCol(normalize(w-uEye)),mistAmt(w)); }`;
export const WIND = /* glsl */`
uniform vec4 uWind;
vec3 windAt(vec3 w,float ph,float amp){
  float g=.55+.45*sin(uWind.w*.7+dot(w.xz,uWind.xy)*.16), t=uWind.w*1.9+ph*6.28+dot(w.xz,uWind.xy)*.55;
  float a=(sin(t)*.5+sin(t*2.3+1.7)*.22+.55)*g*uWind.z*amp; vec2 side=vec2(-uWind.y,uWind.x);
  return vec3(uWind.x*a+side.x*sin(t*1.7)*.18*amp*uWind.z, -abs(a)*.18, uWind.y*a+side.y*sin(t*1.7)*.18*amp*uWind.z);
}`;
type Shader = { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string };
export interface Patch { key: string; uniforms?: Record<string, THREE.IUniform>; vPars?: string; vMain?: string; vSkin?: string; vPost?: string; vNormal?: string; fPars?: string; fMap?: string; fNormal?: string; fRough?: string; fAO?: string; fEmis?: string; fEnd?: string; mist?: boolean }
const used = (s: string) => Object.fromEntries((Object.keys(U) as (keyof Shared)[]).filter(k => new RegExp(`\\b${k}\\b`).test(s)).map(k => [k, U[k] as THREE.IUniform]));
/** 把共用霧與自訂片段插進 three 內建材質。vMain 可改 transformed（本地座標）；片段可用 vW（世界座標）。 */
export function patch<M extends THREE.Material>(mat: M, p: Patch): M {
  mat.onBeforeCompile = (s: Shader) => {
    const dep = s.fragmentShader.includes('packDepthToRGBA') || !!(mat as unknown as { isMeshDepthMaterial?: boolean }).isMeshDepthMaterial;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;\n${NOISE}\n${/windAt/.test(p.vMain ?? '') ? WIND : ''}\n${p.vPars ?? ''}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${p.vNormal ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${p.vMain ?? ''}`)
      .replace('#include <project_vertex>', `${p.vSkin ?? ''}\n#include <project_vertex>\n${p.vPost ?? ''}\n{ vec4 w_=vec4(transformed,1.);\n#ifdef USE_INSTANCING\n w_=instanceMatrix*w_;\n#endif\n vW=(modelMatrix*w_).xyz; }`);
    let f = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;\n${NOISE}\n${p.mist === false || dep ? '' : FOG}\n${p.fPars ?? ''}`);
    const at = (chunk: string, code?: string) => { if (code) f = f.replace(`#include <${chunk}>`, `#include <${chunk}>\n${code}`); };
    at('map_fragment', p.fMap); at('normal_fragment_maps', p.fNormal); at('metalnessmap_fragment', p.fRough); at('aomap_fragment', p.fAO); at('emissivemap_fragment', p.fEmis);
    if (!dep) f = f.replace('#include <opaque_fragment>', `${p.fEnd ?? ''}\n#include <opaque_fragment>\n${p.mist === false ? '' : 'gl_FragColor.rgb=applyMist(gl_FragColor.rgb,vW);'}\ngl_FragColor.rgb=min(max(vec3(0.),gl_FragColor.rgb),vec3(12.)); /* 負值或無效值被泛光一擴散就是一團黑斑，一個像素都不能放出去 */`);
    s.fragmentShader = f; Object.assign(s.uniforms, used(s.vertexShader + f), p.uniforms ?? {});
  };
  mat.customProgramCacheKey = () => p.key; return mat;
}
export const lin = (hex: string | number) => { const c = new THREE.Color(hex as THREE.ColorRepresentation); return [c.r, c.g, c.b] as [number, number, number]; };
