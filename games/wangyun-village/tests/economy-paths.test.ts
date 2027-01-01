import { expect, it } from 'vitest';
import { routes, simulate } from '../tools/economy.ts';
import { GameCore } from '../src/sim/core.ts';
import { stateHash } from '../src/sim/state.ts';
import { DATA, newGame, talk } from './helpers.ts';

it('四條路線到結局，收入、支出、成長與命令重播一致', () => {
  const runs = routes.map(k => simulate(k, 1193));
  for (const run of runs) {
    expect(run.opening + run.income - run.spent).toBe(run.end);
    expect(run.low).toBeGreaterThanOrEqual(0);
    expect(run.boss.level).toBeGreaterThanOrEqual(run.up.level);
    expect(run.replay()).toBe(true);
  }
  expect(runs.map(r => r.sides)).toEqual([0,3,8,8]);
  expect(runs[1]!.up.atk).toBeGreaterThan(runs[0]!.up.atk);
});

it('救急藥不可折現，反覆倒下不增銀，買來的仍可賣，用藥先消耗救急份', () => {
  const c = newGame();
  const sell = () => c.dispatch({ type: 'sell', item: 'herb' });
  const buy = () => c.dispatch({ type: 'buy', shop: 'clinic', item: 'herb' });
  sell(); sell();
  const gold = c.state.gold;
  for (let i = 0; i < 4; i++) {
    c.dispatch({ type: 'hurt', amount: 9999, by: 'wolf' });
    c.dispatch({ type: 'revive', zone: 'village', spawn: 'start' });
    expect(c.state.aidHerbs).toBe(2);
    expect(sell).toThrow(/救急/);
    expect(c.state.gold).toBe(gold);
  }
  buy(); sell();
  expect(c.state.gold).toBeLessThan(gold);
  expect(sell).toThrow(/救急/);
  buy();
  c.dispatch({ type: 'use_item', item: 'herb' });
  expect(c.state.aidHerbs).toBe(1);
  sell();
  expect(c.state.inventory.herb).toBe(1);
  expect(GameCore.replay(DATA, c.save()).ok).toBe(true);
});

it('舊版復甦日誌仍能從原快照接續遊戲和重播', () => {
  const c = newGame();
  c.dispatch({ type: 'use_item', item: 'herb' });
  c.dispatch({ type: 'revive', zone: 'village', spawn: 'start' });
  const old = c.save();
  delete old.meta.rules;
  delete old.snapshot.aidHerbs;
  old.log.at(-1)!.checkup = old.meta.hash = stateHash(old.snapshot);
  expect(GameCore.replay(DATA, old).ok).toBe(false);
  const next = newGame();
  next.load(old);
  expect(next.state).toEqual(old.snapshot);
  next.dispatch({ type: 'time', m: 5 });
  expect(GameCore.replay(DATA, next.save()).ok).toBe(true);
});

it('窮到只剩救急藥也能交給沈大夫，但不能反覆領送藥賞金', () => {
  const c = newGame();
  const chat = (who: string, ...choices: string[]) => talk(c, who, choices, who);
  chat('innkeeper', '我師父');
  chat('doctor', '能幫', '想辦法');
  const revive = () => {
    c.dispatch({ type: 'hurt', amount: 9999, by: 'wolf' });
    c.dispatch({ type: 'revive', zone: 'village', spawn: 'start' });
  };
  for (let i = 0; i < 2; i++) c.dispatch({ type: 'sell', item: 'herb' });
  revive();
  chat('doctor', '兩株止血草');
  expect(c.state.aidHerbs).toBeUndefined();
  chat('wang', '趁熱');
  expect(c.state.quests.herb).toBe('eased');
  const paid = c.state.gold;
  revive();
  chat('doctor'); chat('wang');
  expect(c.state.gold).toBe(paid);
  expect(c.state.inventory.herb).toBe(2);
  expect(c.aidOnly()).toBe(true);
});
