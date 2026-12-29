import { describe, expect, it } from 'vitest';
import type { Condition, Effect } from '../src/data/schema.ts';
import { DATA, root } from './helpers.ts';
import { readFileSync, readdirSync } from 'node:fs';

const errs: string[] = [];
const need = (ok: unknown, msg: string) => { if (!ok) errs.push(msg); };
const flush = () => { const e = errs.splice(0); expect(e).toEqual([]); };
const cond = (c: Condition | undefined, at: string): void => {
  if (!c) return;
  if ('and' in c) c.and.forEach(x => cond(x, at)); else if ('or' in c) c.or.forEach(x => cond(x, at)); else if ('not' in c) cond(c.not, at);
  else if ('has_item' in c) need(DATA.items[c.has_item], `${at} 物品 ${c.has_item}`);
  else if ('quest' in c) { const q = DATA.quests[c.quest]; need(q, `${at} 任務 ${c.quest}`); for (const s of [c.stage].flat()) need(s === 'inactive' || q?.stages[s], `${at} 階段 ${c.quest}:${s}`); }
  else if ('zone' in c) need(DATA.zones[c.zone], `${at} 區域 ${c.zone}`);
  else if ('skill' in c) need(DATA.skills[c.skill], `${at} 劍意 ${c.skill}`);
  else if ('equipped' in c) need(DATA.items[c.equipped], `${at} 裝備 ${c.equipped}`);
  else if ('slain' in c) need(DATA.enemies[c.slain], `${at} 敵種 ${c.slain}`);
  else if ('looted' in c) need(Object.values(DATA.zones).some(z => z.pickups.some(p => p.id === c.looted)), `${at} 拾取 ${c.looted}`);
};
const fired = new Set<string>(), written = new Set<string>(), read = new Set<string>();
const vars = (c: Condition | undefined): void => { if (!c) return; if ('and' in c) c.and.forEach(vars); else if ('or' in c) c.or.forEach(vars); else if ('not' in c) vars(c.not); else if ('var' in c) read.add(c.var); };
const fx = (list: Effect[] | undefined, at: string) => {
  for (const e of list ?? []) {
    if ('add_item' in e) need(DATA.items[e.add_item], `${at} 物品 ${e.add_item}`);
    if ('remove_item' in e) need(DATA.items[e.remove_item], `${at} 物品 ${e.remove_item}`);
    if ('quest_stage' in e) need(DATA.quests[e.quest_stage[0]]?.stages[e.quest_stage[1]], `${at} 階段 ${e.quest_stage}`);
    if ('learn_skill' in e) need(DATA.skills[e.learn_skill], `${at} 劍意 ${e.learn_skill}`);
    if ('fire_event' in e) fired.add(e.fire_event);
    if ('teleport' in e) need(DATA.zones[e.teleport.zone]?.spawns[e.teleport.spawn], `${at} 傳送 ${e.teleport.zone}:${e.teleport.spawn}`);
    if ('set_var' in e) written.add(e.set_var); if ('inc_var' in e) written.add(e.inc_var);
    if ('signal' in e && e.signal === 'shop') need(DATA.shops[e.arg!], `${at} 商店 ${e.arg}`);
    if ('signal' in e && e.signal === 'ending') need(DATA.endings[e.arg!], `${at} 結局 ${e.arg}`);
  }
};

describe('資料完整性', () => {
  it('對話：節點、選項、條件與效果都指得到東西，且每個節點都走得到', () => {
    for (const [f, d] of Object.entries(DATA.dialogues)) {
      const seen = new Set<string>(), open = d.entries.map(e => { cond(e.when, f); vars(e.when); return e.node; });
      while (open.length) {
        const id = open.pop()!; if (seen.has(id)) continue; seen.add(id); const n = d.nodes[id]; need(n, `${f} 節點 ${id}`); if (!n) continue;
        fx(n.onEnter, `${f}:${id}`); if (n.next) open.push(n.next);
        for (const o of n.options ?? []) { cond(o.when, `${f}:${id}`); vars(o.when); fx(o.effects, `${f}:${id}`); if (o.next) open.push(o.next); if (o.gamble) { fx(o.gamble.win, f); fx(o.gamble.lose, f); open.push(o.gamble.winNext, o.gamble.loseNext); } }
      }
      for (const id in d.nodes) need(seen.has(id), `${f} 孤兒節點 ${id}`);
      need(d.entries.at(-1)!.when === undefined || f === 'shiliu', `${f} 最後一個入口必須無條件`);
    }
    flush();
  });
  it('村民、事件、商店、敵人、劍意、區域的引用都成立', () => {
    for (const [id, n] of Object.entries(DATA.npcs)) {
      need(DATA.dialogues[n.dialogue ?? ''], `${id} 沒有對話`); cond(n.when, id); vars(n.when); n.barks.forEach(b => { cond(b.when, id); vars(b.when); });
      need(n.barks.at(-1)?.when === undefined, `${id} 最後一句招呼必須無條件`);
      for (const p of [...n.schedule, ...(n.rain ? [n.rain] : []), ...n.overrides]) { const i = p.place.indexOf('__'), z = i < 0 ? 'village' : p.place.slice(0, i), k = i < 0 ? p.place : p.place.slice(i + 2); need(DATA.zones[z]?.places[k], `${id} 地點 ${p.place}`); }
      n.overrides.forEach(o => { cond(o.when, id); vars(o.when); });
    }
    for (const e of DATA.events) { cond(e.when, e.id); vars(e.when); fx(e.effects, e.id); }
    for (const [id, s] of Object.entries(DATA.shops)) { need(DATA.npcs[s.keeper], `${id} 掌櫃`); s.stock.forEach(x => { need(DATA.items[x.item]?.price !== undefined, `${id} ${x.item} 沒有價格`); cond(x.when, id); }); }
    for (const [id, e] of Object.entries(DATA.enemies)) { for (const m of [...Object.values(e.moves), ...e.phases.flatMap(p => Object.values(p.moves))]) need(DATA.moves[m], `${id} 招式 ${m}`); e.drops.forEach(d => need(DATA.items[d.item], `${id} 掉落 ${d.item}`)); }
    for (const [id, s] of Object.entries(DATA.skills)) need(DATA.moves[s.move], `${id} 招式 ${s.move}`);
    for (const [id, m] of Object.entries(DATA.moves)) if (m.next) need(DATA.moves[m.next], `${id} 下一式 ${m.next}`);
    for (const [id, e] of Object.entries(DATA.endings)) e.pages.forEach(p => { cond(p.when, id); vars(p.when); });
    const ids = new Set<string>();
    for (const [id, z] of Object.entries(DATA.zones)) {
      for (const p of z.portals) { need(DATA.zones[p.to[0]]?.spawns[p.to[1]], `${id} 出入口 ${p.id} → ${p.to}`); cond(p.when, id); vars(p.when); need(!p.when || p.locked || id === 'arena', `${id} ${p.id} 鎖住卻沒有說明`); }
      for (const [a, b] of z.links) need(z.places[a] && z.places[b], `${id} 路網 ${a}-${b}`);
      for (const e of z.enemies) { need(DATA.enemies[e.kind], `${id} 敵種 ${e.kind}`); cond(e.when, e.id); vars(e.when); need(!ids.has(e.id), `重複出生點 ${e.id}`); ids.add(e.id); }
      for (const p of z.pickups) { need(!ids.has(p.id), `重複拾取 ${p.id}`); ids.add(p.id); fx(p.effects, p.id); cond(p.when, p.id); vars(p.when); }
      for (const i of z.inspects) need(DATA.dialogues[i.dialogue], `${id} 查看 ${i.dialogue}`);
      for (const b of (z.layout.buildings ?? []) as { door?: string }[]) if (b.door) need(z.portals.some(p => p.id === b.door), `${id} 門 ${b.door}`);
    }
    flush();
  });
  it('每個被讀取的變數都有人寫入', () => {
    const bySim = new Set(['global.last_gamble']);
    expect([...read].filter(v => !written.has(v) && !bySim.has(v) && !/^npc\.met_/.test(v))).toEqual([]);
  });
  it('自訂事件都有監聽者', () => { for (const f of fired) need(DATA.events.some(e => e.on === f), `沒有人聽 ${f}`); flush(); });
  it('規格下限：四種以上普通敵人、一名兩階段頭目、四種用途不同的劍意、六條支線各至少兩種結果', () => {
    const normal = Object.values(DATA.enemies).filter(e => !e.boss && !['dummy', 'duelist'].includes(e.brain));
    expect(new Set(normal.map(e => e.brain)).size).toBeGreaterThanOrEqual(4);
    expect(Object.values(DATA.enemies).filter(e => e.boss && e.phases.length >= 1)).toHaveLength(1);
    expect(new Set(Object.values(DATA.skills).map(s => DATA.moves[s.move]!.shape.type + s.role)).size).toBe(4);
    const side = Object.entries(DATA.quests).filter(([, q]) => !q.main); expect(side.length).toBeGreaterThanOrEqual(6);
    for (const [id, q] of side) expect(Object.values(q.stages).filter(s => s.end).length, id).toBeGreaterThanOrEqual(2);
  });
});

describe('架構邊界', () => {
  it('模擬層不得 import three.js、DOM 或渲染層', () => {
    for (const f of readdirSync(root + 'src/sim')) {
      const s = readFileSync(root + 'src/sim/' + f, 'utf8');
      expect(s, f).not.toMatch(/from ['"]three|from ['"]\.\.\/(render|ui|audio|input|game)/);
      expect(s, f).not.toMatch(/\b(document|window|performance|requestAnimationFrame)\.|Math\.random|Date\.now/);
    }
  });
});
