// Run with --expose-gc. Five extra modules use real YAML loader, Zod and a borrowed rig.
// JSON is a YAML subset. No generated files are written to the game's data or public tree.
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { loadGameData } from './yaml-data.ts';
import { storyLinks } from './story-links.ts';
import { GameCore } from '../src/sim/core.ts';
import { Story } from '../src/sim/story.ts';

function extend(root, base) {
  const write = (file, data) => writeFileSync(join(root, file), JSON.stringify(data));
  const bindings = structuredClone(base.bindings);
  for (let j = 0; j < 5; ++j) {
    const dir = 'modules/' + (80 + j) + '_stress';
    mkdirSync(join(root, dir));
    const npcs = {}, quests = {}, events = [];
    for (let i = j * 20; i < j * 20 + 20; ++i) {
      const id = 'visitor_' + i;
      bindings.actors[id] = bindings.actors.smith;
      npcs[id] = { ...base.npcs.smith, name: '訪客' + i, dialogue: id };
      quests[id] = { name: id, giver: id, summary: id, stages: {
        done: { text: '記名', end: 'complete' },
      } };
      const nodes = {};
      for (let k = 0; k < 10; ++k) {
        nodes['n' + k] = { lines: ['試讀' + k], ...(k < 9 ? { next: 'n' + (k + 1) } :
          { onEnter: [{ quest_stage: [id, 'done'] }] }) };
        events.push({ id: id + '_' + k, on: 'batch_' + k, when: { and: [
          { has_item: 'herb' }, { or: [{ quest: id, stage: 'inactive' }, { raining: true }] },
        ] }, effects: [{ inc_var: 'global.visits', by: 1 }] });
      }
      write('dialogues/' + id + '.yaml', { entries: [{ node: 'n0' }], nodes });
    }
    for (const [part, data] of Object.entries({ npcs, quests, events })) write(dir + '/' + part + '.yaml', data);
  }
  write('bindings.json', bindings);
}
const round = n => +n.toFixed(3);
function median(fn) {
  fn();
  const samples = Array.from({ length: 7 }, () => {
    const start = performance.now();
    fn();
    return performance.now() - start;
  });
  return round(samples.sort((a,b) => a - b)[3]);
}
function measure(root, extended) {
  loadGameData(root); // warm schema and geometry caches before the heap sample
  global.gc();
  const data = loadGameData(root);
  loadGameData(root); // warm schema and geometry caches before the heap sample
  global.gc();
  const heapMiB = round(process.memoryUsage().heapUsed / 2 ** 20);
  const loadMs = median(() => loadGameData(root));
  const linksMs = median(() => assert.deepEqual(storyLinks(data).errors, []));
  const count = v => Object.keys(v).length;
  const story = new Story(data);
  const commands = Array.from({ length: 1000 }, (_,i) => ({ type: 'event', name: 'batch_' + i % 10 }));
  const run = full => {
    const core = new GameCore(data, 7);
    for (const cmd of commands) {
      if (full) core.dispatch(cmd);
      else story.fire(core.state, cmd.name, []);
    }
    assert.equal(core.state.vars.global.visits ?? 0, extended ? 100000 : 0);
  };
  return { npcs: count(data.npcs), quests: count(data.quests), events: data.events.length,
    nodes: Object.values(data.dialogues).reduce((n,f) => n + count(f.nodes), 0),
    heapMiB, loadMs, linksMs, fire1000Ms: median(() => run(false)), dispatch1000Ms: median(() => run(true)) };
}
const tmp = mkdtempSync(join(tmpdir(), 'wangyun-scale-'));
try {
  const root = join(tmp, 'data');
  cpSync('data', root, { recursive: true });
  symlinkSync(resolve('public'), join(tmp, 'public'), 'dir');
  const original = measure('data', false);
  extend(root, loadGameData('data'));
  const larger = measure(root, true);
  for (const [key, n] of Object.entries({ npcs: 100, quests: 100, nodes: 1000, events: 1000 })) {
    assert.equal(larger[key] - original[key], n);
  }
  console.log(JSON.stringify({ node: process.version, platform: process.platform + '-' + process.arch,
    original, larger, peakRssMiB: round(process.resourceUsage().maxRSS / 1024) }, null, 2));
} finally { rmSync(tmp, { recursive: true, force: true }); }
