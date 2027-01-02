import type { GameData } from '../data/schema.ts';
import type { GameState } from './state.ts';

// Migrate snapshots only. Command indices and per-command hashes belong to the old rules.
export function migrateSnapshot(data: GameData, source: GameState, from: number) {
  const s = structuredClone(source);
  const { revision, migrations } = data.bindings;
  if (!Number.isSafeInteger(from) || from > revision) throw Error('不支援的劇情版本 ' + from);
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
    s.fired = [...new Set(s.fired.map(id => plan.events[id] ?? id))];
    const dest = plan.zones[s.zone];
    if (dest) {
      const [zone, spawn] = dest;
      const p = data.zones[zone]?.spawns[spawn];
      if (!p) throw Error('遷移出生點不存在 ' + dest);
      s.zone = zone; s.pos = [...p.pos]; s.face = p.face;
    }
    for (const [old, id] of Object.entries(plan.actors)) {
      const key = 'met_' + old;
      if (key in s.vars.npc && old !== id) {
        if ('met_' + id in s.vars.npc) throw Error('角色遷移碰撞 ' + id);
        s.vars.npc['met_' + id] = s.vars.npc[key]!;
        delete s.vars.npc[key];
      }
    }
  }
  for (const [q, st] of Object.entries(s.quests)) {
    if (!data.quests[q]?.stages[st]) throw Error('無法遷移任務 ' + q + ':' + st);
  }
  for (const event of s.fired) if (!data.events.some(e => e.id === event)) throw Error('無法遷移事件 ' + event);
  if (!data.zones[s.zone]) throw Error('無法遷移區域 ' + s.zone);
  for (const item of [...Object.keys(s.inventory), ...Object.values(s.equipment), ...Object.keys(s.refine)]) {
    if (item && !data.items[item]) throw Error('無法遷移物品 ' + item);
  }
  return s;
}
