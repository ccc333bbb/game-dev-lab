// 擺放：建築、道具、植被的位置與碰撞體積。同一份結果餵給碰撞（Space）與渲染（mesh）。
import type { Collider, Zone } from '../data/schema.ts';
import { Space } from './space.ts';
import { ARENA, BRIDGE, CLEARINGS, PIER, RIVER_HALF, STEPS, fbm, riverC, roadEW, roadNS, terrainOf, trailNearest, trailX, TRAIL_HALF, type Terrain } from './terrain.ts';
import { nextRandom } from './rng.ts';

export interface Building { id: string; x: number; z: number; w: number; d: number; rot: number; floors: number; sign?: string; style?: string; door?: string; wall?: string; roof?: string; open?: boolean; /** 沒人住：窗紙破、不點燈、不冒煙 */ vacant?: boolean }
export interface Prop { k: string; x: number; z: number; rot?: number; s?: number; y?: number; [extra: string]: unknown }
export interface Plant { k: string; x: number; z: number; s: number; rot: number }

/** 道具腳印：[寬, 深] 為方形、[半徑] 為圓形；沒列出的不擋路。 */
export const FOOTPRINT: Record<string, [number, number] | [number]> = {
  well: [1.15], old_tree: [1.85], paifang_post: [0.35], stone_lantern: [0.38], stone_table: [0.62], stone_stool: [0.24],
  stall: [2.6, 1.3], dummy: [0.35], cart: [1.5, 2.4], woodpile: [1.8, 0.7], jar: [0.42], jars: [1.3, 0.7], rack: [2.2, 0.5], fence: [2, 0.16], prayer_rail: [2, 0.2],
  anvil: [0.5], forge: [1.9, 1.5], grindstone: [0.55], bench: [1.6, 0.45], stone_bench: [1.35, 0.46], notice: [1.5, 0.3], boat: [0, 0], rock_l: [1.3], rock_m: [0.75], stele: [1.5, 0.6],
  counter: [3.2, 0.8], table: [1.5, 1.5], table_s: [1.1, 0.8], stool: [0.26], shelf: [2.2, 0.55], shelf_tall: [1.8, 0.6], cabinet: [2.4, 0.6], herb_cabinet: [3.0, 0.6], bed: [1.5, 2.3],
  stairs: [1.5, 3.4], stove: [2.0, 1.1], screen: [2.4, 0.25], altar: [3.2, 1.1], incense: [0.6], pillar: [0.24], loom: [1.5, 1.6], chest: [0.9, 0.6],
  sword_l: [0.45], sword_giant: [2.2, 1.0], tent: [2.6, 2.4], barricade: [2.4, 0.5], pavilion_post: [0.28], dead_pine: [0.7], pine: [0.45], campfire: [0.7], crate: [0.8, 0.8], jar_rack: [2.2, 0.55], brazier: [0.42], log: [2.0, 0.45], stump: [0.34], cairn: [0.42], signpost: [0.12], washstand: [0.3], orchid: [0.2], candle_row: [1.5, 0.4], tools_lean: [1.0, 0.42], umbrella_stand: [0.17], bamboo_pole: [0.16], sacks: [1.1, 0.8], weapon_rack: [1.8, 0.45],
};
/** 亭子四柱離中心的距離。 */
const TALL = new Set(['jar_rack', 'stall', 'cabinet', 'shelf_tall', 'herb_cabinet', 'screen', 'paifang_post', 'stele', 'rock_l', 'tent', 'notice', 'old_tree', 'pillar', 'loom', 'stairs', 'sword_giant', 'forge', 'dead_pine', 'pine']);
const MID: Record<string, number> = { rack: 1.65, weapon_rack: 1.65, stone_lantern: 1.6, shelf: 1.6, stove: 1.5, boat: 0.6 };
export const PAVILION = 1.75;
export const TREE_R: Record<string, number> = { tree_a: 0.42, tree_b: 0.42, pine_a: 0.4, pine_b: 0.4, plum: 0.32, willow: 0.5, rock: 0.8 };

const rng = (seed: number) => { const s = { s: seed >>> 0 }; return () => nextRandom(s); };
const buildings = (z: Zone) => (z.layout.buildings ?? []) as Building[];
const props = (z: Zone) => (z.layout.props ?? []) as Prop[];

/** 泊松式撒點：密度由遮罩控制，讓植被成群而不是均勻撒佈。 */
function scatter(seed: number, box: [number, number, number, number], tries: number, minD: number, mask: (x: number, z: number) => number, out: [number, number][] = []): [number, number][] {
  const r = rng(seed), start = out.length;
  for (let i = 0; i < tries; i++) {
    const x = box[0] + r() * (box[2] - box[0]), z = box[1] + r() * (box[3] - box[1]);
    if (r() > mask(x, z)) continue; let ok = true;
    for (let j = start; j < out.length; j++) if ((out[j]![0] - x) ** 2 + (out[j]![1] - z) ** 2 < minD * minD) { ok = false; break; }
    if (ok) out.push([x, z]);
  }
  return out;
}

export interface ZoneLayout { terrain: Terrain; buildings: Building[]; props: Prop[]; trees: Plant[]; bamboo: Plant[]; keepClear(x: number, z: number, m: number): boolean }

export function layoutOf(zoneId: string, zone: Zone): ZoneLayout {
  const terrain = terrainOf(zone.kind, zone.size), bs = buildings(zone), ps = props(zone); const trees: Plant[] = [], bamboo: Plant[] = [];
  const hitB = (x: number, z: number, m: number) => bs.some(b => { const c = Math.cos(b.rot), s = Math.sin(b.rot), dx = x - b.x, dz = z - b.z; return Math.abs(dx * c - dz * s) < b.w / 2 + m && Math.abs(dx * s + dz * c) < b.d / 2 + m; });
  const hitP = (x: number, z: number, m: number) => ps.some(p => { const f = FOOTPRINT[p.k]; return Math.hypot(x - p.x, z - p.z) < (f ? Math.max(...f) * 0.6 : 0.3) + m; });
  let clear: ZoneLayout['keepClear'] = () => true;
  if (zone.kind === 'village') {
    clear = (x, z, m) => {
      if (Math.abs(z - roadEW(x)) < 2.4 + m && Math.abs(x) < 42) return false;
      if (z > 0 && z < 25 && Math.abs(x - roadNS(z)) < 2.1 + m) return false;
      if (z < -2 && Math.abs(x - trailX(z)) < 1.7 + m) return false;
      if (Math.abs(x - STEPS.x) < 2.8 + m && z < -5 && z > -21) return false;
      if (Math.hypot(x, z) < 8 + m) return false;
      if (Math.abs(z - riverC(x)) < RIVER_HALF + 1.2 + m) return false;
      if (Math.abs(x - PIER.x) < 2 + m && z > 3 && z < 18) return false;
      if (Math.hypot(x - BRIDGE.x, z - 25) < 3 + m) return false;
      if (z > 25 && z < 38 && x > -17 && x < 11) return false; // 茶壟
      if (zone.bounds && Math.abs(z + 17.4) < 1.0 + m && Math.abs(x) < 19) return false; // 擋土牆
      return !hitB(x, z, 0.9 + m) && !hitP(x, z, 0.4 + m) && !Object.values(zone.places).some(p => Math.hypot(p.pos[0] - x, p.pos[1] - z) < 1.0 + m) && !zone.links.some(([a, b]) => segDist(x, z, zone.places[a]!.pos, zone.places[b]!.pos) < 0.9 + m * 0.6);
    };
    // 竹林：村西與祠堂後山成片
    const grove = (x: number, z: number) => Math.max(gauss(x, z, -33, 9, 7, 6), gauss(x, z, 13, -27, 9, 4.5), gauss(x, z, -11, -28, 5.5, 4), gauss(x, z, -31, -20, 7, 8));
    for (const [x, z] of scatter(11, [-42, -36, 30, 24], 5200, 0.55, (x, z) => (clear(x, z, 0.3) ? grove(x, z) : 0))) bamboo.push(plant('bamboo', x, z, x * 7 + z, 0.75, 0.5));
    const wood = (x: number, z: number) => Math.min(1, fbm(x * 0.12 + 3, z * 0.12) * 1.7 - 0.55) * (Math.abs(x) > 34 || z < -30 || z > 38 ? 1 : 0.35) * (grove(x, z) > 0.25 ? 0 : 1);
    const spots = scatter(23, [-62, -58, 60, 64], 2600, 3.6, (x, z) => (clear(x, z, 1.3) ? wood(x, z) : 0));
    for (const [x, z] of spots) { const high = terrain.ground(x, z) > 3 || z < -26; trees.push(plant(high ? (h(x, z) < 0.5 ? 'pine_a' : 'pine_b') : h(x, z) < 0.5 ? 'tree_a' : 'tree_b', x, z, x + z * 3, 0.85, 0.5)); }
    for (const [x, z] of [[-13, 13.2], [-26, 13.5], [18.5, 13.4], [35, 12.2], [-7.5, 22.8]] as const) trees.push(plant('willow', x, z, x, 0.95, 0.25));
    for (const q of [[-13, 13.2], [-26, 13.5], [18.5, 13.4], [35, 12.2], [-7.5, 22.8], [-6.3, -22.5], [7.8, -21.4], [8.4, -29.5], [-19, 12.6], [26.5, -11.5], [-3.6, -11.2]]) for (let i = trees.length; i--;) { const t = trees[i]!; if (t.k !== 'willow' && Math.hypot(t.x - q[0]!, t.z - q[1]!) < 6.2) trees.splice(i, 1); } // 指定的柳與梅周圍不留雜樹
    for (const [x, z] of [[-6.3, -22.5], [7.8, -21.4], [8.4, -29.5], [-19, 12.6], [26.5, -11.5], [-3.6, -11.2]] as const) trees.push(plant('plum', x, z, x, 0.9, 0.3));
  } else if (zone.kind === 'trail') {
    clear = (x, z, m) => trailNearest(x, z).d > TRAIL_HALF + 0.5 + m && !hitP(x, z, 0.5 + m);
    const grove = (x: number, z: number) => gauss(x, z, -6, 38, 16, 13) + gauss(x, z, -14, 20, 8, 7) * 0.8;
    const steep = (x: number, z: number) => Math.hypot(terrain.ground(x + 0.7, z) - terrain.ground(x - 0.7, z), terrain.ground(x, z + 0.7) - terrain.ground(x, z - 0.7)) / 1.4; // 陡壁上種樹，樹腳一定懸空
    for (const [x, z] of scatter(31, [-34, 18, 22, 66], 6000, 0.62, (x, z) => (clear(x, z, 0.1) && steep(x, z) < 0.95 ? grove(x, z) : 0))) bamboo.push(plant('bamboo', x, z, x * 5 + z, 0.8, 0.6));
    for (const [x, z] of scatter(37, [-52, -104, 46, 78], 5200, 2.9, (x, z) => { const d = trailNearest(x, z).d; return steep(x, z) < 0.95 && clear(x, z, 0.7) && grove(x, z) < 0.3 ? Math.min(1, fbm(x * 0.14, z * 0.14) * 2.1 - 0.6) * (d < 14 ? 1 : 0.55) : 0; }))
      trees.push(plant(z < 0 ? (h(x, z) < 0.55 ? 'pine_a' : 'pine_b') : h(x, z) < 0.35 ? 'pine_a' : h(x, z) < 0.7 ? 'tree_a' : 'tree_b', x, z, x + z, 0.85, 0.55));
    for (const [x, z] of scatter(41, [-30, -90, 34, 66], 1500, 3.4, (x, z) => { const d = trailNearest(x, z).d; return d > TRAIL_HALF + 0.6 && d < TRAIL_HALF + 4 ? 0.5 : 0; })) trees.push(plant('rock', x, z, x - z, 0.6, 0.9));
  } else if (zone.kind === 'arena') clear = (x, z, m) => Math.hypot(x, z) > ARENA.r + m;
  return { terrain, buildings: bs, props: ps, trees, bamboo, keepClear: clear };
}
const h = (x: number, z: number) => { const v = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return v - Math.floor(v); };
const plant = (k: string, x: number, z: number, sd: number, s0: number, sv: number): Plant => ({ k, x, z, s: s0 + h(sd, x) * sv, rot: h(z, sd) * 6.283 });
const gauss = (x: number, z: number, cx: number, cz: number, rx: number, rz: number) => { const q = ((x - cx) / rx) ** 2 + ((z - cz) / rz) ** 2; return q > 1.4 ? 0 : Math.min(1, 1.35 * Math.exp(-q * 1.1) - 0.2); };
function segDist(x: number, z: number, a: readonly [number, number], b: readonly [number, number]): number {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}

export function spaceOf(zoneId: string, zone: Zone, layout = layoutOf(zoneId, zone)): Space {
  const cs: Collider[] = [...zone.colliders];
  for (const b of layout.buildings) if (!b.open) cs.push({ box: [b.x, b.z, b.w + 1.0, b.d + 1.0], rot: b.rot, h: 3.2 * b.floors + 2 });
  for (const p of layout.props) {
    if (p.k === 'pavilion') { const a = p.rot ?? 0; for (const sx of [-1, 1]) for (const sz of [-1, 1]) cs.push({ circle: [p.x + (Math.cos(a) * sx + Math.sin(a) * sz) * PAVILION, p.z + (-Math.sin(a) * sx + Math.cos(a) * sz) * PAVILION, 0.24] }); cs.push({ box: [p.x - Math.sin(a) * PAVILION, p.z - Math.cos(a) * PAVILION, 3.4, 0.4], rot: a, h: 1.1 }); continue; }
    const f = FOOTPRINT[p.k], s = p.s ?? 1; if (!f || (f.length === 2 && f[0] === 0)) continue;
    const h = TALL.has(p.k) ? 3 : (MID[p.k] ?? 1.1); // 矮物不擋鏡頭與視線
    cs.push(f.length === 1 ? { circle: [p.x, p.z, f[0] * s], h } : { box: [p.x, p.z, f[0] * s, f[1] * s], rot: p.rot ?? 0, h });
  }
  for (const t of layout.trees) { const r = TREE_R[t.k]; if (r) cs.push({ circle: [t.x, t.z, r * t.s] }); }
  for (const b of layout.bamboo) if (h(b.x, b.z) < 0.4) cs.push({ circle: [b.x, b.z, 0.16] });
  if (zone.kind === 'village') {
    for (const sx of [-1, 1]) cs.push({ box: [STEPS.x + sx * (STEPS.w / 2 + 7.2), -17.4, 14.2, 0.9], h: 3 }, { box: [STEPS.x + sx * (STEPS.w / 2 + 0.25), -15, 0.5, 5] , h: 3 });
    for (const sx of [-1, 1]) cs.push({ box: [BRIDGE.x + sx * (BRIDGE.w / 2 + 0.1), BRIDGE.z, 0.24, BRIDGE.len], h: 1 });
  }
  // 亭子有台基：站上去腳要踩在磚面，邊緣留一階緩坡。
  const pv = layout.props.filter(p => p.k === 'pavilion').map(p => ({ x: p.x, z: p.z, c: Math.cos(p.rot ?? 0), s: Math.sin(p.rot ?? 0), y: layout.terrain.ground(p.x, p.z) + 0.43 })); const height = !pv.length ? layout.terrain.height : (x: number, z: number) => { let y = layout.terrain.height(x, z); for (const q of pv) { const dx = x - q.x, dz = z - q.z, e = Math.max(Math.abs(dx * q.c - dz * q.s), Math.abs(dx * q.s + dz * q.c)); if (e < 2.95) y = Math.max(y, e < 2.5 ? q.y : y + (q.y - y) * (2.95 - e) / 0.45); } return y; };
  return new Space(cs, height, layout.terrain.walkable);
}
