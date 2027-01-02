import { describe, expect, it } from 'vitest';
import { loadGameData } from '../tools/yaml-data.ts';
import { variant } from '../tools/variant.ts';
import { verifyBindings } from '../tools/verify-bindings.ts';
import { GameCore } from '../src/sim/core.ts';
import { DialogueRunner } from '../src/sim/dialogue.ts';
import { Battle, NO_INPUT } from '../src/sim/battle.ts';
import { spaceOf } from '../src/sim/layout.ts';
import { evalCondition } from '../src/sim/dsl.ts';
import { npcPose } from '../src/sim/schedule.ts';

const root = 'tests/fixtures/harbor';
const data = loadGameData(root, 'public');
function fresh() {
  const c = new GameCore(data, 7);
  c.dispatch({ type: 'event', name: 'new_game' });
  return c;
}
function resume(c: GameCore) {
  const save = JSON.parse(JSON.stringify(c.save()));
  expect(GameCore.replay(data, save).ok).toBe(true);
  const next = new GameCore(data, 111);
  expect(next.load(save)).toBe('restored');
  expect(next.save()).toEqual(save);
  return next;
}
function visit(c: GameCore, npc: string, ...ids: string[]) {
  expect(npcPose(c.data, npc, c.state)?.zone).toBe(c.state.zone);
  const d = new DialogueRunner(c, c.data.npcs[npc].dialogue!, npc);
  d.start();
  for (let i = 0; !d.done && i < 15; i++) {
    const view = d.view()!;
    if (!view.options.length) { d.advance(); continue; }
    const id = ids.shift()!;
    const choice = view.options.find(o => c.node(d.file, d.nodeId!).options![o.index].id === id);
    expect(choice, npc + '/' + id).toBeDefined();
    d.choose(choice!.index);
  }
  expect(d.done).toBe(true);
  expect(ids).toEqual([]);
}
function cross(c: GameCore) {
  const p = c.data.zones[c.state.zone].portals[0];
  expect(evalCondition(p.when, c.state)).toBe(true);
  c.dispatch({ type: 'enter', zone: p.to[0], spawn: p.to[1] });
  expect(c.state.pos).toEqual(c.data.zones[p.to[0]].spawns[p.to[1]].pos);
}
function fight(c: GameCore, ...moves: ('skill' | 'heavy' | 'light')[]) {
  const zone = c.state.zone;
  const b = new Battle(c, { zone, space: spaceOf(zone, data.zones[zone]), seed: c.seed });
  expect(b.foes).toHaveLength(1);
  for (const act of moves) {
    for (let i = 0; i < 60; i++) {
      b.step(i ? NO_INPUT : { ...NO_INPUT, [act]: true, lock: b.foes[0].id });
      if (!c.state.hp || b.foes.every(f => f.state === 'dead')) break;
    }
    b.retire();
  }
  expect(c.state.hp).toBeGreaterThan(0);
  b.sync();
  return b.drain();
}

describe('借潮 · 獨立內容根', () => {
  it('無原村地圖或任務，兩款遊戲同版互拒存檔，驗證重播也檢查作品', () => {
    const c = fresh(), village = new GameCore(loadGameData('data'));
    expect(Object.keys(data.zones)).toEqual(['quay', 'reef']);
    expect(Object.keys(data.quests)).toEqual(['tide', 'netting', 'raft']);
    expect(Object.keys(data.npcs)).toEqual(['warden', 'grocer', 'wright']);
    expect(c.state).toMatchObject({ zone: 'quay', activeSkill: 'undertow', equipment: { hand: 'hook' } });
    expect(c.state.inventory).toEqual({ herb: 2, hook: 1 });
    expect(c.save().meta.rules).toBe(village.save().meta.rules);
    for (const [target, other] of [[c, village], [village, c]]) {
      const before = target.save();
      expect(() => target.load(other.save())).toThrow('其他作品');
      expect(target.save()).toEqual(before);
      expect(GameCore.replay(target.data, other.save()).ok).toBe(false);
    }
  });
  it('拒絕失效起點、劍意與手持物，保留預設出生點約束', () => {
    const d = structuredClone(data);
    Object.assign(d.bindings.start!, { spawn: 'missing', hand: 'brine', skill: 'lost' });
    for (const part of ['spawn:quay:missing', 'hand:brine', 'skill:lost']) {
      expect(() => verifyBindings(d, root, 'public')).toThrow(part);
    }
    delete d.bindings.start;
    expect(() => verifyBindings(d, root, 'public')).toThrow('spawn:village:start');
  });
  it('兩支線可先撿後接、真實買入與缺貨、輕擊無效、重斬放筏，各獎勵只發一次', () => {
    let c = fresh();
    const signals: string[] = [];
    c.onSignals.push(all => { for (const s of all) if (s.type === 'signal') signals.push(s.name + '/' + s.arg); });
    visit(c, 'grocer', 'shop');
    expect(signals).toEqual(['shop/stores']);
    const buy = () => c.dispatch({ type: 'buy', shop: 'stores', item: 'brine' });
    buy();
    expect(buy).toThrow('缺貨');
    cross(c);
    expect(npcPose(data, 'wright', c.state)).toBeNull();
    expect(c.pickupReady('reef', 'net')).toBe(false);
    fight(c, 'skill', 'heavy', 'skill');
    c.dispatch({ type: 'pickup', zone: 'reef', id: 'net' });
    visit(c, 'wright', 'offer', 'agree');
    c = resume(c);
    cross(c);
    visit(c, 'grocer', 'ask', 'agree');
    visit(c, 'grocer', 'return');
    expect(c.state.inventory.float).toBeUndefined();
    fight(c, 'light');
    expect(c.state.quests.raft).toBe('hew');
    fight(c, 'heavy');
    expect(c.state.quests).toEqual({ tide: 'offer', raft: 'complete', netting: 'complete' });
    for (const name of ['cut_post', 'give_float']) c.dispatch({ type: 'event', name });
    expect(c.state.gold).toBe(20 - 9 + 7 + 3);
    expect(resume(c).stockOf('stores').find(s => s.item === 'brine')?.left).toBe(0);
  });

  it('先退獒再接令，改敵種 ID 不丟失擊倒數或令證人永久消失', () => {
    const old = fresh();
    old.dispatch({ type: 'pickup', zone: 'quay', id: 'driftwood' });
    cross(old);
    fight(old, 'skill', 'heavy', 'skill');
    const save = old.save();
    expect(save.snapshot.slain.hound).toBe(1);
    const renamed = (map: boolean) => variant(data, 'data', d => {
      Object.assign(d, JSON.parse(JSON.stringify(d).replaceAll('hound', 'beast')));
      d.bindings.revision = 3;
      d.bindings.migrations['2'] = { actors: {}, events: { hound_falls: 'beast_falls' }, zones: {}, stages: {},
        ...(map ? { enemyKinds: { hound: 'beast' } } : {}) };
    });
    expect(() => new GameCore(renamed(false)).load(save)).toThrow('敵種 hound');
    const next = new GameCore(renamed(true));
    expect(next.load(save)).toBe('migrated');
    expect(next.state.slain).toEqual({ beast: 1 });
    expect(next.enemyAlive(next.data.zones.reef.enemies[0])).toBe(false);
    visit(next, 'wright', 'ask');
    cross(next);
    visit(next, 'warden', 'accept');
    visit(next, 'warden', 'open');
    expect(next.state.quests.tide).toBe('open');
    expect(GameCore.replay(next.data, next.save()).ok).toBe(true);
  });

  for (const proof of ['early', 'late', 'witness', 'both']) for (const ending of ['open', 'shut']) {
    it(proof + ' → ' + ending + ' · 拒接、匯流、互斥、選項重排與存讀', () => {
      let c = fresh();
      visit(c, 'warden', 'wait');
      expect(c.state.quests.tide).toBe('offer');
      const pick = () => c.dispatch({ type: 'pickup', zone: 'quay', id: 'driftwood' });
      if (proof === 'early' || proof === 'both') pick();
      if (proof === 'both') visit(c, 'grocer', 'ask', 'agree');
      if (proof !== 'both') visit(c, 'warden', 'accept');
      cross(c);
      expect(c.state.quests.tide).not.toBe('choose');
      const hits = fight(c, 'skill', 'heavy', 'skill');
      expect(hits.some(e => e.type === 'hit' && e.id === 'player')).toBe(true);
      expect(hits.some(e => e.type === 'death' && e.kind === 'hound')).toBe(true);
      c = resume(c);
      expect(c.enemyAlive(data.zones.reef.enemies[0])).toBe(false);
      if (proof === 'witness' || proof === 'both') visit(c, 'wright', 'ask');
      if (proof === 'both') visit(c, 'wright', 'offer', 'agree');
      cross(c);
      if (proof === 'late') { expect(c.state.quests.tide).toBe('scout'); pick(); }
      if (proof === 'both') visit(c, 'warden', 'accept');
      expect(c.state.quests.tide).toBe('choose');
      visit(c, 'warden', 'reconsider');
      const endings: string[] = [];
      c.onSignals.push(all => { for (const s of all) if (s.type === 'signal' && s.name === 'ending') endings.push(s.arg!); });
      visit(c, 'warden', ending);
      expect(endings).toEqual([ending]);
      expect(c.state.quests.tide).toBe(ending);
      if (proof === 'both') {
        expect(c.state.quests).toMatchObject({ netting: 'lost', raft: 'late' });
        expect(c.state.gold).toBe(20);
      }
      visit(c, 'warden');
      expect(() => c.dispatch({ type: 'choose', file: 'warden', node: 'choose', option: ending === 'open' ? 1 : 0 })).toThrow('選項條件不成立');
      const reordered = structuredClone(data);
      for (const file of Object.values(reordered.dialogues)) for (const node of Object.values(file.nodes)) node.options?.reverse();
      expect(GameCore.replay(reordered, resume(c).save()).ok).toBe(true);
    });
  }
});
