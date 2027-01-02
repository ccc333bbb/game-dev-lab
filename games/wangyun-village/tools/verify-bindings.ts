import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { ACTS, actAt } from '../src/data/actions.ts';
import { STYLE } from '../src/data/buildings.ts';
import { ROOMS } from '../src/render/room-presets.ts';
import type { GameData } from '../src/data/schema.ts';

export function verifyBindings(d: GameData, root: string, publicDir = join(root, '../public')) {
  const { actors, training, duels, aftermath } = d.bindings;
  const errors: string[] = [];
  const need = (ok: unknown, key: string) => { if (!ok) errors.push(key); };
  const start = d.bindings.start;
  const { zone, spawn } = start ?? { zone: 'village', spawn: 'start' };
  need(d.zones[zone]?.spawns[spawn], `start → spawn:${zone}:${spawn}`);
  if (start) {
    need(d.items[start.hand]?.kind === 'equip' && d.items[start.hand]?.slot === 'hand', 'start → hand:' + start.hand);
    need(d.items.herb?.kind === 'consumable' && (d.items.herb.heal ?? 0) > 0, 'start → herb');
    need(d.skills[start.skill]?.move && d.moves[d.skills[start.skill].move], 'start → skill:' + start.skill);
  }
  for (const [id, n] of Object.entries(d.npcs)) {
    need(actors[id], 'actor:' + id);
    for (const a of [...n.schedule, ...n.overrides, n.rain]) {
      if (a) need(Object.hasOwn(ACTS, actAt(a.act, a.place)), id + ' → action:' + a.act);
    }
  }
  for (const [id, actor] of Object.entries(actors)) {
    need(d.npcs[id], 'npc:' + id);
    need(d.dialogues[d.npcs[id]?.dialogue ?? id], 'voice dialogue:' + id);
    need(existsSync(join(publicDir, 'assets/chars', actor.model + '.glb')), id + ' → model:' + actor.model);
    const seen = new Set([id]);
    for (let parent = actor.guardian; parent; parent = actors[parent]?.guardian) {
      if (!actors[parent] || seen.has(parent)) { errors.push(id + ' → guardian:' + parent); break; }
      seen.add(parent);
    }
  }
  for (const [id, zone] of Object.entries(d.zones)) {
    if (zone.kind === 'interior') need(ROOMS[zone.layout.style ?? 'home'], 'room:' + id);
    for (const b of zone.layout.buildings ?? []) {
      if (b.style !== 'stone') need(STYLE[b.style ?? 'home'], 'building:' + b.id);
    }
  }
  const listens = (on: string) => need(d.events.some(e => e.on === on), 'trigger:' + on);
  need(d.quests[training.quest]?.stages[training.stage], 'training:' + training.quest + ':' + training.stage);
  need(training.steps.some(s => s.flag === training.done), 'training.done');
  for (const s of training.steps) {
    if ('move' in s) need(d.moves[s.move], 'move:' + s.move);
    listens(s.event);
    need(d.events.some(e => e.on === s.event && e.effects.some(f =>
      'set_var' in f && f.set_var === 'global.' + s.flag && f.value === true)), 'flag:' + s.flag);
  }
  for (const [id, e] of Object.entries(d.enemies)) if (e.brain === 'duelist') need(duels[id], 'duel:' + id);
  for (const [id, duel] of Object.entries(duels)) {
    need(d.enemies[id]?.brain === 'duelist', 'duelist:' + id);
    listens(duel.yieldEvent);
    if (duel.victory) listens(duel.victory);
  }
  for (const [id, end] of Object.entries(aftermath)) {
    need(d.zones[end.zone]?.enemies.some(e => e.kind === id) && d.npcs[end.npc]?.dialogue, 'aftermath:' + id);
  }
  if (errors.length) throw Error('內容設定失效\n' + errors.join('\n'));
}
