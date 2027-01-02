import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { GameCore } from '../src/sim/core.ts';
import { evalCondition } from '../src/sim/dsl.ts';
import { exitOf, INSIDE, reviveAt, through } from '../src/sim/door.ts';
import { goalsOn } from '../src/sim/goals.ts';
import { Guide } from '../src/sim/guide.ts';
import { spaceOf } from '../src/sim/layout.ts';
import { npcPose } from '../src/sim/schedule.ts';
import { workSound } from '../src/workSounds.ts';
import { storyLinks } from '../tools/story-links.ts';
import { variant } from '../tools/variant.ts';
import { voiceLines } from '../tools/voice-lines.ts';
import { loadGameData } from '../tools/yaml-data.ts';
import { worldReview } from './fixtures/world-review.ts';
import { DATA, newGame, setClock, talk } from './helpers.ts';

const world = (() => {
  const tmp = mkdtempSync(join(tmpdir(), 'wy-world-'));
  try { return loadGameData(worldReview(tmp), 'public'); }
  finally { rmSync(tmp, { recursive: true }); }
})();
const start = () => {
  const c = new GameCore(world, 7);
  c.dispatch({ type: 'event', name: 'new_game' });
  return c;
};
// Verify each map edge and each speaker at the current hour. Distance within a map
// is checked separately by the Guide walk and the browser.
function go(c: GameCore, ...zones: string[]) {
  for (const zone of zones) {
    const door = c.data.zones[c.state.zone].portals.find(p => p.to[0] === zone &&
      (!p.locked || p.when) && evalCondition(p.when, c.state));
    if (!door) throw Error('沒有可用通道 ' + c.state.zone + ' → ' + zone);
    c.dispatch({ type: 'enter', zone, spawn: door.to[1] });
  }
}
function visit(c: GameCore, id: string, ...options: string[]) {
  const n = c.data.npcs[id];
  if (n) {
    expect(npcPose(c.data, id, c.state)?.zone, id).toBe(c.state.zone);
    return talk(c, n.dialogue ?? id, options, id).join('');
  }
  const spot = c.data.zones[c.state.zone].inspects.find(p => p.dialogue === id);
  if (!spot || !evalCondition(spot.when, c.state)) throw Error('找不到查看點 ' + id);
  return talk(c, id, options).join('');
}
function resume(c: GameCore) {
  const save = JSON.parse(JSON.stringify(c.save()));
  expect(GameCore.replay(c.data, save).ok).toBe(true);
  const restored = new GameCore(world, c.seed);
  restored.load(save);
  expect(restored.log.length).toBe(c.log.length);
  return restored;
}

describe('A 實際編譯裁縫、養子女與鐵匠學徒', () => {
  it('造型與配音分開。沒有借用原演員的錄音，正式世界不受影響', () => {
    expect(JSON.stringify(DATA)).not.toMatch(/衛飛絮|么九|禾妹|ev_seam/);
    for (const id of ['smith','innkeeper']) {
      expect(DATA.npcs[id]).toBeDefined();
      expect(world.npcs[id]).toBeUndefined();
      expect(world.dialogues[id]).toBeUndefined();
      expect(world.bindings.actors[id]).toBeUndefined();
      expect(storyLinks(world).refs.has('npc:' + id)).toBe(false);
    }
    expect(JSON.stringify(world)).not.toMatch(/掌櫃|老鐵|鐵匠鋪/);
    const a = world.bindings.actors;
    expect(a.weaver.model).toBe('girl');
    expect(a.weaver.voice[0]).toMatch(/^zf_/);
    for (const id of ['mei','junior']) expect(a[id].guardian).toBe('weaver');
    const lines = voiceLines(world);
    for (const id of ['weaver','junior','mei']) {
      const files = lines.filter(v => v.id === id);
      expect(files.length).toBeGreaterThan(0);
      expect(files.every(v => v.file.startsWith(id + '-') && !existsSync('public/assets/voice/' + v.file))).toBe(true);
    }
    console.log('world voice', { lines: lines.length, subtitlesOnly: lines.filter(v => !existsSync('public/assets/voice/' + v.file)).length });
  });
  it('第一日三人出門，雨中回屋，雨停回崗，深夜收工。織機音效跨越接觸點', () => {
    const c = start();
    const cast = (minutes: number) => ['weaver','junior','mei'].map(id => npcPose(world,id,c.state,minutes)!);
    for (const t of [480, 650]) expect(cast(t).map(p => p.zone)).toEqual(['village','village','village']);
    const rain = cast(585);
    expect(rain.map(p => p.place)).toEqual(['stitch__loom','stitch__table','stitch__roll']);
    expect(cast(1260).map(p => p.place)).toEqual(['stitch__bed_side','stitch__bolts','stitch__table']);
    expect(npcPose(world,'achui',c.state,585)?.place).toBe('inn1__seat_n');
    expect(npcPose(world,'achui',c.state,780)?.act).toBe('hammer');
    const cue = (time: number) => workSound('weaver', rain[0].act, rain[0].place, { time } as Parameters<typeof workSound>[3], 1/30);
    expect(Array.from({length: 30}, (_, i) => cue((i+1)/30)).filter(Boolean)).toEqual(['loom']);
  });
  for (const reward of ['開個新鋒','以舊換新']) it('拒接、先問、買衣、買礦、淬鍊、試劍可重播 ' + reward, () => {
    let c = start();
    setClock(c, '13:00');
    go(c,'stitch');
    visit(c,'weaver','問袖子','回頭');
    visit(c,'mei');
    visit(c,'weaver','問袖子','我替你問');
    expect(c.state.quests.seam).toBe('ask');
    c = resume(c);
    visit(c,'junior');
    expect(c.state.quests.seam).toBe('tell');
    const gold = c.state.gold;
    expect(visit(c,'weaver','送回去')).toContain('滅門');
    visit(c,'junior');
    visit(c,'weaver','看衣裳');
    expect(c.state.gold).toBe(gold + 25);
    expect(c.state.quests.seam).toBe('safe');
    const shop = new GameCore(world, c.seed);
    shop.load(c.save());
    shop.dispatch({ type: 'buy', shop: 'needle', item: 'buxue' });
    shop.dispatch({ type: 'equip', item: 'buxue' });
    expect(resume(shop).state.equipment.feet).toBe('buxue');
    go(c, 'village', 'grocery');
    visit(c,'fubo','店裡缺','我去弄');
    visit(c,'fubo','買賣');
    c.dispatch({ type: 'buy', shop: 'grocery', item: 'coarse_tea' });
    visit(c,'fubo','茶買回來','不作聲');
    go(c,'village');
    const received: string[] = [];
    c.onSignals.push(batch => batch.forEach(s => { if (s.type === 'signal') received.push(s.arg ?? s.name); }));
    visit(c,'achui','買些鐵');
    c.dispatch({ type: 'buy', shop: 'smithy', item: 'iron_ore' });
    visit(c,'achui','淬鍊');
    expect(received).toEqual(['smithy','refine']);
    c.dispatch({ type: 'refine', item: 'qingfeng' });
    expect(c.state.refine.qingfeng).toBe(1);
    visit(c,'achui','看看我','試試');
    for (const step of world.bindings.training.steps) c.dispatch({ type: 'event', name: step.event });
    visit(c,'achui',reward);
    expect(resume(c).state.quests.trial).toBe(reward === '開個新鋒' ? 'edged' : 'forged');
  });
});

describe('B 刪除許掌櫃，由柳遲接燈債、福伯接茶', () => {
  it('臨時離場時，即使引用存在也可能沒有目標。加入代管人後能接回主線', () => {
    const away = variant(world,'data',d => { d.npcs.scholar.when = { not: { quest: 'main', stage: 'arrive' } }; });
    const c = start();
    expect(goalsOn(away, c.state, 'village').filter(g => g.main)).toEqual([]);
    const fallback = variant(away,'data',d => {
      d.quests.main.stages.arrive.at.push('fubo');
      d.dialogues.fubo.entries.unshift({ when: { quest: 'main', stage: 'arrive' }, node: 'proxy' });
      d.dialogues.fubo.nodes.proxy = {
        lines: ['柳遲不在，我替他記燈債。去問三位鄉親山上的霧。'],
        onEnter: d.dialogues.scholar.nodes.ask_fog.onEnter,
      };
    });
    const backup = new GameCore(fallback);
    backup.dispatch({ type: 'event', name: 'new_game' });
    expect(goalsOn(fallback,backup.state,'village').filter(g => g.main)).toHaveLength(1);
    go(backup,'grocery');
    visit(backup,'fubo');
    expect(backup.state.quests.main).toBe('ask');
    expect(GameCore.replay(fallback,backup.save()).ok).toBe(true);
  });

  for (const tea of ['picked','bought','swindled']) for (const ending of ['broken','guard','oath']) it(tea + ' × ' + ending, () => {
    let c = start();
    const marker = goalsOn(world,c.state,'village').find(g => g.main)!;
    expect([marker.x, marker.z]).toEqual(world.zones.village.portals.find(p => p.id === 'd_inn1')!.pos);
    go(c,'inn1');
    visit(c,'scholar','我師父');
    expect(c.state.quests.main).toBe('ask');
    expect(c.state.vars.global.room).toBe(true);
    setClock(c,'08:10');
    go(c,'village','grocery');
    visit(c,'fubo','店裡缺','我去弄');
    if (tea === 'swindled') {
      visit(c,'fubo','買賣');
      c.dispatch({ type: 'buy', shop: 'grocery', item: 'coarse_tea' });
    } else {
      go(c,'village');
      if (tea === 'picked') {
        visit(c,'farmer','摘一些');
        for (const i of [1,2,3]) c.dispatch({ type: 'pickup', zone: 'village', id: 'tea_p' + i });
      } else {
        visit(c,'peddler','擔子上的貨');
        c.dispatch({ type: 'buy', shop: 'peddler', item: 'cloud_tea' });
      }
      go(c,'grocery');
    }
    c = resume(c);
    visit(c,'fubo','茶買回來', tea === 'picked' ? '自己摘' : tea === 'bought' ? '貨郎的' : '不作聲');
    expect(c.state.quests.tea).toBe(tea);
    go(c,'village');
    for (const id of ['water','chess','farmer']) visit(c,id,'霧');
    setClock(c,'19:40');
    if (ending === 'oath') {
      visit(c,'obj_notice');
      go(c,'inn1','inn2');
      visit(c,'obj_bed');
      go(c,'inn1','village');
      visit(c,'gu','解下','收劍護燈','不拔劍');
      go(c,'shrine');
      visit(c,'obj_plaque');
      go(c,'village');
    } else {
      visit(c,'gu','解下','請');
      c.dispatch({ type: 'event', name: ending === 'guard' ? 'gu_win' : 'gu_yield' });
      visit(c,'gu',...ending === 'guard' ? ['請前輩'] : []);
    }
    go(c,'trail');
    visit(c,'obj_stele');
    if (ending === 'oath') visit(c,'gu','三劍誓書');
    go(c,'arena');
    visit(c,'lu','沈孤鴻','得罪');
    c.dispatch({ type: 'slay', zone: 'arena', spawn: 'lu', kind: 'lu' });
    if (ending === 'broken') visit(c,'lu','斷劍','人比茶');
    if (ending === 'guard') visit(c,'lu','我來守','師父欠的');
    if (ending === 'oath') visit(c,'lu','三個人','一人守');
    expect(resume(c).state.vars.global.ending).toBe(ending);
    expect(c.state.quests.main).toBe('complete');
    const pages = world.endings.common.pages.filter(p => p.scene === 'counter' && evalCondition(p.when,c.state));
    expect(pages).toHaveLength(1);
    expect(pages[0].cast?.[0]?.who).toBe('fubo');
  });
});

describe('D 新屋、出入口與跨版存檔', () => {
  it('目標隨雨移入新屋，實走箭頭、切圖、查碰撞，再走回原門', () => {
    const c = start();
    setClock(c,'08:10');
    visit(c,'weaver','問袖子','我替你問');
    visit(c,'junior');
    const target = () => {
      const matches = goalsOn(world,c.state,c.state.zone).filter(g => g.quest === 'seam');
      expect(matches).toHaveLength(1);
      return matches[0];
    };
    const walk = (r: number) => {
      const z = world.zones[c.state.zone], space = spaceOf(c.state.zone, z);
      const g = new Guide(space, z.bounds), goal = target();
      g.aim(goal.x, goal.z);
      g.work(1e6);
      let [x, y] = c.state.pos;
      for (let i = 0; i < 1500 && Math.hypot(goal.x-x,goal.z-y) > r; i++) {
        const step = g.step(x,y,goal.x,goal.z,1/30), distance = Math.hypot(step.x-x,step.z-y) || 1;
        const p = space.glide(x,y,(step.x-x)*.15/distance,(step.z-y)*.15/distance,.36);
        x = p.x; y = p.z;
      }
      expect(Math.hypot(goal.x-x,goal.z-y)).toBeLessThanOrEqual(r);
      return [goal.x,goal.z];
    };
    expect([target().x,target().z]).toEqual(world.zones.village.places.inn_front.pos);
    setClock(c,'09:45');
    expect(walk(1.5)).toEqual(world.zones.village.portals.find(p => p.id === 'd_stitch')!.pos);
    go(c,'stitch');
    const room = world.zones.stitch, exit = exitOf(room)!;
    expect(walk(2)).toEqual(room.places.roll.pos);
    expect(exit.pos[1] - c.state.pos[1]).toBeCloseTo(INSIDE);
    expect(through(exit,0,4.3,0,1)).toBe(true);
    expect(through(exit,0,4.3,0,-1)).toBe(false);
    const space = spaceOf('stitch',room);
    expect(space.move(0,0.6,-4,0,.36).hit).toBe(true);
    expect(space.move(0,0.6,-4,0,.36).x).toBeGreaterThan(-2.3);
    visit(c,'mei');
    expect(c.state.quests.seam).toBe('tell');
    go(c,'village');
    expect(resume(c).state.pos).toEqual(world.zones.village.spawns.awning.pos);
  });

  it('鐵匠鋪內的舊檔可續玩，保留相遇史、茶支線、試劍及商店存量', () => {
    const old = newGame();
    visit(old,'innkeeper','我師父','店裡缺','我去弄');
    setClock(old,'13:00');
    go(old,'grocery');
    visit(old,'fubo','買賣');
    old.dispatch({ type: 'buy', shop: 'grocery', item: 'coarse_tea' });
    go(old,'village','smithy');
    visit(old,'smith');
    visit(old,'achui','看看我','試試');
    const save = old.save(), untouched = structuredClone(save);
    expect(GameCore.replay(DATA, save).ok).toBe(true);
    const c = start();
    c.load(save);
    expect(save).toEqual(untouched);
    expect(c.state.zone).toBe('stitch');
    expect(c.state.pos).toEqual(world.zones.stitch.spawns.threshold.pos);
    expect(c.state.vars.npc).toMatchObject({ met_smith: 1, met_innkeeper: 1, met_fubo: 1 });
    expect(c.state.vars.npc.met_weaver).toBeUndefined();
    expect(c.state.quests).toMatchObject({ tea: 'active', main: 'ask', trial: 'active' });
    expect(c.stockOf('grocery')).toEqual(old.stockOf('grocery'));
    go(c,'village','grocery');
    visit(c,'fubo','茶買回來','不作聲');
    go(c,'village');
    for (const step of world.bindings.training.steps) c.dispatch({ type: 'event', name: step.event });
    visit(c,'achui','開個新鋒');
    expect(resume(c).state.quests).toMatchObject({ tea: 'swindled', main: 'ask', trial: 'edged' });
  });

  it('兩張非村莊地圖的對向門點可通勤，缺回程則拒絕', () => {
    const d = loadGameData('tests/fixtures/harbor','public');
    const commute = variant(d,'data',data => {
      const { quay, reef } = data.zones;
      quay.places.door_reef = { pos: [0,-3], face: 0 };
      reef.places.door_quay = { pos: [0,-3], face: 0 };
      quay.links.push(['gate','door_reef']);
      reef.links.push(['wreck','door_quay']);
      data.npcs.warden.schedule.push({ at: '07:30', place: 'reef__wreck', act: 'study' });
    });
    const c = new GameCore(commute);
    expect(npcPose(commute,'warden',c.state,465)?.place).toBe('reef__wreck');
    expect(npcPose(commute,'warden',c.state,1455)?.place).toBe('quay__gate');
    expect(() => variant(commute,'data',v => { v.zones.reef.portals = []; })).toThrow(/to_quay/);
    // Valid destination pair, but the NPC can no longer get back to the quay.
    expect(() => variant(commute,'data',v => { v.zones.reef.portals[0].to = ['reef','beach']; })).toThrow(/通道.*reef.*quay/);
  });

  it('改門後即使 portal 有效仍要檢查復甦點，外部作品不借用村莊座標', () => {
    expect(reviveAt(world,'trail',-30)).toEqual(['trail','village']);
    expect(reviveAt(world,'trail',-30.01)).toEqual(['trail','camp']);
    expect(reviveAt(world,'arena',0)).toEqual(['arena','gate']);
    expect(reviveAt(world,'mason',0)).toEqual(['mason','hearth']);
    expect(reviveAt(world,'interior',0)).toEqual(['village','inn1']);
    expect(() => variant(world,'data',d => {
      delete d.zones.village.spawns.inn1;
      d.zones.inn1.portals[0].to = ['village','plaza'];
    })).toThrow(/復甦點失效.*inn1/);
    const alternate = structuredClone(world);
    alternate.bindings.start = { id: 'stitch', name: '試客', zone: 'stitch', spawn: 'threshold', hand: 'qingfeng', skill: 'liuguang' };
    expect(reviveAt(alternate,'trail',-31)).toEqual(['stitch','threshold']);
  });

  it('舊版通過型別與直接引用檢查的五種壞資料，現在編譯即拒絕', () => {
    expect(() => variant(DATA,'data',d => { d.zones.smithy.links = []; })).toThrow(/路網不通/);
    expect(() => variant(DATA,'data',d => { d.zones.village.layout.buildings[0].door = 'missing'; })).toThrow(/door.*missing/);
    expect(() => variant(DATA,'data',d => { d.zones.smithy.spawns.door.pos = [-3,-3]; })).toThrow(/smithy.spawns.door/);
    expect(() => variant(DATA,'data',d => { d.npcs.smith.schedule[0].at = '99:99'; })).toThrow(/schedule/);
    expect(() => variant(DATA,'data',d => { d.npcs.achui.speed = 0; })).toThrow(/speed/);
  });
  it('缺失目的地、同時兩地、刪除舊屋漏遷移皆需顯式處理', () => {
    expect(() => variant(world,'data',d => { delete d.zones.stitch; })).toThrow(/stitch/);
    expect(() => variant(world,'data',d => { d.npcs.mei.schedule[1].at = '06:40'; })).toThrow(/mei.*作息/);
    const invalid = structuredClone(world);
    delete invalid.bindings.migrations['2'].zones.smithy;
    const old = newGame();
    go(old,'smithy');
    expect(() => new GameCore(invalid).load(old.save())).toThrow(/smithy/);
  });
});
