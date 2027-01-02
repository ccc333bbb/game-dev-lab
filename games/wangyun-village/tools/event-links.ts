import type { GameData } from '../src/data/schema.ts';

// The DSL can fire synchronously without an explicit fire_event (enter and quest_stage).
// Refuse only unconditional cycles. once or state-dependent exits need actual route tests.
export function eventLinks(d: GameData, link: (target: string, at: string, valid: unknown) => void, errors: string[]) {
  const stages = new Map<string, [string, string]>();
  for (const [q, quest] of Object.entries(d.quests)) for (const stage in quest.stages) {
    const name = 'quest_' + q + '_' + stage;
    if (stages.has(name)) errors.push('任務觸發器重名 ' + name);
    stages.set(name, [q, stage]);
  }
  const jumps = new Map<string, string[]>();
  const sources = [
    ['slay_at_', 'foe', new Set(Object.values(d.zones).flatMap(z => z.enemies.map(e => e.id)))],
    ['slay_', 'enemy', new Set(Object.keys(d.enemies))],
    ['alert_', 'enemy', new Set(Object.keys(d.enemies))],
    ['talk_', 'npc', new Set(Object.keys(d.npcs))],
    ['enter_', 'zone', new Set(Object.keys(d.zones))],
    ['loot_', 'pickup', new Set(Object.values(d.zones).flatMap(z => z.pickups.map(p => p.id)))],
    ['use_', 'item', new Set(Object.keys(d.items))],
    ['equip_', 'item', new Set(Object.keys(d.items))],
  ] as const;
  for (const e of d.events) {
    const at = 'events.' + e.id + '.on';
    link('listener:' + e.on, at, true);
    if (e.on.startsWith('quest_')) {
      const stage = stages.get(e.on);
      if (!stage) errors.push(at + ' → ' + e.on);
      else {
        link('quest:' + stage[0], at, true);
        link('stage:' + stage.join(':'), at, true);
      }
    } else {
      for (const [prefix, kind, ids] of sources) if (e.on.startsWith(prefix)) {
        const id = e.on.slice(prefix.length);
        link(kind + ':' + id, at, ids.has(id));
        break;
      }
    }
    if (e.once || e.when) continue;
    const edges = jumps.get(e.on) ?? [];
    for (const f of e.effects) {
      if ('fire_event' in f) edges.push(f.fire_event);
      if ('quest_stage' in f) edges.push('quest_' + f.quest_stage.join('_'));
      // Waiting a full day at the same hour necessarily re-enters this handler.
      if (e.on.startsWith('hour_') && (('wait_until' in f && f.wait_until === e.on.slice(5) + ':00') ||
          ('pass_minutes' in f && f.pass_minutes >= 1440))) edges.push(e.on);
      if ('teleport' in f) edges.push('enter_' + f.teleport.zone);
    }
    jumps.set(e.on, edges);
  }
  const path = new Set<string>(), done = new Set<string>();
  function visit(name: string) {
    if (done.has(name)) return;
    if (path.has(name)) { errors.push('事件循環 ' + [...path, name].join(' → ')); return; }
    path.add(name);
    for (const next of jumps.get(name) ?? []) visit(next);
    path.delete(name);
    done.add(name);
  }
  for (const name of jumps.keys()) visit(name);
}
