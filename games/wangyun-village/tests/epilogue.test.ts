import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { evalCondition } from '../src/sim/dsl.ts';
import type { GameState } from '../src/sim/state.ts';
import { DATA, newGame, root, talk } from './helpers.ts';

function pages(ending: string, s: GameState) {
  s.vars.global.ending = ending;
  return [...DATA.endings[ending]!.pages, ...DATA.endings.common!.pages].filter(p => evalCondition(p.when, s));
}

describe('支線的回音', () => {
  it('茶、藥、試劍、紙鳶、殘局的每個結果，在三種結局各多出一頁，不互相覆蓋', () => {
    for (const ending of ['broken', 'guard', 'oath']) {
      const { state } = newGame();
      const baseline = new Set(pages(ending, state));
      for (const quest of ['tea', 'herb', 'trial', 'kite', 'chess']) {
        const results = new Set<string>();
        for (const [stage, row] of Object.entries(DATA.quests[quest]!.stages)) {
          state.quests[quest] = stage;
          const shown = pages(ending, state).filter(p => !baseline.has(p));
          expect(shown, [ending, quest, stage].join('/')).toHaveLength(row.end ? 1 : 0);
          if (!row.end) continue;
          const text = shown[0]!.text;
          expect(results.has(text), text).toBe(false);
          results.add(text);
        }
        delete state.quests[quest];
      }
    }
  });

  it('同樣是替代藥方，告不告訴王大娘各有一個後果', () => {
    const run = (reply: string) => {
      const c = newGame();
      talk(c, 'doctor', ['能幫', '想辦法'], 'doctor');
      talk(c, 'doctor', ['兩株止血草'], 'doctor');
      talk(c, 'wang', [reply], 'wang');
      expect(c.state.quests.herb).toBe('eased');
      return pages('oath', c.state).filter(p => p.scene === 'yard').map(p => p.text);
    };
    const quiet = run('趁熱'), honest = run('換過');
    expect(quiet).toHaveLength(1);
    expect(honest).toHaveLength(1);
    expect(quiet).not.toEqual(honest);
  });

  it('石榴已經往南走了，石敢若死也不會把她寫回空屋', () => {
    const { state } = newGame();
    state.vars.npc.shigan = 'slain';
    state.quests.thief = 'reported';
    const hut = pages('broken', state).filter(p => p.scene === 'hut');
    expect(hut).toHaveLength(1);
    expect(hut[0]!.text).toContain('南下');
    expect(hut[0]!.cast).toEqual([]);
  });

  it('手冊、手札、路口和招式譜的稱呼相符', () => {
    const manual = readFileSync(root + 'docs/MANUAL.md', 'utf8');
    for (const q of Object.values(DATA.quests)) if (!q.main) {
      expect(manual).toContain('| ' + q.name + ' | ' + q.giver + ' |');
    }
    for (const sk of Object.values(DATA.skills)) {
      const name = DATA.moves[sk.move]!.name;
      expect(name.startsWith(sk.name), name).toBe(true);
      expect(sk.desc).toContain(name);
      expect(manual).toContain(name);
    }
    for (const zone of Object.values(DATA.zones)) for (const p of zone.portals) {
      if (p.to[0] !== 'arena' && p.to[0] !== 'trail') continue;
      expect(p.label, p.id).toBe(DATA.zones[p.to[0]]!.name);
      expect(manual).toContain(p.label);
    }
  });
});
