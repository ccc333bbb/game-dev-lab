import { describe, expect, it } from 'vitest';
import { DATA, newGame, talk, root, duel, press } from './helpers.ts';
import { tailor } from './fixtures/tailor.ts';
import { GameCore } from '../src/sim/core.ts';
import { stateHash } from '../src/sim/state.ts';
import { findPath, npcPose } from '../src/sim/schedule.ts';
import { rainWindow } from '../src/sim/clock.ts';
import { spaceOf } from '../src/sim/layout.ts';
import { workSound } from '../src/workSounds.ts';
import { voiceLines } from '../tools/voice-lines.ts';
import { variant } from '../tools/variant.ts';
import { storyLinks } from '../tools/story-links.ts';

const testData = tailor(DATA, root + 'data');
const residents = ['tailor','seven','yan'];
const start = () => {
  const c = new GameCore(testData, 7);
  c.dispatch({ type: 'event', name: 'new_game' });
  c.dispatch({ type: 'enter', zone: 'smithy', spawn: 'door' });
  return c;
};

describe('isolated family', () => {
  it('角色、關係、資產與對話只存在獨立副本', () => {
    expect(DATA.npcs.smith.name).toBe('老鐵');
    expect(JSON.stringify(DATA)).not.toMatch(/裘三娘|阿雁|七斤|ev_family/);
    expect(testData.npcs.smith).toBeUndefined();
    expect(testData.dialogues.smith).toBeUndefined();
    expect(testData.bindings.actors.tailor.voice[0]).toMatch(/^zf_/);
    for (const id of ['seven','yan']) expect(testData.bindings.actors[id].guardian).toBe('tailor');
    const lines = voiceLines(testData);
    for (const id of residents) expect(lines.some(l => l.id === id)).toBe(true);
    expect(lines.some(l => l.id === 'smith')).toBe(false);
    expect(storyLinks(testData).errors).toEqual([]);
  });
  it('原屋、換裝新屋、原屋依序載入，路徑互不污染', () => {
    const village = testData.zones.village;
    const room = testData.zones.smithy;
    const original = DATA.zones.smithy;
    const path = () => findPath('smithy', original, 'exit', 'mid');
    const old = path();
    const changed = structuredClone(room);
    changed.places.mid.pos[0] += 1;
    expect(findPath('smithy', changed, 'exit', 'mid').len).not.toBe(old.len);
    expect(path()).toEqual(old);
    expect(village.portals.find(p => p.id === 'd_smithy')?.label).toEqual(room.name);
    expect(room.portals[0].to).toEqual(['village','smithy']);
    expect(room.ambience).toBe('home');
    expect(JSON.stringify(room.layout)).not.toMatch(/forge|anvil|weapon_rack|grindstone/);
    const space = spaceOf('smithy',room);
    expect(space.open(...room.spawns.door.pos, .36, [])).toBe(true);
    const c = start();
    for (const time of [720, 1260, rainWindow(1)![0]+20]) {
      for (const id of residents) {
        const p = npcPose(testData,id,c.state,time)!;
        expect(p.zone).toBe('smithy');
        expect(findPath(p.zone,room,'exit',p.place.split('__')[1]!).len).toBeGreaterThan(0);
        expect(p.act).toBe(id === 'tailor' ? 'loom' : 'idle');
      }
      expect(npcPose(testData,'achui',c.state,time)?.zone).toBe('village');
    }
    expect(workSound('tailor','loom','smithy__loom',{ time: .78 } as Parameters<typeof workSound>[3], .1)).toBe('loom');
  });
  for (const order of [['seven','yan'],['yan','seven']]) {
    for (const early of [0,1,2]) it(order.join('→') + ' 提前詢問 ' + early, () => {
      let c = start();
      talk(c,'tailor',['改天'],'tailor');
      expect(c.state.quests.family).toBeUndefined();
      const ask = (id: string) => talk(c,id,[],id);
      for (const id of order.slice(0,early)) ask(id);
      talk(c,'tailor',['問個明白'],'tailor');
      expect(c.state.quests.family).toBe(early === 2 ? 'report' : 'ask');
      const saved = c.save();
      c = new GameCore(testData, 7); c.load(saved);
      for (const id of order.slice(early)) ask(id);
      expect(c.state.quests.family).toBe('report');
      const money = c.state.gold;
      expect(talk(c,'tailor',['守密'],'tailor').join('')).toContain('收養');
      for (const id of residents) ask(id);
      expect(c.state.gold).toBe(money+3);
      expect(c.state.quests.family).toBe('home');
      expect(c.state.fired.filter(k => k === 'ev_family')).toHaveLength(1);
      expect(GameCore.replay(testData,c.save()).ok).toBe(true);
    });
  }
  it('鍛造與買賣移交阿錘，裁縫沒有武器服務', () => {
    const c = start(), names: string[] = [];
    c.onSignals.push(list => list.forEach(s => { if (s.type === 'signal') names.push(s.name); }));
    talk(c,'tailor',[],'tailor'); expect(names).toEqual([]);
    c.dispatch({type:'enter',zone:'village',spawn:'smithy'});
    talk(c,'achui',['淬鍊'],'achui'); talk(c,'achui',['買些鐵'],'achui');
    expect(names).toEqual(['refine','shop']);
    expect(testData.shops.smithy.keeper).toBe('achui');
    expect(c.stockOf('smithy')).toEqual(newGame().stockOf('smithy'));
    c.state.gold = 200;
    c.dispatch({type:'buy',shop:'smithy',item:'iron_ore'});
    c.dispatch({type:'refine',item:'qingfeng'});
    expect(c.state.refine.qingfeng).toBe(1);
  });
});

describe('劇情版本與失效檢查', () => {
  it('遷移前驗證，保留原檔，換屋後從安全位置重新記錄', () => {
    const old = newGame();
    old.dispatch({type:'enter',zone:'smithy',spawn:'door'});
    old.dispatch({type:'talk',npc:'smith'});
    const original = old.save(), untouched = structuredClone(original);
    const c = start(); c.load(original);
    expect(original).toEqual(untouched);
    expect(c.state.vars.npc.met_tailor).toBe(1);
    expect(c.state.vars.npc.met_smith).toBeUndefined();
    expect(c.state.pos).toEqual(testData.zones.smithy.spawns.door.pos);
    expect(c.log).toHaveLength(0);
    talk(c,'tailor',['問個明白'],'tailor');
    const migrated = c.save();
    expect(migrated.meta.rules).toBe(3);
    expect(GameCore.replay(testData,migrated).ok).toBe(true);
    expect(() => old.load(migrated)).toThrow(/版本/);
    original.snapshot.gold++;
    expect(() => c.load(original)).toThrow(/損毀/);
    expect(c.save()).toEqual(migrated);
  });
  it('改名與刪除階段須有明確遷移，缺步或碰撞不得覆寫當局', () => {
    const d = structuredClone(testData), c = new GameCore(d,7);
    const old = newGame();
    old.state.quests.old = 'probe'; old.state.fired.push('ev_old');
    const save = old.save();
    expect(() => c.load(save)).toThrow(/無法遷移任務/);
    const plan = d.bindings.migrations['2'];
    plan.stages['old:probe'] = ['family','ask'];
    plan.events.ev_old = 'ev_trial_ok';
    c.load(save);
    expect(c.state.quests.family).toBe('ask');
    expect(c.state.fired).toContain('ev_trial_ok');
    const before = stateHash(c.state);
    plan.stages['old:probe'] = ['main','ask'];
    expect(() => c.load(save)).toThrow(/碰撞/);
    delete d.bindings.migrations['2'];
    expect(() => c.load(save)).toThrow(/缺少/);
    expect(stateHash(c.state)).toBe(before);
  });
  it('偵測壞模型、作息、監護循環、場景和戰鬥事件', () => {
    const invalid = () => variant(testData,root+'data',d => {
      d.bindings.actors.tailor.model = 'missing';
      d.bindings.actors.tailor.guardian = 'yan';
      d.npcs.yan.schedule[0].act = 'missing';
      d.zones.smithy.layout.style = 'missing';
      d.bindings.duels.gu.victory = 'missing';
    });
    for (const key of ['model:missing','guardian:','action:missing','room:smithy','trigger:missing']) {
      expect(invalid).toThrow(key);
    }
  });
});

it('教學判定能換招，實際擊中木人後只送一次事件', () => {
  const { b, core } = duel([['dummy',0,1.4]]);
  core.state.quests.trial = 'active';
  const bindings = structuredClone(core.data.bindings);
  core.data.bindings = bindings;
  bindings.training.steps[0] = { move:'light1', flag:'trial_light', event:'trial_light4' };
  for (let i=0; i<2; i++) {
    b.step(press({ light:true }));
    for (let frame=0; frame<90; frame++) b.step(press({}));
  }
  expect(core.state.vars.global.trial_light).toBe(true);
  expect(core.log.filter(({cmd}) => cmd.type === 'event' && cmd.name === 'trial_light4')).toHaveLength(1);
  expect(DATA.bindings.training.steps[0]).toHaveProperty('move','light4');
});
