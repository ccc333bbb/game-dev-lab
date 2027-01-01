// 石匠村：石屋、石板頂、簷下灶、乾砌的坎與採石場。畫法與 arch.ts、props.ts 相同，尺寸取自 sim/mason.ts 與 sim/house.ts。
import type * as THREE from 'three';
import type { Condition } from '../data/schema.ts';
import { frameOf, HEARTH, hearthOf, LEDGE, porchOf, TREAD } from '../sim/house.ts';
import type { Building, ZoneLayout } from '../sim/layout.ts';
import { SCAFFOLD, stairCurbs, WALLS, type Wall } from '../sim/mason.ts';
import { fbm, FLIGHTS, MASON } from '../sim/terrain.ts';
import { lantern, lattice, leaf, steps, type Out } from './arch.ts';
import { Kit, S, type Kits, type Surf } from './kit.ts';
import { jar, rock, type Ctx } from './props.ts';

type V3 = readonly [number, number, number];
const WOOD = '#6e5a48', DARK = '#4a3a2e', SLATE = ['#727b78', '#7f857f', '#666f6f', '#8a8b81', '#5d6667'], STONE = ['#b3ab9a', '#a59f91', '#bdb39d', '#989488', '#aaa79a'];
const rotOf = (k: Kit) => Math.atan2(k.m.elements[8]!, k.m.elements[10]!);
/** 只在某個條件成立時才看得見的幾何：另外收在一個工具箱裡，由 ZoneView 開關。 */
export function alt(o: Out, k: Kit, on: Condition): Kit { const key = JSON.stringify(on); let q = o.alts.get(key); if (!q) { q = { on, kit: new Kit() }; o.alts.set(key, q); } q.kit.m.copy(k.m); q.kit.sync(); q.kit.base = k.base; return q.kit; }

/** 石像：遮蔽烘在頂點色裡。 */
export const statue = (k: Kit, o: Ctx, id: string, s: number, c = '#b7b1a1', y = 0) => { const g = o.statues[id]; if (g) k.in(0, y, 0, 0, () => k.mesh(g, S('rock', c, { tri: true, wear: 0.5 }), { baked: true }), 0, 0, s); };

/** 一面乾砌石牆，朝 +z，寬 w、高 h，左下角在 (−w/2, 0)；石頭大小不一、微微進出，縫裡是暗的。t 是牆厚。 */
function dry(k: Kit, w: number, h: number, t: number, o: { cap?: boolean; row?: number; c?: string[]; back?: boolean } = {}) {
  const cs = o.c ?? STONE, row = o.row ?? 0.27; k.box(0, h / 2 - 0.1, 0, w - 0.06, h - 0.06, t - 0.12, S('rock', '#6b675d', { ao: 0.42 }), { skip: 'y' });
  const top = o.cap === false ? h : h - 0.11; let y = -0.12; while (y < top - 0.05) {
    let rh = row * (0.8 + 0.5 * k.rnd()) * (1.25 - 0.35 * Math.min(1, y / Math.max(1, top))); if (y + rh > top - 0.12) rh = top - y; let x = -w / 2; while (x < w / 2 - 0.02) {
      let sw = rh * (1.15 + 1.5 * k.rnd()); if (x + sw > w / 2 - rh * 0.8) sw = w / 2 - x; const g = 0.012, p = (k.rnd() - 0.45) * 0.07, a = (k.rnd() - 0.5) * 0.045; k.in(x + sw / 2, y + rh / 2, 0, a, () => k.box(0, 0, 0, sw - g * 2, rh - g * 2, t + p, S('rock', cs[Math.floor(k.rnd() * cs.length)]!, { rep: 1.7, wear: 0.7 }), { bevel: 0.028, skip: o.back === false ? 'yz' : 'y' }), 0, (k.rnd() - 0.5) * 0.03); x += sw; }
    y += rh; }
  if (o.cap !== false) for (let x = -w / 2; x < w / 2 - 0.02;) { let sw = 0.5 + 0.6 * k.rnd(); if (x + sw > w / 2 - 0.35) sw = w / 2 - x; k.in(x + sw / 2, h - 0.055, 0, (k.rnd() - 0.5) * 0.03, () => k.box(0, 0, 0, sw - 0.02, 0.12, t + 0.12, S('rock', cs[Math.floor(k.rnd() * cs.length)]!, { rep: 1.4, wear: 1.2 }), { bevel: 0.03, skip: 'y' }), 0, (k.rnd() - 0.5) * 0.035); x += sw; }
}
const wallOf = (ks: Kits, w: Wall, i: number) => { // 沿長邊分段落進各區塊
  const long = w.w >= w.d, L = long ? w.w : w.d, n = Math.max(1, Math.round(L / 6)), t = long ? w.d : w.w; for (let j = 0; j < n; j++) { const q = (j + 0.5) / n - 0.5, x = w.x + (long ? q * L : 0), z = w.z + (long ? 0 : q * L), k = ks.at(x, z); k.seed = i * 977 + j * 131 + 7; k.base = w.y0; k.in(x, w.y0, z, long ? 0 : Math.PI / 2, () => dry(k, L / n, w.y1 - w.y0, t, { row: w.y1 - w.y0 > 2 ? 0.36 : 0.27 })); k.base = 0; }
};
/** 壁頂長出來的草木。 */
export interface Rim { sp: string; x: number; y: number; z: number; s: number; rot: number }
/** 採石留下的整面石壁：一塊塊楔開的方石，每兩層往裡退一階。朝 +z。壁頂跟著山勢起伏，不留整齊的垛口。 */
function face(k: Kit, w: number, h: number, rim: Rim[]) {
  const H = 1.8, rows = Math.round(h / H); for (let r = 0; r < rows; r++) { const back = Math.floor(r / 2) * 1.05; for (let x = -w / 2 - 0.3; x < w / 2 + 0.2;) { const sw = Math.min(w / 2 + 0.3 - x + 0.01, 1.25 + 1.15 * k.rnd()), top = r === rows - 1, at = k.world(x + sw / 2, 0, 0), cut = top ? Math.max(0.06, Math.min(1.3, (fbm(at.x * 0.13 + 3, at.z * 0.13 + 8) - 0.3) * 2.6)) + k.rnd() * 0.12 : 0, p = (k.rnd() - 0.5) * 0.3, dp = 2.4; if (top) for (let q = 0; q < 2; q++) if (k.rnd() < 0.62) { const e = k.world(x + sw * k.rnd(), r * H - 0.2 + H - cut - 0.06, -back - 0.25 - k.rnd() * 1.5), t = k.rnd(); rim.push({ sp: t < 0.5 ? 'fern' : t < 0.8 ? 'bush_a' : 'bush_b', x: e.x, y: e.y, z: e.z, s: 0.45 + k.rnd() * 0.5, rot: k.rnd() * 6.28 }); }
    k.in(x + sw / 2, r * H - 0.2 + (H - cut) / 2, -back - dp / 2 + p * 0.5, (k.rnd() - 0.5) * 0.05, () => k.box(0, 0, 0, sw - 0.035, H - cut - 0.03, dp + p, S('cliff', ['#b4ad9c', '#a7a294', '#c0b7a2', '#9c998e'][Math.floor(k.rnd() * 4)]!, { tri: true, wear: 0.4 }), { bevel: 0.05, skip: 'yz', aoB: r ? 0.9 : 0.62 }), (k.rnd() - 0.5) * 0.03, (k.rnd() - 0.5) * 0.02); // 每塊下緣一排楔眼
    if (k.rnd() < 0.55 && sw > 0.8) for (let q = 0; q < Math.floor(sw / 0.24); q++) k.box(x + 0.16 + q * 0.24, r * H - 0.2 + H - cut - 0.09, -back + p + 0.012, 0.055, 0.14, 0.02, S('rock', '#4f4c45', { wear: 0 }), { skip: 'z' }); x += sw; } }
}

/** 石板頂：一片壓一片的薄石，厚薄顏色都不一樣；屋脊壓一排方石。原點在屋子中心，y 為簷口高。 */
function slate(k: Kit, w: number, d: number, y: number, rise: number, far: boolean) {
  const L = Math.hypot(d / 2, rise), a = Math.atan2(rise, d / 2), rows = Math.round(L / (far ? 0.72 : 0.46)), sp = L / rows; k.cover(w / 2, d / 2, y);
  for (const sg of [1, -1]) k.in(0, y, 0, sg > 0 ? 0 : Math.PI, () => k.in(0, 0, d / 2, 0, () => { // 局部座標：x 沿屋脊，−z 往上坡
    k.quad([[-w / 2, -0.02, 0], [w / 2, -0.02, 0], [w / 2, -0.02, -L], [-w / 2, -0.02, -L]], S('rock', '#565c5a', { ao: 0.6 })); k.quad([[w / 2, -0.07, 0], [-w / 2, -0.07, 0], [-w / 2, -0.07, -L], [w / 2, -0.07, -L]], S('plank', '#6d5a49', { ao: 0.42 }));
    k.quad([[-w / 2, -0.07, 0], [w / 2, -0.07, 0], [w / 2, -0.02, 0], [-w / 2, -0.02, 0]], S('timber', DARK));
    for (let r = 0; r < rows; r++) for (let x = -w / 2; x < w / 2 - 0.01;) { let sw = (far ? 0.8 : 0.42) + 0.55 * k.rnd(); if (x + sw > w / 2 - 0.26) sw = w / 2 - x; const t = 0.035 + 0.03 * k.rnd(), over = (k.rnd() - 0.5) * 0.09, len = Math.min(sp * 1.6, L - r * sp), lift = 0.02 + t, side = r === 0 ? 0.07 : 0, c = S('rock', SLATE[Math.floor(k.rnd() * SLATE.length)]!, { rep: 1.5, wear: 0.8 });
      k.in(x + sw / 2, 0, -r * sp, (k.rnd() - 0.5) * 0.03, () => { const X = sw / 2 - 0.008, z0 = side + over, z1 = -len, y0 = lift + 0.035, y1 = 0.004; k.quad([[-X, y0, z0], [X, y0, z0], [X, y1, z1], [-X, y1, z1]], c, [1, 1, 0.55, 0.55]); k.quad([[-X, y0 - t, z0], [X, y0 - t, z0], [X, y0, z0], [-X, y0, z0]], { ...c, wear: 1.8 }, [0.7, 0.7, 1, 1]); for (const s of [1, -1]) k.quad(s > 0 ? [[X, y0 - t, z0], [X, y1 - 0.02, z1], [X, y1, z1], [X, y0, z0]] : [[-X, y1 - 0.02, z1], [-X, y0 - t, z0], [-X, y0, z0], [-X, y1, z1]], c, [0.6, 0.6, 0.8, 0.8]); }); x += sw; }
  }, a));
  for (let x = -w / 2 - 0.02; x < w / 2;) { let sw = 0.4 + 0.35 * k.rnd(); if (x + sw > w / 2 - 0.2) sw = w / 2 + 0.02 - x; k.in(x + sw / 2, y + rise + 0.07, 0, (k.rnd() - 0.5) * 0.08, () => k.box(0, 0, 0, sw - 0.015, 0.13, 0.36, S('rock', SLATE[Math.floor(k.rnd() * SLATE.length)]!, { wear: 1.3 }), { bevel: 0.025, skip: 'y' }), 0, (k.rnd() - 0.5) * 0.05); x += sw; }
}
/** 開了洞的石牆，朝 +z，原點在底邊中央；砌縫跨過門窗上下接得起來。洞：[中心 x, 底, 寬, 高]。 */
function pierced(k: Kit, w: number, h: number, holes: readonly (readonly [number, number, number, number])[], s: Surf, deep = 0.24) {
  const rep = s.rep ?? 2.6, o0 = k.rnd(), o1 = k.rnd(), q = (x0: number, x1: number, y0: number, y1: number) => { if (x1 - x0 > 0.01 && y1 - y0 > 0.01) k.quad([[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]], s, [y0 < 0.1 ? 0.72 : 0.95, y0 < 0.1 ? 0.72 : 0.95, y1 > h - 0.1 ? 0.6 : 0.95, y1 > h - 0.1 ? 0.6 : 0.95], 'u', [0, 0, 1], [o0 + x0 / rep, o1 + y0 / rep]); };
  let x = -w / 2; for (const [cx, y, hw, hh] of [...holes].sort((a, b) => a[0] - b[0])) { const a = cx - hw / 2, b = cx + hw / 2; q(x, a, 0, h); q(a, b, 0, y); q(a, b, y + hh, h); x = b; const in_ = { ...s, ao: 0.55 };
    k.quad([[a, y, 0], [a, y, -deep], [a, y + hh, -deep], [a, y + hh, 0]], in_); k.quad([[b, y, -deep], [b, y, 0], [b, y + hh, 0], [b, y + hh, -deep]], in_); k.quad([[a, y + hh, 0], [a, y + hh, -deep], [b, y + hh, -deep], [b, y + hh, 0]], in_); } q(x, w / 2, 0, h);
}

/** 簷下的灶：石砌的灶身、鐵鍋木蓋、灶膛；on 決定火什麼時候點著（true＝一直燒）。原點在灶底中央，正面 +z；flue 是煙囪的 x，up 是煙囪頂高。 */
export function hearth(k: Kit, o: Ctx, on: Condition | true, p: { w?: number; mouths?: number; flue?: number; up?: number; d?: number } = {}) {
  const w = p.w ?? HEARTH.w, d = p.d ?? HEARTH.d, h = HEARTH.h, n = p.mouths ?? 1, mw = 0.36, y0 = 0.13, y1 = 0.46, mud = S('mud', '#b9a88c'), st = S('rock', '#a39d8f', { rep: 1.5 }), soot = S('mud', '#2f2621', { wear: 0 }), xs = Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * w / n), zf = d / 2, in_ = 0.4;
  // 灶身：灶膛是真的洞
  let x = -w / 2; for (const m of [...xs, null]) { const a = m === null ? w / 2 : m - mw / 2; k.box((x + a) / 2, h / 2, 0, a - x, h, d, st, { bevel: 0.03, skip: 'y', aoB: 0.7 }); if (m === null) break; x = m + mw / 2; k.box(m, y0 / 2, 0, mw, y0, d, st, { skip: 'yxX' }); k.box(m, (y1 + h) / 2, 0, mw + 0.01, h - y1, d, st, { skip: 'xXY' }); k.box(m, (y0 + y1) / 2, zf - in_ - 0.02, mw, y1 - y0, 0.04, soot, { skip: 'z' }); for (const s of [-1, 1]) k.quad(s > 0 ? [[m + mw / 2 - 0.004, y0, zf - in_], [m + mw / 2 - 0.004, y0, zf - 0.01], [m + mw / 2 - 0.004, y1, zf - 0.01], [m + mw / 2 - 0.004, y1, zf - in_]].reverse() as unknown as [V3, V3, V3, V3] : [[m - mw / 2 + 0.004, y0, zf - 0.01], [m - mw / 2 + 0.004, y0, zf - in_], [m - mw / 2 + 0.004, y1, zf - in_], [m - mw / 2 + 0.004, y1, zf - 0.01]].reverse() as unknown as [V3, V3, V3, V3], soot);
    k.box(m, y1 + 0.055, zf + 0.012, mw + 0.2, 0.12, 0.05, S('rock', '#8f897c', { wear: 1.4 }), { bevel: 0.016 }); k.quad([[m - 0.15, y1 + 0.11, zf + 0.004], [m + 0.15, y1 + 0.11, zf + 0.004], [m + 0.1, h - 0.03, zf + 0.004], [m - 0.1, h - 0.03, zf + 0.004]], S('mud', '#5d5046', { wear: 0 }));
    for (let i = 0; i < 4; i++) k.in(m - 0.1 + i * 0.066, y0 + 0.045 + (i % 2) * 0.035, zf - 0.13, (i - 1.5) * 0.2, () => k.lathe([[0.001, -0.17], [0.023, -0.17], [0.02, 0.2], [0.001, 0.2]], 6, S('bark', i % 2 ? '#6e5844' : '#51402f', { rep: 0.4 })), Math.PI / 2); // 柴
  }
  k.box(0, h + 0.03, 0, w + 0.08, 0.08, d + 0.07, mud, { bevel: 0.025, skip: 'y' });
  xs.forEach((m, i) => k.in(m, h + 0.065, -0.02, 0, () => { k.lathe([[0.27, 0], [0.315, 0.045], [0.295, 0.055], [0.17, -0.03]], 16, S('iron', '#3b3d40')); if (n === 1 || i > 0) /* 大灶最左邊那口開著，灶婆婆在攪 */ { k.lathe([[0.29, 0.055], [0.285, 0.085], [0.001, 0.095]], 16, S('plank', '#9c7c56')); k.box(0, 0.115, 0, 0.3, 0.04, 0.05, S('plank', '#7d6042'), { bevel: 0.01 }); } else k.disc(0.27, 0.036, 14, S('linen', '#d8cdb0', { wear: 0 })); }));
  if (p.flue !== undefined) { const top = p.up ?? 3; k.box(p.flue, (h + top) / 2, -d / 2 + 0.17, 0.4, top - h, 0.36, st, { bevel: 0.03, skip: 'y' }); k.box(p.flue, top + 0.02, -d / 2 + 0.17, 0.52, 0.07, 0.48, S('rock', '#8a857a', { wear: 1.5 }), { bevel: 0.02 }); for (const s of [-1, 1]) k.box(p.flue + s * 0.17, top + 0.13, -d / 2 + 0.17, 0.08, 0.16, 0.36, st, { bevel: 0.014 }); k.box(p.flue, top + 0.235, -d / 2 + 0.17, 0.56, 0.06, 0.5, S('rock', '#7a7a72', { wear: 1.4 }), { bevel: 0.018 }); }
  // 火：炭床、火苗、火光、炊煙
  const f = on === true ? undefined : on, q = f ? alt(o.out, k, f) : k; for (const m of xs) { q.box(m, y0 + 0.015, zf - 0.2, mw - 0.06, 0.035, 0.28, S('litter', '#ff7a30', { e: 2.3, wear: 0 }), { skip: 'y' }); const e = k.world(m, y0 + 0.04, zf - 0.16); o.out.flames.push({ x: e.x, y: e.y, z: e.z, s: 0.25, on: f }); }
  { const e = k.world(0, 0.4, zf + 0.4); o.out.lamps.push({ x: e.x, y: e.y, z: e.z, c: '#ff8c46', i: 5.2 + n * 1.2, r: 4.8 + n * 0.6, night: false, day: 0.24, flick: 0.8, halo: false, on: f }); }
  if (p.flue !== undefined) { const e = k.world(p.flue, (p.up ?? 3) + 0.3, -d / 2 + 0.17); o.out.smokes.push({ x: e.x, y: e.y, z: e.z, k: 0.78 + n * 0.14, on: f }); }
}
const kindling = (k: Kit, n: number, L = 0.5) => { for (let i = 0; i < n; i++) { const r = Math.floor(i / 5), c = i % 5; k.in(-0.26 + c * 0.13 + (r % 2) * 0.06, 0.055 + r * 0.1, 0, 0.04 * Math.sin(i * 5), () => { k.lathe([[0.05, -L / 2], [0.046, L / 2]], 6, S('bark', '#a8937a')); k.disc(0.046, L / 2, 6, S('plank', '#c2a076')); }, Math.PI / 2, i); } };

/** 石屋：厚牆、小窗、木門，石板頂伸出來遮住簷下的灶。呼叫前 kit 已移到屋子位置（正面 +z）。 */
export function stoneHouse(k: Kit, b: Building, o: Ctx) {
  const { P, bay, stepW, stepN } = frameOf(b), W = b.w, D = b.d, H = 2.42, E = 1.02, side = 0.42, c = b.wall ?? STONE[0]!, wall = S('crazy', c, { rep: 2.4, wear: 0.8 }), wood = S('timber', WOOD), dark = S('timber', DARK), far = !!b.far, h = hearthOf(b), hs = b.hearth ?? 1; k.seed = Math.abs(Math.round(b.x * 97 + b.z * 131)) + 3; void bay;
  const top = P + H, rise = (D / 2 + E) * 0.5, slopeY = (v: number) => top - 0.04 + rise * (1 - Math.abs(v) / (D / 2 + E)), rnd = () => k.rnd();
  // 台基與門階
  k.box(0, P / 2 - 0.6, 0.25, W + 0.74, P + 1.2, D + 1.24, wall, { bevel: 0.03, skip: 'y', aoB: 0.7 }); if (!far) { for (let x = -(W / 2 + LEDGE.side); x < W / 2 + LEDGE.side - 0.05;) { let sw = 0.55 + 0.5 * rnd(); if (x + sw > W / 2 + LEDGE.side - 0.4) sw = W / 2 + LEDGE.side - x; k.box(x + sw / 2, P - 0.055, D / 2 + LEDGE.front / 2 - 0.02, sw - 0.014, 0.13, LEDGE.front + 0.06, S('rock', STONE[Math.floor(rnd() * 5)]!, { rep: 1.6, wear: 1 }), { bevel: 0.022, skip: 'yz' }); x += sw; } for (const s of [-1, 1]) k.box(s * (W / 2 + LEDGE.side / 2), P - 0.06, -0.1, LEDGE.side, 0.12, D + 0.6, S('rock', '#a8a294'), { bevel: 0.02, skip: 'y' }); steps(k, 0, D / 2 + LEDGE.front, stepW, P, stepN, TREAD, S('rock', '#b1ab9c')); }
  const dw = 1.28, dh = 1.98, ww = 0.78, wh = 0.72, wy = 0.98, wx = -hs * (W / 2 - 1.25);
  k.in(0, P, D / 2, 0, () => { // 正面：門、一扇窗；灶那一側是整面牆，燻得發黑
    pierced(k, W, H, [[0, 0, dw, dh], [wx, wy, ww, wh]], wall); k.box(0, dh + 0.13, 0.01, dw + 0.5, 0.26, 0.12, S('rock', '#aba594', { wear: 1.2 }), { bevel: 0.025 }); k.box(wx, wy + wh + 0.09, 0.01, ww + 0.34, 0.18, 0.1, S('rock', '#a39e90', { wear: 1.2 }), { bevel: 0.02 }); k.box(wx, wy - 0.05, 0.03, ww + 0.26, 0.1, 0.16, S('rock', '#b1ab9c', { wear: 1.4 }), { bevel: 0.02 });
    k.in(wx, wy + wh / 2, -0.17, 0, () => lattice(k, ww, wh, { c: WOOD, nx: 4, ny: 4, lit: far ? 0.28 : 0.64 })); for (const s of [-1, 1]) { k.box(s * (dw / 2 - 0.04), dh / 2, -0.15, 0.09, dh, 0.12, dark, { bevel: 0.01 }); k.in(s * (dw / 4 - 0.02), 0.06, -0.19, 0, () => leaf(k, dw / 2 - 0.05, dh - 0.12, WOOD, far ? 0 : 0.38)); } k.box(0, dh - 0.04, -0.15, dw, 0.09, 0.12, dark, { bevel: 0.01 }); k.box(0, 0.05, -0.1, dw, 0.1, 0.2, S('rock', '#9f998b'), { bevel: 0.015 });
    if (h) k.quad([[h.x - 0.55, HEARTH.h, 0.006], [h.x + 0.35, HEARTH.h, 0.006], [h.x + 0.2, H - 0.1, 0.006], [h.x - 0.3, H - 0.1, 0.006]], S('mud', '#453b34', { wear: 0 }), [0.9, 0.9, 0.5, 0.5]);
  });
  k.in(0, P, -D / 2, Math.PI, () => pierced(k, W, H, far ? [] : [[W * 0.24, 1.25, 0.6, 0.5]], wall)); if (!far) k.in(-W * 0.24, P + 1.5, -D / 2 + 0.17, Math.PI, () => lattice(k, 0.6, 0.5, { c: WOOD, nx: 3, ny: 3, lit: 0.36 }));
  for (const s of [1, -1]) k.in(s * W / 2, P, 0, s * Math.PI / 2, () => { pierced(k, D, H, [], wall); const y = (v: number) => slopeY(v) - P - 0.02; k.poly([[-D / 2, H, 0], [D / 2, H, 0], [D / 2, y(D / 2), 0], [0, y(0), 0], [-D / 2, y(D / 2), 0]], wall, [0, 0, 1]); if (!far) { k.box(0, H + 0.12, 0.02, 0.34, 0.34, 0.08, S('rock', '#a7a192', { wear: 1.2 }), { bevel: 0.02 }); k.box(0, H + 0.12, 0.05, 0.18, 0.18, 0.05, S('rock', '#3e3a34', { wear: 0 })); } });
  if (!far) for (const sx of [1, -1]) for (const sz of [1, -1]) { let y = P, j = 0; while (y < top - 0.05) { const qh = Math.min(top - y, 0.3 + 0.12 * rnd()), long = j++ % 2 === 0, lx = long ? 0.5 + 0.1 * rnd() : 0.28, lz = long ? 0.28 : 0.5 + 0.1 * rnd(); k.box(sx * (W / 2 + 0.03 - lx / 2), y + qh / 2, sz * (D / 2 + 0.03 - lz / 2), lx, qh - 0.014, lz, S('rock', STONE[Math.floor(rnd() * 5)]!, { rep: 1.5, wear: 1 }), { bevel: 0.024, skip: 'yY' }); y += qh; } } // 角隅石
  // 屋頂：檁條穿出山牆，前簷由兩根柱子托著
  const rw = W + side * 2; for (const v of far ? [0] : [-D / 2 - 0.55, -D / 4 - 0.1, 0, D / 4 + 0.1]) k.box(0, slopeY(v) - 0.2, v, rw - 0.1, 0.15, 0.13, wood, { bevel: 0.012, along: 'x' });
  if (!far) { for (const q of porchOf(b)) if (q.k === 'post') { const y1 = slopeY(q.z) - 0.31; k.box(q.x, P + 0.1, q.z, 0.27, 0.2, 0.27, S('rock', '#a7a193', { wear: 1.2 }), { bevel: 0.03 }); k.lathe([[0.001, 0]], 3, wood); k.in(q.x, P + 0.19, q.z, 0, () => k.lathe([[0.085, 0], [0.09, (y1 - P) * 0.4], [0.075, y1 - P - 0.12]], 9, wood)); k.beam([q.x, y1 - 0.5, q.z], [q.x - Math.sign(q.x) * 0.5, y1 + 0.02, q.z], 0.06, 0.08, wood); } else if (q.k === 'jar') jar(k, q.x, q.z, q.s!, q.c!, true, P); k.box(0, slopeY(D / 2 + 0.76) - 0.24, D / 2 + 0.76, rw - 0.1, 0.16, 0.14, dark, { bevel: 0.012, along: 'x' }); }
  if (!far) for (let i = 0; i <= Math.round(rw / 0.62); i++) { const x = -rw / 2 + 0.12 + i * (rw - 0.24) / Math.round(rw / 0.62); for (const s of [1, -1]) k.beam([x, slopeY(0) - 0.12, 0], [x, slopeY(D / 2 + E) - 0.1, s * (D / 2 + E - 0.03)], 0.065, 0.06, wood, { skip: 'Y' }); }
  slate(k, rw, D + E * 2, top - 0.04, rise, far); if (!far) for (let i = 0; i < 5; i++) { const x = (rnd() - 0.5) * (rw - 0.8), s = rnd() < 0.6 ? 1 : -1, v = (D / 2 + E) * (0.72 + 0.2 * rnd()); k.in(x, slopeY(v) + 0.1, s * v, rnd() * 6, () => rock(k, o, i, 0.36, '#8f8d83', 'rock', 0.1)); } // 壓瓦石
  // 屋簷下的紙燈和灶火分開。格窗從傍晚開始透光，不洩漏哪戶人家已經生火。
  if (!far) {
    const x = -hs * 0.93, z = D / 2 + 0.66, y = P + 1.94;
    lantern(k, x, y, z, { s: 0.76, c: '#c69759', e: 2.86, string: (slopeY(z) - y - 0.09) / 0.76 - 0.2 });
    const e = k.world(x, y - 0.09, z + 0.1);
    o.out.lamps.push({ x: e.x, y: e.y, z: e.z, c: '#ffaf65', i: 7.2, r: 4.7, night: true, pri: 0.75 });
  }
  // 灶
  if (h) { if (far) { k.box(h.flue, (top + slopeY(D / 2 + 0.17) + 0.5) / 2, D / 2 + 0.17, 0.42, 2.2, 0.38, wall, { bevel: 0.03 }); const e = k.world(h.flue, slopeY(D / 2 + 0.17) + 0.75, D / 2 + 0.17); o.out.smokes.push({ x: e.x, y: e.y, z: e.z, k: 0.95, on: b.fire === true ? undefined : b.fire }); } else k.in(h.x, P, h.z, 0, () => { hearth(k, o, b.fire ?? true, { flue: h.flue - h.x, up: slopeY(D / 2 + 0.17) - P + 0.62 }); k.in(-hs * 1.02, 0, -0.06, 0, () => kindling(k, 14)); }); }
}

/** 石階：每級由兩三塊條石拼成，踏面磨得發亮。方向 +z 為下坡；原點在階腳中央。 */
function treads(k: Kit, w: number, h: number, n: number, run: number) { for (let i = 0; i < n; i++) { const y = h * (i + 1) / n; for (let x = -w / 2; x < w / 2 - 0.02;) { let sw = w * (0.3 + 0.28 * k.rnd()); if (x + sw > w / 2 - w * 0.2) sw = w / 2 - x; k.box(x + sw / 2, y / 2 - 0.15, -run * (i + 0.5), sw - 0.014, y + 0.3 + (k.rnd() - 0.5) * 0.012, run + 0.035, S('rock', STONE[Math.floor(k.rnd() * 5)]!, { rep: 1.8, wear: 1.1 }), { bevel: 0.024, skip: 'yz' }); x += sw; } } }

export function masonWorks(ks: Kits, o: Ctx, lay: ZoneLayout): Rim[] {
  const rim: Rim[] = [], M = MASON, G = lay.terrain.ground; WALLS.forEach((w, i) => { if (w.k === 'dry') { wallOf(ks, w, i); return; } const long = w.w >= w.d, L = long ? w.w : w.d, n = Math.max(1, Math.round(L / 9)); for (let j = 0; j < n; j++) { const q = ((j + 0.5) / n - 0.5) * L, x = long ? w.x + q : w.x + w.w / 2, z = long ? w.z + w.d / 2 : w.z + q, k = ks.at(x, z); k.seed = i * 577 + j * 91 + 5; k.base = w.y0; k.in(x, w.y0, z, long ? 0 : Math.PI / 2, () => face(k, L / n, w.y1 - w.y0 + 1, rim)); k.base = 0; } });
  FLIGHTS.forEach((f, i) => { const k = ks.at(f.x0, 0); k.seed = i * 311 + 9; k.base = i * M.rise; k.in(f.x0, i * M.rise, 0, Math.PI / 2, () => treads(k, M.half * 2, M.rise, 7, (f.x0 - f.x1) / 7)); k.base = 0; });
  { const s = M.stair, k = ks.at(s.x, s.z0), h = M.up.y - 1.05, n = 16; k.seed = 77; k.base = 1.05; k.in(s.x, 1.05, s.z0, 0, () => treads(k, s.w, h, n, (s.z0 - s.z1) / n)); for (const c of stairCurbs()) { const y = (z: number) => 1.05 + h * Math.max(0, Math.min(1, (s.z0 - z) / (s.z0 - s.z1))); k.sweep([[c.x, y(s.z0) - 0.1, s.z0 + 0.45], [c.x, y(s.z0) + 0.12, s.z0 + 0.1], [c.x, y(s.z1) + 0.2, s.z1 + 0.1], [c.x, y(s.z1) + 0.5, s.z1 - 0.2]], [[0.19, -1.6], [0.19, 0.12], [0.14, 0.17], [-0.14, 0.17], [-0.19, 0.12], [-0.19, -1.6]], S('rock', '#aaa496', { rep: 1.8 })); } k.base = 0; }
  // 崖上的獅子：在同一塊山壁上留出來的
  { const { x, z, s } = M.lion, k = ks.at(x, z), y = M.pit.y; k.base = y; k.in(x, y - 0.12, z, Math.PI / 2, () => { statue(k, o, 'colossus', s, '#bdb5a2'); scaffold(k, s); }); k.base = 0; }
  lay.stones.forEach((t, i) => { const k = ks.at(t.x, t.z); k.in(t.x, G(t.x, t.z), t.z, t.rot, () => rock(k, o, t.i, t.s, ['#b3ab99', '#a49c8b', '#bdb6a4'][i % 3], 'rock', t.sink)); });
  // 山坳後面看不見的人家，只看得見煙
  for (const [x, z] of [[-26, -58], [-33, -52], [-4, -66], [7, -63], [16, -66], [29, -57], [36, -48], [40, -39], [-14, -62], [25, -66]] as const) o.out.smokes.push({ x, y: G(x, z) - 1.5, z, k: 1.5 });
  return rim;
}
/** 臉前的竹架：四根立竹、兩層橫竿、下巴高的地方鋪一層板，側面一道長梯。 */
function scaffold(k: Kit, s: number) {
  const b = S('bamboo', '#a89658', { rep: 0.8 }), rope = S('sack', '#8d7850'), Y = [0.33 * s, 0.6 * s, 0.92 * s], pole = (a: V3, c: V3, r = 0.05) => k.tube([a, [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2, (a[2] + c[2]) / 2], c], r, 7, b, { caps: true }), tie = (x: number, y: number, z: number) => k.in(x, y, z, 0.6, () => k.lathe([[0.075, -0.06], [0.085, 0], [0.075, 0.06]], 7, rope));
  for (const [u, v] of SCAFFOLD) pole([u * s, -0.1, v * s], [u * s * 0.99, 1.0 * s, v * s * 0.985], 0.062); const P = SCAFFOLD, at = (i: number, y: number): V3 => [P[i]![0] * s, y, P[i]![1] * s];
  for (const y of Y) { for (const [i, j] of [[0, 1], [0, 2], [1, 3]] as const) { const a = at(i, y), c = at(j, y), dx = (c[0] - a[0]) * 0.09, dz = (c[2] - a[2]) * 0.09; pole([a[0] - dx, a[1] + 0.02, a[2] - dz], [c[0] + dx, c[1] - 0.02, c[2] + dz]); } for (let i = 0; i < 4; i++) tie(...at(i, y)); }
  pole(at(0, 0.1), at(2, Y[1]!)); pole(at(3, 0.1), at(1, Y[1]!)); for (let i = 0; i < 4; i++) { const z = (P[0]![1] + (P[2]![1] - P[0]![1]) * (i + 0.5) / 4) * s; for (const x of [-1, 1]) k.box(x * P[1]![0] * s * 0.86, Y[1]! + 0.09, z, P[1]![0] * s * 0.44, 0.045, 0.2, S('plank', i % 2 ? '#9a8263' : '#8a7356'), { bevel: 0.01 }); } // 板只鋪兩側，讓出獅子的臉
  const L0: V3 = [P[1]![0] * s + 0.2, 0, P[1]![1] * s + 1.3], L1: V3 = [P[1]![0] * s + 0.2, Y[1]! + 0.9, P[1]![1] * s + 0.12]; for (const d of [-0.2, 0.2]) pole([L0[0] + d, L0[1], L0[2]], [L1[0] + d, L1[1], L1[2]], 0.034); for (let i = 1; i < 18; i++) { const t = i / 18; pole([L0[0] - 0.22, L1[1] * t, L0[2] + (L1[2] - L0[2]) * t], [L0[0] + 0.22, L1[1] * t, L0[2] + (L1[2] - L0[2]) * t], 0.02); }
}
/** 開了眼的獅子：在空白的眼球上刻出瞳仁。只在那之後才看得見。 */
const pupils = (k: Kit) => { for (const x of [-0.069, 0.069]) k.in(x, 0.783, 0.196, x * 1.1, () => { const r = 0.0405, cap = (a: number, b: number, n: number, q: number) => Array.from({ length: n + 1 }, (_, i) => { const t = a + (b - a) * i / n; return [Math.sin(t) * r * q, Math.cos(t) * r * q] as [number, number]; }).reverse(); k.in(0, 0, 0, 0, () => { k.lathe(cap(0.001, 0.40, 5, 1.02), 14, S('rock', '#2b2824', { wear: 0, tri: true })); k.lathe(cap(0.40, 0.56, 2, 1.06), 14, S('rock', '#d9d2c0', { wear: 1.6, tri: true })); }, Math.PI / 2 + 0.06); }); };

type Fn = (k: Kit, o: Ctx, p: Record<string, unknown>, i: number) => void;
const N = (v: unknown, d: number) => (typeof v === 'number' ? v : d);
const plinth = (k: Kit, h: number, w = 0.62, d = 0.82) => { const c = S('rock', '#a29c8d', { rep: 1.4, wear: 1.2 }); k.box(0, 0.07, 0, w + 0.14, 0.18, d + 0.14, c, { bevel: 0.03, skip: 'y' }); k.box(0, h / 2 + 0.05, 0, w, h - 0.14, d, c, { bevel: 0.02, skip: 'yY' }); k.box(0, h - 0.05, 0, w + 0.1, 0.1, d + 0.1, c, { bevel: 0.025 }); for (const s of [-1, 1]) k.box(0, h / 2 + 0.04, s * (d / 2 + 0.004), w * 0.66, h * 0.36, 0.02, S('rock', '#8d877a', { wear: 1 }), { bevel: 0.008 }); };
export const CRAFT: Record<string, Fn> = {
  /** 鎮門獅：蹲在石座上。 */
  lion: (k, o, p) => { const h = N(p.h, 0.56); plinth(k, h); statue(k, o, 'lion', 1.12, String(p.c ?? '#b3ad9d'), h); },
  /** 還留在石塊裡的獅子。 */
  lion_rough: (k, o, p) => statue(k, o, 'lion_rough', 1, String(p.c ?? '#bfb8a6')),
  /** 像貓的獅子 */
  lion_cat: (k, o, p) => statue(k, o, 'lion_cat', 0.52, String(p.c ?? '#b9b2a2')),
  lion_eyes: k => pupils(k),
  /** 一排小石獅：四代人刻的，越往右越像貓。 */
  lion_row: (k, o) => { k.box(0, 0.09, 0, 1.9, 0.2, 0.42, S('rock', '#a39d8f', { rep: 1.6, wear: 1.2 }), { bevel: 0.03, skip: 'y' }); ([['lion', 0.42, '#a8a292'], ['lion', 0.36, '#b3ad9d'], ['lion_cat', 0.34, '#b7b09f'], ['lion_cat', 0.25, '#c4bdab']] as const).forEach(([m, s, c], i) => k.in(-0.68 + i * 0.45, 0, 0, 0.1 * Math.sin(i * 2.3), () => statue(k, o, m, s, c, 0.185))); },
  /** 老石頭手上那隻：蹲在石墩上，刻了一半。 */
  work_lion: (k, o) => { k.box(0, 0.185, 0, 0.62, 0.41, 0.58, S('rock', '#9f998b', { rep: 1.5, wear: 1.1 }), { bevel: 0.035, skip: 'y' }); statue(k, o, 'lion_rough', 0.42, '#c9c2b1', 0.385); for (let i = 0; i < 16; i++) k.in(Math.sin(i * 2.4) * (0.3 + 0.02 * i), 0, Math.cos(i * 2.4) * (0.3 + 0.02 * i), i, () => k.box(0, 0.012, 0, 0.05, 0.03, 0.036, S('rock', '#cfc8b6'))); },
  /** 石砌的井圈，兩根石柱架著轆轤。 */
  stone_well: k => { const c = S('rock', '#a8a293', { rep: 1.5, wear: 1.2 }), wd = S('timber', '#7d6349'); for (let r = 0; r < 3; r++) for (let i = 0; i < 11; i++) { const a = (i + r * 0.5) / 11 * 6.283 + (k.rnd() - 0.5) * 0.06; k.in(Math.sin(a) * 0.84, 0.1 + r * 0.24, Math.cos(a) * 0.84, a, () => k.box(0, 0, 0, 0.485 + 0.02 * k.rnd(), 0.235, 0.27 + 0.04 * k.rnd(), S('rock', STONE[Math.floor(k.rnd() * 5)]!, { rep: 1.5, wear: 1 }), { bevel: 0.03 }), 0, (k.rnd() - 0.5) * 0.03); } for (let i = 0; i < 6; i++) k.in(Math.sin((i + 0.5) * 1.047) * 0.83, 0.74, Math.cos((i + 0.5) * 1.047) * 0.83, (i + 0.5) * 1.047, () => k.box(0, 0, 0, 0.93, 0.11, 0.38, c, { bevel: 0.03 })); k.disc(0.74, 0.2, 18, S('linen', '#18211f', { wear: 0 }));
    for (const x of [-1, 1]) { k.box(x * 1.16, 0.75, 0, 0.24, 1.7, 0.26, c, { bevel: 0.035 }); k.box(x * 1.16, 1.63, 0, 0.3, 0.12, 0.32, c, { bevel: 0.03 }); } k.in(0, 1.42, 0, 0, () => { k.lathe([[0.075, -1.24], [0.08, 1.24]], 10, wd); k.lathe([[0.1, -0.24], [0.115, 0], [0.1, 0.24]], 12, S('sack', '#b39b6c')); }, 0, Math.PI / 2); k.beam([1.36, 1.42, 0], [1.36, 1.12, 0.12], 0.045, 0.05, wd); k.tube([[0.04, 1.33, 0.09], [0.05, 0.86, 0.1]], 0.012, 5, S('sack', '#a88f60')); k.in(-0.5, 0.795, 0.66, 0.4, () => { k.lathe([[0.13, 0], [0.165, 0.26], [0.15, 0.26], [0.12, 0.05]], 14, S('plank', '#a98a63')); k.tube([[-0.155, 0.25, 0], [-0.1, 0.4, 0], [0.1, 0.4, 0], [0.155, 0.25, 0]], 0.009, 5, S('iron', '#55585c')); }); },
  /** 切好的石料：n 塊堆著。 */
  cutstone: (k, _o, p, i) => { const n = N(p.n, 3); k.seed = i * 331 + 17; for (let j = 0; j < n; j++) { const up = j >= 2, w = 1.1 + 0.4 * k.rnd(), h = 0.52 + 0.1 * k.rnd(), d = 0.68 + 0.12 * k.rnd(); k.in(up ? 0.1 : (j - 0.5) * 0.02, up ? 0.62 + h / 2 - 0.03 : h / 2 - 0.05, up ? 0 : (j - 0.5) * 0.82, (k.rnd() - 0.5) * 0.12, () => { k.box(0, 0, 0, w, h, d, S('rock', STONE[Math.floor(k.rnd() * 5)]!, { rep: 1.8, wear: 1 }), { bevel: 0.035 }); for (let q = 0; q < 5; q++) k.box(-w * 0.36 + q * w * 0.18, h / 2 - 0.05, d / 2 + 0.002, 0.045, 0.1, 0.012, S('rock', '#57534b', { wear: 0 })); }); } },
  /** 石匠的棚子：四根粗柱、石板頂，底下一張石案。 */
  mason_shed: (k, o) => { const w = 5.2, d = 3.8, h = 2.5, wd = S('timber', WOOD); for (const x of [-1, 1]) for (const z of [-1, 1]) k.part(() => k.in(x * SHED[0], 0, z * SHED[1], 0, () => { k.box(0, 0.1, 0, 0.36, 0.26, 0.36, S('rock', '#a39d8f', { wear: 1.2 }), { bevel: 0.04 }); k.lathe([[0.11, 0.2], [0.105, h * 0.5], [0.095, h]], 9, wd); k.beam([0, h - 0.65, 0], [-x * 0.62, h - 0.02, 0], 0.08, 0.09, wd); }), 2.2);
    for (const z of [-1, 1]) k.box(0, h + 0.05, z * SHED[1], w + 0.5, 0.18, 0.16, wd, { bevel: 0.015, along: 'x' }); for (const x of [-1, 0, 1]) { k.box(x * SHED[0], h + 0.18, 0, 0.14, 0.16, d + 0.2, wd, { bevel: 0.012, along: 'z' }); k.box(x * SHED[0], h + 0.7, 0, 0.12, 0.9, 0.12, wd); } k.box(0, h + 1.12, 0, w + 0.5, 0.15, 0.14, wd, { along: 'x' }); slate(k, w + 0.9, d + 1.3, h + 0.2, 1.05, false);
    for (let i = 0; i < 6; i++) k.in(-1.9 + i * 0.34, h - 0.06, -SHED[1] + 0.13, 0, () => { k.beam([0, 0, 0], [0, -0.3 - 0.05 * (i % 3), 0], 0.024, 0.024, S('timber', '#94724e')); i % 2 ? k.box(0, -0.36, 0, 0.15, 0.07, 0.07, S('iron', '#5a5c60'), { bevel: 0.01 }) : k.lathe([[0.012, -0.52], [0.014, -0.3]], 6, S('iron', '#6a665e')); }); void o; },
  /** 石案：攤著鎚、鑿與一片沒刻完的石頭。 */
  stone_bench_w: k => { const c = S('rock', '#a8a293', { rep: 1.6, wear: 1.2 }); for (const x of [-0.7, 0.7]) k.box(x, 0.3, 0, 0.36, 0.64, 0.62, c, { bevel: 0.03 }); k.box(0, 0.68, 0, 2.0, 0.15, 0.8, c, { bevel: 0.035 }); const ir = S('iron', '#6a6c70'), hd = S('timber', '#94724e'); k.in(-0.5, 0.79, 0.1, 0.5, () => { k.beam([0, 0.02, -0.16], [0, 0.02, 0.16], 0.03, 0.03, hd); k.box(0, 0.035, 0.17, 0.17, 0.07, 0.07, ir, { bevel: 0.012 }); }); for (let i = 0; i < 4; i++) k.in(0.02 + i * 0.1, 0.77, 0.14, 0.12 * i, () => k.lathe([[0.013, -0.1 - 0.02 * i], [0.015, 0.08], [0.02, 0.1], [0.001, 0.104]], 6, ir), Math.PI / 2); k.in(0.62, 0.76, -0.1, 0.4, () => k.box(0, 0.09, 0, 0.34, 0.2, 0.26, S('rock', '#c2baa7', { rep: 1.2 }), { bevel: 0.03 })); for (let i = 0; i < 14; i++) k.in(-0.8 + (i * 0.37) % 1.6, 0.77, -0.25 + (i * 0.23) % 0.5, i, () => k.box(0, 0.012, 0, 0.05, 0.03, 0.04, S('rock', '#cfc8b6'))); },
  /** 三腳吊架：麻繩吊著一塊石料。 */
  derrick: k => { const b = S('timber', '#7d6a55'), H = 4.3; for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; k.part(() => k.in(Math.sin(a) * 1.55, 0, Math.cos(a) * 1.55, 0, () => k.tube([[0, -0.1, 0], [-Math.sin(a) * 0.8, H * 0.52, -Math.cos(a) * 0.8], [-Math.sin(a) * 1.62, H + 0.15, -Math.cos(a) * 1.62]], t => 0.085 - 0.03 * t, 8, b, { caps: true })), 3); } k.in(0, H - 0.05, 0, 0, () => k.lathe([[0.1, -0.12], [0.14, 0], [0.1, 0.12]], 9, S('sack', '#8d7850'))); k.in(0, H - 0.34, 0, 0.4, () => { k.lathe([[0.001, -0.05], [0.13, -0.05], [0.1, 0], [0.13, 0.05], [0.001, 0.05]], 14, S('timber', '#5a4636')); }, 0, Math.PI / 2); for (const x of [-0.05, 0.05]) k.tube([[x, H - 0.3, 0], [x, 1.42, 0]], 0.014, 5, S('sack', '#b8a070')); k.in(0, 1.0, 0, 0.35, () => { k.box(0, 0, 0, 1.0, 0.62, 0.62, S('rock', '#b6af9e', { rep: 1.8, wear: 1 }), { bevel: 0.04 }); for (const x of [-0.26, 0.26]) k.box(x, 0, 0, 0.05, 0.66, 0.66, S('sack', '#8d7850')); }); },
  /** 拖石的木橇與滾木。 */
  sledge: k => { const w = S('timber', '#84694f'); for (const x of [-0.42, 0.42]) k.tube([[x, 0.2, -1.05], [x, 0.17, 0.7], [x, 0.24, 1.0], [x, 0.4, 1.22]], 0.07, 8, w, { caps: true }); for (const z of [-0.8, 0, 0.75]) k.box(0, 0.27, z, 1.05, 0.08, 0.14, w, { bevel: 0.012 }); k.in(0, 0.31, -0.1, 0.03, () => k.box(0, 0.33, 0, 0.8, 0.66, 1.25, S('rock', '#b9b2a1', { rep: 1.8, wear: 1 }), { bevel: 0.045 })); for (const z of [-0.75, 0.1, 0.95]) k.in(0, 0.07, z, 0, () => k.lathe([[0.075, -0.8], [0.07, 0.8]], 8, S('bark', '#a08a72')), 0, Math.PI / 2); k.tube([[-0.4, 0.38, 1.2], [0, 0.2, 1.75], [0.3, 0.03, 2.1], [0.1, 0.03, 2.35]], 0.016, 5, S('sack', '#a88f60')); },
  /** 廣場上的大灶：三眼灶，背靠擋土牆，上頭搭一片石板披簷。 */
  great_hearth: (k, o, p) => { hearth(k, o, true, { w: 3.0, d: 1.0, mouths: 3, flue: 1.2, up: 3.35 }); const w = S('timber', WOOD); for (const x of [-1, 1]) k.part(() => { k.box(x * 1.95, 0.1, 1.15, 0.28, 0.24, 0.28, S('rock', '#a7a193'), { bevel: 0.03 }); k.in(x * 1.95, 0.2, 1.15, 0, () => k.lathe([[0.085, 0], [0.075, 2.05]], 9, w)); }, 1.9); k.box(0, 2.3, 1.15, 4.4, 0.15, 0.14, w, { bevel: 0.012, along: 'x' }); for (let i = 0; i < 7; i++) k.beam([-2.0 + i * 0.667, 2.98, -0.62], [-2.0 + i * 0.667, 2.32, 1.55], 0.07, 0.07, w); lean(k, 4.5, 2.35, 3.05, 0.68); k.in(-2.35, 0, 0.1, 0.1, () => kindling(k, 20, 0.6)); void p; },
  /** 石牌坊：兩柱一間，橫楣刻著村名，頂上壓三片石板。 */
  paifang_stone: (k, o) => { const c = S('rock', '#b1aa9a', { rep: 1.9, wear: 1.1 }), q = 2.75; for (const x of [-1, 1]) { k.box(x * q, 0.32, 0, 0.86, 0.9, 1.12, c, { bevel: 0.05 }); k.box(x * q, 2.4, 0, 0.42, 3.6, 0.42, c, { bevel: 0.05 }); for (const z of [-1, 1]) k.in(x * q, 0.77, z * 0.42, z > 0 ? 0 : Math.PI, () => k.poly([[0.13, 0, 0], [0.13, 0.95, -0.24], [-0.13, 0.95, -0.24], [-0.13, 0, 0]].reverse() as unknown as V3[], c, [0, 0.25, 0.97])); }
    k.box(0, 3.35, 0, q * 2 + 0.9, 0.34, 0.36, c, { bevel: 0.045 }); k.box(0, 3.86, 0, q * 2 - 0.42, 0.7, 0.2, S('rock', '#a29b8b', { rep: 1.9 }), { bevel: 0.02 }); k.box(0, 4.33, 0, q * 2 + 1.3, 0.28, 0.42, c, { bevel: 0.045 }); for (const [y, w, d] of [[4.52, q * 2 + 1.9, 1.05], [4.62, q * 2 + 1.1, 0.8], [4.72, q * 2 + 0.2, 0.52]] as const) k.box(0, y, 0, w, 0.1, d, S('rock', SLATE[Math.round(y * 9) % 5]!, { wear: 1.4 }), { bevel: 0.022 });
    for (const x of [-1, 0, 1]) k.box(x * (q - 0.5), 3.86, 0, 0.12, 0.7, 0.28, c, { bevel: 0.02 }); k.box(0, 3.86, 0, 2.3, 0.62, 0.3, S('rock', '#8b8578'), { bevel: 0.02 }); for (const s of [1, -1]) { const w = k.world(0, 3.86, 0.156 * s); o.out.signs.push({ x: w.x, y: w.y, z: w.z, rot: rotOf(k) + (s < 0 ? Math.PI : 0), w: 2.05, h: 0.54, text: '石匠村', style: 'carve' }); } },
  /** 從窗縫牽到街邊的麻繩：拉一下，屋裡就響一聲。 */
  pull_rope: (k, _o, p) => { const e: V3 = [N(p.dx, 2), N(p.dy, -1), N(p.dz, 0)]; k.tube(Array.from({ length: 11 }, (_, i) => { const t = i / 10; return [e[0] * t, e[1] * t - 0.32 * 4 * t * (1 - t) * 0.5, e[2] * t] as V3; }), 0.011, 5, S('sack', '#b8a070')); k.in(e[0], e[1] - 0.02, e[2], 0, () => { k.lathe([[0.02, -0.16], [0.03, -0.1], [0.012, 0]], 7, S('sack', '#a03a2a')); }); },
  /** 簷下一排鞋：大大小小，擺得整整齊齊。 */
  shoes: k => { for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const q = [1, 0.92, 0.7, 0.55][i]!; k.in((i - 1.5) * 0.34 + s * 0.065 * q, 0, 0, s * 0.06, () => { const wide = (v: number) => 0.046 * Math.sqrt(Math.max(0, 1 - (2 * v - 1) ** 4)) * (0.9 + 0.22 * v), tall = (v: number) => 0.066 * (1 - 0.72 * v ** 2.4), at = (v: number) => -0.125 + 0.25 * v; /* 布鞋：白底、黑口 */ k.grid((u, v) => { const a = u * 6.283, r = 1.1; return [Math.cos(a) * wide(0.5 + 0.5 * Math.sin(a)) * r + 0.0001 * v, 0.024 * v, at(0.5 + 0.5 * Math.sin(a) * 1.04)]; }, 18, 1, S('linen', '#d9ceb4')); k.grid((u, q) => { const v = 0.03 + 0.94 * q; return [Math.cos(Math.PI * u) * wide(v), 0.022 + Math.sin(Math.PI * u) ** 0.7 * tall(v), at(v)]; }, 10, 9, S('linen', ['#4a5560', '#7a4a3c', '#5a6a52', '#96543c'][i]!)); k.grid((u, q) => { const v = 0.04 + 0.96 * q /* 中心留一點半徑，縮成一點的話法線會壞掉、泛白光 */, a = u * 6.283, z = 0.32 + 0.24 * v * Math.sin(a); return [Math.cos(a) * 0.029 * v, 0.026 + tall(z), at(z)]; }, 14, 2, S('linen', '#2a2521', { ao: 0.5 })); }, 0, 0, q); } },
};
/** 棚柱離中心的距離。 */
export const SHED: readonly [number, number] = [2.35, 1.65];
/** 單坡的石板披簷：後高前低。 */
function lean(k: Kit, w: number, d: number, y: number, drop: number) { const L = Math.hypot(d, drop), a = Math.atan2(drop, d), rows = Math.round(L / 0.46), sp = L / rows; k.in(0, y, -0.72, 0, () => { k.quad([[w / 2, -0.05, L], [-w / 2, -0.05, L], [-w / 2, -0.05, 0], [w / 2, -0.05, 0]], S('plank', '#6d5a49', { ao: 0.45 })); for (let r = rows - 1; r >= 0; r--) for (let x = -w / 2; x < w / 2 - 0.01;) { let sw = 0.42 + 0.5 * k.rnd(); if (x + sw > w / 2 - 0.26) sw = w / 2 - x; const t = 0.05, z1 = L - r * sp, z0 = Math.max(0, z1 - sp * 1.55), c = S('rock', SLATE[Math.floor(k.rnd() * 5)]!, { rep: 1.5, wear: 0.9 }); k.quad([[x + 0.006, 0.1, z1], [x + sw - 0.006, 0.1, z1], [x + sw - 0.006, 0, z0], [x + 0.006, 0, z0]], c, [1, 1, 0.55, 0.55]); k.quad([[x + 0.006, 0.1 - t, z1], [x + sw - 0.006, 0.1 - t, z1], [x + sw - 0.006, 0.1, z1], [x + 0.006, 0.1, z1]], c, [0.7, 0.7, 1, 1]); x += sw; } for (const s of [1, -1]) k.quad(s > 0 ? [[w / 2, -0.05, L], [w / 2, -0.05, 0], [w / 2, 0.03, 0], [w / 2, 0.09, L]] : [[-w / 2, -0.05, 0], [-w / 2, -0.05, L], [-w / 2, 0.09, L], [-w / 2, 0.03, 0]], S('rock', '#6a706c')); }, a); k.cover(w / 2, d / 2, y - drop); }
export type Statues = Record<string, THREE.BufferGeometry>;
