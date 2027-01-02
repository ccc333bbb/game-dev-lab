// Compare a checkout exported with git archive to the working game. No player data.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { GameCore } from '../src/sim/core.ts';
import { loadGameData } from './yaml-data.ts';

const root = process.argv[2];
if (!root) throw Error('請傳入基準版目錄，見 docs/STRESS-TEST-REPORT.md');
const oldModule = file => import(pathToFileURL(resolve(root, file)).href);
const { GameCore: Old } = await oldModule('src/sim/core.ts');
const old = (await oldModule('tools/yaml-data.ts')).loadGameData(resolve(root, 'data'));
const data = loadGameData('data');
assert.equal(JSON.stringify(old), JSON.stringify(data));
const moves = ['trial_light4', 'trial_heavy', 'trial_skill'];
const fire = name => ({ type: 'event', name });
const pick = (node, option) => ({ type: 'choose', file: 'achui', node, option });
let checked = 0;
for (const first of moves) for (const second of moves.filter(x => x !== first)) for (const opt of [0, 1]) {
  const former = new Old(old, 7), current = new GameCore(data, 7);
  const last = moves.find(x => x !== first && x !== second);
  for (const cmd of [
    fire('new_game'), pick('offer', 0), fire(first), fire(second), fire(last),
    { type: 'node', file: 'achui', node: 'report' }, pick('report', opt),
    fire('shigan_home'), fire('shigan_home'),
  ]) {
    assert.deepEqual(current.dispatch(cmd), former.dispatch(cmd));
    const save = JSON.parse(JSON.stringify(former.save()));
    assert.deepEqual(current.save(), save);
    assert.ok(GameCore.replay(data, save).ok);
    assert.equal(current.load(save), 'restored');
    checked++;
  }
}
assert.equal(checked, 108);
function median(core, save) {
  core.load(save);
  return +Array.from({ length: 7 }, () => {
    const t = performance.now();
    core.load(save);
    return performance.now() - t;
  }).sort((a,b) => a - b)[3].toFixed(3);
}
const source = new Old(old, 7), cost = [];
for (const count of [500, 4000]) {
  while (source.log.length < count) source.dispatch({ type: 'time', m: 1 });
  const save = source.save();
  cost.push({ count, beforeMs: median(new Old(old), save), afterMs: median(new GameCore(data), save) });
}
console.log(JSON.stringify({ checked, gameDataBytes: Buffer.byteLength(JSON.stringify(data)), cost }, null, 2));
