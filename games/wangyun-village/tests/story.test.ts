import { Battle, NO_INPUT } from '../src/sim/battle.ts';
import { spaceOf } from '../src/sim/layout.ts';
import { goalsOn } from '../src/sim/goals.ts';
import { DialogueRunner } from '../src/sim/dialogue.ts';
import { describe, expect, it } from 'vitest';
import { GameCore } from '../src/sim/core.ts';
import { stateHash } from '../src/sim/state.ts';
import { rainWindow, toMin } from '../src/sim/clock.ts';
import { npcPose } from '../src/sim/schedule.ts';
import { evalCondition } from '../src/sim/dsl.ts';
import { baseStats } from '../src/sim/stats.ts';
import { DATA, newGame, setClock, talk } from './helpers.ts';

const quest = (c: GameCore, q: string) => c.state.quests[q];
const where = (c: GameCore, n: string) => npcPose(DATA, n, c.state);
function toBridge(c: GameCore): void {
  talk(c, 'innkeeper', ['我師父'], 'innkeeper'); expect(quest(c, 'main')).toBe('ask');
  talk(c, 'water', ['霧'], 'water'); talk(c, 'farmer', ['霧'], 'farmer'); expect(quest(c, 'main')).toBe('ask'); talk(c, 'chess', ['霧'], 'chess'); expect(quest(c, 'main')).toBe('night');
  c.dispatch({ type: 'enter', zone: 'inn2', spawn: 'stairs' }); talk(c, 'obj_bed', ['歇到入夜']);
  expect(where(c, 'gu')).toMatchObject({ zone: 'village', place: 'bm' });
  talk(c, 'gu', ['解下', '請'], 'gu'); expect(where(c, 'gu')).toBeNull(); expect(c.enemyAlive(DATA.zones.village!.enemies.find(e => e.id === 'gu1')!)).toBe(true);
}
function toStele(c: GameCore, won = true): void {
  toBridge(c); c.dispatch({ type: 'event', name: won ? 'gu_yield' : 'gu_win' });
  expect(where(c, 'gu')!.place).toBe('bm'); talk(c, 'gu', won ? [] : ['請前輩'], 'gu');
  expect(quest(c, 'main')).toBe('climb'); expect(c.state.skills.tingxi).toBe(1);
  c.dispatch({ type: 'enter', zone: 'trail', spawn: 'village' });
}
function toBoss(c: GameCore): void {
  talk(c, 'obj_stele'); expect(quest(c, 'main')).toBe('tomb'); expect(c.state.skills.jingzhe).toBe(1); expect(where(c, 'gu')).toMatchObject({ zone: 'trail' });
}
function boss(c: GameCore): void {
  c.dispatch({ type: 'enter', zone: 'arena', spawn: 'gate' }); expect(where(c, 'lu')).toMatchObject({ zone: 'arena' });
  talk(c, 'lu', ['沈孤鴻', '得罪'], 'lu'); expect(where(c, 'lu')).toBeNull(); expect(c.state.vars.global.boss_active).toBe(true);
  expect(c.enemyAlive(DATA.zones.arena!.enemies[0]!)).toBe(true);
  c.dispatch({ type: 'slay', zone: 'arena', spawn: 'lu', kind: 'lu' }); expect(c.state.vars.global.boss_active).toBe(false); expect(where(c, 'lu')).toMatchObject({ act: 'sit' });
}
const replayOk = (c: GameCore) => expect(GameCore.replay(DATA, JSON.parse(JSON.stringify(c.save())))).toMatchObject({ ok: true, hash: stateHash(c.state) });

describe('借燈與橋上的村約', () => {
  function arrive(answer = '我師父') {
    const c = newGame();
    const line = talk(c, 'innkeeper', [answer], 'innkeeper');
    expect(line.join('')).toContain('須帶一人歸');
    expect(c.state.gold).toBe(20);
    expect(c.state.skills.tingxi).toBeUndefined();
    for (const who of ['water', 'chess', 'farmer']) talk(c, who, ['霧'], who);
    expect(c.state.quests.main).toBe('night');
    setClock(c, '19:40');
    return c;
  }

  it('可以否認師承，燈債還是記在自己名下。回客棧不再記一筆', () => {
    const c = arrive('撿來的');
    talk(c, 'innkeeper', ['告辭'], 'innkeeper');
    expect(c.state.vars.npc.innkeeper_knows).toBeFalsy();
    expect(c.state.chronicle.filter(x => x.text.includes('送一人回家'))).toHaveLength(1);
    replayOk(c);
  });

  it('只讀到一處不能護燈，兩處的順序不限。拔劍截風仍會進入比試', () => {
    for (const first of ['obj_notice', 'obj_bed']) {
      const c = arrive();
      talk(c, first);
      expect(() => talk(c, 'gu', ['解下', '收劍護燈'], 'gu')).toThrow('沒有選項');
      talk(c, first === 'obj_notice' ? 'obj_bed' : 'obj_notice');
      talk(c, 'gu', ['解下', '收劍護燈', '拔劍截風'], 'gu');
      expect(c.state.vars.global.gu_duel).toBe(true);
      expect(c.state.skills.tingxi).toBeUndefined();
      expect(c.state.quests.main).toBe('night');
      replayOk(c);
    }
  });

  it('順水送風只學劍一次，沒比試修為，能接上劍塚與護燈尾聲', () => {
    const c = arrive();
    talk(c, 'obj_notice');
    c.dispatch({ type: 'enter', zone: 'inn2', spawn: 'stairs' });
    talk(c, 'obj_bed', ['不睡']);
    c.dispatch({ type: 'enter', zone: 'village', spawn: 'inn1' });
    const next = newGame();
    next.load(JSON.parse(JSON.stringify(c.save())));
    talk(next, 'gu', ['先說', '收劍護燈', '順水'], 'gu');
    const s = next.state;
    expect(s.quests.main).toBe('climb');
    expect(s.skills.tingxi).toBe(1);
    expect(s.vars.global.gu_duel).toBeFalsy();
    expect(s.vars.npc.gu_result).toBe('lamp');
    talk(next, 'gu', [], 'gu');
    expect(s.chronicle.filter(x => x.text.includes('聽溪回瀾'))).toHaveLength(1);
    expect([s.gold, s.level, s.xp]).toEqual([c.state.gold, c.state.level, c.state.xp]);
    next.dispatch({ type: 'enter', zone: 'trail', spawn: 'village' });
    toBoss(next); boss(next);
    talk(next, 'lu', ['斷劍', '人比茶'], 'lu');
    expect(s.quests.main).toBe('complete');
    const echo = DATA.endings.common!.pages.find(p => p.text.includes('持劍護燈'))!;
    expect(evalCondition(echo.when, s)).toBe(true);
    const duel = newGame(); toStele(duel);
    expect(evalCondition(echo.when, duel.state)).toBe(false);
    replayOk(next);
  });
});

describe('主線', () => {
  it('斷劍結局：最短路線走得完，重播一致', () => { const c = newGame(); toStele(c); toBoss(c); boss(c); talk(c, 'lu', ['斷劍', '人比茶'], 'lu'); expect(quest(c, 'main')).toBe('complete'); expect(c.state.vars.global.ending).toBe('broken'); replayOk(c); });
  it('守劍結局：橋上比輸也能往下走', () => { const c = newGame(); toStele(c, false); toBoss(c); boss(c); talk(c, 'lu', ['我來守', '師父欠的'], 'lu'); expect(c.state.vars.global.ending).toBe('guard'); replayOk(c); });
  it('同守結局：要先找到誓書並告訴顧長亭；打完頭目再補也行', () => {
    const c = newGame(); toStele(c); toBoss(c); boss(c); expect(() => talk(c, 'lu', ['三個人'], 'lu')).toThrow('沒有選項');
    talk(c, 'obj_plaque'); expect(c.state.inventory.oath_scroll).toBe(1); talk(c, 'lu', ['還少一個人'], 'lu');
    c.dispatch({ type: 'enter', zone: 'trail', spawn: 'arena' }); talk(c, 'gu', ['三劍誓書'], 'gu'); expect(where(c, 'gu')).toMatchObject({ zone: 'arena' });
    talk(c, 'lu', ['三個人', '一人守'], 'lu'); expect(c.state.vars.global.ending).toBe('oath'); replayOk(c);
  });
  it('頭目戰倒下後可重來：出口解鎖、頭目滿血等著', () => {
    const c = newGame(); toStele(c); toBoss(c); c.dispatch({ type: 'enter', zone: 'arena', spawn: 'gate' }); talk(c, 'lu', ['沈孤鴻', '得罪'], 'lu');
    c.dispatch({ type: 'hurt', amount: 9999, by: 'lu' }); c.dispatch({ type: 'revive', zone: 'trail', spawn: 'arena' }); expect(c.state.vars.global.boss_active).toBe(false); expect(c.state.hp).toBeGreaterThan(50);
    c.dispatch({ type: 'enter', zone: 'arena', spawn: 'gate' }); expect(c.state.vars.global.boss_active).toBe(true); expect(c.enemyAlive(DATA.zones.arena!.enemies[0]!)).toBe(true);
  });
  it('石敢三種結果：打贏後饒或殺、或替石榴帶話不必打', () => {
    const a = newGame(); toStele(a); expect(where(a, 'shigan')).not.toBeNull(); talk(a, 'shigan', ['往上'], 'shigan'); expect(where(a, 'shigan')).toBeNull();
    a.dispatch({ type: 'event', name: 'shigan_yield' }); talk(a, 'shigan', ['命你留著'], 'shigan'); expect(a.state.vars.npc.shigan).toBe('spared'); expect(a.state.inventory.half_jade).toBe(1);
    const b = newGame(); toStele(b); talk(b, 'shigan', ['往上'], 'shigan'); b.dispatch({ type: 'event', name: 'shigan_yield' }); talk(b, 'shigan', ['出劍'], 'shigan'); expect(where(b, 'shigan')).toBeNull();
    const c = newGame(); c.state.gold = 60; talk(c, 'fubo', ['臉色', '替您找'], 'fubo'); talk(c, 'shiliu', ['蹲下來', '你爹'], 'shiliu'); talk(c, 'fubo', ['買下'], 'fubo'); toStele(c);
    talk(c, 'shigan', ['沒餓著'], 'shigan'); expect(c.state.vars.npc.shigan).toBe('friend');
    for (const e of DATA.zones.trail!.enemies.filter(e => e.group === 'camp')) { expect(c.enemyAlive(e), e.id).toBe(false); expect(a.enemyAlive(e), e.id).toBe(false); }
  });
});

describe('支線：每條至少兩種結果', () => {
  it('雲霧茶：買、摘、充數', () => {
    const go = () => { const c = newGame(); talk(c, 'innkeeper', ['撿來的', '店裡缺', '我去弄'], 'innkeeper'); return c; };
    const a = go(); a.dispatch({ type: 'buy', shop: 'peddler', item: 'cloud_tea' }); talk(a, 'innkeeper', ['貨郎的'], 'innkeeper'); expect(quest(a, 'tea')).toBe('bought'); expect(a.state.gold).toBe(35);
    const b = go(); expect(b.pickupReady('village', 'tea_p1')).toBe(false); talk(b, 'farmer', ['摘一些'], 'farmer'); for (const p of ['tea_p1', 'tea_p2', 'tea_p3']) b.dispatch({ type: 'pickup', zone: 'village', id: p }); talk(b, 'innkeeper', ['自己摘'], 'innkeeper'); expect(quest(b, 'tea')).toBe('picked');
    const d = go(); d.dispatch({ type: 'buy', shop: 'grocery', item: 'coarse_tea' }); talk(d, 'innkeeper', ['不作聲'], 'innkeeper'); expect(quest(d, 'tea')).toBe('swindled');
    const e = go(); talk(e, 'peddler', ['扁擔', '買一包'], 'peddler'); expect(e.state.gold).toBe(10);
  });
  it('藥：鮮藥草根治、止血草緩解，兩條路互斥', () => {
    const a = newGame(); talk(a, 'doctor', ['能幫', '想辦法'], 'doctor'); for (const p of ['herb_v1', 'herb_v2', 'herb_v3']) a.dispatch({ type: 'pickup', zone: 'village', id: p }); talk(a, 'doctor', ['三株鮮'], 'doctor'); talk(a, 'wang', ['趁熱'], 'wang');
    expect(quest(a, 'herb')).toBe('cured'); expect(a.state.inventory.mianpao).toBe(1); expect(a.pickupReady('village', 'herb_v1')).toBe(false);
    const b = newGame(); talk(b, 'doctor', ['能幫', '想辦法'], 'doctor'); talk(b, 'doctor', ['兩株止血草'], 'doctor'); talk(b, 'wang', ['換過'], 'wang'); expect(quest(b, 'herb')).toBe('eased');
  });
  it('試劍：三式都要使過；獎勵開鋒或換劍', () => {
    const go = () => { const c = newGame(); talk(c, 'achui', ['看看我', '試試'], 'achui'); c.dispatch({ type: 'event', name: 'trial_light4' }); c.dispatch({ type: 'event', name: 'trial_heavy' }); expect(quest(c, 'trial')).toBe('active'); c.dispatch({ type: 'event', name: 'trial_skill' }); expect(quest(c, 'trial')).toBe('report'); return c; };
    const weapon = (c: GameCore) => c.stats.atk - baseStats(c.state.level).atk;
    const a = go(); expect(weapon(a)).toBe(12); talk(a, 'achui', ['開個新鋒'], 'achui'); expect(weapon(a)).toBe(20); expect(a.state.skills.liaoyuan).toBe(1);
    const b = go(); talk(b, 'achui', ['以舊換新'], 'achui'); expect(b.state.equipment.hand).toBe('tiexian'); expect(b.state.inventory.qingfeng).toBeUndefined(); expect(weapon(b)).toBe(21);
  });
  it('紙鳶、殘局、胭脂盒', () => {
    const a = newGame(); talk(a, 'douzi', ['看什麼', '替你拿'], 'douzi'); a.dispatch({ type: 'pickup', zone: 'trail', id: 'kite_t' }); talk(a, 'douzi', ['想回來'], 'douzi'); expect(quest(a, 'kite')).toBe('returned');
    const b = newGame(); talk(b, 'douzi', ['看什麼', '重做'], 'douzi'); talk(b, 'scholar', ['糊紙'], 'scholar'); b.dispatch({ type: 'pickup', zone: 'village', id: 'strip_v' }); talk(b, 'scholar', [], 'scholar'); talk(b, 'douzi', ['新的'], 'douzi'); expect(quest(b, 'kite')).toBe('remade');
    for (const [pick, end] of [['長驅', 'lost'], ['退一步', 'solved'], ['把茶喝完', 'yielded']] as const) { const c = newGame(); talk(c, 'chess', ['這盤棋', '想想', pick], 'chess'); expect(quest(c, 'chess')).toBe(end); }
    const d = newGame(); talk(d, 'fubo', ['臉色', '替您找'], 'fubo'); expect(where(d, 'shiliu')).toBeNull(); d.dispatch({ type: 'time', m: 14 * 60 }); expect(where(d, 'shiliu')).not.toBeNull(); talk(d, 'shiliu', ['還來', '在這兒'], 'shiliu'); talk(d, 'fubo', ['逃來的'], 'fubo'); expect(quest(d, 'thief')).toBe('reported'); expect(where(d, 'shiliu')).toBeNull();
  });
  it('雨天柳樹下的聽雨劍只拿得到一次，平日什麼也沒有', () => {
    const c = newGame(); talk(c, 'obj_willow'); expect(c.state.inventory.tingyu).toBeUndefined(); c.dispatch({ type: 'time', m: rainWindow(1)![0] + 30 - c.state.clock }); talk(c, 'obj_willow'); talk(c, 'obj_willow'); expect(c.state.inventory.tingyu).toBe(1);
  });
});

describe('地圖朱印', () => {
  const at = (stage: string, map: string, more: Record<string, string> = {}) => { const c = newGame(); c.state.quests = { main: stage, ...more }; return goalsOn(DATA, c.state, map); };
  it('每個進行中的階段，寫了去處的都找得到位置', () => { for (const [q, d] of Object.entries(DATA.quests)) for (const [s, v] of Object.entries(d.stages)) if (!v.end && v.at.length) { const c = newGame(); c.state.quests = { [q]: s }; expect(goalsOn(DATA, c.state, 'village').length, `${q}.${s}`).toBeGreaterThan(0); } });
  it('第一個目標跟著掌櫃本人走：清早他在門口掃地，七點後在櫃台', () => {
    const c = newGame(), go = (map: string) => goalsOn(DATA, c.state, map).find(g => g.quest === 'main')!, z = DATA.zones, near = (g: { x: number; z: number }, p: readonly [number, number], d = 0.1) => expect(Math.hypot(g.x - p[0], g.z - p[1])).toBeLessThan(d), door = z.village!.portals.find(p => p.id === 'd_inn1')!;
    near(go('village'), z.village!.places.inn_front!.pos); near(go('village'), door.pos, 4); near(go('inn1'), z.inn1!.portals.find(p => p.to[0] === 'village')!.pos); // 太早進門：箭頭指回門口，屋裡的人也會說一聲
    const told = () => ['chess', 'gu'].filter(id => DATA.npcs[id]!.barks.find(b => b.must && evalCondition(b.when, c.state))?.text.includes('掌櫃')); expect(told()).toEqual(['chess', 'gu']);
    c.dispatch({ type: 'time', m: toMin('07:30') - c.state.clock }); near(go('village'), door.pos); near(go('inn1'), z.inn1!.places.counter!.pos); expect(told()).toEqual([]);
  });
  it('去處在別張圖時，指向通往那裡的門', () => { const up = DATA.zones.village!.portals.find(p => p.id === 'd_trail')!; expect(at('tomb', 'village')[0]).toMatchObject({ x: up.pos[0], z: up.pos[1] }); });
  it('問過的人不再標', () => { const c = newGame(); c.state.quests = { main: 'ask' }; const n = goalsOn(DATA, c.state, 'village').length; c.state.vars.npc.water_fog = true; expect(goalsOn(DATA, c.state, 'village').length).toBe(n - 1); });
});

describe('背對著人開口', () => {
  it('守劍人與橋上的顧長亭：旁白時不轉身，說出第一句話才轉過來', () => {
    const c = newGame(); c.state.quests.main = 'tomb'; const lu = new DialogueRunner(c, 'lu', 'lu'); lu.start(); expect(lu.view()).toMatchObject({ aside: true }); lu.advance(); expect(lu.view()).toMatchObject({ aside: false });
    c.state.quests.main = 'night'; c.state.clock = toMin('21:00'); const gu = new DialogueRunner(c, 'gu', 'gu'); gu.start(); expect(gu.nodeId).toBe('bridge'); expect(gu.view()!.aside).toBe(true); gu.advance(); expect(gu.view()!.aside).toBe(false);
    for (const [k, d] of Object.entries(DATA.dialogues)) for (const [n, q] of Object.entries(d.nodes)) if (q.back) expect(q.lines[0], `${k}:${n} 標了 back，第一句就要是旁白`).toMatch(/^（.*）$/);
  });
  it('守劍人站著等的時候望著巨劍，不是看著上來的路', () => { const c = newGame(); c.state.quests.main = 'tomb'; const p = npcPose(DATA, 'lu', c.state)!, gate = DATA.zones.arena!.spawns.gate!.pos; expect(Math.cos(p.face - Math.atan2(gate[0] - p.x, gate[1] - p.z))).toBeLessThan(-0.95); });
});
describe('頭目戰封路', () => {
  it('進到劍塚裡面才封；封上後退不下階梯，頭目倒下就解開', () => {
    const c = newGame(); c.state.zone = 'arena'; c.state.pos = [0, 22]; c.state.quests.main = 'tomb'; Object.assign(c.state.vars.global, { boss_ready: true, boss_active: true });
    const b = new Battle(c, { zone: 'arena', space: spaceOf('arena', DATA.zones.arena!), seed: 3 }), idle = { mx: 0, mz: 0, run: false, light: false, heavy: false, dodge: false, guard: false, skill: false, heal: false } as never; const seal = DATA.zones.arena!.seal!;
    b.step(idle); expect(b.sealed).toBe(false); expect(b.player.z).toBeGreaterThan(seal.z);
    b.player.z = seal.z - 2; b.step(idle); expect(b.sealed).toBe(true); b.player.z = seal.z + 1; b.step(idle); expect(b.player.z).toBeLessThanOrEqual(seal.z);
    c.state.vars.global.boss_active = false; b.player.z = seal.z + 1; b.step(idle); expect(b.sealed).toBe(false); expect(b.player.z).toBeGreaterThan(seal.z);
  });
  it('倒下之後再戰：走近了才開打，一開打就跟第一次一樣封住', () => {
    const c = newGame(); c.state.zone = 'arena'; c.state.quests.main = 'tomb'; Object.assign(c.state.vars.global, { boss_ready: true, boss_active: true }); c.dispatch({ type: 'hurt', amount: 9999, by: 'lu' }); c.dispatch({ type: 'revive', zone: 'arena', spawn: 'gate' });
    const b = new Battle(c, { zone: 'arena', space: spaceOf('arena', DATA.zones.arena!), seed: 3 }), g = c.state.vars.global; for (let i = 0; i < 300; i++) b.step(NO_INPUT); expect([g.boss_active, b.inCombat, b.sealed]).toEqual([false, false, false]);
    b.player.x = 0; b.player.z = 3; for (let i = 0; i < 90; i++) { c.state.hp = c.stats.hp; b.step(NO_INPUT); } expect([g.boss_active, b.inCombat, b.sealed]).toEqual([true, true, true]);
  });
});
