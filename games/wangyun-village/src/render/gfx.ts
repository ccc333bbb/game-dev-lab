// 繪圖引擎：HDR 場景 → 半解析度環境遮蔽＋體積光 → bloom → 色調映射與統一調色。三檔畫質。
import * as THREE from 'three';
import { NOISE, U } from './shared.ts';
import type { Sky } from './sky.ts';

export type Tier = 'low' | 'mid' | 'high';
export interface TierSpec { scale: number; samples: number; ao: number; march: number; bloom: number; shadow: number; shadowFar: number; lights: number; grass: number; aniso: number; drop: number; lod: number; /** 樹換簡模的距離 */ tree: number; /** 最多毛層 */ fur: number; pixel: number }
export const TIERS: Record<Tier, TierSpec> = {
  high: { scale: 1, samples: 4, ao: 12, march: 14, bloom: 5, shadow: 2048, shadowFar: 62, lights: 7, grass: 1, aniso: 8, drop: 0, lod: 26, tree: 26, fur: 10, pixel: 1.5 },
  mid: { scale: 1, samples: 4, ao: 7, march: 0, bloom: 5, shadow: 1536, shadowFar: 46, lights: 5, grass: 0.55, aniso: 4, drop: 0, lod: 18, tree: 21, fur: 6, pixel: 1.15 },
  low: { scale: 0.85, samples: 2, ao: 0, march: 0, bloom: 4, shadow: 1024, shadowFar: 34, lights: 3, grass: 0.22, aniso: 2, drop: 1, lod: 7, tree: 16, fur: 3, pixel: 1 },
};
const VS = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }';
const DEPTH = /* glsl */`uniform sampler2D tDepth; uniform mat4 uInvP,uInvV; uniform vec2 uNF; float lz(float d){ float z=d*2.-1.; return 2.*uNF.x*uNF.y/(uNF.y+uNF.x-z*(uNF.y-uNF.x)); } vec3 vpos(vec2 uv,float d){ vec4 p=uInvP*vec4(uv*2.-1.,d*2.-1.,1.); return p.xyz/p.w; }`;
export class Gfx {
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.15, 420); tier: Tier = 'high'; spec: TierSpec = TIERS.high; sky!: Sky; lampPos = Array.from({ length: 8 }, () => new THREE.Vector4()); lampCol = Array.from({ length: 8 }, () => new THREE.Vector4());
  private rt!: THREE.WebGLRenderTarget; private half!: THREE.WebGLRenderTarget; private half2!: THREE.WebGLRenderTarget; private bl: THREE.WebGLRenderTarget[] = []; private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); private qs = new THREE.Scene(); private qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private mats: Record<string, THREE.ShaderMaterial> = {};
  private tick = 0; flash = 0; hurt = 0; ink = 0; /** 四周收暗、褪色 0..1：決定勝負的那一刻 */ hush = 0; /** 對話景深：對焦距離與強度 0..1 */ focus = 0; dof = 0; private rtD: THREE.WebGLRenderTarget | null = null; w = 0; h = 0; stats = { calls: 0, tris: 0 }; onRender: (() => void)[] = [];
  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, preserveDrawingBuffer: false }); const r = this.renderer; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = false; this.quad.frustumCulled = false; this.qs.add(this.quad);
  }
  setTier(t: Tier) { this.tier = t; this.spec = TIERS[t]; this.mats = {}; const s = this.sky?.sun.shadow; if (s) { s.mapSize.set(this.spec.shadow, this.spec.shadow); s.camera.far = this.spec.shadowFar; s.map?.dispose(); s.map = null; } this.resize(this.w || 1280, this.h || 720, true); }
  /** 尺寸真的變了才重建，回傳有沒有重建：重建會把畫布清空，要接著重畫。 */
  resize(w: number, h: number, force = false): boolean {
    if (!force && w === this.w && h === this.h) return false; this.w = w; this.h = h; const pr = Math.min(window.devicePixelRatio || 1, this.spec.pixel) * this.spec.scale, W = Math.max(8, Math.round(w * pr)), H = Math.max(8, Math.round(h * pr)); this.renderer.setPixelRatio(1); this.renderer.setSize(W, H, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    for (const t of [this.rt, this.half, this.half2, this.rtD, ...this.bl]) t?.dispose(); this.rtD = null; const hf = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter } as const;
    this.rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: this.spec.samples, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.rt.depthTexture = new THREE.DepthTexture(W, H, THREE.UnsignedIntType); this.half = new THREE.WebGLRenderTarget(W >> 1, H >> 1, hf); this.half2 = new THREE.WebGLRenderTarget(W >> 1, H >> 1, hf); this.bl = []; let a = W >> 1, b = H >> 1; for (let i = 0; i < this.spec.bloom; i++) { this.bl.push(new THREE.WebGLRenderTarget(Math.max(2, a), Math.max(2, b), hf)); a >>= 1; b >>= 1; } return true;
  }
  private pass(key: string, frag: string, u: Record<string, unknown>, target: THREE.WebGLRenderTarget | null, blend = false) {
    let m = this.mats[key]; if (!m) { m = this.mats[key] = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: `varying vec2 v; ${frag}`, uniforms: Object.fromEntries(Object.keys(u).map(k => [k, { value: null }])), depthTest: false, depthWrite: false, blending: blend ? THREE.AdditiveBlending : THREE.NoBlending, transparent: blend, toneMapped: false }); }
    for (const k in u) m.uniforms[k]!.value = u[k]; this.quad.material = m; const r = this.renderer; r.setRenderTarget(target); const ac = r.autoClear; r.autoClear = false; r.render(this.qs, this.qc); r.autoClear = ac;
  }
  /** 把一個場景用得到的著色器先交代下去編，連還沒露面、還沒轉到鏡頭裡的也算。只交代、不等：瀏覽器會在背景編，真的畫到時才需要它編完。 */
  compile(q: { scene: THREE.Scene; camera: THREE.Camera } = this) { this.renderer.setRenderTarget(this.rt); this.renderer.compile(q.scene, q.camera); }
  /** plain：影棚模式（裝備欄紙娃娃），換場景與機位、不走體積光與天色。 */
  render(plain?: { scene: THREE.Scene; camera: THREE.PerspectiveCamera; mood: Pick<Sky['mood'], 'lift' | 'gain' | 'exp' | 'sat'> }) {
    const r = this.renderer, S = this.spec, cam = plain?.camera ?? this.camera; r.info.reset(); cam.updateMatrixWorld(); U.uEye.value.setFromMatrixPosition(cam.matrixWorld);
    const sl = this.sky.sun.shadow; sl.autoUpdate = this.tier !== 'low'; if (this.tier === 'low' && (this.tick++ & 1) === 0) sl.needsUpdate = true; r.setRenderTarget(this.rt); r.setClearColor(0x000000, 1); r.clear(); r.render(plain?.scene ?? this.scene, cam); this.stats.calls = r.info.render.calls; this.stats.tris = r.info.render.triangles;
    const D = { tDepth: this.rt.depthTexture, uInvP: cam.projectionMatrixInverse, uInvV: cam.matrixWorld, uNF: new THREE.Vector2(cam.near, cam.far) }, px = new THREE.Vector2(1 / this.rt.width, 1 / this.rt.height), sh = this.sky.sun.shadow as unknown as { map: THREE.WebGLRenderTarget | null; _matrices: THREE.Matrix4[]; _cascadeData: THREE.Vector4[] };
    if (S.ao) {
      const march = S.march && sh.map && !plain ? S.march : 0;
      this.pass('ao' + march, /* glsl */`${DEPTH} uniform float uTime,uLamp,uSunI; uniform mat4 uProj; uniform vec4 uL[8],uC[8]; uniform vec3 uEye,uSunDir,uSunCol; uniform vec4 uFog; ${NOISE}
${march ? 'precision highp sampler2DShadow; uniform sampler2DShadow tSh; uniform mat4 uSM[2]; uniform vec4 uSC[2];' : ''}
float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
#define V v0
void main(){
  ivec2 ds=textureSize(tDepth,0); vec2 e=1./vec2(ds), v0=(floor(v*vec2(ds))+.5)*e; /* 半解析度的取樣點落在兩個像素交界：不對齊像素中心，斜面上會出現一條條直紋 */
  float d=texture2D(tDepth,V).x; vec3 p=vpos(V,min(d,.99999)); float j=ign(gl_FragCoord.xy); float ao=1.;
  if(d<.99999){ vec3 px1=vpos(V+vec2(e.x*2.,0.),texture2D(tDepth,V+vec2(e.x*2.,0.)).x)-p, px2=p-vpos(V-vec2(e.x*2.,0.),texture2D(tDepth,V-vec2(e.x*2.,0.)).x), py1=vpos(V+vec2(0.,e.y*2.),texture2D(tDepth,V+vec2(0.,e.y*2.)).x)-p, py2=p-vpos(V-vec2(0.,e.y*2.),texture2D(tDepth,V-vec2(0.,e.y*2.)).x);
    vec3 dx=abs(px1.z)<abs(px2.z)?px1:px2, dy=abs(py1.z)<abs(py2.z)?py1:py2; vec3 n=normalize(cross(dx,dy)); float R=.75, rs=R*uProj[1][1]*.5/max(-p.z,.3); rs=min(rs,.18); float occ=0.;
    for(int i=0;i<${S.ao};i++){ float f=(float(i)+j)/${S.ao}.; float a=float(i)*2.39996+j*6.283; vec2 o=vec2(cos(a),sin(a))*rs*sqrt(f)*vec2(uProj[0][0]/uProj[1][1],1.); vec2 q=(floor((V+o)*vec2(ds))+.5)*e; vec3 s=vpos(q,texture2D(tDepth,q).x)-p; float l2=dot(s,s); occ+=max(0.,dot(s,n)-.02-.004*-p.z)/(l2+.06)*smoothstep(R*R*2.2,0.,l2)*.5; }
    ao=clamp(1.-occ*${(5.2 / S.ao).toFixed(3)},0.,1.); ao=mix(ao*ao*.5+ao*.5,1.,max(smoothstep(50.,90.,-p.z),.86*smoothstep(11.,34.,-p.z))); /* 遠處已被霧蓋住，暗縫若照樣壓上去會浮在霧前面 */ }
  // 體積：燈籠光暈以解析解積分，日光束沿視線取樣陰影圖
  vec3 w=(uInvV*vec4(p,1.)).xyz, dir=w-uEye; float L=length(dir); dir/=L; L=min(L,70.); vec3 sc=vec3(0.);
  if(uLamp>.02) for(int i=0;i<8;i++){ if(uC[i].w<=0.) continue; vec3 q=uL[i].xyz-uEye; float b=dot(q,dir); float h=sqrt(max(.02,dot(q,q)-b*b)); float I=(atan((L-b)/h)-atan(-b/h))/h; sc+=uC[i].rgb*uC[i].w*I*exp(-h*.9)*.012*uLamp; }
${march ? /* glsl */`  if(uSunI>.05){ float M=min(L,46.), st=M/${march}., a=0.; for(int i=0;i<${march};i++){ float t=(float(i)+j)*st; vec3 q=uEye+dir*t; float vz=t*max(.05,-dot(dir,vec3(uInvV[2])));
      int c=vz<uSC[0].y?0:1; vec4 s=uSM[c]*vec4(q,1.); float lit=vz>uSC[1].y?1.:texture(tSh,vec3(s.xy,s.z-.0008)); float den=exp(-max(q.y-uFog.z,-1.)/uFog.w)*(.5+vn(q.xz*.12+uTime*.03)); a+=lit*den*st; } float g=max(dot(dir,uSunDir),0.); sc+=uSunCol*uSunI*a*uFog.y*(.010+.17*pow(g,5.)); }` : ''}
  gl_FragColor=vec4(sc,ao); }`, { ...D, uTime: U.uTime.value, uLamp: plain ? 0 : U.uLamp.value, uSunI: plain ? 0 : this.sky.sun.intensity, uProj: cam.projectionMatrix, uL: this.lampPos, uC: this.lampCol, uEye: U.uEye.value, uSunDir: U.uSunDir.value, uSunCol: U.uSunCol.value, uFog: U.uFog.value, ...(march ? { tSh: sh.map!.depthTexture, uSM: sh._matrices, uSC: sh._cascadeData } : {}) }, this.half);
      const blur = /* glsl */`${DEPTH} uniform sampler2D tI; uniform vec2 uD; void main(){ float z=lz(texture2D(tDepth,v).x); vec4 s=vec4(0.); float w=0.; for(int i=-3;i<=3;i++){ vec2 q=v+uD*float(i); float zz=lz(texture2D(tDepth,q).x), k=exp(-float(i*i)*.16)*exp(-abs(zz-z)*(6./(1.+z*.25))); s+=texture2D(tI,q)*k; w+=k; } gl_FragColor=s/max(w,1e-4); }`;
      this.pass('bl', blur, { ...D, tI: this.half.texture, uD: new THREE.Vector2(1 / this.half.width, 0) }, this.half2); this.pass('bl', blur, { ...D, tI: this.half2.texture, uD: new THREE.Vector2(0, 1 / this.half.height) }, this.half);
    }
    const AO = S.ao ? 'vec4 a_=texture2D(tA,q); c=c*mix(1.,a_.a,.78)+a_.rgb;' : '';
    this.pass('b0', /* glsl */`uniform sampler2D tC,tA; uniform vec2 uP; vec3 g(vec2 q){ vec3 c=texture2D(tC,q).rgb; ${AO} c=min(c,vec3(9.)); float l=max(max(c.r,c.g),c.b); return c*smoothstep(.85,2.1,l)*.9+c*.035; } void main(){ gl_FragColor=vec4((g(v+uP*vec2(-1.,-1.))+g(v+uP*vec2(1.,-1.))+g(v+uP*vec2(-1.,1.))+g(v+uP))*.25,1.); }`, { tC: this.rt.texture, tA: this.half.texture, uP: px }, this.bl[0]!);
    const dn = 'uniform sampler2D tC; uniform vec2 uP; void main(){ vec3 c=texture2D(tC,v).rgb*.25; c+=(texture2D(tC,v+uP*vec2(-1.,-1.)).rgb+texture2D(tC,v+uP*vec2(1.,-1.)).rgb+texture2D(tC,v+uP*vec2(-1.,1.)).rgb+texture2D(tC,v+uP).rgb)*.1875; gl_FragColor=vec4(c,1.); }';
    for (let i = 1; i < this.bl.length; i++) { const s = this.bl[i - 1]!; this.pass('dn', dn, { tC: s.texture, uP: new THREE.Vector2(1 / s.width, 1 / s.height) }, this.bl[i]!); }
    const upf = 'uniform sampler2D tC; uniform vec2 uP; uniform float uK; void main(){ vec3 c=texture2D(tC,v).rgb*4.; c+=(texture2D(tC,v+uP*vec2(-1.,0.)).rgb+texture2D(tC,v+uP*vec2(1.,0.)).rgb+texture2D(tC,v+uP*vec2(0.,1.)).rgb+texture2D(tC,v+uP*vec2(0.,-1.)).rgb)*2.; c+=texture2D(tC,v+uP).rgb+texture2D(tC,v-uP).rgb+texture2D(tC,v+uP*vec2(1.,-1.)).rgb+texture2D(tC,v+uP*vec2(-1.,1.)).rgb; gl_FragColor=vec4(c*uK/16.,1.); }';
    for (let i = this.bl.length - 1; i > 0; i--) { const s = this.bl[i]!; this.pass('up', upf, { tC: s.texture, uP: new THREE.Vector2(1 / s.width, 1 / s.height), uK: 0.85 }, this.bl[i - 1]!, true); }
    const soft = !plain && S.ao > 0 && this.dof > 0.02; if (soft) {
      this.rtD ??= new THREE.WebGLRenderTarget(this.rt.width, this.rt.height, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
      this.pass('dof', /* glsl */`${DEPTH} uniform sampler2D tC,tA; uniform float uF,uK,uAsp; vec3 g(vec2 q){ vec3 c=texture2D(tC,q).rgb; ${AO} return min(c,vec3(7.)); }
float coc(float z){ float d=z-uF; return d<0.? clamp((-d-.35)/z*1.3,0.,1.) : clamp((d-1.1)/z*1.15,0.,.72); }
void main(){ float z=lz(texture2D(tDepth,v).x), c0=coc(z)*uK; vec3 s=g(v)*.6; float w=.6; for(int i=0;i<30;i++){ float r=sqrt((float(i)+.5)/30.),a=float(i)*2.39996; vec2 q=v+vec2(cos(a)*uAsp,sin(a))*r*.0135; float zq=lz(texture2D(tDepth,q).x), cq=coc(zq)*uK; if(zq>z-.12) cq=min(cq,c0+.02); float k=smoothstep(r-.16,r+.10,cq); if(k>.001){ s+=g(q)*k; w+=k; } } gl_FragColor=vec4(s/w,1.); }`, { ...D, tC: this.rt.texture, tA: this.half.texture, uF: this.focus, uK: this.dof, uAsp: this.rt.height / this.rt.width }, this.rtD);
    }
    const m = plain?.mood ?? this.sky.mood;
    this.pass(soft ? 'finD' : 'fin', /* glsl */`uniform sampler2D tC,tA,tB; uniform vec3 uLift,uGain; uniform float uExp,uSat,uTime,uFlash,uHurt,uInk,uHush; uniform vec2 uP; ${NOISE}
vec3 toe(vec3 x){ // Uchimura：暗部有韌性、亮部柔和收斂
  const float P=1.,a=1.,m=.22,l=.40,c=1.28,b=0.; float l0=((P-m)*l)/a, S0=m+l0, S1=m+a*l0, C2=(a*P)/(P-S1), CP=-C2/P; vec3 w0=1.-smoothstep(0.,m,x), w2=step(m+l0,x), w1=1.-w0-w2; return (m*pow(x/m,vec3(c))+b)*w0+(m+a*(x-m))*w1+(P-(P-S1)*exp(CP*(x-S0)))*w2; }
void main(){ vec2 q=v; vec3 c=texture2D(tC,q).rgb; { /* 遠處瓦壟與葉緣的單點亮斑、黑點：比上下左右四格都亮（暗）好幾倍就取鄰格平均 */ vec3 a=texture2D(tC,q+vec2(uP.x,0.)).rgb,b=texture2D(tC,q-vec2(uP.x,0.)).rgb,d=texture2D(tC,q+vec2(0.,uP.y)).rgb,e_=texture2D(tC,q-vec2(0.,uP.y)).rgb; const vec3 L=vec3(.3,.58,.12); float l=dot(c,L),la=dot(a,L),lb=dot(b,L),ld=dot(d,L),le=dot(e_,L); if(!(l<=max(max(la,lb),max(ld,le))*2.6+.10)||l<min(min(la,lb),min(ld,le))*.35) c=(a+b+d+e_)*.25; } ${soft ? '' : AO} c+=texture2D(tB,v).rgb*.22; c*=uExp; vec2 e=v-.5; float vg=dot(e,e);
  c=toe(max(c,0.)); c=pow(c,vec3(1./2.2)); float l=dot(c,vec3(.3,.58,.12)); c=mix(vec3(l),c,uSat*1.06); c=c*uGain+uLift*(1.-c)*1.6; c=mix(c,c*c*(3.-2.*c),.16);
  c=mix(c,vec3(dot(c,vec3(.3,.58,.12))),uHush*.6*smoothstep(.05,.40,vg)); c*=1.-vg*(.42+uHush*.85); float g=vn(gl_FragCoord.xy*.55+fract(uTime)*37.)-.5; c+=g*.018*(1.-l*.6);
  c=mix(c,vec3(.96,.93,.86),uFlash); c=mix(c,vec3(.42,.06,.04),uHurt*smoothstep(.10,.55,vg)*.75);
  if(uInk>.001){ float n=fbm3(v*vec2(3.2,2.)*2.)*.7+vn(v*22.)*.3; float a=smoothstep(uInk*1.25-.22,uInk*1.25,n+ .12*vg); vec3 paper=vec3(.055,.058,.062); c=mix(paper,c,a); }
  gl_FragColor=vec4(c,1.); }`, { tC: (soft ? this.rtD! : this.rt).texture, tA: this.half.texture, tB: this.bl[0]!.texture, uLift: new THREE.Vector3(...(m.lift as [number, number, number])), uGain: new THREE.Vector3(...(m.gain as [number, number, number])), uExp: m.exp, uSat: m.sat * (plain ? 1 : (this.sky.look.sat ?? 1)), uTime: U.uTime.value, uFlash: plain ? 0 : this.flash, uHurt: plain ? 0 : this.hurt, uInk: plain ? 0 : this.ink, uHush: plain ? 0 : this.hush, uP: px }, null);
  }
}
