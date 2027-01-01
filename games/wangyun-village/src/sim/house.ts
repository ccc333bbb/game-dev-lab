// 房屋的台基、門階與門前陳設。畫面（arch.ts、decor.ts）與碰撞（layout.ts）都從這裡拿尺寸：看得到的踩得到、撞得到，看不到的不擋路。
import type { Collider } from '../data/schema.ts';
import type { Building } from './layout.ts';

export const PLINTH: Record<string, number> = { inn: 0.45, shop: 0.36, smithy: 0.26, home: 0.3, thatch: 0.2, shrine: 0.95, stone: 0.3 };
export const PILLAR: Record<string, number> = { inn: 0.15, shop: 0.125, smithy: 0.13, home: 0.11, thatch: 0.1, shrine: 0.19, stone: 0.09 };
/** 台基頂面比牆面寬出多少。 */
export const LEDGE = { side: 0.43, front: 0.93 };
/** 每級門階的進深。 */
export const TREAD = 0.3;
/** 再高就得走台階，不能一腳踩上去。 */
const CLIMB = 0.5;

export function frameOf(b: Building) {
  const style = b.style ?? 'home', P = PLINTH[style]!, pr = PILLAR[style]!, grand = style === 'inn' || style === 'shrine', nb = Math.max(3, Math.round(b.w / (grand ? 2.4 : 2.3))) | 1, bay = (b.w - pr * 2) / nb;
  return { style, P, pr, grand, nb, bay, stepW: Math.min(2.6, bay * 1.2), stepN: Math.max(1, Math.round(P / 0.16)), tall: P > CLIMB };
}
/** 屋子坐落的高度：以簷廊底下最高的地面為準，門前的磚面才不會被土埋住；低的那一側由台基往下補。 */
export function baseOf(b: Building, G: (x: number, z: number) => number): number {
  const c = Math.cos(b.rot), s = Math.sin(b.rot); let y = -1e9; for (let i = -4; i <= 4; i++) for (const k of [0, 0.5, 1]) { const u = b.w / 2 * i / 4, v = b.d / 2 + LEDGE.front * k; y = Math.max(y, G(b.x + u * c + v * s, b.z - u * s + v * c)); } return y - 0.02;
}
/** 門前擺在台基上的東西；座標以屋子為準（正面 +z），r 是腳印半徑。 */
export interface PorchItem { k: 'orchid' | 'basket' | 'jar' | 'drum' | 'barrel' | 'tools' | 'pole' | 'post'; x: number; z: number; r: number; s?: number; h?: number; c?: string }
export function porchOf(b: Building): PorchItem[] {
  const { bay, pr } = frameOf(b), W = b.w, D = b.d, out: PorchItem[] = [], jar = (c: string): PorchItem => ({ k: 'jar', x: -W / 2 + 0.4, z: D / 2 + 0.3, r: 0.26, s: 0.78, c });
  switch (b.style) {
    case 'inn': for (const s of [-1, 1]) out.push({ k: 'orchid', x: s * (bay * 0.5 + 0.42), z: D / 2 + 0.36, r: 0.2, h: 0.5 }); out.push({ k: 'pole', x: W / 2 - 0.35, z: D / 2 + 0.55, r: 0.06 }, { k: 'jar', x: -W / 2 + 0.55, z: D / 2 + 0.35, r: 0.27, s: 0.8, c: '#5a4436' }, { k: 'jar', x: -W / 2 + 1.05, z: D / 2 + 0.35, r: 0.21, s: 0.62, c: '#4a4a44' }); break;
    case 'shrine': for (const s of [-1, 1]) out.push({ k: 'drum', x: s * (bay * 0.5 + 0.55), z: D / 2 + 0.35, r: 0.3 }); break;
    case 'shop': out.push({ k: 'orchid', x: bay * 0.5 + 0.4, z: D / 2 + 0.3, r: 0.2, h: 0.42 }); if (b.id === 'clinic') out.push({ k: 'basket', x: -bay - 0.35, z: D / 2 + 0.3, r: 0.26, h: 0.24, c: '#6a7a48' }); else for (const [x, c] of [[-0.55, '#b04a2c'], [-1.15, '#a8904a'], [-1.75, '#6a7a48']] as const) out.push({ k: 'basket', x: x - bay * 0.5, z: D / 2 + 0.28, r: 0.25, h: 0.22, c }); break;
    case 'smithy': out.push({ k: 'barrel', x: bay * 0.6 + 0.3, z: D / 2 + 0.3, r: 0.29 }); break;
    case 'thatch': out.push({ k: 'basket', x: -bay * 0.62, z: D / 2 + 0.25, r: 0.28, h: 0.26 }); break;
    case 'stone': for (const q of [-1, 1]) out.push({ k: 'post', x: q * (W / 2 - 0.16), z: D / 2 + 0.76, r: 0.12, h: 2.4 }); out.push({ ...jar('#5b4a3e'), x: -(b.hearth ?? 1) * (W / 2 - 0.62) }); break;
    default: out.push({ k: 'tools', x: b.vacant ? -bay * 0.55 - 0.45 : bay * 0.55 + 0.45, z: D / 2 - pr + 0.05, r: 0.2 }, jar(b.vacant ? '#5a4a3c' : '#6b4a38'));
  }
  return out;
}
/** 石屋的灶砌在簷下，靠著門邊的牆：中心、寬、深，座標同上。煙囪貼牆穿出屋簷。 */
export const HEARTH = { w: 1.5, d: 0.76, h: 0.8 };
export const hearthOf = (b: Building) => (b.style === 'stone' && b.hearth ? { x: b.hearth * (b.w / 2 - 1.3), z: b.d / 2 + HEARTH.d / 2, flue: b.hearth * (b.w / 2 - 1.3) + b.hearth * 0.5 } : null);
/** 鐵匠鋪側棚的柱腳。 */
const SHED: Record<string, (b: Building) => [number, number][]> = { smithy: b => [[-2.0, 2.0], [-2.0, -2.0], [1.9, 2.0]].map(([x, z]) => [-b.w / 2 - 2.0 + x!, 0.7 + z!]) };

/** 牆、台基邊緣與門前陳設的碰撞體。矮台基踩得上去，只有牆擋人；祠堂的高台基整圈擋住，只留台階。 */
export function houseColliders(b: Building): Collider[] {
  const f = frameOf(b), c = Math.cos(b.rot), s = Math.sin(b.rot), at = (u: number, v: number): [number, number] => [b.x + u * c + v * s, b.z - u * s + v * c], out: Collider[] = [], box = (u: number, v: number, w: number, d: number, h: number, wall = false) => { const [x, z] = at(u, v); out.push({ box: [x, z, w, d], rot: b.rot, h, ...(wall ? { wall } : {}) }); };
  box(0, 0, b.w + 0.12, b.d + 0.12, 3.2 * b.floors + 2, true);
  if (f.tall) {
    const hw = b.w / 2 + LEDGE.side, gap = f.stepW / 2 + 0.03; box(0, -LEDGE.side / 2, hw * 2, b.d + LEDGE.side, f.P);
    for (const q of [-1, 1]) { box(q * (gap + hw) / 2, b.d / 2 + LEDGE.front / 2, hw - gap, LEDGE.front, f.P); box(q * (f.stepW / 2 + 0.16), b.d / 2 + LEDGE.front + 0.9, 0.26, 1.9, f.P * 0.8); }
  } else for (const p of porchOf(b)) { const [x, z] = at(p.x, p.z); out.push({ circle: [x, z, p.r], h: p.k === 'pole' ? 4 : p.k === 'post' ? 2.4 : 0.6 }); }
  { const q = hearthOf(b); if (q) box(q.x, q.z, HEARTH.w, HEARTH.d, HEARTH.h); }
  for (const [u, v] of SHED[f.style]?.(b) ?? []) { const [x, z] = at(u, v); out.push({ circle: [x, z, 0.1], h: 2.6 }); }
  return out;
}
/** 腳底高度：台基頂面、門階，以及矮台基邊緣抬腳的一小段。 */
export interface Deck { x: number; z: number; c: number; s: number; hu: number; v0: number; v1: number; base: number; P: number; stepW: number; len: number; n: number; tall: boolean; r2: number }
export function deckOf(b: Building, G: (x: number, z: number) => number): Deck {
  const f = frameOf(b), v1 = b.d / 2 + LEDGE.front, len = f.stepN * TREAD; return { x: b.x, z: b.z, c: Math.cos(b.rot), s: Math.sin(b.rot), hu: b.w / 2 + LEDGE.side, v0: -b.d / 2 - LEDGE.side, v1, base: baseOf(b, G), P: f.P + 0.01, stepW: f.stepW, len, n: f.stepN, tall: f.tall, r2: Math.hypot(b.w / 2 + 1, v1 + len + 0.6) ** 2 };
}
const cl01 = (v: number) => Math.max(0, Math.min(1, v));
export function deckHeight(q: Deck, x: number, z: number, y: number): number {
  const dx = x - q.x, dz = z - q.z; if (dx * dx + dz * dz > q.r2) return y; const u = Math.abs(dx * q.c - dz * q.s), v = dx * q.s + dz * q.c, top = q.base + q.P, off = Math.max(u - q.hu, q.v0 - v, v - q.v1);
  if (off <= 0) return Math.max(y, top); let h = y; const t = v - q.v1;
  if (t > 0 && t < q.len + 0.2) { const side = q.tall ? +(u > q.stepW / 2 + 0.05) : cl01((u - q.stepW / 2) / 0.25); h = Math.max(h, y + (q.base + q.P * cl01(1 + 0.5 / q.n - t / q.len) - y) * (1 - side)); }
  if (!q.tall && off < 0.3) h = Math.max(h, y + (top - y) * (1 - off / 0.3)); return h;
}
