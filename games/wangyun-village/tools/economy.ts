/** 用正式版指令重播收支。只模擬取得、消耗與成長，戰鬥勝負、傷害與步行時間為外生條件。 */
import { GameCore } from '../src/sim/core.ts';
import { DATA, newGame, talk } from '../tests/helpers.ts';

export const routes = ['直上', '備戰', '遍訪', '重遊'] as const;
export function simulate(route: typeof routes[number], seed: number) {
  const c = newGame(seed), s = c.state;
  const opening = s.gold, tasks = route !== '直上', full = route === '遍訪' || route === '重遊';
  let short = 0, income = 0, spent = 0, sales = 0, combat = 0, forage = 0, trade = 0, smith = 0, low = s.gold;
  c.onSignals.push((signals, cmd) => {
    for (const event of signals) if (event.type === 'gold') {
      const n = event.amount;
      if (n > 0) income += n; else spent -= n;
      if (cmd.type === 'sell') sales += n;
      if (cmd.type === 'slay') combat += n;
      if (cmd.type === 'pickup') forage += n;
      if (cmd.type === 'buy') trade -= n;
      if (cmd.type === 'refine') smith -= n;
    }
    low = Math.min(low, s.gold);
  });
  const chat = (who: string, ...picks: string[]) => talk(c, who, picks, DATA.npcs[who] ? who : null);
  const enter = (zone: string, spawn: string) => c.dispatch({ type: 'enter', zone, spawn });
  const pickup = (id: string) => c.dispatch({ type: 'pickup', id, zone: s.zone });
  const event = (name: string) => c.dispatch({ type: 'event', name });
  function fight(spawn: string) {
    const monster = DATA.zones[s.zone]!.enemies.find(e => e.id === spawn)!;
    if (!c.enemyAlive(monster)) throw Error('敵人未出現 ' + spawn);
    c.dispatch({ type: 'slay', zone: s.zone, spawn, kind: monster.kind });
  }
  chat('innkeeper', '我師父');
  if (tasks) {
    chat('innkeeper', '店裡缺', '我去弄');
    c.dispatch({ type: 'buy', shop: 'peddler', item: 'cloud_tea' });
    chat('innkeeper', '貨郎的');
    chat('doctor', '能幫', '想辦法');
    for (const id of ['herb_v1', 'herb_v2', 'herb_v3']) pickup(id);
    chat('doctor', '三株鮮'); chat('wang', '趁熱');
    chat('achui', '看看我', '試試');
    for (const move of ['trial_light4', 'trial_heavy', 'trial_skill']) event(move);
    chat('achui', '以舊換新');
    pickup('ore_v1'); pickup('ore_v2');
    c.dispatch({ type: 'refine', item: 'tiexian' });
  }
  if (full) {
    chat('chess', '這盤棋', '想想', '退一步');
    chat('douzi', '看什麼', '重做'); chat('scholar', '糊紙'); pickup('strip_v'); chat('scholar'); chat('douzi', '新的');
    chat('fubo', '臉色', '替您找');
    enter('mason', 'village'); chat('zaopo', '村裡的人', '我去點');
    for (const k of 'acb') chat('obj_stove_' + k);
    chat('zaopo', '張家老二'); chat('shitou', '早就知道', '不告訴她'); chat('zaopo', '信。');
    chat('shitou', '沒有眼睛', '看煙'); fight('ms_w3'); fight('ms_w4'); pickup('eye_chisel'); chat('shitou', '直的');
    enter('village', 'plaza');
  }
  for (const id of ['water', 'farmer', 'chess']) chat(id, '霧');
  enter('inn2', 'stairs'); chat('obj_bed', '歇到入夜'); enter('village', 'inn1');
  if (full) { chat('shiliu', '蹲下來', '你爹'); chat('fubo', '買下'); }
  chat('gu', '解下', '請'); event('gu_yield'); chat('gu');
  const up = { silver: s.gold, level: s.level, atk: c.stats.atk };
  const rounds = route === '重遊' ? 6 : 1;
  enter('trail', 'village');
  for (let r = 0; r < rounds; r++) {
    if (r) c.dispatch({ type: 'time', m: 7 * 60 });
    for (const id of ['w1', 'w2', 'w3', 'bl0', 'b1']) fight(id);
    if (r === 0) {
      if (full) chat('shigan', '沒餓著');
      else { chat('shigan', '往上'); event('shigan_yield'); chat('shigan', '命你留著'); }
    }
    for (const id of ['wr1', 'wr2', 'wr3']) fight(id);
    if (tasks) {
      enter('village', 'plaza');
      while (s.inventory.wolf_fang) c.dispatch({ type: 'sell', item: 'wolf_fang' });
      for (let i = 0; i < 2; i++) {
        const shop = ['grocery', 'clinic', 'peddler'].find(k => c.stockOf(k).some(t => t.item === 'herb' && t.left > 0));
        if (!shop || s.gold < DATA.items.herb!.price!) { short++; continue; }
        c.dispatch({ type: 'buy', shop, item: 'herb' });
        c.dispatch({ type: 'hurt', by: 'trail', amount: 55 });
        c.dispatch({ type: 'use_item', item: 'herb' });
      }
      enter('trail', 'village');
    }
  }
  chat('obj_stele');
  const boss = { silver: s.gold, level: s.level, atk: c.stats.atk };
  enter('arena', 'gate'); chat('lu', '沈孤鴻', '得罪'); fight('lu'); chat('lu', '斷劍', '人比茶');
  const sides = Object.keys(DATA.quests).filter(id => id !== 'main' && DATA.quests[id]!.stages[s.quests[id]!]?.end === 'complete').length;
  if (s.quests.main !== 'complete' || sides !== (full ? 8 : tasks ? 3 : 0) || s.gold !== opening + income - spent || low < 0) throw Error(JSON.stringify(s.quests));
  return { route, seed, opening, low, income, combat, sales, forage, short, spent, trade, smith, up, boss, end: s.gold, level: s.level, sides,
    replay: () => GameCore.replay(DATA, c.save()).ok };
}

if (process.argv[1]?.endsWith('economy.ts')) {
  const count = 64;
  console.table(routes.map(route => {
    const a = Array.from({ length: count }, (_, i) => simulate(route, Math.imul(i + 1, 2654435761) >>> 0));
    const avg = (fn: (v: typeof a[number]) => number) => +(a.reduce((n, x) => n + fn(x), 0) / count).toFixed(1);
    const v = a[0]!, end = a.map(t => t.end);
    return { 路線: route, 支線: v.sides, 上山銀錢: avg(t => t.up.silver), 總收入: avg(t => t.income), 戰利銀: avg(t => t.combat), 變賣: avg(t => t.sales), 開銷: avg(t => t.spent), 缺藥局: a.filter(t => t.short > 0).length,
      結餘: avg(t => t.end), 最少: Math.min(...end), 最多: Math.max(...end), 修為上山入塚結局: [v.up.level,v.boss.level,v.level].join('→'), 入塚攻擊: v.boss.atk };
  }));
}
