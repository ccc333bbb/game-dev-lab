// 可拾取物的外形。與場景同一套材質；草藥、茶青用植被模型。
import * as THREE from 'three';
import { Kit, S } from './kit.ts';
import type { Lib } from './zoneview.ts';

const cache = new Map<string, THREE.BufferGeometry>();
const kit = (k: string, f: (q: Kit) => void) => { let g = cache.get(k); if (!g) { const q = new Kit(); q.seed = 71; f(q); g = q.build(); cache.set(k, g); } return g; };
const clothMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9 });
/** 燕子紙鳶：竹骨、紙面、墨線與雙尾。 */
export function kite(): THREE.Object3D {
  const pos: number[] = [], col: number[] = [], id: number[] = []; const C = (h: string) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, ink = C('#2a2f38'), pap = C('#d9cfb6'), red = C('#a8412f'); const poly = (p: [number, number][], c: number[], z: number) => { const s = pos.length / 3; for (const [x, y] of p) { pos.push(x, y, z + 0.10 * x * x); col.push(...c); } for (let i = 1; i + 1 < p.length; i++) id.push(s, s + i, s + i + 1); };
  for (const m of [1, -1]) { poly([[0, 0.02], [m * 0.16, 0.10], [m * 0.36, 0.13], [m * 0.56, 0.05], [m * 0.44, -0.02], [m * 0.24, -0.05], [0, -0.10]], ink, 0); poly([[m * 0.10, 0.04], [m * 0.30, 0.09], [m * 0.44, 0.05], [m * 0.28, 0.0], [m * 0.10, -0.03]], pap, 0.004); poly([[m * 0.02, -0.20], [m * 0.07, -0.22], [m * 0.17, -0.52], [m * 0.11, -0.50]], ink, 0); poly([[m * 0.22, 0.055], [m * 0.30, 0.07], [m * 0.28, 0.025]], red, 0.008); } poly([[-0.07, 0.10], [0.07, 0.10], [0.09, -0.02], [0.05, -0.24], [-0.05, -0.24], [-0.09, -0.02]], pap, 0.006); poly([[-0.06, 0.09], [0, 0.17], [0.06, 0.09]], ink, 0.007); poly([[-0.05, -0.05], [0.05, -0.05], [0, -0.14]], red, 0.010);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(id); g.computeVertexNormals(); const m = new THREE.Mesh(g, clothMat); m.castShadow = true; return m;
}
export function pickupMesh(look: string, lib: Lib, _held: THREE.Material): THREE.Object3D {
  const o = new THREE.Group(), plant = (sp: string, s: number, y = 0) => { const q = lib.species[sp]!; if (q.leaf) { const m = new THREE.Mesh(q.leaf, lib.leaf.leaf); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = lib.leaf.depth; m.scale.setScalar(s); m.position.y = y; o.add(m); } }, solid = (k: string, f: (q: Kit) => void) => { const m = new THREE.Mesh(kit(k, f), lib.tile); m.castShadow = m.receiveShadow = true; o.add(m); };
  if (look === 'herb') { plant('fern', 0.55); plant('flower', 0.95); } else if (look === 'tea') { plant('tea', 0.55); o.userData.h = 0.35; }
  else if (look === 'bamboo') solid('bamboo', q => { for (let i = 0; i < 5; i++) q.in((i - 2) * 0.055, 0.05 + (i % 2) * 0.035, 0, 0.12 * (i - 2), () => q.tube([[0, 0, -0.75], [0, 0.01, 0], [0, 0, 0.75]], 0.022, 8, S('bamboo', '#93a35e'))); q.in(0, 0.06, 0.2, 0, () => q.box(0, 0, 0, 0.34, 0.09, 0.03, S('sack', '#8a6a44'))); });
  else if (look === 'ore') solid('ore', q => { const k = Object.keys(lib.rocks); for (let i = 0; i < 3; i++) q.in([0, 0.21, -0.17][i]!, -0.03, [0, 0.12, 0.16][i]!, i * 2.1, () => q.mesh(lib.rocks[k[i % k.length]!]!, S('iron', ['#5a5450', '#6b5648', '#4c4a4a'][i]!, { tri: true, wear: 1.6 })), 0, 0, [0.30, 0.17, 0.15][i]!); });
  else if (look === 'chisel') { solid('chisel', q => { const ir = S('iron', '#8d9296', { wear: 0.6 }); q.in(0, 0.075, 0, 0.5, () => { q.lathe([[0.001, -0.25], [0.011, -0.24], [0.015, -0.1], [0.019, 0.1], [0.026, 0.13], [0.022, 0.165], [0.001, 0.17]], 9, ir); }, Math.PI / 2 - 0.14); for (let i = 0; i < 5; i++) q.in(Math.sin(i * 2.4) * 0.2, -0.02, Math.cos(i * 2.4) * 0.17, i * 1.9, () => q.box(0, 0.03, 0, 0.13 - 0.012 * i, 0.09, 0.1, S('rock', ['#b3ac9b', '#9d978a', '#c2baa8'][i % 3]!, { rep: 1.4 }), { bevel: 0.014 })); }); }
  else if (look === 'kite') { const k = kite(); k.position.set(0.1, 0.55, 0); k.rotation.set(-0.5, 0.4, 0.7); o.add(k); o.userData.h = 0.4; }
  return o;
}
