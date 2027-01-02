// Build-time reverse index. Only inspect schema-defined fields, never infer IDs from prose.
import type { GameData, Condition, Effect } from '../src/data/schema.ts';
import { eventLinks } from './event-links.ts';
import { initialState } from '../src/sim/state.ts';
import { placeRef } from '../src/sim/schedule.ts';

export function storyLinks(d: GameData) {
  const refs = new Map<string, Set<string>>(), errors: string[] = [];
  function link(key: string, from: string, valid: unknown) {
    if (!valid) errors.push(from + ' → ' + key);
    const paths = refs.get(key) ?? new Set<string>();
    paths.add(from);
    refs.set(key, paths);
  }
  eventLinks(d, link, errors);
  const triggers = new Set(d.events.map(e => e.on));
  const pickups = new Set<string>(), foes = new Set<string>();
  for (const [id, z] of Object.entries(d.zones)) {
    // GameState keys these by ID across the entire world, unlike local portal IDs.
    for (const [kind, rows, seen] of [['pickup', z.pickups, pickups], ['foe', z.enemies, foes]] as const) {
      for (const row of rows) {
        if (seen.has(row.id)) errors.push('zones.' + id + ' 重複 ' + kind + ':' + row.id);
        seen.add(row.id);
      }
    }
  }
  function spawn(zone: string, id: string, at: string) {
    link('zone:' + zone, at, d.zones[zone]);
    link('spawn:' + zone + ':' + id, at, d.zones[zone]?.spawns[id]);
  }
  const start = d.bindings.start;
  if (start) {
    spawn(start.zone, start.spawn, 'bindings.start');
    link('item:' + start.hand, 'bindings.start', d.items[start.hand]?.slot === 'hand');
    link('skill:' + start.skill, 'bindings.start', d.skills[start.skill]);
  } else {
    const s = initialState(0);
    spawn(s.zone, 'start', 'initialState');
    for (const [slot, id] of Object.entries(s.equipment)) {
      if (id) link('item:' + id, 'initialState.' + slot, d.items[id]?.slot === slot);
    }
    for (const id of Object.keys(s.inventory)) link('item:' + id, 'initialState.inventory', d.items[id]);
    link('skill:' + s.activeSkill, 'initialState', d.skills[s.activeSkill]);
  }
  const npc = (id: string, at: string) => link('npc:' + id, at, Object.hasOwn(d.npcs, id));
  const dialogue = (id: string, at: string) => link('dialogue:' + id, at, Object.hasOwn(d.dialogues, id));
  function place(id: string, at: string) {
    const [zone, name] = placeRef(id);
    link('place:' + id, at, d.zones[zone]?.places[name]);
  }
  function quest(id: string, stage: string, at: string, reading: boolean) {
    const q = d.quests[id];
    link('quest:' + id, at, q);
    if (q && !(reading && stage === 'inactive')) link('stage:' + id + ':' + stage, at, Object.hasOwn(q.stages, stage));
  }
  function when(c: Condition | undefined, at: string): void {
    if (!c) return;
    if ('not' in c) when(c.not, at);
    else if ('and' in c || 'or' in c) ('and' in c ? c.and : c.or).forEach(x => when(x, at));
    else if ('quest' in c) for (const stage of [c.stage].flat()) quest(c.quest, stage, at, true);
    else if ('has_item' in c) link('item:' + c.has_item, at, d.items[c.has_item]);
    else if ('var' in c) link('var:' + c.var, at, true);
    else if ('skill' in c) link('skill:' + c.skill, at, d.skills[c.skill]);
    else if ('equipped' in c) link('item:' + c.equipped, at, d.items[c.equipped]?.slot);
    else if ('slain' in c) link('enemy:' + c.slain, at, d.enemies[c.slain]);
    else if ('looted' in c) link('pickup:' + c.looted, at, pickups.has(c.looted));
    else if ('zone' in c) link('zone:' + c.zone, at, d.zones[c.zone]);
  }
  function effects(list: Effect[] | undefined, at: string) {
    for (const e of list ?? []) {
      if ('set_var' in e || 'inc_var' in e) link('var:' + ('set_var' in e ? e.set_var : e.inc_var), at, true);
      if ('learn_skill' in e) link('skill:' + e.learn_skill, at, d.skills[e.learn_skill]);
      if ('quest_stage' in e) quest(...e.quest_stage, at, false);
      if ('fire_event' in e) link('trigger:' + e.fire_event, at, triggers.has(e.fire_event));
      if ('signal' in e) {
        link('signal:' + e.signal, at, true);
        if (e.signal === 'shop') link('shop:' + e.arg, at, e.arg && d.shops[e.arg]);
        if (e.signal === 'ending') link('ending:' + e.arg, at, e.arg && d.endings[e.arg]);
      }
      if ('teleport' in e) spawn(e.teleport.zone, e.teleport.spawn, at);
      for (const k of ['add_item', 'remove_item', 'equip', 'refine'] as const) {
        if (k in e) {
          const id = (e as Record<typeof k, string>)[k];
          link('item:' + id, at, k === 'equip' ? d.items[id]?.slot : d.items[id]);
        }
      }
    }
  }
  const { training, actors, duels, aftermath } = d.bindings;
  quest(training.quest, training.stage, 'bindings.training', true);
  for (const step of training.steps) {
    link('trigger:' + step.event, 'bindings.training', triggers.has(step.event));
    if ('move' in step) link('move:' + step.move, 'bindings.training', d.moves[step.move]);
  }
  for (const [id, rule] of Object.entries(duels)) {
    npc(id, 'bindings.duels.' + id);
    link('enemy:' + id, 'bindings.duels.' + id, d.enemies[id]);
    for (const trigger of [rule.victory, rule.yieldEvent]) {
      if (trigger) link('trigger:' + trigger, 'bindings.duels.' + id, triggers.has(trigger));
    }
  }
  for (const [id, rule] of Object.entries(aftermath)) {
    const at = 'bindings.aftermath.' + id;
    npc(rule.npc, at);
    link('enemy:' + id, at, d.enemies[id]);
    link('zone:' + rule.zone, at, d.zones[rule.zone]);
  }
  for (const [id, profile] of Object.entries(actors)) {
    const at = 'bindings.actors.' + id;
    link('model:' + profile.model, at, true);
    link('voice:' + profile.voice[0], at, true);
    if (profile.guardian) npc(profile.guardian, at);
  }
  for (const [id, n] of Object.entries(d.npcs)) {
    const at = 'npcs.' + id;
    dialogue(n.dialogue ?? id, at);
    when(n.when, at);
    n.barks.forEach((b, i) => when(b.when, at + '.barks.' + i));
    n.schedule.forEach(s => place(s.place, at + '.schedule.' + s.at));
    if (n.rain) place(n.rain.place, at + '.rain');
    n.overrides.forEach(o => { when(o.when, at); place(o.place, at); });
  }
  for (const [id, file] of Object.entries(d.dialogues)) {
    const node = (name: string | undefined, at: string) => {
      if (name) link('node:' + id + ':' + name, at, Object.hasOwn(file.nodes, name));
    };
    file.entries.forEach((e, i) => {
      const at = 'dialogues.' + id + '.entries.' + i;
      node(e.node, at); when(e.when, at);
    });
    for (const [key, n] of Object.entries(file.nodes)) {
      const at = 'dialogues.' + id + '.nodes.' + key;
      effects(n.onEnter, at); node(n.next, at);
      const choices = new Set<string>();
      n.options?.forEach((o, i) => {
        const p = at + '.options.' + i;
        if (o.id && choices.has(o.id)) errors.push(p + ' 重複選項 ' + o.id);
        if (o.id) choices.add(o.id);
        when(o.when, p); effects(o.effects, p); node(o.next, p);
        if (o.gamble) for (const side of ['win', 'lose'] as const) {
          effects(o.gamble[side], p + '.' + side); node(o.gamble[side === 'win' ? 'winNext' : 'loseNext'], p);
        }
      });
    }
  }
  for (const e of d.events) { when(e.when, 'events.' + e.id); effects(e.effects, 'events.' + e.id); }
  for (const [id, s] of Object.entries(d.shops)) {
    npc(s.keeper, 'shops.' + id);
    for (const row of s.stock) { when(row.when, 'shops.' + id); link('item:' + row.item, 'shops.' + id, d.items[row.item]?.price !== undefined); }
  }
  for (const [id, skill] of Object.entries(d.skills)) link('move:' + skill.move, 'skills.' + id, d.moves[skill.move]);
  for (const [id, move] of Object.entries(d.moves)) {
    if (move.next) link('move:' + move.next, 'moves.' + id, d.moves[move.next]);
  }
  for (const [id, enemy] of Object.entries(d.enemies)) {
    const at = 'enemies.' + id;
    for (const row of [enemy, ...enemy.phases]) for (const move of Object.values(row.moves)) link('move:' + move, at, d.moves[move]);
    for (const drop of enemy.drops) link('item:' + drop.item, at, d.items[drop.item]);
  }
  const spots = new Set<string>(), ambiguous = new Set<string>();
  for (const [id, z] of Object.entries(d.zones)) {
    const at = 'zones.' + id;
    if (z.kind === 'interior') link('room:' + (z.layout.style ?? 'home'), at, true);
    for (const b of z.layout.buildings ?? []) link('building:' + (b.style ?? 'home'), at + '.' + b.id, true);
    link('ambience:' + z.ambience, at, true);
    link('music:' + z.music, at, true);
    when(z.seal?.when, at + '.seal');
    for (const o of [...z.inspects, ...z.portals, ...z.pickups]) {
      if (spots.has(o.id)) ambiguous.add(o.id);
      spots.add(o.id); when(o.when, at + '.' + o.id);
      if ('dialogue' in o) dialogue(o.dialogue, at + '.' + o.id);
      if ('effects' in o) effects(o.effects, at + '.' + o.id);
      if ('to' in o) spawn(...o.to, at + '.' + o.id);
    }
    for (const o of z.enemies) {
      link('enemy:' + o.kind, at + '.' + o.id, d.enemies[o.kind]);
      when(o.when, at + '.' + o.id);
    }
  }
  for (const [id, q] of Object.entries(d.quests)) for (const [stage, s] of Object.entries(q.stages)) {
    for (const marker of s.at) {
      const target = typeof marker === 'string' ? marker : marker[0], at = 'quests.' + id + '.' + stage;
      if (typeof marker !== 'string') link('var:' + marker[1], at, true);
      if (Object.hasOwn(d.npcs, target)) npc(target, at);
      else if (spots.has(target)) link('spot:' + target, at, !ambiguous.has(target));
      else place(target, at);
    }
  }
  for (const [id, ending] of Object.entries(d.endings)) ending.pages.forEach((page, i) => {
    const at = 'endings.' + id + '.' + i;
    when(page.when, at);
    for (const actor of page.cast ?? []) if (actor.who !== 'hero') npc(actor.who, at);
  });
  return { refs, errors };
}
