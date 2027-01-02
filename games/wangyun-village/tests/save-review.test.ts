import { expect, it, vi } from 'vitest';
import { GameCore } from '../src/sim/core.ts';
import { stateHash, type GameState } from '../src/sim/state.ts';
import { readSlot } from '../src/save.ts';
import { DATA, newGame } from './helpers.ts';

it('兩版搬遷不要求中繼地圖仍出貨，交換記憶不靠物件列舉順序', () => {
  const d = structuredClone(DATA);
  d.bindings.revision = 4;
  d.bindings.migrations = {
    2: { stages: {}, events: {}, actors: { smith: 'achui', achui: 'smith' }, zones: { village: ['past','pier'] },
      items: { qingfeng: 'old_sword', iron_ore: 'old_ore' }, skills: { liuguang: 'former' }, shops: { smithy: 'old' },
      pickups: { herb_v1: 'leaf' }, foes: { w1: 'beast' } },
    3: { stages: {}, events: {}, actors: {}, zones: { past: ['inn1','door'] },
      items: { old_sword: 'qingfeng', old_ore: 'iron_ore' }, skills: { former: 'liuguang' }, shops: { old: 'smithy' },
      pickups: { leaf: 'herb_v1' }, foes: { beast: 'w1' } },
  };
  const old = newGame(19);
  for (const npc of ['smith', 'smith', 'achui']) old.dispatch({ type: 'talk', npc });
  old.state.shopSold['smithy:iron_ore'] = 1;
  old.state.looted.herb_v1 = 333;
  old.state.enemies.w1 = { deadAt: 123 };
  const input = old.save(), c = new GameCore(d);
  expect(c.load(input)).toBe('migrated');
  expect(input).toEqual(old.save());
  expect(c.state).toEqual({ ...old.state, zone: 'inn1', ...d.zones.inn1.spawns.door,
    vars: { ...old.state.vars, npc: { met_smith: 1, met_achui: 2 } } });
  expect(c.seed).toBe(19);
  expect(c.stockOf('smithy').find(row => row.item === 'iron_ore')?.left).toBe(2);
  expect(GameCore.replay(d, c.save()).ok).toBe(true);
  d.bindings.migrations['3'].zones.past = ['gone','door'];
  const before = c.save();
  expect(() => c.load(input)).toThrow('出生點不存在');
  expect(c.save()).toEqual(before);
});

it('舊位置選項調序保留已驗快照並重開鏈，顯式 ID 不可退回舊位置', () => {
  const d = structuredClone(DATA);
  const cmd = { type: 'choose', file: 'innkeeper', node: 'tea_offer', option: 0 } as const;
  const opts = d.dialogues.innkeeper.nodes.tea_offer.options!;
  const old = new GameCore(d);
  old.dispatch(cmd);
  opts.reverse();
  const c = new GameCore(d);
  expect(GameCore.replay(d, old.save()).ok).toBe(false);
  expect(c.load(old.save())).toBe('rebased');
  expect(c.state).toEqual(old.state);
  expect(c.log).toEqual([]);
  expect(GameCore.replay(d, c.save()).ok).toBe(true);
  opts[0].id = 'decline';
  c.dispatch(cmd);
  expect(c.log[0].cmd).toMatchObject({ choice: 'decline' });
  opts[0].id = 'renamed';
  expect(GameCore.replay(d, c.save()).ok).toBe(false);
});

const broken: [string, (s: Partial<GameState>) => void][] = [
  ['zone', s => { s.zone = 'gone'; }],
  ['inventory', s => { s.inventory!.herb = -2; }],
  ['vars', s => { delete s.vars; }],
  ['slain', s => { delete s.slain; }],
  ['shop', s => { s.shopSold!['smithy:iron_ore'] = -100; }],
  ['foe', s => { s.enemies!.gone = { hp: 9 }; }],
  ['skill', s => { s.activeSkill = 'gone'; }],
  ['equipment', s => { s.equipment!.hand = 'herb'; }],
  ['position', s => { s.pos = [NaN, 1]; }],
];
for (const [field, change] of broken) it('同版快照即使雜湊正確也拒絕壞欄位 ' + field, () => {
  const save = newGame(71).save(), c = newGame(45), before = c.save();
  change(save.snapshot);
  save.meta.hash = stateHash(save.snapshot);
  expect(() => c.load(save)).toThrow();
  expect(c.save()).toEqual(before);
});

it('拒絕未支援格式，只有日誌損壞時保留快照並明確回報', () => {
  const c = newGame(), save = c.save();
  save.meta.version++;
  expect(() => c.load(save)).toThrow('版本');
  save.meta.version--;
  save.log[0].tick++;
  expect(c.load(save)).toBe('rebased');
  c.dispatch({ type: 'time', m: 10 });
  expect(GameCore.replay(DATA, c.save()).ok).toBe(true);
});

it('無法解析的瀏覽器槽不影響選單，測試不碰玩家 localStorage', () => {
  try {
    for (const raw of ['{', 'null', '{}', '{"meta":{},"snapshot":{}}']) {
      vi.stubGlobal('window', { localStorage: { getItem: () => raw } });
      expect(readSlot(0)).toBeNull();
    }
  } finally { vi.unstubAllGlobals(); }
});

it('移轉物品不能把免費救急藥變成可賣物', () => {
  const c = newGame();
  for (let i = 0; i < 2; i++) c.dispatch({ type: 'use_item', item: 'herb' });
  c.dispatch({ type: 'revive', zone: 'village', spawn: 'start' });
  expect(c.aidOnly()).toBe(true);
  const d = structuredClone(DATA);
  d.bindings.revision++;
  d.bindings.migrations['2'] = { stages: {}, actors: {}, events: {}, zones: {}, items: { herb: 'cloud_tea' } };
  expect(() => new GameCore(d).load(c.save())).toThrow('救急藥');
});
