import { expect, it } from 'vitest';
import { DATA, newGame, setClock, talk } from './helpers.ts';
import { GameCore } from '../src/sim/core.ts';
import { Battle, NO_INPUT } from '../src/sim/battle.ts';
import { spaceOf } from '../src/sim/layout.ts';
import { goalsOn } from '../src/sim/goals.ts';
import { crossroads } from './fixtures/crossroads.ts';

const data = crossroads(DATA);
const paths = [['water','farmer'],['farmer','water'],['chess','scholar'],['scholar','chess']];
for (const [first, last] of paths) for (const early of [true, false]) for (const publish of [true, false]) {
  it(`橋前先問改為橋後查證 · ${first}→${last} · ${early ? '早取' : '晚取'} · ${publish ? '具名' : '代守'}`, () => {
    const d = structuredClone(data);
    let c = new GameCore(d, 47);
    const t = (file: string, ...labels: string[]) => talk(c, file, labels, d.npcs[file] ? file : null);
    const take = () => c.dispatch({ type: 'pickup', zone: 'village', id: 'writ' });
    c.dispatch({ type: 'event', name: 'new_game' });
    if (early) take();
    t('innkeeper', '改日');
    expect(c.state.quests.main).toBe('arrive');
    t('innkeeper', '我師父');
    expect(c.state.quests.main).toBe('night');
    setClock(c, '19:40');
    t('gu','解下','請');
    c.dispatch({ type: 'event', name: 'gu_yield' });
    t('gu');
    expect(c.state.quests.main).toBe('inquire');
    const goals = goalsOn(d, c.state, 'village');
    expect(goals.some(g => g.main)).toBe(true);
    expect(goals.some(g => g.x === 33 && g.z === -0.2)).toBe(!early);
    t(first, '霧');
    t(first);
    expect(c.state.vars.global.fog_talks).toBe(1);
    const before = c.state.gold;
    t(last, '霧');
    if (!early) { expect(c.state.quests.main).toBe('inquire'); take(); }
    expect(c.state.quests.main).toBe('verdict');
    expect(() => take()).toThrow('已拾取');
    c.dispatch({ type: 'event', name: 'weigh' });
    expect(c.state.gold).toBe(before + 7);
    t('innkeeper', publish ? '具名' : '代守');
    const old = JSON.parse(JSON.stringify(c.save()));
    d.dialogues.innkeeper.nodes.record.options!.reverse();
    const next = new GameCore(d);
    expect(next.load(old)).toBe('restored');
    c = next;
    expect(c.state.quests.main).toBe('climb');
    expect(() => t('innkeeper', publish ? '代守' : '具名')).toThrow('沒有選項');
    c.dispatch({ type: 'enter', zone: 'trail', spawn: 'village' });
    t('obj_stele');
    c.dispatch({ type: 'enter', zone: 'arena', spawn: 'gate' });
    t('lu','沈孤鴻','得罪');
    c.dispatch({ type: 'slay', zone: 'arena', spawn: 'lu', kind: 'lu' });
    expect(() => t('lu', publish ? '我來守' : '斷劍')).toThrow('沒有選項');
    if (publish) t('lu','斷劍','人比茶');
    else t('lu','我來守','師父欠的');
    expect(t('lu')).toEqual(['落筆無悔。']);
    expect(c.state.vars.global.ending).toBe(publish ? 'broken' : 'guard');
    expect(c.state.quests.main).toBe('complete');
    expect(GameCore.replay(d, c.save()).ok).toBe(true);
  });
}

it('刪掉 ask 之後保留已問的證詞，舊檔仍可完成新調查', () => {
  const old = newGame();
  talk(old, 'innkeeper', ['我師父']);
  talk(old, 'water', ['霧']);
  expect(old.state.quests.main).toBe('ask');
  const c = new GameCore(data);
  expect(c.load(old.save())).toBe('migrated');
  expect(c.state.quests.main).toBe('night');
  setClock(c, '19:40');
  talk(c, 'gu', ['解下','請']);
  c.dispatch({ type: 'event', name: 'gu_win' });
  talk(c, 'gu', ['請前輩']);
  c.dispatch({ type: 'pickup', zone: 'village', id: 'writ' });
  talk(c, 'farmer', ['霧']);
  expect(c.state.quests.main).toBe('verdict');
  expect(DATA.quests.main.stages.inquire).toBeUndefined();
  expect(GameCore.replay(data, c.save()).ok).toBe(true);
});

it('橋上五次戰敗仍可重試，隔離包只給一次經驗，正式版記錄現況', () => {
  for (const d of [DATA, data]) {
    const c = new GameCore(d, 47);
    c.dispatch({ type: 'event', name: 'new_game' });
    talk(c, 'innkeeper', ['我師父']);
    if (d === DATA) for (const id of ['water', 'farmer', 'chess']) talk(c, id, ['霧']);
    setClock(c, '19:40');
    talk(c, 'gu', ['解下','請']);
    const zone = d.zones.village;
    for (let i = 0; i < 5; i++) {
      c.dispatch({ type: 'sync', pos: zone.places.bm.pos, face: 0 });
      const battle = new Battle(c, { zone: 'village', space: spaceOf('village', zone), seed: 47 });
      let lost = false;
      for (let j = 0; j < 2400 && !lost; ++j) {
        battle.step(NO_INPUT);
        lost = battle.drain().some(e => e.type === 'duel_lost');
      }
      expect(lost).toBe(true);
      talk(c, 'gu', ['再來一次'], 'gu');
      expect(c.state.vars.global.gu_duel).toBe(true);
    }
    expect([c.state.level, c.state.xp]).toEqual(d === DATA ? [3,5] : [1,25]);
    expect(GameCore.replay(d, c.save()).ok).toBe(true);
  }
});
