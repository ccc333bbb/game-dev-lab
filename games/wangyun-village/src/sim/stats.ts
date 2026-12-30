// 全遊戲唯一的數值公式。面板、玩家出招、敵人出招都走這裡，
// 取代 v13 的 stats() / combatStats() / 木人樁自帶公式三份重複。
import type { GameData, StatKey } from '../data/schema.ts';
import type { GameState } from './state.ts';
import { nextRandom, type RngState } from './rng.ts';

export interface Stats { hp: number; mp: number; atk: number; def: number; ling: number; spd: number; luck: number; poise: number }

export const MAX_LEVEL = 10;
/** 升到下一重所需修為。 */
export const xpToNext = (level: number) => (level >= MAX_LEVEL ? Infinity : 40 + (level - 1) * 35 + (level - 1) ** 2 * 5);
const REFINE_BONUS: Partial<Record<StatKey, number>> = { atk: 4, def: 2, ling: 3 };

export function baseStats(level: number): Stats {
  const n = level - 1;
  return { hp: 160 + n * 16, mp: 60 + n * 7, atk: 30 + n * 4, def: 12 + n * 2, ling: 26 + n * 4, spd: 10, luck: 6 + n, poise: 60 + n * 4 };
}
export function deriveStats(data: GameData, s: Pick<GameState, 'level' | 'equipment' | 'refine'>): Stats {
  const out = baseStats(s.level);
  for (const itemId of Object.values(s.equipment)) {
    if (!itemId) continue;
    const def = data.items[itemId]; if (!def) continue;
    const up = s.refine[itemId] ?? 0;
    for (const [k, v] of Object.entries(def.stats ?? {}) as [StatKey, number][]) {
      out[k] += v + up * (REFINE_BONUS[k] ?? 0);
    }
  }
  return out;
}

export interface HitInput { power: number; mul: number; def: number; luck?: number; guard?: number }
export const CRIT_MUL = 1.6;
const DEF_K = 60;
export const critChance = (luck: number) => Math.min(0.5, luck * 0.01);
export const mitigation = (def: number) => DEF_K / (DEF_K + Math.max(0, def));
/** 不含浮動與會心的期望傷害：面板顯示的就是這個數。 */
export function expectedDamage(h: HitInput): number {
  return Math.max(1, Math.round(h.power * h.mul * mitigation(h.def) * (h.guard ?? 1)));
}
/** 實際傷害：期望值 ±6% 浮動，會心 ×1.6。 */
export function rollDamage(h: HitInput, rng: RngState): { amount: number; crit: boolean } {
  const crit = nextRandom(rng) < critChance(h.luck ?? 0);
  const roll = 0.94 + nextRandom(rng) * 0.12;
  const raw = h.power * h.mul * mitigation(h.def) * (h.guard ?? 1) * roll * (crit ? CRIT_MUL : 1);
  return { amount: Math.max(1, Math.round(raw)), crit };
}
