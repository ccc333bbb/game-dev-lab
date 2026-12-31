// 用「反應 0.2 秒、偶爾失手」的模擬玩家量每種敵人的交手時間與傷亡。
// 這是數值護欄，不是手感驗證；手感仍須真人確認。
import { describe, expect, it } from 'vitest';
import type { PlayerInput } from '../src/sim/battle.ts';
import { NO_INPUT } from '../src/sim/battle.ts';
import { nextRandom } from '../src/sim/rng.ts';
import { duel, flat, newGame } from './helpers.ts';

interface Result { time: number; lost: number; won: boolean; breaks: number }
/** level/weapon：到達該敵人時一般玩家的程度；care：看見起手後正確應對的機率。 */
export function fight(foes: [string, number, number][], o: { level: number; weapon?: string; seed: number; care?: number; skill?: string; max?: number }): Result {
  const core = newGame(o.seed); core.state.level = o.level; if (o.weapon) core.state.equipment.hand = o.weapon; for (const k of ['liuguang', 'tingxi', 'liaoyuan', 'jingzhe']) core.state.skills[k] ??= 1; core.state.activeSkill = o.skill ?? 'liuguang'; core.state.hp = 9999; core.state.inventory = {};
  const { b, core: c } = duel(foes, o.seed, flat(), core); const HP = c.stats.hp; c.state.hp = HP; c.state.mp = c.stats.mp; const r = { s: o.seed * 7919 + 1 }, care = o.care ?? 0.72; let lost = 0, breaks = 0, decided = '', answer = 'none', wait = 0, f = 0; for (const e of b.foes) e.alert = true;
  for (; f < (o.max ?? 60 * 240); f++) {
    const p = b.player, live = b.foes.filter(x => x.state !== 'dead' && x.state !== 'yield'); if (!live.length) break; live.sort((x, y) => Math.hypot(x.x - p.x, x.z - p.z) - Math.hypot(y.x - p.x, y.z - p.z)); const t = live[0]!, dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz) || 1, inp: PlayerInput = { ...NO_INPUT, lock: t.id };
    const th = live.find(q => q.state === 'attack' && q.move && q.t >= 12 && q.t <= q.startup + q.move.active && Math.hypot(q.x - p.x, q.z - p.z) < 5 + (q.move.lunge ?? 0)), shot = b.projectiles.find(q => q.team === 'foe' && Math.hypot(q.x - p.x, q.z - p.z) < 2.6), zone = b.hazards.find(q => q.team === 'foe' && Math.hypot(q.x - p.x, q.z - p.z) < q.radius + 0.3);
    const tag = th ? th.id + ':' + th.moveId + (f - th.t) : shot ? 'p' + shot.id : zone ? 'h' + zone.id : ''; if (tag && tag !== decided) { decided = tag; const v = nextRandom(r); answer = v > care ? 'none' : th && th.move!.parryable && th.move!.guardable && v < care * 0.3 ? 'guard' : 'dodge'; }
    if (tag && answer !== 'none' && f > wait) { const left = th ? th.startup - th.t : 3; if (answer === 'guard' && left < 6) { inp.guard = true; } else if (answer === 'dodge' && left < 8) { inp.dodge = true; inp.mx = zone ? (p.x - zone.x) : dz / d; inp.mz = zone ? (p.z - zone.z) : -dx / d; wait = f + 30; } }
    else if (d > 2.3) { inp.mx = dx / d; inp.mz = dz / d; inp.run = true; /* 真人預設就是跑，鎖定近身時模擬自己會降成側移 */ } else if (t.state === 'stagger' && t.t < 60 && f % 40 === 0) inp.heavy = true; else if (f % 13 === 0) { if (b.cooldownLeft(c.state.activeSkill) <= 0 && c.state.mp > 25 && nextRandom(r) < 0.4) inp.skill = true; else inp.light = true; }
    const before = c.state.hp; b.step(inp); if (c.state.hp < before) lost += before - c.state.hp; if (c.state.hp < HP * 0.6) { c.state.hp = HP; p.hp = HP; } if (p.state === 'dead') break; for (const e of b.drain()) if (e.type === 'break' && e.id !== 'player') breaks++;
  }
  return { time: f / 60, lost: lost / HP, won: b.foes.every(x => x.state === 'dead' || x.state === 'yield'), breaks };
}
const avg = (foes: [string, number, number][], o: Omit<Parameters<typeof fight>[1], 'seed'>) => { const n = 36 /* 十二場的平均會差到一成，多打幾場才量得準 */, rs = Array.from({ length: n }, (_, i) => fight(foes, { ...o, seed: i + 1 })); return { time: rs.reduce((a, r) => a + r.time, 0) / n, lost: rs.reduce((a, r) => a + r.lost, 0) / n, won: rs.filter(r => r.won).length / n, breaks: rs.reduce((a, r) => a + r.breaks, 0) / n }; };
/** [敵人, 等級, 武器, 秒數下限, 上限, 體力損失上限（以一管血計）] */
const TABLE: [string, [string, number, number][], number, string | undefined, number, number, number][] = [
  ['霧狼', [['wolf', 0, 5]], 1, undefined, 4, 13, 0.6], ['三隻霧狼', [['wolf', -2, 5], ['wolf', 0, 6], ['wolf', 2, 5]], 2, undefined, 8, 30, 1.4], ['野豬', [['boar', 0, 6]], 2, undefined, 8, 28, 0.9], ['刀客', [['blade', 0, 5]], 2, undefined, 5, 20, 0.9], ['弓手', [['archer', 0, 9]], 2, undefined, 5, 22, 0.8], ['霧傀', [['wraith', 0, 6]], 3, undefined, 5, 24, 0.9], ['石匠村坎子上兩隻霧傀', [['wraith', -4, 7], ['wraith', 4, 8]], 1, undefined, 8, 60, 2.2], ['採石場三隻霧傀', [['wraith', -4, 7], ['wraith', 4, 8], ['wraith', 0, 12]], 2, undefined, 14, 75, 2.6], ['顧長亭', [['gu', 0, 5]], 1, undefined, 14, 45, 1.4], ['石敢', [['shigan', 0, 5]], 3, 'tiexian', 20, 65, 2.2], ['守劍人', [['lu', 0, 6]], 5, 'tiexian', 65, 180, 5],
];
describe('數值護欄（模擬玩家）', () => {
  for (const [name, foes, level, weapon, lo, hi, cost] of TABLE) it(`${name}：${lo}～${hi} 秒`, () => { const r = avg(foes, { level, ...(weapon ? { weapon } : {}) }); if (process.env.SHOW) console.log(name, `${r.time.toFixed(1)} 秒　損血 ${(r.lost * 100).toFixed(0)}%　破勢 ${r.breaks.toFixed(1)}　勝 ${r.won}`); expect(r.won).toBe(1); expect(r.time).toBeGreaterThan(lo); expect(r.time).toBeLessThan(hi); expect(r.lost).toBeLessThan(cost); expect(r.lost).toBeGreaterThan(0); });
});
