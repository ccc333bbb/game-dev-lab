import type { GameData } from '../data/schema.ts';
import type { GameState } from './state.ts';

// Simultaneous renames support swaps. Never merge balances or histories by accident.
function remap<T>(entries: Record<string, T>, name: (id: string) => string, kind: string) {
  const next: Record<string, T> = {};
  for (const [old, value] of Object.entries(entries)) {
    const id = name(old);
    if (Object.hasOwn(next, id)) throw Error(kind + '遷移碰撞 ' + id);
    next[id] = value;
  }
  return next;
}

// Migrate snapshots only. Command indices and per-command hashes belong to the old rules.
export function migrateSnapshot(data: GameData, source: GameState, from: number) {
  const s = structuredClone(source);
  const record = (v: unknown) => v !== null && typeof v === 'object' && !Array.isArray(v);
  const amounts = [s.inventory, s.refine, s.skills, s.shopSold, s.slain];
  if (![...amounts, s.vars?.u, s.vars?.npc, s.vars?.global, s.quests, s.equipment, s.looted, s.enemies].every(record) ||
      amounts.some(dict => Object.values(dict).some(n => !Number.isSafeInteger(n) || n < 0)) ||
      (s.aidHerbs !== undefined && (!Number.isSafeInteger(s.aidHerbs) || s.aidHerbs < 0 || s.aidHerbs > (s.inventory.herb ?? 0))) ||
      !Array.isArray(s.pos) || s.pos.length !== 2 || !s.pos.every(Number.isFinite) ||
      ![s.face, s.clock, s.hp, s.mp, s.level, s.gold, s.playSeconds, s.rng?.s, s.deaths, s.xp, s.insight].every(Number.isFinite) ||
      !Number.isSafeInteger(s.tick) || !Array.isArray(s.chronicle) || !Array.isArray(s.fired))
    throw Error('存檔已損毀：狀態或數量異常');
  const { revision, migrations } = data.bindings;
  if (!Number.isSafeInteger(from) || from < 1 || from > revision) throw Error('不支援的劇情版本 ' + from);
  let destination: [string, string] | undefined;
  for (let v = from; v < revision; v++) {
    const plan = migrations[String(v)];
    if (!plan) throw Error('缺少劇情遷移 ' + v);
    const next: Record<string, string> = {};
    for (const [q, st] of Object.entries(s.quests)) {
      const [id, stage] = plan.stages[q + ':' + st] ?? [q, st];
      if (Object.hasOwn(next, id)) throw Error('任務遷移碰撞 ' + id);
      next[id] = stage;
    }
    s.quests = next;
    s.fired = s.fired.map(id => plan.events[id] ?? id);
    if (new Set(s.fired).size !== s.fired.length) throw Error('事件遷移碰撞');
    const dest = plan.zones[s.zone];
    if (dest) { destination = dest; s.zone = dest[0]; }
    s.vars.npc = remap(s.vars.npc, key => {
      const actor = key.startsWith('met_') && plan.actors[key.slice(4)];
      return actor ? 'met_' + actor : key;
    }, '角色');
    // Revival, consumption and sale rely on the reserved herb ID; never turn relief into sellable goods.
    if (plan.items?.herb && plan.items.herb !== 'herb') throw Error('救急藥 herb 不可改名');
    const item = (id: string) => plan.items?.[id] ?? id;
    const skill = (id: string) => plan.skills?.[id] ?? id;
    s.inventory = remap(s.inventory, item, '物品');
    s.refine = remap(s.refine, item, '淬鍊');
    for (const slot of Object.keys(s.equipment) as (keyof GameState['equipment'])[]) {
      const equipped = s.equipment[slot];
      if (equipped) s.equipment[slot] = item(equipped);
    }
    s.skills = remap(s.skills, skill, '劍意');
    s.activeSkill = skill(s.activeSkill);
    s.looted = remap(s.looted, id => plan.pickups?.[id] ?? id, '拾取');
    s.slain = remap(s.slain, id => plan.enemyKinds?.[id] ?? id, '敵種');
    s.enemies = remap(s.enemies, id => plan.foes?.[id] ?? id, '敵人出生點');
    s.shopSold = remap(s.shopSold, key => {
      const [shop, sku] = key.split(':');
      return (plan.shops?.[shop!] ?? shop) + ':' + item(sku!);
    }, '商店');
  }

  // Only the final revision's maps exist on disk. Check same-revision saves too.
  if (destination) {
    const p = data.zones[s.zone]?.spawns[destination[1]];
    if (!p) throw Error('遷移出生點不存在 ' + destination);
    s.pos = [...p.pos]; s.face = p.face;
  }
  if (!data.zones[s.zone]) throw Error('無法遷移區域 ' + s.zone);
  for (const [q, st] of Object.entries(s.quests)) {
    if (!data.quests[q]?.stages[st]) throw Error('無法遷移任務 ' + q + ':' + st);
  }
  const events = new Set(data.events.map(e => e.id));
  for (const event of s.fired) if (!events.has(event)) throw Error('無法遷移事件 ' + event);
  for (const id of [...Object.keys(s.inventory), ...Object.keys(s.refine)]) {
    if (!data.items[id]) throw Error('無法遷移物品 ' + id);
  }
  for (const [slot, id] of Object.entries(s.equipment)) {
    if (id !== null && (data.items[id]?.slot !== slot || !s.inventory[id])) throw Error('無法遷移裝備 ' + id);
  }
  for (const [id, rank] of Object.entries(s.skills)) {
    if (!data.skills[id] || !Number.isInteger(rank) || rank < 1 || rank > data.skills[id]!.ranks.length + 1)
      throw Error('無法遷移劍意 ' + id);
  }
  if (!s.skills[s.activeSkill]) throw Error('未習得劍意 ' + s.activeSkill);
  for (const key of Object.keys(s.shopSold)) {
    const [shop, sku] = key.split(':');
    if (!data.shops[shop!]?.stock.some(row => row.item === sku)) throw Error('無法遷移商店 ' + key);
  }
  for (const id of Object.keys(s.slain)) {
    if (!Object.hasOwn(data.enemies, id)) throw Error('無法遷移敵種 ' + id);
  }
  const zones = Object.values(data.zones);
  for (const id of Object.keys(s.looted)) {
    if (!zones.some(z => z.pickups.some(p => p.id === id))) throw Error('無法遷移拾取 ' + id);
  }
  for (const id of Object.keys(s.enemies)) {
    if (!zones.some(z => z.enemies.some(p => p.id === id))) throw Error('無法遷移敵人出生點 ' + id);
  }
  return s;
}
