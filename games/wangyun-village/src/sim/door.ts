// 出入口的共同規矩。室內只有一條：從哪裡進來，就從哪裡出去——出口一律在南牆正中，進門時正好在背後。
import type { GameData, Zone } from '../data/schema.ts';

type Portal = Zone['portals'][number];
/** 室內：進門時站在門內多遠（米）；出口的提示要大於它，一進門就看得到怎麼出去。 */
export const INSIDE = 1.9;
/** 這間屋子的出口。室外沒有。 */
export const exitOf = (z: Pick<Zone, 'kind' | 'portals'>): Portal | null => (z.kind === 'interior' ? z.portals.find(p => p.into === 0) ?? null : null);
/** 離這一點最近的入口。舊存檔的站位落進後來補上的碰撞時，改站到那裡。 */
export const nearest = (z: Pick<Zone, 'spawns'>, x: number, y: number): string => Object.entries(z.spawns).map(([k, s]) => [Math.hypot(s.pos[0] - x, s.pos[1] - y), k] as const).sort((a, b) => a[0] - b[0])[0]![1];
/** 正朝著門洞走進去了嗎：人在門口、方向對著門。沿牆擦過門邊不算。 */
export function through(p: Pick<Portal, 'pos' | 'into'>, x: number, z: number, mx: number, mz: number): boolean {
  if (p.into === undefined) return false; const l = Math.hypot(mx, mz); if (l < 0.3) return false;
  const nx = Math.sin(p.into), nz = Math.cos(p.into), dx = x - p.pos[0], dz = z - p.pos[1];
  return (mx * nx + mz * nz) / l > 0.8 && dx * nx + dz * nz > -0.3 && Math.abs(dx * nz - dz * nx) < 0.8;
}

/** 望雲村沿用各區的復甦點。另有開局設定的獨立作品回到自己的起點。 */
export function reviveAt(data: GameData, kind: Zone['kind'], z: number): [string, string] {
  const start = data.bindings.start;
  if (start) return [start.zone, start.spawn];
  if (kind === 'arena') return ['arena', 'gate'];
  if (kind === 'trail') return ['trail', z < -30 ? 'camp' : 'village'];
  if (kind === 'mason') return ['mason', 'hearth'];
  return ['village', 'inn1'];
}
