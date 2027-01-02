import { it, expect } from 'vitest';
import { GameCore } from '../src/sim/core.ts';
import type { Signal } from '../src/sim/dsl.ts';
import { routeCoverage } from '../tools/reachability.ts';
import { DATA, talk, setClock } from './helpers.ts';
import { tailor } from './fixtures/tailor.ts';

// Model-level witnesses: combat outcomes and object interactions use core commands.
// Navigation and real inputs are checked separately by tools/playthrough.mjs.
for (const variant of ['official','tailor']) it(variant + ' 每個階段都有從新局到終態的可重播紀錄', () => {
  const data = variant === 'official' ? DATA : tailor(DATA);
  const traces: Signal[][] = [];
  function run(route: (c: GameCore, t: (id: string, ...labels: string[]) => void, pick: (id: string, zone?: string) => void) => void) {
    const c = new GameCore(data, 7), signals: Signal[] = [];
    c.onSignals.push(s => signals.push(...s));
    c.dispatch({ type: 'event', name: 'new_game' });
    route(c, (id, ...picks) => talk(c, data.npcs[id]?.dialogue ?? id, picks, data.npcs[id] ? id : null),
      (id, zone = 'village') => c.dispatch({ type: 'pickup', zone, id }));
    expect(GameCore.replay(data, c.save()).ok).toBe(true);
    traces.push(signals);
  }
  for (const end of ['broken','guard','oath']) run((c,t) => {
    t('innkeeper','我師父');
    for (const id of ['water','farmer','chess']) t(id,'霧');
    setClock(c,'19:40');
    if (end === 'oath') {
      t('obj_notice'); t('obj_bed'); t('gu','解下','收劍護燈','不拔劍');
    } else {
      t('gu','解下','請');
      c.dispatch({type:'event',name:end === 'guard' ? 'gu_win' : 'gu_yield'});
      t('gu', ...end === 'guard' ? ['請前輩'] : []);
    }
    c.dispatch({type:'enter',zone:'trail',spawn:'village'});
    t('obj_stele');
    if (end === 'oath') { t('obj_plaque'); t('gu','三劍誓書'); }
    c.dispatch({type:'enter',zone:'arena',spawn:'gate'});
    t('lu','沈孤鴻','得罪');
    c.dispatch({type:'slay',zone:'arena',spawn:'lu',kind:'lu'});
    if (end === 'broken') t('lu','斷劍','人比茶');
    if (end === 'guard') t('lu','我來守','師父欠的');
    if (end === 'oath') t('lu','三個人','一人守');
    expect(c.state.vars.global.ending).toBe(end);
  });
  for (const tea of ['自己摘','貨郎的','不作聲']) run((c,t,pick) => {
    t('innkeeper','撿來的','店裡缺','我去弄');
    if (tea === '自己摘') { t('farmer','摘一些'); for (const i of [1,2,3]) pick('tea_p' + i); }
    else if (tea === '貨郎的') c.dispatch({type:'buy',shop:'peddler',item:'cloud_tea'});
    else c.dispatch({type:'buy',shop:'grocery',item:'coarse_tea'});
    t('innkeeper',tea);
  });
  for (const choice of ['長驅','退一步','把茶喝完']) run((_,t) => t('chess','這盤棋','想想',choice));
  for (const first of [true,false]) {
    run((_,t,pick) => {
      t('doctor','能幫','想辦法');
      if (first) for (const i of [1,2,3]) pick('herb_v' + i);
      t('doctor',first ? '三株鮮' : '兩株止血草'); t('wang',first ? '趁熱' : '換過');
    });
    run((c,t) => {
      t('achui','看看我','試試');
      for (const step of data.bindings.training.steps) c.dispatch({type:'event',name:step.event});
      t('achui',first ? '開個新鋒' : '以舊換新');
    });
    run((_,t,pick) => {
      t('douzi','看什麼',first ? '替你拿' : '重做');
      if (first) pick('kite_t','trail');
      else { t('scholar','糊紙'); pick('strip_v'); t('scholar'); }
      t('douzi',first ? '想回來' : '新的');
    });
    run((c,t) => {
      t('fubo','臉色','替您找'); setClock(c,'20:00'); t('shiliu','還來','在這兒');
      t('fubo',first ? '逃來的' : '買下');
    });
    run((c,t,pick) => {
      t('innkeeper','我師父'); c.dispatch({type:'enter',zone:'mason',spawn:'village'});
      t('zaopo','村裡的人','我去點');
      for (const id of first ? 'acb' : 'bca') t('obj_stove_' + id);
      t('zaopo','張家老二'); t('shitou','早就知道','不告訴她');
      t('shitou','沒有眼睛','看煙'); pick('eye_chisel','mason'); t('shitou',first ? '直的' : '再等等');
      t('zaopo',...first ? ['信。'] : ['早就知道','頭一天','狗學得最像']);
    });
  }
  if (variant === 'tailor') run((_,t) => { t('tailor','問個明白'); t('seven'); t('yan'); t('tailor','守密'); });
  const report = routeCoverage(data, traces);
  console.log(variant, traces.length, report);
  expect(report.missing).toEqual([]);
  expect(report.endings).toEqual(['broken','guard','oath']);
  expect(routeCoverage(data, traces.slice(3)).missing).toContain('main:complete');
});
