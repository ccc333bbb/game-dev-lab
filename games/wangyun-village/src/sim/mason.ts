// 石匠村的砌石：石階兩旁的坎、臺地的擋土牆、臨谷的矮牆、採石場的石壁。畫面與碰撞都從這裡拿。
import type { Collider } from '../data/schema.ts';
import { FLIGHTS, MASON, PADS } from './terrain.ts';
import type { Building } from './layout.ts';

/** 一段砌石：中心、寬（x）、深（z）、底與頂的高度。face 是採石場的整面石壁，鏡頭退不進去。 */
export interface Wall { x: number; z: number; w: number; d: number; y0: number; y1: number; k: 'dry' | 'face' }
const M = MASON, U = M.up, st = M.stair, seg = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, k: Wall['k'] = 'dry'): Wall => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: Math.abs(x1 - x0), d: Math.abs(z1 - z0), y0, y1, k });
/** 臨谷矮牆的位置與高。 */
export const PARAPET = { z: 10.28, h: 0.78 };
export const WALLS: Wall[] = [
  // 石階兩旁：上一層的地坎，頂面比上層地面高出一掌
  ...FLIGHTS.flatMap((f, i) => { const x = (f.x0 + f.x1) / 2, y0 = i * M.rise, y1 = y0 + M.rise + 0.2; return [seg(x - 0.26, x + 0.26, U.z + (i === 0 ? 1.5 : 0.3), -M.half - 0.14, y0, y1), seg(x - 0.26, x + 0.26, M.half + 0.14, PARAPET.z, y0, y1)]; }),
  // 上層臺地：正面擋土牆讓出石階，東西兩頭收邊；頂上留一道矮牆
  seg(U.x0 - 0.2, st.x - st.w / 2 - 0.36, U.z - 0.3, U.z + 0.3, 1.05, U.y + 0.5), seg(st.x + st.w / 2 + 0.36, U.x1 + 0.2, U.z - 0.3, U.z + 0.3, 1.05, U.y + 0.5),
  seg(U.x1 - 0.1, U.x1 + 0.46, U.z - 3.4, U.z - 0.3, 0, U.y + 0.5), seg(U.x0 - 0.46, U.x0 + 0.1, U.back - 0.4, U.z - 0.3, M.pit.y, U.y + 0.62),
  // 臨谷：街尾到村口一整排矮牆
  ...FLIGHTS.reduce<Wall[]>((o, f, i) => { const x0 = i ? (FLIGHTS[i - 1]!.x0 + FLIGHTS[i - 1]!.x1) / 2 : 21.6, x1 = (f.x0 + f.x1) / 2; o.push(seg(x1, x0, PARAPET.z - 0.24, PARAPET.z + 0.24, i * M.rise, i * M.rise + PARAPET.h)); return o; }, []),
  seg(M.pit.x, (FLIGHTS[2].x0 + FLIGHTS[2].x1) / 2, PARAPET.z - 0.4, PARAPET.z + 0.4, M.pit.y, M.pit.y + 0.95),
  // 採石壁：西面讓出獅子，北面一路接到臺地
  seg(M.pit.x - 1.5, M.pit.x, M.pit.z0, M.lion.z - M.lion.s * 0.72, M.pit.y, M.pit.y + 8, 'face'), seg(M.pit.x - 1.5, M.pit.x, M.lion.z + M.lion.s * 0.72, M.pit.z1 + 0.6, M.pit.y, M.pit.y + 7, 'face'), seg(M.pit.x, U.x0 - 0.3, M.pit.z0 - 1.5, M.pit.z0, M.pit.y, M.pit.y + 8, 'face'),
];
/** 上去臺地的石階：兩側的垂帶。 */
export const stairCurbs = (): Wall[] => [-1, 1].map(s => seg(st.x + s * (st.w / 2 + 0.02), st.x + s * (st.w / 2 + 0.38), st.z1, st.z0 + 0.35, 1.05, 1.05 + 1.9));
/** 崖上那尊獅子：壁面、胸口與兩隻前爪，尺寸量自 statues.glb。 */
export function lionFeet(): Collider[] {
  const { x, z, s } = M.lion, at = (u: number, v: number): [number, number] => [x + v * s, z - u * s]; // 面朝東（+x）
  return [{ box: [x - 0.21 * s, z, 0.26 * s, 1.46 * s], h: 1.2 * s, wall: true }, { box: [x + 0.02 * s, z, 0.24 * s, 0.42 * s], h: 0.95 * s, wall: true }, ...[-0.14, 0.14].map((u): Collider => ({ circle: [...at(u, 0.2), 0.115 * s], h: 0.12 * s })), ...SCAFFOLD.map(([u, v]): Collider => ({ circle: [...at(u, v), 0.09], h: s })),
    // 兩側的斜撐與長梯，只算到胸口高
    { box: [x + 0.86, z - 0.33 * s, 0.8, 0.12], h: 1.5 }, { box: [x + 3.1, z + 0.33 * s, 0.8, 0.12], h: 1.5 }, { box: [x + 4.64, z - 0.33 * s - 0.2, 0.42, 0.5], h: 1.7 }];
}
/** 獅子臉前竹架的四根立竹（獅子座標，乘上雕像大小）。 */
export const SCAFFOLD: readonly (readonly [number, number])[] = [[-0.33, 0.4], [0.33, 0.4], [-0.33, 0.06], [0.33, 0.06]];
export const masonColliders = (): Collider[] => [...WALLS, ...stairCurbs()].map((w): Collider => ({ box: [w.x, w.z, w.w, w.d], h: w.y1 - w.y0, ...(w.k === 'face' ? { wall: true } : {}) })).concat(lionFeet());
/** 山坡上看得見、走不到的十三戶。 */
export const farHouses = (): Building[] => PADS.map(([x, z], i) => ({ id: `far${i}`, x, z, w: 5.4 + (i * 7 % 4) * 0.35, d: 4.5, rot: ((i * 5) % 7 - 3) * 0.05, floors: 1, style: 'stone', wall: ['#b0a794', '#a5a095', '#b8ad97', '#9d9a90'][i % 4]!, hearth: i % 2 ? 1 : -1, fire: true, far: true }));
