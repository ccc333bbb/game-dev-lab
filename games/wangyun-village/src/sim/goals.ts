// 牽掛的去處：把任務階段的 at（村民、地點、出入口、查看點）換算成某張地圖上的位置，給手繪地圖蓋朱印用。
import type { GameData } from '../data/schema.ts';
import { npcPose, placeRef } from './schedule.ts';
import type { GameState } from './state.ts';

export interface Goal { quest: string; main: boolean; x: number; z: number }
type Spot = { zone: string; x: number; z: number };

/** 離出入口還有多遠；橫在路上的量到那條線，不是量到中心點。 */
export function portalGap(p: { pos: readonly [number, number]; span?: readonly [number, number] | undefined }, x: number, z: number): number {
  const dx = x - p.pos[0], dz = z - p.pos[1], [a, b] = p.span ?? [0, 0], l = a * a + b * b, t = l ? Math.max(-1, Math.min(1, (dx * a + dz * b) / l)) : 0;
  return Math.hypot(dx - a * t, dz - b * t);
}

function spot(data: GameData, to: string, s: GameState): Spot | null {
  if (data.npcs[to]) { const p = npcPose(data, to, s); return p && { zone: p.zone, x: p.x, z: p.z }; }
  for (const [zone, z] of Object.entries(data.zones)) { const p = [...z.portals, ...z.inspects, ...z.pickups].find(q => q.id === to); if (p) return { zone, x: p.pos[0], z: p.pos[1] }; }
  const [zone, name] = placeRef(to), p = data.zones[zone]?.places[name]; if (!p) throw new Error(`牽掛的去處不存在：${to}`); return { zone, x: p.pos[0], z: p.pos[1] };
}
/** 不在這張圖上的，指向通往那裡的出入口（可能隔兩道門）。 */
function onMap(data: GameData, map: string, p: Spot): Spot | null {
  if (p.zone === map) return p; const seen = new Set([map]); let edge = data.zones[map]!.portals.filter(q => !q.locked || q.when).map(q => ({ first: q, zone: q.to[0] }));
  while (edge.length) { const hit = edge.find(e => e.zone === p.zone); if (hit) return { zone: map, x: hit.first.pos[0], z: hit.first.pos[1] }; edge.forEach(e => seen.add(e.zone)); edge = edge.flatMap(e => data.zones[e.zone]!.portals.filter(q => !seen.has(q.to[0])).map(q => ({ first: e.first, zone: q.to[0] }))); }
  return null;
}
const isSet = (s: GameState, v: string) => { const [dom, ...k] = v.split('.'), d = (s.vars as unknown as Record<string, Record<string, unknown>>)[dom!]; return !!d?.[k.join('.')]; };
export function goalsOn(data: GameData, s: GameState, map: string): Goal[] {
  const out: Goal[] = [];
  for (const [quest, stage] of Object.entries(s.quests)) { const q = data.quests[quest], st = q?.stages[stage]; if (!st || st.end) continue;
    for (const a of st.at) { const [to, done] = typeof a === 'string' ? [a, null] : a; if (done && isSet(s, done)) continue; const w = spot(data, to, s), p = w && onMap(data, map, w); if (p && !out.some(o => o.main === !!q!.main && Math.hypot(o.x - p.x, o.z - p.z) < 1)) out.push({ quest, main: !!q!.main, x: p.x, z: p.z }); } }
  return out;
}
