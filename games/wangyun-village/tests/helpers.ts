import { fileURLToPath } from 'node:url';
import { loadGameData } from '../tools/yaml-data.ts';
import { GameCore } from '../src/sim/core.ts';
import { DialogueRunner } from '../src/sim/dialogue.ts';
import { Battle, NO_INPUT, type PlayerInput } from '../src/sim/battle.ts';
import { spaceOf } from '../src/sim/layout.ts';
import { Space } from '../src/sim/space.ts';

export const root = fileURLToPath(new URL('..', import.meta.url));
export const DATA = loadGameData(root + 'data');
export function newGame(seed = 7): GameCore { const c = new GameCore(DATA, seed); c.dispatch({ type: 'event', name: 'new_game' }); return c; }

/** 跑一段對話：依序選出標籤含指定文字的選項；沒有更多指示時走到結束或停在選單。 */
export function talk(c: GameCore, file: string, picks: string[] = [], npc: string | null = null): string[] {
  const r = new DialogueRunner(c, file, npc); r.start(); const seen: string[] = []; let guard = 0;
  while (!r.done && guard++ < 200) {
    const v = r.view()!; seen.push(v.text);
    if (v.last && v.options.length) {
      if (!picks.length) break;
      const want = picks.shift()!; const o = v.options.find(x => x.label.includes(want));
      if (!o) throw new Error(`${file}:${r.nodeId} 沒有選項「${want}」，只有 ${v.options.map(x => x.label).join('｜')}`);
      if (!r.choose(o.index)) break;
    } else if (!r.advance()) break;
  }
  if (picks.length) throw new Error(`${file} 未用到的選項：${picks.join('、')}`);
  return seen;
}
export const setClock = (c: GameCore, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number); const t = h! * 60 + m!; const now = c.state.clock % 1440;
  c.dispatch({ type: 'time', m: (t - now + 1440) % 1440 });
};
export const flat = () => new Space([], () => 0, () => true);
/** 空場景裡的單挑：把指定敵種放進一個虛構區域。 */
export function duel(kinds: [string, number, number][], seed = 3, space = flat(), core = newGame()): { b: Battle; core: GameCore } {
  const data = { ...DATA, zones: { ...DATA.zones, lab: { ...DATA.zones.arena!, enemies: kinds.map(([kind, x, z], i) => ({ id: `t${i}`, kind, pos: [x, z] as [number, number], face: Math.PI })), portals: [], pickups: [], inspects: [] } } };
  const c = new GameCore(data, core.seed); c.state = structuredClone(core.state); c.state.pos = [0, 0]; c.state.face = 0; c.logStart = structuredClone(c.state);
  const b = new Battle(c, { zone: 'lab', space, seed }); return { b, core: c };
}
export const press = (p: Partial<PlayerInput>): PlayerInput => ({ ...NO_INPUT, ...p });
export const run = (b: Battle, n: number, input: PlayerInput = NO_INPUT) => { const ev = []; for (let i = 0; i < n; i++) { b.step(input); ev.push(...b.drain()); } return ev; };
export { DATA as data, spaceOf };
