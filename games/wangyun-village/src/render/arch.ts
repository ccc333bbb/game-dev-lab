// 參數化中式建築：台基、柱網、枋樑、格扇、曲面瓦頂（瓦壟、瓦當、滴水、正脊垂脊、起翹）。所有尺寸以公尺計。
import type { Condition } from '../data/schema.ts';
import type { Building } from '../sim/layout.ts';
import { frameOf, LEDGE, PILLAR, PLINTH, TREAD } from '../sim/house.ts';
import { Kit, S, type Surf } from './kit.ts';

type V3 = readonly [number, number, number];
export interface Lamp { x: number; y: number; z: number; c: string; i: number; r: number; night: boolean; /** 大白天剩幾成亮；不寫就是一樣亮 */ day?: number; flick?: number; pri?: number; /** 沒有看得見的燈具，不畫光暈 */ halo?: boolean; /** 只在條件成立時亮 */ on?: Condition | undefined }
export interface Sign { x: number; y: number; z: number; rot: number; w: number; h: number; text: string; style: 'board' | 'banner' | 'couplet' | 'paper' | 'etch' | 'scroll' | 'label' | 'ink' | 'gilt' | 'carve'; tilt?: number }
export interface Smoke { x: number; y: number; z: number; k: number; on?: Condition | undefined }
export interface Out { lamps: Lamp[]; signs: Sign[]; smokes: Smoke[]; flames: { x: number; y: number; z: number; s: number; on?: Condition | undefined }[]; /** 隨劇情出現的幾何 */ alts: Map<string, { on: Condition; kit: Kit }>; cloths: { x: number; y: number; z: number; rot: number; w: number; h: number; c: string; text?: string; cut?: boolean }[]; peeks: Peek[]; /** 南窗與門：光束的起點，中心、寬、高 */ shafts: [number, number, number, number, number][] }
/** 敞開的門窗：看得進屋裡。fy 為屋內地板高。 */
export interface Peek { x: number; y: number; z: number; rot: number; w: number; h: number; fy: number }
export const newOut = (): Out => ({ lamps: [], signs: [], smokes: [], flames: [], cloths: [], peeks: [], shafts: [], alts: new Map() });
const sm = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const WOOD = '#6b4a35', DARK = '#4b362a';

export interface RoofSpec { /** 牆線尺寸與頂高：在牆頂與屋面之間補上拱眼壁，免得從簷下看穿閣樓。 */ wall?: [number, number, number]; w: number; d: number; y: number; h: number; tb?: number; wg?: number; up?: number; tile?: string; ridge?: string; pitch?: number; kind?: 'tile' | 'thatch'; soffit?: string; gableWall?: Surf; owl?: boolean; t0?: number; rafter?: string }
/** 曲面屋頂，原點在建築中心、y 為簷口高。tb<1 時為歇山：下段四坡、上段兩坡。t0>0 時只留下圍的腰簷。 */
export function roof(k: Kit, o: RoofSpec) {
  const W = o.w, D = o.d, H = o.h, tb = o.tb ?? 1, Wg = o.wg ?? W, up = o.up ?? 0.35, t0 = o.t0 ?? 0, hip = tb < 1, tile = S('clay', o.tile ?? '#59646b', { band: true }), thatch = o.kind === 'thatch';
  k.cover(W / 2, D / 2, o.y, up, hip);
  const Y = (t: number) => o.y + H * (0.56 * (1 - t) + 0.44 * (1 - t) ** 2), half = (t: number) => (!hip || t <= tb ? Wg / 2 : Wg / 2 + (W - Wg) / 2 * (t - tb) / (1 - tb));
  const g = (t: number) => (hip ? Math.max(0, (t - tb * 0.8) / (1 - tb * 0.8)) ** 1.6 : t ** 2.6), lift = (q: number, t: number) => up * sm(0.42, 1, q) ** 1.7 * g(t);
  const main = (s: number, t: number, sg: number): V3 => { const q = Math.min(1, Math.abs(s) / half(t)), l = lift(q, t); return [s + (hip && t > tb ? Math.sign(s) * l * 0.35 : 0), Y(t) + l, sg * (t * D / 2 + l * 0.35)]; }; // 翹角處兩面屋坡同時外擴，戧脊線上才接得起來
  const side = (s: number, t: number, sg: number): V3 => { const q = Math.min(1, Math.abs(s) / (t * D / 2)), l = lift(q, t); return [sg * (half(t) + l * 0.35), Y(t) + l, s + Math.sign(s) * l * 0.35]; };
  const field = (f: (s: number, t: number, sg: number) => V3, sg: number, S0: number, start: (s: number) => number, flipX: boolean) => {
    if (thatch) return; const sp = o.pitch ?? 0.27, n = Math.max(2, Math.round(S0 * 2 / sp)), st = S0 * 2 / n, R = st * 0.27;
    for (let i = 0; i <= n; i++) { // 筒瓦
      const s = -S0 + i * st, a = Math.max(t0, start(s)); if (a > 0.985) continue; const nv = Math.max(2, Math.round((1 - a) * 8)), rows: number[][] = []; let len = 0, prev: V3 | null = null; const off = k.rnd(); const q0 = Math.abs(s) / S0;
      for (let j = 0; j <= nv; j++) {
        const t = a + (1 - a) * j / nv, p = f(s, t, sg), p2 = f(s, Math.min(1, t + 0.02), sg), p1 = f(s, Math.max(0, t - 0.02), sg); if (prev) len += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]); prev = p;
        const dx = p2[0] - p1[0], dy = p2[1] - p1[1], dz = p2[2] - p1[2], dl = Math.hypot(dx, dy, dz) || 1; const lx = flipX ? 0 : 1, lz = flipX ? 1 : 0; let nx = lz * dy - 0 * dz, ny = lx * dz - lz * dx, nz = -lx * dy; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; } const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl; void dl;
        rows.push([0, 1, 2, 3, 4].map(e => { const an = Math.PI * e / 4, c = Math.cos(an), h = Math.sin(an); return k.vert(p[0] + lx * c * R + nx * h * R, p[1] + ny * (h * R * 1.05 + 0.01), p[2] + lz * c * R + nz * h * R, lx * c + nx * h, ny * h, lz * c + nz * h, off + e * 0.12, len / 0.9, tile, 0.55 + 0.45 * h); }));
      }
      const fl = flipX ? sg < 0 : sg > 0; for (let j = 0; j < nv; j++) for (let e = 0; e < 4; e++) { const A = rows[j]![e]!, B = rows[j]![e + 1]!, C = rows[j + 1]![e + 1]!, Dd = rows[j + 1]![e]!; fl ? k.quadI(A, B, C, Dd) : k.quadI(B, A, Dd, C); }
      const e = f(s, 1, sg), ry = flipX ? (sg > 0 ? Math.PI / 2 : -Math.PI / 2) : sg > 0 ? 0 : Math.PI; // 瓦當
      k.in(e[0], e[1] + 0.02, e[2], ry, () => { k.disc2(R * 1.18, 8, 0.02, S('clay', '#4d575c', { wear: 2 })); }); void q0;
      if (i < n) { const m = f(s + st / 2, 1, sg), sag = 0.09; if (Math.max(start(s), start(s + st)) < 0.98) k.in(m[0], m[1], m[2], ry, () => k.poly([[-st * 0.3, -0.005, 0.005], [0, -sag, 0.012], [st * 0.3, -0.005, 0.005]], S('clay', '#4d575c'), [0, 0, 1])); } // 滴水
    }
  };
  const pan = (f: (s: number, t: number, sg: number) => V3, sg: number, S1: (t: number) => number, a: number, b: number, nu: number, flip: boolean) => {
    const surf = thatch ? S('thatch', o.tile ?? '#d8c9a4') : S('clay', o.tile ? shade(o.tile, 0.62) : '#363e42', { band: true }), th = thatch ? 0.34 : 0.13, sl = (t: number) => Math.hypot(t * D / 2, Y(0) - Y(t)); const P = (u: number, v: number): V3 => { const t = a + (b - a) * v; return f((u * 2 - 1) * S1(t), t, sg); };
    const nudge = thatch ? 1 : 0; k.grid((u, v) => { const p = P(u, v); return [p[0], p[1] + nudge * 0.02 * Math.sin(u * 40 + v * 9), p[2]]; }, nu, thatch ? 10 : 7, surf, { flip, uv: (u, v) => { const t = a + (b - a) * v; return [(u * 2 - 1) * S1(t) / (thatch ? 1.8 : 0.9), sl(t) / (thatch ? 1.8 : 0.9)]; }, ao: () => (thatch ? 1 : 0.72) });
    k.grid((u, v) => { const p = P(u, v); return [p[0], p[1] - th, p[2]]; }, nu, 4, S('plank', o.soffit ?? '#7a6552', { ao: 0.42 }), { flip: !flip, uv: (u, v) => { const t = a + (b - a) * v; return [(u * 2 - 1) * S1(t) / 1.8, sl(t) / 1.8]; } });
    k.grid((u, v) => { const p = P(u, 1); return [p[0], p[1] - th * (1 - v), p[2]]; }, nu, 1, thatch ? S('thatch', '#9a8a68') : S('timber', DARK), { flip: !flip, uv: (u, v) => [u * S1(1) * 2, v * th] });
  };
  for (const sg of [1, -1]) {
    const start = (s: number) => { const a = Math.abs(s); return !hip || a <= Wg / 2 ? 0 : tb + (a - Wg / 2) / ((W - Wg) / 2) * (1 - tb); };
    if (hip) { pan(main, sg, half, Math.max(t0, tb), 1, 14, sg > 0); if (t0 < tb) pan(main, sg, half, t0, tb, 10, sg > 0); } else pan(main, sg, half, t0, 1, 16, sg > 0);
    field(main, sg, (hip ? W : Wg) / 2 - 0.05, start, false);
    if (hip) { pan(side, sg, t => t * D / 2, Math.max(t0, tb), 1, 12, sg < 0); field(side, sg, D / 2 - 0.05, s => Math.max(tb, Math.abs(s) / (D / 2)), true); }
  }
  if (o.wall) { const [ww, wd2, wy] = o.wall, fr = S('plank', '#4a382c', { ao: 0.5 }), tz = Math.min(0.99, wd2 / D), tx = hip && ww / 2 > Wg / 2 ? tb + (ww / 2 - Wg / 2) / ((W - Wg) / 2) * (1 - tb) : 0, n = 12;
    for (const sg of [1, -1]) for (let i = 0; i < n; i++) { const a = (i / n - 0.5) * ww * sg, b = ((i + 1) / n - 0.5) * ww * sg, ya = main(a, tz, sg)[1] - 0.1, yb = main(b, tz, sg)[1] - 0.1; k.quad([[a, wy, sg * wd2 / 2], [b, wy, sg * wd2 / 2], [b, yb, sg * wd2 / 2], [a, ya, sg * wd2 / 2]], fr); if (tx) { const c = (i / n - 0.5) * wd2 * -sg, d = ((i + 1) / n - 0.5) * wd2 * -sg, yc = side(c, tx, sg)[1] - 0.1, yd = side(d, tx, sg)[1] - 0.1; k.quad([[sg * ww / 2, wy, c], [sg * ww / 2, wy, d], [sg * ww / 2, yd, d], [sg * ww / 2, yc, c]], fr); } } }
  // 椽子
  const rc = S('timber', o.rafter ?? '#7d5b42', { ao: 0.6 }), rn = Math.round(W / 0.42); if (!thatch) for (const sg of [1, -1]) for (let i = 1; i < rn; i++) { const s = -W / 2 + i * W / rn, a = f3(main(s * Math.min(1, half(0.72) / (W / 2)), 0.72, sg)), b = f3(main(s, 0.985, sg)); k.beam([a[0], a[1] - 0.19, a[2]], [b[0], b[1] - 0.17, b[2]], 0.07, 0.08, rc, { skip: 'yY'.slice(1) }); }
  if (hip && !thatch) { const m = Math.round(D / 0.42); for (const sg of [1, -1]) for (let i = 1; i < m; i++) { const s = -D / 2 + i * D / m, t = 0.75, a = side(s * t, t, sg), b = side(s, 0.985, sg); k.beam([a[0], a[1] - 0.19, a[2]], [b[0], b[1] - 0.17, b[2]], 0.07, 0.08, rc, { skip: 'Y' }); } }
  const rs = S('clay', o.ridge ?? '#4a5459', { wear: 1.2 }), rid = (h: number, w: number): [number, number][] => [[w * 0.62, -0.04], [w * 0.62, h * 0.18], [w * 0.38, h * 0.24], [w * 0.38, h * 0.74], [w * 0.6, h * 0.8], [w * 0.5, h], [-w * 0.5, h], [-w * 0.6, h * 0.8], [-w * 0.38, h * 0.74], [-w * 0.38, h * 0.24], [-w * 0.62, h * 0.18], [-w * 0.62, -0.04]];
  if (thatch) { const Lr = half(0) * 2; k.tube(Array.from({ length: 9 }, (_, i) => [-Lr / 2 - 0.1 + (Lr + 0.2) * i / 8, Y(0) + 0.02 + 0.05 * Math.sin(i * 2.1), 0] as V3), 0.24, 9, S('thatch', '#c2b088'), { caps: true }); for (let i = 0; i <= 6; i++) { const x = -Lr / 2 + Lr * i / 6; k.beam([x, Y(0) + 0.24, -0.34], [x + 0.06, Y(0) - 0.12, 0.5], 0.05, 0.05, S('timber', '#8a7354')); k.beam([x, Y(0) + 0.24, 0.34], [x - 0.06, Y(0) - 0.12, -0.5], 0.05, 0.05, S('timber', '#8a7354')); } }
  else if (t0 === 0) { // 正脊：兩端起翹＋吻獸
    const Lr = Wg - 0.1, top = Y(0), rh = o.owl ? 0.42 : 0.3; k.sweep(Array.from({ length: 13 }, (_, i) => { const u = i / 12 * 2 - 1; return [u * Lr / 2, top + (o.owl ? 0.16 : 0.24) * Math.abs(u) ** 4, 0] as V3; }), rid(rh, 0.2), rs);
    for (const sx of [1, -1]) k.in(sx * (Lr / 2 - 0.05), top + rh * 0.7, 0, sx > 0 ? 0 : Math.PI, () => { const z = o.owl ? 1.25 : 0.72; k.sweep([[-0.28 * z, 0.0, 0], [-0.05 * z, 0.05 * z, 0], [0.14 * z, 0.2 * z, 0], [0.2 * z, 0.42 * z, 0], [0.12 * z, 0.62 * z, 0], [-0.06 * z, 0.66 * z, 0]], [[0.075, -0.16], [0.085, 0], [0.05, 0.16], [-0.05, 0.16], [-0.085, 0], [-0.075, -0.16], [0.075, -0.16]].map(([a, b]) => [a! * z, b! * z] as const), rs, { scale: t => 1 - 0.72 * t, up: [-0.6, 1, 0] }); });
  }
  if (!thatch) for (const sx of [1, -1]) for (const sg of [1, -1]) { // 垂脊／戧脊
    const e = Wg / 2 - 0.1, p: V3[] = []; if (t0 < tb) { for (let i = 0; i <= 8; i++) { const t = t0 + (Math.min(tb, 0.97) - t0) * i / 8, q = main(sx * e, t, sg); p.push([q[0], q[1] + 0.03, q[2]]); } k.sweep(p, rid(0.2, 0.15), rs); }
    if (hip) { const r: V3[] = []; for (let i = 0; i <= 8; i++) { const t = Math.max(t0, tb) + (1.03 - Math.max(t0, tb)) * i / 8, tt = Math.min(1, t), q = main(sx * half(tt), tt, sg), x = t > 1 ? 0.12 : 0; r.push([q[0] + sx * x, q[1] + 0.03 + x * 0.9, q[2] + sg * x]); } k.sweep(r, rid(0.2, 0.16), rs, { scale: t => 1 - 0.25 * t }); }
    else { const q = p[8]!; k.in(q[0], q[1] + 0.1, q[2], sg > 0 ? 0 : Math.PI, () => k.sweep([[0, 0, -0.1], [0, 0.03, 0.08], [0, 0.14, 0.2]], [[0.05, -0.1], [0.05, 0.08], [-0.05, 0.08], [-0.05, -0.1], [0.05, -0.1]], rs, { scale: t => 1 - 0.5 * t })); }
  }
  // 山花與博風板
  if (t0 === 0) for (const sx of [1, -1]) {
    const x = sx * (Wg / 2 - (hip ? 0.12 : 0.62)), te = Math.min(tb, 0.92), pts: V3[] = []; for (let i = 0; i <= 8; i++) { const t = te * (1 - i / 8); pts.push([x, Y(t) - 0.13, sx > 0 ? t * D / 2 : -t * D / 2]); } for (let i = 1; i <= 8; i++) { const t = te * i / 8; pts.push([x, Y(t) - 0.13, sx > 0 ? -t * D / 2 : t * D / 2]); }
    const surf = o.gableWall ?? S('plank', WOOD, { ao: 0.8 }), c: V3 = [x, (Y(0) + Y(te)) / 2 - 0.2, 0]; for (let i = 0; i + 1 < pts.length; i++) k.poly([c, pts[i]!, pts[i + 1]!], surf, [sx, 0, 0], [[0, 0, 1], [0, 1, 0]]); k.poly([c, pts[pts.length - 1]!, pts[0]!], surf, [sx, 0, 0], [[0, 0, 1], [0, 1, 0]]);
    if (hip) k.box(sx * (Wg / 2 - 0.05), Y(te) - 0.11, 0, 0.26, 0.1, te * D + 0.16, S('timber', DARK)); // 山花腳與側坡之間的縫
    if (!hip) { k.beam([x + sx * 0.02, Y(te) - 0.2, -te * D / 2], [x + sx * 0.02, Y(te) - 0.2, te * D / 2], 0.12, 0.2, S('timber', WOOD)); k.beam([x + sx * 0.02, Y(te) - 0.2, 0], [x + sx * 0.02, Y(0) - 0.2, 0], 0.12, 0.14, S('timber', WOOD)); }
    for (const sg of [1, -1]) k.sweep(Array.from({ length: 8 }, (_, i) => { const q = main(sx * (Wg / 2 - 0.02), (hip ? tb * 0.98 : 0.985) * i / 7, sg); return [q[0], q[1] - 0.13, q[2]] as V3; }), [[0.03, -0.17], [0.03, 0.08], [-0.03, 0.08], [-0.03, -0.17], [0.03, -0.17]], S('timber', DARK));
    k.in(sx * (Wg / 2 + 0.03), Y(0) - 0.32, 0, 0, () => { k.box(0, 0, 0, 0.04, 0.3, 0.16, S('timber', DARK)); k.box(0, -0.17, 0, 0.04, 0.14, 0.3, S('timber', DARK)); }); // 懸魚
  }
  return { Y, half };
}
const f3 = (v: V3) => v;
const shade = (h: string, k: number) => '#' + [1, 3, 5].map(i => Math.round(parseInt(h.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');

let vacant = false; // 正在蓋的這棟有沒有人住
/** 格扇窗：外框、欞條、糊紙。朝 +z，寬 w 高 h，中心在原點。lit＝夜裡透光。 */
export function lattice(k: Kit, w: number, h: number, o: { c?: string; nx?: number; ny?: number; lit?: number; paper?: string; back?: boolean; style?: 'grid' | 'step' } = {}) {
  const c = S('timber', o.c ?? WOOD), b = 0.055, nx = o.nx ?? Math.max(3, Math.round(w / 0.17)), ny = o.ny ?? Math.max(3, Math.round(h / 0.2)), iw = w - b * 2, ih = h - b * 2;
  if (vacant) { // 屋裡是黑的，窗紙剩幾片，缺口邊緣參差
    k.quad([[-iw / 2, -ih / 2, -0.03], [iw / 2, -ih / 2, -0.03], [iw / 2, ih / 2, -0.03], [-iw / 2, ih / 2, -0.03]], S('timber', '#0d0b09', { wear: 0 }), [0.2, 0.2, 0.2, 0.2]); const cw = iw / nx, ch = ih / ny, pp = S('linen', '#a89c80', { wear: 0.6 }); let sd = Math.abs(Math.round(k.world(0, 0, 0).x * 131 + k.world(0, 0, 0).z * 57)) + 7; const rn = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const q = rn(), x0 = -iw / 2 + cw * i, y0 = -ih / 2 + ch * j; if (q < 0.26) continue; if (q > 0.52) { k.quad([[x0, y0, -0.012], [x0 + cw, y0, -0.012], [x0 + cw, y0 + ch, -0.012], [x0, y0 + ch, -0.012]], pp, [0.6, 0.6, 0.6, 0.6]); continue; } const n = 5, up = rn() < 0.6, e: V3[] = []; for (let m = 0; m <= n; m++) e.push([x0 + cw * m / n, y0 + ch * (0.25 + 0.6 * rn()), -0.006 - 0.012 * rn()]); for (let m = 0; m < n; m++) { const a = e[m]!, b_ = e[m + 1]!, yb = up ? y0 + ch : y0, u = [a[0], yb, -0.012] as V3, v = [b_[0], yb, -0.012] as V3; k.quad(up ? [a, b_, v, u] : [u, v, b_, a], pp, [0.55, 0.55, 0.6, 0.6]); } }
  } else k.quad([[-iw / 2, -ih / 2, -0.012], [iw / 2, -ih / 2, -0.012], [iw / 2, ih / 2, -0.012], [-iw / 2, ih / 2, -0.012]], S('linen', o.paper ?? '#e6dcc2', { e: o.lit ?? 1, wear: 0.05 }), [0.8, 0.8, 0.8, 0.8]);
  for (const s of [1, -1]) { k.box(s * (w - b) / 2, 0, 0.01, b, h, 0.07, c, { bevel: 0.008, skip: 'z' }); k.box(0, s * (h - b) / 2, 0.01, w, b, 0.07, c, { bevel: 0.008, skip: 'z' }); }
  const t = 0.018, bar = (x: number, y: number, bw: number, bh: number) => k.box(x, y, 0.006, bw, bh, 0.03, c, { skip: 'z', aoB: 0.85 });
  if (o.style === 'step') { // 步步錦
    for (let i = 1; i < 3; i++) { bar(0, -ih / 2 + ih * i / 3, iw, t); } for (const s of [-1, 1]) { bar(s * iw * 0.25, 0, t, ih); bar(s * iw * 0.375, ih * 0.33, iw * 0.25, t); bar(s * iw * 0.375, -ih * 0.33, iw * 0.25, t); bar(s * iw * 0.12, ih * 0.08, t, ih * 0.16); bar(s * iw * 0.12, -ih * 0.08, t, ih * 0.16); } bar(0, 0, iw * 0.5, t); bar(0, ih * 0.33, t, ih * 0.33); bar(0, -ih * 0.33, t, ih * 0.33);
  } else { for (let i = 1; i < nx; i++) bar(-iw / 2 + iw * i / nx, 0, t, ih); for (let i = 1; i < ny; i++) bar(0, -ih / 2 + ih * i / ny, iw, t); }
}
/** 格扇門一扇：上格心、下裙板。底邊在 y=0。 */
export function leaf(k: Kit, w: number, h: number, c = WOOD, lit = 1) {
  const wd = S('timber', c), lo = h * 0.36; for (const s of [1, -1]) k.box(s * (w - 0.07) / 2, h / 2, 0, 0.07, h, 0.06, wd, { bevel: 0.008 }); for (const y of [0.05, lo, h - 0.04]) k.box(0, y, 0, w - 0.14, 0.09, 0.055, wd, { bevel: 0.008 });
  k.box(0, lo / 2 + 0.02, -0.005, w - 0.14, lo - 0.1, 0.022, S('plank', c, { ao: 0.85 }), { skip: 'yY' }); k.box(0, lo / 2 + 0.02, 0.012, w * 0.5, lo * 0.5, 0.02, wd, { bevel: 0.009, skip: 'z' }); k.in(0, (lo + h) / 2, 0, 0, () => lattice(k, w - 0.14, h - lo - 0.12, { c, lit, style: w > 0.6 ? 'step' : 'grid' }));
}
export function lantern(k: Kit, x: number, y: number, z: number, o: { s?: number; c?: string; e?: number; string?: number } = {}) {
  const s = o.s ?? 1, e = o.e ?? 3; k.in(x, y, z, 0, () => {
    const p: [number, number][] = []; for (let i = 0; i <= 8; i++) { const a = -1.15 + 2.3 * i / 8; p.push([0.17 * Math.cos(a) ** 0.75, 0.185 * Math.sin(a) / 0.91]); }
    k.lathe(p, 12, S('linen', o.c ?? '#b83a26', { e, wear: 0 }), { flute: 0.018 }); for (const q of [1, -1]) k.lathe([[0.075, q > 0 ? 0.165 : -0.205], [0.085, q > 0 ? 0.17 : -0.20], [0.085, q > 0 ? 0.20 : -0.17], [0.075, q > 0 ? 0.205 : -0.165]], 10, S('iron', '#c9a55c')); k.disc(0.085, 0.2, 10, S('iron', '#8a6f3c'));
    k.tube([[0, 0.2, 0], [0, 0.2 + (o.string ?? 0.25), 0]], 0.008, 4, S('sack', '#3a2a20')); k.lathe([[0.016, -0.24], [0.022, -0.29], [0.03, -0.46], [0.02, -0.47]], 7, S('sack', '#a5301f')); k.lathe([[0.02, -0.2], [0.028, -0.225], [0.016, -0.245]], 7, S('iron', '#c9a55c'));
  }, 0, 0, s);
}
const lamp = (out: Out, k: Kit, x: number, y: number, z: number, c = '#ffb066', i = 9, r = 8) => { const w = k.world(x, y, z); out.lamps.push({ x: w.x, y: w.y, z: w.z, c, i, r, night: true }); };
/** 柱：石礎＋收分圓柱。 */
const column = (k: Kit, x: number, z: number, y0: number, h: number, r: number, s: Surf) => { k.at_(x, y0, z); k.lathe([[r * 1.55, 0], [r * 1.6, 0.05], [r * 1.7, 0.11], [r * 1.35, 0.17], [r * 1.05, 0.2]], 12, S('block', '#a7a49a')); k.lathe([[r, 0.19], [r * 1.02, h * 0.35], [r * 0.9, h]], 12, s); k.pop(); };
/** 斗拱（簡化三層）。 */
function bracket(k: Kit, x: number, y: number, z: number, s: number, c: string) { k.in(x, y, z, 0, () => { const w = S('timber', c, { ao: 0.75 }); k.box(0, 0.06, 0, 0.24, 0.12, 0.24, w, { bevel: 0.025 }); k.box(0, 0.17, 0, 0.62, 0.1, 0.1, w, { bevel: 0.02 }); k.box(0, 0.17, 0.14, 0.1, 0.1, 0.56, w, { bevel: 0.02 }); for (const q of [-1, 0, 1]) k.box(q * 0.26, 0.255, 0, 0.13, 0.08, 0.13, w, { bevel: 0.015 }); k.box(0, 0.255, 0.36, 0.13, 0.08, 0.13, w, { bevel: 0.015 }); k.box(0, 0.33, 0.36, 0.7, 0.08, 0.09, w, { bevel: 0.015 }); }, 0, 0, s); }
/** 石階：正面 +z，自 y=h 降到 0；底下多埋一截，門前地勢低一點也不會懸空。 */
export function steps(k: Kit, x: number, z: number, w: number, h: number, n: number, run = 0.3, s = S('block', '#b0ada2')) { for (let i = 0; i < n; i++) { const y = h * (n - i) / n; k.box(x, (y - 0.35) / 2, z + run * (i + 0.5), w, y + 0.35, run + 0.02, s, { bevel: 0.018, skip: 'yz' }); } }

export interface Style { plinth: number; fh: number; eave: number; col: string; roofH: number; tile: string; pillar: number }
export const STYLE: Record<string, Style> = {
  inn: { plinth: PLINTH.inn!, fh: 3.05, eave: 1.15, col: '#8a4a33', roofH: 0.56, tile: '#5b6a70', pillar: PILLAR.inn! }, shop: { plinth: PLINTH.shop!, fh: 2.95, eave: 1.0, col: '#6f4d36', roofH: 0.62, tile: '#59666a', pillar: PILLAR.shop! },
  smithy: { plinth: PLINTH.smithy!, fh: 2.8, eave: 0.95, col: '#584333', roofH: 0.6, tile: '#50585a', pillar: PILLAR.smithy! }, home: { plinth: PLINTH.home!, fh: 2.6, eave: 0.85, col: '#6a5240', roofH: 0.64, tile: '#626a68', pillar: PILLAR.home! },
  thatch: { plinth: PLINTH.thatch!, fh: 2.3, eave: 0.95, col: '#77614a', roofH: 0.86, tile: '#cdbb90', pillar: PILLAR.thatch! }, shrine: { plinth: PLINTH.shrine!, fh: 3.5, eave: 1.5, col: '#7e3426', roofH: 0.6, tile: '#4c5f63', pillar: PILLAR.shrine! },
};
/** 一棟建築。呼叫前 kit 已移到建築位置並轉向（正面 +z、y=0 為門前地面）。 */
export function building(k: Kit, b: Building, out: Out) {
  const st = STYLE[b.style ?? 'home']!, W = b.w, D = b.d, P = st.plinth, H = st.fh, wall = b.wall ?? '#d8ccb0', wood = S('timber', st.col), dark = S('timber', DARK), pl = b.style === 'thatch' ? S('mud', wall) : S('plaster', wall), pw = S(b.style === 'home' || b.style === 'smithy' ? 'mud' : 'plaster_worn', wall), pr = st.pillar; k.seed = Math.abs(Math.round(b.x * 97 + b.z * 131)) + 3;
  const { grand, nb, bay, stepW, stepN } = frameOf(b), xs = Array.from({ length: nb + 1 }, (_, i) => -W / 2 + pr + bay * i), zs = [-D / 2 + pr, 0, D / 2 - pr]; vacant = !!b.vacant;
  // 台基
  k.box(0, P / 2 - 0.5, 0.25, W + 0.7, P + 1.0, D + 1.2, S('block', '#a9a69b'), { bevel: 0.03, skip: 'y' }); k.box(0, P - 0.05, 0.25, W + 0.86, 0.12, D + 1.36, S('flag', '#b9b5a8'), { bevel: 0.03, skip: 'y' }); steps(k, 0, D / 2 + LEDGE.front, stepW, P, stepN, TREAD);
  if (b.style === 'shrine') for (const s of [1, -1]) k.box(s * (stepW / 2 + 0.16), P / 2, D / 2 + LEDGE.front + 0.9, 0.26, P * 0.5, 1.9, S('block', '#aaa79c'), { bevel: 0.03 });
  const floor = (y0: number, h: number, w: number, d: number, f: number) => {
    const fy = k.world(0, y0, 0).y, peek = (px: number, py: number, pw: number, ph: number) => { const q = k.world(px, py, -0.07); out.peeks.push({ x: q.x, y: q.y, z: q.z, rot: b.rot, w: pw, h: ph, fy }); }, xq = xs.map(x => x * w / W), zf = d / 2 - pr, sill = 0.86, beamY = y0 + h - 0.16;
    for (const x of xq) { column(k, x, zf, y0, h, pr, wood); column(k, x, -zf, y0, h, pr, wood); } for (const s of [1, -1]) column(k, s * (w / 2 - pr), 0, y0, h, pr, wood);
    for (const z of [zf, -zf]) { k.box(0, beamY, z, w - pr, 0.24, 0.15, dark, { bevel: 0.014 }); k.box(0, beamY - 0.42, z, w - pr, 0.1, 0.11, wood, { bevel: 0.01 }); } for (const s of [1, -1]) { k.box(s * (w / 2 - pr), beamY, 0, 0.15, 0.24, d - pr, dark, { bevel: 0.014 }); k.box(s * (w / 2 - pr), y0 + h * 0.52, 0, 0.1, 0.12, d - pr, wood); k.box(s * (w / 2 - pr), y0 + 0.1, 0, 0.13, 0.2, d - pr, wood); }
    // 側牆與背牆：木構露明＋粉牆，下段磚／土
    for (const s of [1, -1]) for (const q of [1, -1]) k.in(s * (w / 2 - pr), y0, q * d / 4, s * Math.PI / 2, () => { k.box(0, h / 2, 0, d / 2, h, 0.09, pw, { skip: 'xXyYz', aoB: 0.75, aoT: 0.62 }); if (q * s > 0 && f === 0 && b.style !== 'thatch') k.in(0, h * 0.72, 0.05, 0, () => lattice(k, 0.8, 0.62, { c: st.col })); k.box(0, 0.36, 0.02, d / 2, 0.72, 0.1, b.style === 'thatch' ? S('block', '#9c968a') : S('brick', '#b8b8b4'), { skip: 'xXyz', aoB: 0.7 }); });
    for (let i = 0; i < nb; i++) k.in((xq[i]! + xq[i + 1]!) / 2, y0, -zf, Math.PI, () => { const bw = xq[1]! - xq[0]!; k.box(0, h / 2, 0, bw, h, 0.09, pw, { skip: 'xXyYz', aoB: 0.75, aoT: 0.6 }); k.box(0, 0.36, 0.02, bw, 0.72, 0.1, b.style === 'thatch' ? S('block', '#9c968a') : S('brick', '#b8b8b4'), { skip: 'xXyz', aoB: 0.7 }); if (i % 2 === 1 || f) k.in(0, h * 0.6, 0.05, 0, () => lattice(k, 0.9, 0.7, { c: st.col })); });
    for (let i = 0; i < nb; i++) { // 正面開間
      const bw = xq[1]! - xq[0]! - pr * 2, x = (xq[i]! + xq[i + 1]!) / 2, mid = i === (nb - 1) / 2, oh = h - 0.66; k.in(x, y0, zf, 0, () => {
        k.box(0, h - 0.47, 0, bw + 0.02, 0.4, 0.05, S('plaster', wall), { skip: 'xXyYz', aoB: 0.6, aoT: 0.45 });
        if (mid && f === 0) { k.box(0, 0.06, 0.02, bw, 0.12, 0.16, dark, { bevel: 0.01 }); const n = bw > 1.5 ? 4 : 2, lw = bw / n; for (let j = 0; j < n; j++) { const open = (j === (n >> 1) - 1 || j === n >> 1) && b.style !== 'shrine' && !b.vacant, xx = -bw / 2 + lw * (j + 0.5), dir = j < n / 2 ? 1 : -1; if (open) k.in(xx - dir * lw / 2, 0.11, 0, dir * -1.25, () => k.in(dir * lw / 2, 0, 0, 0, () => leaf(k, lw - 0.01, oh - 0.12, st.col, 0.7))); else k.in(xx, 0.11, 0, 0, () => leaf(k, lw - 0.01, oh - 0.12, st.col)); } if (b.style !== 'shrine' && !b.vacant) peek(0, oh / 2, bw, oh); }
        else if (b.style === 'thatch' || (b.style === 'home' && i % 2 === 1)) { k.box(0, oh / 2, 0, bw, oh, 0.08, pl, { skip: 'xXyYz', aoB: 0.75, aoT: 0.8 }); k.in(0, oh * 0.58, 0.05, 0, () => lattice(k, Math.min(1.1, bw * 0.7), 0.85, { c: st.col })); k.box(0, 0.3, 0.02, bw, 0.6, 0.1, S('block', '#9c968a'), { skip: 'xXyz', aoB: 0.7 }); }
        else { if (f === 0 && grand === false) { k.box(0, sill / 2, 0.0, bw, sill, 0.1, S('brick', '#b3b1aa'), { skip: 'xXyz', aoB: 0.7 }); k.box(0, sill + 0.03, 0.04, bw, 0.07, 0.22, wood, { bevel: 0.012 }); } else { k.box(0, sill / 2, -0.01, bw, sill, 0.05, S('plank', st.col, { ao: 0.9 }), { skip: 'xXyYz' }); for (const q of [-1, 1]) k.box(q * bw / 4, sill / 2, 0.02, bw * 0.4, sill * 0.62, 0.03, wood, { bevel: 0.012, skip: 'z' }); k.box(0, sill, 0.02, bw, 0.08, 0.13, wood, { bevel: 0.012 }); }
          const n = bw > 1.4 ? 3 : 2, lw = bw / n, hh = oh - sill - 0.06; for (let j = 0; j < n; j++) { const prop = (i + j * 2 + f) % 5 === 0 && !b.vacant; k.in(-bw / 2 + lw * (j + 0.5), sill + 0.05 + (prop ? hh : 0), 0.0, 0, () => { if (prop) { k.at_(0, 0, 0.02, 0, -0.62); k.at_(0, -hh / 2, 0); lattice(k, lw - 0.01, hh, { c: st.col, lit: 0.8 }); k.pop(); k.pop(); peek(0, -hh / 2, lw, hh); k.beam([0, -hh + 0.02, 0.02], [0, -hh * 0.8, 0.5], 0.02, 0.02, wood); } else k.in(0, hh / 2, 0, 0, () => lattice(k, lw - 0.01, hh, { c: st.col, style: f ? 'step' : 'grid' })); }); } }
      });
    }
    k.quad([[-w / 2, y0 + h - 0.02, d / 2], [w / 2, y0 + h - 0.02, d / 2], [w / 2, y0 + h - 0.02, -d / 2], [-w / 2, y0 + h - 0.02, -d / 2]].reverse() as unknown as [V3, V3, V3, V3], S('plank', '#6a5745', { ao: 0.35 }));
    if (grand) for (const x of xq) { bracket(k, x, y0 + h - 0.04, zf, 1, st.col); k.in(x, y0 + h - 0.04, -zf, Math.PI, () => bracket(k, 0, 0, 0, 1, st.col)); }
  };
  const E = st.eave, bump = grand ? 0.26 : 0; floor(P, H, W, D, 0); let topY = P + H;
  if (b.floors > 1) { // 腰簷＋平座欄杆＋二層
    const W2 = W - 1.5, D2 = D - 1.5, H2 = 2.55, y2 = P + H + 0.95; roof(k, { w: W + E * 1.9, d: D + E * 1.9, y: P + H + bump - 0.12, h: 1.75, tb: 0.35, wg: (W + E * 1.9) * 0.42, up: 0.42, tile: st.tile, t0: 0.66 }); k.box(0, y2 - 0.5, 0, W2 + 0.1, 1.1, D2 + 0.1, S('plank', st.col, { ao: 0.8 }), { skip: 'yY' });
    floor(y2, H2, W2, D2, 1); topY = y2 + H2; const rz = D2 / 2 + 0.42, rx = W2 / 2 + 0.42; k.box(0, y2 + 0.0, 0, W2 + 1.0, 0.12, D2 + 1.0, wood, { bevel: 0.02 }); const rail = (a: V3, c: V3) => { const L = Math.hypot(c[0] - a[0], c[2] - a[2]), n = Math.round(L / 1.3); for (const y of [0.32, 0.62, 0.86]) k.beam([a[0], a[1] + y, a[2]], [c[0], c[1] + y, c[2]], y > 0.8 ? 0.09 : 0.045, y > 0.8 ? 0.07 : 0.045, wood); for (let i = 0; i <= n; i++) { const t = i / n, x = a[0] + (c[0] - a[0]) * t, z = a[2] + (c[2] - a[2]) * t; k.box(x, a[1] + 0.48, z, 0.09, 0.96, 0.09, wood, { bevel: 0.01 }); } const m = n * 5; for (let i = 0; i < m; i++) { const t = (i + 0.5) / m; k.box(a[0] + (c[0] - a[0]) * t, a[1] + 0.46, a[2] + (c[2] - a[2]) * t, 0.026, 0.3, 0.026, wood, { skip: 'yY' }); } };
    rail([-rx, y2 + 0.05, rz], [rx, y2 + 0.05, rz]); rail([rx, y2 + 0.05, rz], [rx, y2 + 0.05, -rz]); rail([-rx, y2 + 0.05, -rz], [-rx, y2 + 0.05, rz]);
    roof(k, { w: W2 + E * 2.1, d: D2 + E * 2.1, y: topY + bump - 0.1, h: (D2 + E * 2) * 0.36, tb: 0.5, wg: W2 * 0.78, up: 0.62, tile: st.tile, owl: true, wall: [W2 - 0.1, D2 - 0.1, topY - 0.3] });
    for (const s of [-1, 1]) { const x = s * Math.max(bay * 0.5 + 0.55, (b.sign?.length ?? 0) * 0.31 + 0.86), z = D / 2 + E * 0.78, y = P + H - 0.62; lantern(k, x, y, z, { string: 0.55, s: 1.15 }); lamp(out, k, x, y, z + 0.15, '#ff9a4e', 10, 8.5); lantern(k, s * (W2 / 2 - 0.9), topY - 0.75, D2 / 2 + 0.75, { string: 0.6 }); lamp(out, k, s * (W2 / 2 - 0.9), topY - 0.75, D2 / 2 + 0.95, '#ff9a4e', 6, 7); }
  } else {
    if (b.style === 'thatch') roof(k, { w: W + E * 2, d: D + E * 2, y: topY - 0.1, h: D * 0.62, tb: 0.3, wg: W * 0.62, up: 0, kind: 'thatch', tile: st.tile, soffit: '#8a7858' });
    else if (b.style === 'shrine') roof(k, { w: W + E * 2, d: D + E * 2, y: topY + bump - 0.1, h: (D + E * 2) * 0.40, tb: 0.5, wg: W * 0.80, up: 0.85, tile: st.tile, owl: true, wall: [W - 0.1, D - 0.1, topY - 0.3] });
    else roof(k, { w: W + 1.25, d: D + E * 2, y: topY - 0.06, h: (D + E * 2) * st.roofH * 0.5, up: 0.26, tile: st.tile, gableWall: pw });
    if (b.style !== 'thatch' && !b.vacant) for (const s of [-1, 1]) { const x = s * Math.max(bay * 0.5 + 0.25, (b.sign?.length ?? 0) * 0.31 + (b.style === 'shrine' ? 0.80 : 0.52)), z = D / 2 + E * 0.66, y = P + H - 0.62; if (b.style === 'home' && s > 0) continue; lantern(k, x, y, z, { string: 0.5, s: b.style === 'shrine' ? 1.25 : 0.95, c: b.style === 'shrine' ? '#d9c79a' : '#b83a26', e: b.style === 'shrine' ? 2 : 3 }); lamp(out, k, x, y, z + 0.15, b.style === 'shrine' ? '#ffc98a' : '#ff9a4e', 8, 7.5); }
  }
  if (!b.vacant) { lamp(out, k, 0, P + 1.7, D / 2 + 0.5, '#ffb877', b.style === 'home' || b.style === 'thatch' ? 5 : 7, 6.5); out.lamps[out.lamps.length - 1]!.halo = false; } // 窗光灑在門前
  if (b.sign) { const w = b.sign.length * 0.62 + 0.34, y = P + H - (grand ? 0.2 : 0.28), z = D / 2 + (grand ? 0.34 : 0.22); k.in(0, y, z, 0, () => { k.box(0, 0, 0, w + 0.14, 0.86, 0.07, S('timber', '#3c2a20'), { bevel: 0.02 }); k.box(0, 0, 0.03, w, 0.72, 0.05, S('furn', '#33251c'), { bevel: 0.01, skip: 'z' }); }, 0.16); const p = k.world(0, y, z); out.signs.push({ x: p.x, y: p.y, z: p.z, rot: b.rot, w, h: 0.72, text: b.sign, style: 'board', tilt: 0.16 }); }
  if (b.style === 'smithy') { // 側棚：鍛爐遮雨
    k.in(-W / 2 - 2.0, 0, 0.7, 0, () => { for (const [x, z] of [[-2.0, 2.0], [-2.0, -2.0], [1.9, 2.0]] as const) column(k, x, z, 0.02, 2.5 + (z < 0 ? 0.5 : 0), 0.09, wood); k.beam([-2.2, 2.52, 2.0], [2.0, 2.52, 2.0], 0.13, 0.16, dark); k.beam([-2.2, 3.02, -2.0], [2.0, 3.02, -2.0], 0.13, 0.16, dark); k.grid((u, v) => [-2.5 + 4.6 * u, 3.32 - 0.85 * v - 0.12 * Math.sin(v * 3.1), -2.5 + 5.1 * v], 6, 5, S('thatch', '#b7a67e'), { uv: (u, v) => [u * 2.6, v * 2.9] }); k.grid((u, v) => [-2.5 + 4.6 * u, 3.2 - 0.85 * v - 0.12 * Math.sin(v * 3.1), -2.5 + 5.1 * v], 6, 5, S('bamboo', '#a08a66', { ao: 0.5 }), { flip: true, uv: (u, v) => [u * 2.6, v * 2.9] }); });
  }
  vacant = false; if (b.style !== 'shrine') { const w = k.world(W * 0.28, topY + D * 0.36, -D * 0.12); if (!b.vacant) out.smokes.push({ x: w.x, y: w.y, z: w.z, k: b.style === 'inn' ? 1.2 : 0.8 }); k.box(W * 0.28, topY + D * 0.24, -D * 0.14, 0.5, 1.3, 0.5, S('brick', '#a5a29a'), { bevel: 0.02 }); k.box(W * 0.28, topY + D * 0.24 + 0.68, -D * 0.14, 0.62, 0.1, 0.62, S('block', '#8f8c84'), { bevel: 0.02 }); }
}
