// 條件 / 效果 DSL。沿用 v13（CDDA 式共用語彙），補上時辰、天氣、等級、擊殺等條件。
import type { Condition, Effect, GameData } from '../data/schema.ts';
import type { GameState, Scalar } from './state.ts';
import { DAY, inWindow, isRaining, timeOfDay, toMin } from './clock.ts';
import { MAX_LEVEL, deriveStats, xpToNext } from './stats.ts';

/** 狀態變更時送給表現層的信號；不影響雜湊。 */
export type Signal =
  | { type: 'message'; text: string }
  | { type: 'chronicle'; text: string }
  | { type: 'item'; item: string; count: number }
  | { type: 'gold'; amount: number }
  | { type: 'xp'; amount: number }
  | { type: 'level'; level: number }
  | { type: 'quest'; quest: string; stage: string }
  | { type: 'learn'; skill: string }
  | { type: 'teleport'; zone: string; spawn: string }
  | { type: 'time' }
  | { type: 'loot'; id: string }
  | { type: 'signal'; name: string; arg?: string };

const getVar = (s: GameState, path: string): Scalar | undefined => {
  const [dom, key] = path.split('.') as ['u' | 'npc' | 'global', string];
  return s.vars[dom]?.[key];
};

export function evalCondition(c: Condition | undefined, s: GameState): boolean {
  if (!c) return true;
  if ('and' in c) return c.and.every(x => evalCondition(x, s));
  if ('or' in c) return c.or.some(x => evalCondition(x, s));
  if ('not' in c) return !evalCondition(c.not, s);
  if ('has_item' in c) return (s.inventory[c.has_item] ?? 0) >= (c.count ?? 1);
  if ('quest' in c) {
    const st = s.quests[c.quest] ?? 'inactive';
    return Array.isArray(c.stage) ? c.stage.includes(st) : st === c.stage;
  }
  if ('gold_gte' in c) return s.gold >= c.gold_gte;
  if ('level_gte' in c) return s.level >= c.level_gte;
  if ('var' in c) {
    const v = getVar(s, c.var), t = c.value;
    switch (c.op ?? '==') {
      case '==': return (v ?? (typeof t === 'boolean' ? false : typeof t === 'number' ? 0 : '')) === t;
      case '!=': return (v ?? (typeof t === 'boolean' ? false : typeof t === 'number' ? 0 : '')) !== t;
      case '>=': return Number(v ?? 0) >= Number(t);
      case '<=': return Number(v ?? 0) <= Number(t);
      case '>': return Number(v ?? 0) > Number(t);
      case '<': return Number(v ?? 0) < Number(t);
    }
  }
  if ('time' in c) return inWindow(timeOfDay(s.clock), c.time[0], c.time[1]);
  if ('raining' in c) return isRaining(s.clock) === c.raining;
  if ('zone' in c) return s.zone === c.zone;
  if ('skill' in c) return (s.skills[c.skill] ?? 0) > 0;
  if ('equipped' in c) return Object.values(s.equipment).includes(c.equipped);
  if ('slain' in c) return (s.slain[c.slain] ?? 0) >= (c.count ?? 1);
  if ('looted' in c) return s.looted[c.looted] !== undefined;
  throw new Error('未知條件 ' + JSON.stringify(c));
}

export function addItem(s: GameState, item: string, n: number): void {
  const v = (s.inventory[item] ?? 0) + n;
  if (v < 0) throw new Error(`物品不足 ${item}`);
  if (item === 'herb' && s.aidHerbs && v < s.aidHerbs) {
    if (v) s.aidHerbs = v; else delete s.aidHerbs;
  }
  if (v === 0) delete s.inventory[item]; else s.inventory[item] = v;
}
export function clampVitals(data: GameData, s: GameState): void {
  const st = deriveStats(data, s);
  s.hp = Math.max(0, Math.min(st.hp, s.hp));
  s.mp = Math.max(0, Math.min(st.mp, s.mp));
}
function gainXp(data: GameData, s: GameState, amount: number, out: Signal[]): void {
  s.xp += amount; out.push({ type: 'xp', amount });
  while (s.level < MAX_LEVEL && s.xp >= xpToNext(s.level)) {
    s.xp -= xpToNext(s.level); s.level++; s.insight++;
    const st = deriveStats(data, s);
    s.hp = Math.min(st.hp, s.hp + Math.round(st.hp * 0.5)); s.mp = st.mp;
    out.push({ type: 'level', level: s.level });
  }
  if (s.level >= MAX_LEVEL) s.xp = 0;
}

// 所有快轉都在整點判斷當時的條件。巢狀事件若再推進時間，外層不倒轉或重送。
export function advanceMinutes(s: GameState, minutes: number, fire: (name: string) => void) {
  const target = s.clock + minutes;
  if (!Number.isFinite(target) || Math.abs(target) > Number.MAX_SAFE_INTEGER || Math.abs(minutes) > 366 * DAY)
    throw Error('單次時間跨度異常');
  while (true) {
    const next = (Math.floor(s.clock / 60) + 1) * 60;
    if (next > target) break;
    s.clock = next;
    fire('hour_' + String(next / 60 % 24).padStart(2, '0'));
    if (s.clock >= target) return;
  }
  s.clock = target;
}

export function applyEffect(data: GameData, e: Effect, s: GameState, out: Signal[], fire: (name: string) => void): void {
  if ('set_var' in e) {
    const [dom, key] = e.set_var.split('.') as ['u' | 'npc' | 'global', string]; s.vars[dom][key] = e.value;
  } else if ('inc_var' in e) {
    const [dom, key] = e.inc_var.split('.') as ['u' | 'npc' | 'global', string]; s.vars[dom][key] = Number(s.vars[dom][key] ?? 0) + e.by;
  } else if ('add_item' in e) {
    if (!data.items[e.add_item]) throw new Error('未知物品 ' + e.add_item);
    addItem(s, e.add_item, e.count ?? 1); out.push({ type: 'item', item: e.add_item, count: e.count ?? 1 });
  } else if ('remove_item' in e) {
    addItem(s, e.remove_item, -(e.count ?? 1)); out.push({ type: 'item', item: e.remove_item, count: -(e.count ?? 1) });
    if (!s.inventory[e.remove_item]) for (const k in s.equipment) if (s.equipment[k as 'hand'] === e.remove_item) s.equipment[k as 'hand'] = null;
  } else if ('equip' in e) {
    const def = data.items[e.equip]; if (!def?.slot || !s.inventory[e.equip]) throw new Error('不能裝備 ' + e.equip);
    s.equipment[def.slot] = e.equip;
  } else if ('quest_stage' in e) {
    const [q, st] = e.quest_stage;
    if (!data.quests[q]?.stages[st]) throw new Error(`未知任務階段 ${q}:${st}`);
    s.quests[q] = st; out.push({ type: 'quest', quest: q, stage: st }); fire(`quest_${q}_${st}`);
  } else if ('gold' in e) { const g = Math.max(-s.gold, e.gold); s.gold += g; out.push({ type: 'gold', amount: g }); }
  else if ('hp' in e) { s.hp += e.hp; clampVitals(data, s); }
  else if ('mp' in e) { s.mp += e.mp; clampVitals(data, s); }
  else if ('full_restore' in e) { const st = deriveStats(data, s); s.hp = st.hp; s.mp = st.mp; }
  else if ('xp' in e) gainXp(data, s, e.xp, out);
  else if ('learn_skill' in e) {
    if (!data.skills[e.learn_skill]) throw new Error('未知劍意 ' + e.learn_skill);
    if (!s.skills[e.learn_skill]) { s.skills[e.learn_skill] = 1; out.push({ type: 'learn', skill: e.learn_skill }); }
  } else if ('refine' in e) s.refine[e.refine] = (s.refine[e.refine] ?? 0) + e.by;
  else if ('message' in e) out.push({ type: 'message', text: e.message });
  else if ('chronicle' in e) { s.chronicle.push({ clock: s.clock, text: e.chronicle }); out.push({ type: 'chronicle', text: e.chronicle }); }
  else if ('fire_event' in e) fire(e.fire_event);
  else if ('wait_until' in e) {
    const now = timeOfDay(s.clock), t = toMin(e.wait_until); advanceMinutes(s, (t - now + DAY) % DAY || DAY, fire); out.push({ type: 'time' });
  } else if ('pass_minutes' in e) { advanceMinutes(s, e.pass_minutes, fire); out.push({ type: 'time' }); }
  else if ('teleport' in e) {
    const z = data.zones[e.teleport.zone], sp = z?.spawns[e.teleport.spawn];
    if (!sp) throw new Error(`未知傳送點 ${e.teleport.zone}:${e.teleport.spawn}`);
    s.zone = e.teleport.zone; s.pos = [...sp.pos]; s.face = sp.face;
    out.push({ type: 'teleport', zone: e.teleport.zone, spawn: e.teleport.spawn }); fire('enter_' + e.teleport.zone);
  } else if ('signal' in e) out.push({ type: 'signal', name: e.signal, ...(e.arg !== undefined ? { arg: e.arg } : {}) });
  else throw new Error('未知效果 ' + JSON.stringify(e));
}
