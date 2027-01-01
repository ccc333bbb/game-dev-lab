// 銀錢與修為沒有能反覆刷的漏洞：買了再賣不會賺，對話給的好處不能一領再領。
import { describe, expect, it } from 'vitest';
import type { GameData } from '../src/data/schema.ts';
import { GameCore } from '../src/sim/core.ts';
import { DialogueRunner } from '../src/sim/dialogue.ts';
import { DATA, newGame } from './helpers.ts';

type State = GameCore['state']; type Path = number[];
const from = (data: GameData, s: State) => { const c = new GameCore(data, 7); Object.assign(c.state, structuredClone(s)); return c; };
/** 照選項序號走一遍。序號用完還要選，就回傳有哪些可選；湊出來的進度不可能成立（任務說有、身上沒有）就作罷。 */
function talk(data: GameData, s: State, file: string, npc: string | null, path: Path): { s: State; open: number[] | null } | null {
  const c = from(data, s), r = new DialogueRunner(c, file, npc); let i = 0;
  try { r.start(); while (!r.done) { const o = r.view()!.options; if (!o.length) r.advance(); else if (i === path.length) return { s: c.state, open: o.map(q => q.index) }; else r.choose(path[i++]!); } } catch { return null; }
  return { s: c.state, open: null };
}
/** 兩次對話之間去一趟店裡：多出來的賣掉，用掉而買得到的補回來。 */
function trade(a: State, b: State): State {
  const s = structuredClone(b); for (const [k, it] of Object.entries(DATA.items)) { const had = a.inventory[k] ?? 0, d = (s.inventory[k] ?? 0) - had, price = d > 0 ? it.sell : it.price; if (d && price !== undefined && it.kind !== 'equip') { s.gold += d * price; s.inventory[k] = had; } } return s;
}
const wealth = (s: State) => [s.gold, s.level * 1e5 + s.xp, s.insight, Object.values(s.inventory).reduce((n, v) => n + v, 0)];
/** 這段對話裡，走完之後銀錢、修為、領悟或東西變多的第一條路。 */
function gain(data: GameData, s: State, file: string, npc: string | null): State | null {
  for (const q: Path[] = [[]]; q.length;) { const p = q.pop()!, r = talk(data, s, file, npc, p); if (!r) continue; if (r.open && p.length < 6) { for (const o of r.open) q.push([...p, o]); continue; } const t = trade(s, r.s), w = wealth(s); if (wealth(t).some((v, i) => v > w[i]!)) return t; } return null;
}
/** 條件提到的任務、變數、物品各隨機取值，好處連領四次還有，就是刷得動。 */
function farm(data: GameData, tries: number): string[] {
  let seed = 20261231; const rnd = (n: number) => Math.floor((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x80000000 * n), out: string[] = []; const who = new Map<string, string | null>(Object.keys(data.dialogues).map(f => [f, null])); for (const [id, n] of Object.entries(data.npcs)) who.set(n.dialogue ?? id, id);
  for (const [file, npc] of who) {
    const quests = new Set<string>(), items = new Set<string>(), vars = new Map<string, unknown[]>(); const see = (o: unknown): void => { if (Array.isArray(o)) return o.forEach(see); if (!o || typeof o !== 'object') return; const c = o as Record<string, unknown>; if (typeof c.quest === 'string') quests.add(c.quest); if (typeof c.has_item === 'string') items.add(c.has_item); if (typeof c.var === 'string') vars.set(c.var, [...(vars.get(c.var) ?? []), c.value]); Object.values(c).forEach(see); }; see(data.dialogues[file]);
    for (let n = 0; n < tries && !out.includes(file); n++) {
      const s = newGame().state; s.gold = 500; s.level = 2; s.clock = rnd(1440 * 3); for (const q of quests) { const st = ['inactive', ...Object.keys(data.quests[q]!.stages)]; s.quests[q] = st[rnd(st.length)]!; } for (const k of items) s.inventory[k] = rnd(4); for (const [k, v] of vars) { const [d, key] = k.split('.') as ['u' | 'npc' | 'global', string]; if (rnd(2)) (s.vars[d] as Record<string, unknown>)[key] = v[rnd(v.length)]; }
      let t: State | null = s; for (let k = 0; k < 4 && t; k++) t = gain(data, t, file, npc); if (t) out.push(file);
    }
  }
  return out;
}
describe('銀錢與修為', () => {
  it('每樣東西的買價都高於賣價', () => { expect(Object.entries(DATA.items).filter(([, i]) => i.price !== undefined && (i.sell ?? 0) >= i.price).map(([k]) => k)).toEqual([]); });
  it('沒有哪段對話的好處領得完又領', () => { expect(farm(DATA, 40)).toEqual([]); });
  it('上一項真的抓得到：拿掉「只能殺價一次」，貨郎就會被刷', () => { const d = structuredClone(DATA); for (const n of ['haggle', 'praise']) delete d.dialogues.peddler!.nodes[n]!.onEnter; expect(farm(d, 40)).toEqual(['peddler']); });
});
