// Same probes can run on 792364e. Each alteration starts with a fresh copy.
import { loadGameData } from './yaml-data.ts';
import { variant } from './variant.ts';
import { GameCore } from '../src/sim/core.ts';

const base = loadGameData('data');
const result = {};
function probe(name, test) {
  try { result[name] = test() ?? 'accepted'; }
  catch (e) { result[name] = e.issues?.[0]?.path.join('.') ?? e.message.split('\n').filter(s => s.includes('→')).at(0) ?? e.message.split('\n').at(-1); }
}
const event = (on, effects) => ({ id: 'probe_' + on, on, effects, once: false, priority: 0 });
for (const [id, change] of Object.entries({
  npcSpeed: d => { d.npcs.achui.speed = 0; },
  badTime: d => { d.npcs.smith.schedule[0].at = '99:99'; },
  disconnected: d => { d.zones.smithy.links = []; },
  door: d => { d.zones.village.layout.buildings[0].door = 'missing'; },
  blocked: d => { d.zones.smithy.spawns.door.pos = [-3, -3]; },
  collision: d => { d.zones.trail.pickups.push(d.zones.village.pickups[0]); },
  enemy: d => { d.zones.trail.enemies[0].kind = 'gone'; },
  missingSkill: d => { d.events[0].effects.push({ learn_skill: 'gone' }); },
  missingTarget: d => { d.events.push(event('quest_forgotten_start', [{ gold: 9 }])); },
  loop: d => { d.events.push(event('cycle', [{ fire_event: 'cycle' }])); },
  implicitLoop: d => { d.events.push(event('quest_main_ask', [{ quest_stage: ['main','ask'] }])); },
  variable: d => { d.events[0].effects.push({ set_var: 'glboal.found', value: true }); },
  missingModel: d => { d.bindings.actors.smith.model = 'gone'; },
})) probe(id, () => { variant(base, 'data', change); });

probe('wait', () => {
  const d = structuredClone(base);
  d.events.push(event('hour_06', [{ gold: 1 }]), event('nap', [{ pass_minutes: 60 }]));
  const c = new GameCore(d);
  c.dispatch({ type: 'event', name: 'nap' });
  return { clock: c.state.clock, gold: c.state.gold };
});
probe('reorderedLegacyLog', () => {
  const d = structuredClone(base);
  const c = new GameCore(d);
  c.dispatch({ type: 'choose', file: 'innkeeper', node: 'tea_offer', option: 0 });
  const old = c.save();
  d.dialogues.innkeeper.nodes.tea_offer.options.reverse();
  const loaded = new GameCore(d);
  loaded.load(old);
  return { tea: loaded.state.quests.tea, log: loaded.log.length, replay: GameCore.replay(d, loaded.save()).ok };
});
probe('removedMap', () => {
  const d = structuredClone(base);
  delete d.zones.village;
  new GameCore(d).load(new GameCore(base).save());
});
probe('retiredIntermediateMap', () => {
  const d = structuredClone(base);
  const step = zones => ({ zones, actors: {}, stages: {}, events: {} });
  d.bindings.revision = 4;
  d.bindings.migrations = { 2: step({ village: ['old_port','door'] }), 3: step({ old_port: ['inn1','door'] }) };
  const c = new GameCore(d);
  c.load(new GameCore(base).save());
  return c.state.zone;
});
console.log(JSON.stringify(result, null, 2));
