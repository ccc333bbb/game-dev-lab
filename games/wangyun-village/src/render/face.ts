// 工筆肖像。基模雕的是年齡與體格，這一層用眼骨定位，同一組數字也能套用換裝模型。
// 造型單位為毫米（以瞳距 62 mm 計），表情維持原來的眨眼、說話與轉頭骨架。
import { Vector3, type SkinnedMesh, type Vector4 } from 'three';

// 下顎兩側收放、下巴長短、顴骨高低、鼻樑前伸、外眼角上揚、眼裂收窄、嘴角上提。
// 最後三欄是工筆的眉勢、眉厚、局部筆觸，交給著色器，避免把皮膚色差烘死在光影裡。
type Face = readonly [jaw: number, chin: number, cheek: number, bridge: number, cant: number,
  narrow: number, smile: number, brow: number, weight: number, detail: number];
const portraits: Record<string, Face> = {
  hero:      [ 3, -3,  2,  3,  1,  .25,  2,  -.6, .94, 1],
  gu:        [ 7,  3,  4,  5,  1,  .04, -1,   .4, 1.2, 2],
  scholar:   [-4, -2, -1,  1, -1,  .07,  2, -1.3, .72, 0],
  peddler:   [-3,  4,  4,  7,  2,  .08,  4,   .7, .88, 0],
  lu:        [ 3, -2,  1,  2,  2,   .2,  0,  1.1, 1.2, 3],
  girl:      [ 1, -1, -2, -2, -1,  .28,  3,  -.2, 1.1, 0],
  shiliu:    [ 6, -1,  0,  1,  1,  .12, -1,   .7, 1.4, 4],
  water:     [ 6, -1,  1, -1,  1,  .16,  4,   .5, 1.3, 0],
  innkeeper: [ 4, -4, -3, -3, -1,  .04,  4,  -.5, .88, 0],
  smith:     [ 1,  1,  3,  2, -1,  .03,  0,  -.2, 1.2, 4],
  achui:     [ 4, -4, -2, -2, -2,  .06,  4, -1.2, 1.1, 4],
  shigan:    [ 7,  2,  4, -2,  2,   .1, -1,  1.1, 1.3, 0],
  shitou:    [ 5,  4,  2,  3,  0,    0,  1,    0,   1, 5],
  fubo:      [ 4, -2,  2,  2, -2,  .04,  3,  -.7, 1.1, 5],
  doctor:    [-4,  3,  2,  4,  0,  .04,  0,   .2, .78, 5],
  chess:     [-3,  1,  4,  5,  1,  .06,  2,   .6, 1.1, 5],
  wang:      [ 4, -3, -2, -3, -2,  .03,  4,  -.7, 1.1, 5],
  zaopo:     [ 4,  0, -1,  2, -1,  .02,  3,   .4, .78, 5],
  douzi:     [ 4, -4, -3, -3,  0,  .13,  2,  -.3, .84, 4],
  farmer:    [ 2,  2,  4, -2, -2,  .04, -1,    0, 1.2, 5],
  blade:     [ 6,  3, -2,  3,  1,  .06, -1,   .5, 1.2, 0],
  archer:    [ 3,  1, -1,  4,  1,  .09,  1,   .3, .74, 0],
};
export function portrait(id: string): Face | undefined { return portraits[id.replace(/^hero_.+/, 'hero')]; }

export function brush(f?: Face) {
  return f ? new Vector3(f[7], f[8], f[9]) : new Vector3(0, 1, 0);
}

const bell = (x: number, radius: number) => {
  const k = Math.max(0, 1 - x * x / (radius * radius));
  return k * k;
};
function sculpt(out: Vector3, f: Face, x: number, y: number, z: number) {
  const [jaw, chin, cheek, bridge, cant, narrow, smile] = f;
  const side = Math.abs(x), eye = side - 31;
  // 後腦和頸肩不動，鬢髮、鬍鬚、眼線與貼著它們的皮膚一起移動，避免接縫。
  const front = bell(Math.min(0, z + 16), 48) * bell(Math.max(0, side - 70), 22);
  const mandible = bell(y + 88, 58) * bell(side - 51, 47);
  const malar = bell(y + 30, 41) * bell(side - 48, 43);
  const point = bell(y + 110, 42) * bell(x, 52);
  const lid = bell(eye, 30) * bell(y, 23);
  const corner = bell(Math.abs(eye) - 14, 11) * bell(y, 14);
  const ridge = bell(x, 22) * bell(y + 33, 47);
  const mouth = bell(side - 24, 24) * bell(y + 74, 33);
  return out.set(
    x + front * Math.sign(x) * (jaw * mandible + cheek * .64 * malar + smile * .44 * mouth - corner * eye * .082),
    y + front * (-chin * point + smile * mouth + lid * (cant * eye / 9 - narrow * y) - corner * y * .26),
    z + front * (bridge * ridge + cheek * .75 * malar + jaw * .2 * point + lid * 1.55),
  );
}

const done = new WeakSet<object>();
/** 兩階細節、重複出場的同一人與紙娃娃共用頂點。只在第一次建立時雕一次。 */
export function sculptFace(m: SkinnedMesh, f: Face, dq: Vector4) {
  const { position: pos, normal, color, uv } = m.geometry.attributes;
  if (done.has(pos)) return;
  const l = m.skeleton.getBoneByName('eye_l'), r = m.skeleton.getBoneByName('eye_r');
  if (!l || !r) return;
  const left = new Vector3().setFromMatrixPosition(l.matrixWorld);
  const right = new Vector3().setFromMatrixPosition(r.matrixWorld);
  const scale = 62 / left.distanceTo(right);
  const origin = left.lerp(right, .5).sub(new Vector3(dq.x, dq.y, dq.z)).divideScalar(dq.w);
  const k = scale * dq.w;
  const iris = f === portraits.lu || f === portraits.shiliu ? 1.22 : 1.12;
  const spread = (u: number) => Math.max(-.24, Math.min(.24, u * iris));
  const v = new Vector3(), p = new Vector3(), n = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    const y = (pos.getY(i) - origin.y) * k;
    if (y > 23 || y < -300) continue;
    const x = (pos.getX(i) - origin.x) * k, z = (pos.getZ(i) - origin.z) * k;
    if (z < -64 || Math.abs(x) > 92) continue;
    const kind = Math.floor(color.getZ(i) * 255 / 16);
    const beard = kind === 2 && z > -10 && y < -35;
    if (y < -152 && !beard) continue;
    if (kind === 5) {
      // 眼球保持圓形，沿眼骨內收半毫米，視線轉動時不會擠穿上眼瞼。
      p.set(x, y, z).lerp(v.set(Math.sign(x) * 31, 0, 0), .025);
      // 圖集裡第一顆虹膜的中心是 (1.25/4, 1.25/2)，壓縮後 UV 落在 [0.5, 1]。
      // 眼白留出呼吸，取樣始終落在該格，避免眼球轉動時串色。
      uv.setXY(i, .5 + (1.25 + spread((uv.getX(i) - .5) * 8 - 1.25)) / 8,
        .5 + (1.25 + spread((uv.getY(i) - .5) * 4 - 1.25)) / 4);
      // 同一張圖集另有冷灰虹膜，給劍塚的守劍人。
      if (f === portraits.lu) uv.setX(i, uv.getX(i) + 1 / 16);
    } else {
      // 白髮不能連睫毛一起染白。
      const lash = kind === 6 && Math.abs(y) < 18 && z > 0;
      if (lash) color.setX(i, (9 * 16 + 8) / 255);
      sculpt(p, f, x, y, z);
      // 用變形後的兩條切線還原法線，保留基模手修過的平滑面，眼球則維持原法線。
      n.fromBufferAttribute(normal, i).normalize();
      a.set(0, 1, 0);
      if (Math.abs(n.y) > .9) a.set(1, 0, 0);
      a.cross(n).normalize().multiplyScalar(.05);
      b.crossVectors(n, a);
      sculpt(c, f, x + a.x, y + a.y, z + a.z).sub(p);
      sculpt(v, f, x + b.x, y + b.y, z + b.z).sub(p);
      n.crossVectors(c, v).normalize();
      normal.setXYZ(i, n.x, n.y, n.z);
      if (lash) p.z -= 1.75; // 低面數的眼線收進瞼緣，避免上瞼留兩道斷線。
    }
    // 下頜與頸部是兩塊獨立簡化的皮膚；頸口往頭裡搭一點，避免背光時下巴透出亮縫。
    if (kind === 0 && uv.getX(i) < .5) p.y += 5 * bell(y + 106, 43);
    if (beard) {
      // 鬚根隨面部，鬚尖才分開。石敢寬長，鐵匠短窄，掌櫃留一抹翹鬚。
      const tip = Math.min(1, Math.max(0, (-y - 118) / 50));
      p.z += 1.7 * bell(y + 78, 48);
      if (f === portraits.shigan) p.x *= 1 + .65 * tip;
      if (f === portraits.smith) p.y += 24 * tip;
      if (f === portraits.innkeeper) p.y += 8 * bell(Math.abs(x) - 28, 22) * bell(y + 82, 26);
    }
    p.divideScalar(k).add(origin);
    pos.setXYZ(i, p.x, p.y, p.z);
  }
  done.add(pos);
}

// 圖集位置見 tools/assets/chars/paint_faces.py。筆觸跟 UV 走，低細節與動態表情不會漂移。
export const PORTRAIT_INK = /* glsl */`
uniform vec3 uPortrait;
vec4 facialInk(vec2 uv0) {
  vec2 tile=vec2(4.,2.);
  vec2 p=fract(uv0*tile), q=p-.5;
  float side=abs(q.x), mark=uPortrait.z;
  // 依骨相收放眉峰，把原圖鼻翼上的淡墨移回鼻底。
  float brow=1.-smoothstep(.035,.095,abs(p.y-.30));
  float tilt=uPortrait.x*clamp(side-.16,-.105,.13)*.235;
  float dy=brow*(tilt+(p.y-.30)*(1./uPortrait.y-1.));
  dy+=.029*(1.-smoothstep(.05,.105,side))*(1.-smoothstep(.025,.09,abs(p.y-.58)));
  vec4 t=texture2D(tAtlas,uv0+vec2(0.,dy)/tile);
  vec2 cheek=(abs(q)-vec2(.225,.045))*vec2(1.,1.45);
  float blush=.18*(1.-smoothstep(.015,.142,length(cheek)));
  t=mix(t,vec4(.68,.135,.084,.54),blush);
  if (mark==1.) { // 舊傷截斷一側眉尾
    float d=abs(q.x-.196+(p.y-.29)*.42);
    t.a*=1.-.95*(1.-smoothstep(.006,.011,d))*brow;
  } else if (mark==2.) { // 頰上的斜痕
    float h=clamp((p.y-.475)/.16,0.,1.);
    float d=q.x-.31+h*.139;
    float w=sin(h*3.14159);
    t=mix(t,vec4(.34,.105,.065,.7),w*(1.-smoothstep(.003,.013,abs(d))));
    t=mix(t,vec4(.92,.61,.38,.8),w*(1.-smoothstep(.002,.007,abs(d-.006))));
  } else if (mark==3.) { // 眼下一點痣
    t=mix(t,vec4(.034,.012,.009,.93),1.-smoothstep(.005,.009,length((p-vec2(.72,.485))*vec2(1.,1.1))));
  } else if (mark==4.) { // 日曬細斑
    vec2 a=p*43.;
    vec2 offset=vec2(vn(floor(a)*8.),vn(floor(a)*7.1));
    float d=length(fract(a)-.5-(offset-.5)*.62);
    float k=1.-smoothstep(.06,.12,length((abs(q)-vec2(.195,.037))*vec2(1.,1.65)));
    t=mix(t,vec4(.20,.064,.026,.65),k*smoothstep(.36,.86,vn(floor(a)*3.))*(1.-smoothstep(.045,.20,d)));
  } else if (mark==5.) {
    t.a=min(1.,t.a*1.38);
  }
  return t;
}`;
