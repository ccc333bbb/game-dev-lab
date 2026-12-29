import { describe, expect, it } from 'vitest';
import { GameCore } from '../src/sim/core.ts';
import { stateHash } from '../src/sim/state.ts';
import { deriveStats, expectedDamage, rollDamage, mitigation } from '../src/sim/stats.ts';
import { DATA, newGame, setClock, talk } from './helpers.ts';

describe('命令日誌與存檔', () => {
  it('失敗的命令不留半套狀態，也不進日誌', () => {
    const c = newGame(), h = stateHash(c.state), n = c.log.length;
    expect(() => c.dispatch({ type: 'equip', item: 'xuanyi' })).toThrow('行囊裡沒有');
    expect(() => c.dispatch({ type: 'buy', shop: 'grocery', item: 'buxue' })).toThrow('銀錢不足');
    expect(() => c.dispatch({ type: 'choose', file: 'innkeeper', node: 'tea_ready', option: 0 })).toThrow('條件不成立');
    expect(stateHash(c.state)).toBe(h); expect(c.log).toHaveLength(n);
  });
  it('存檔經 JSON 往返後，快照與重播得到同一個雜湊', () => {
    const c = newGame(); talk(c, 'innkeeper', ['撿來的', '店裡缺', '我去弄'], 'innkeeper'); talk(c, 'peddler', ['便宜些', '猜'], 'peddler');
    c.dispatch({ type: 'slay', zone: 'trail', spawn: 'bl0', kind: 'blade' }); c.dispatch({ type: 'sync', pos: [1.23456, 2], face: 0.5, enemies: { w1: { hp: 40, pos: [1, 2] } } });
    const save = JSON.parse(JSON.stringify(c.save('測試'))); const r = GameCore.replay(DATA, save);
    expect(r).toMatchObject({ ok: true, hash: stateHash(c.state) });
    const d = new GameCore(DATA); d.load(save); expect(stateHash(d.state)).toBe(stateHash(c.state)); expect(d.state.pos).toEqual([1.235, 2]); expect(d.state.enemies.w1!.hp).toBe(40);
    d.dispatch({ type: 'time', m: 10 }); c.dispatch({ type: 'time', m: 10 }); expect(stateHash(d.state)).toBe(stateHash(c.state));
  });
  it('讀檔後一次性事件不會重觸發（v13 的錯）', () => {
    const c = newGame(); c.dispatch({ type: 'enter', zone: 'trail', spawn: 'village' }); const n = c.state.chronicle.length;
    const d = new GameCore(DATA); d.load(JSON.parse(JSON.stringify(c.save()))); d.dispatch({ type: 'enter', zone: 'village', spawn: 'trail' }); d.dispatch({ type: 'enter', zone: 'trail', spawn: 'village' });
    expect(d.state.chronicle).toHaveLength(n); expect(d.state.fired).toContain('ev_trail_first');
  });
  it('竄改過的存檔會被擋下，竄改過的日誌會指出第幾步分歧', () => {
    const c = newGame(); c.dispatch({ type: 'time', m: 10 }); c.dispatch({ type: 'time', m: 10 });
    const bad = c.save(); bad.snapshot.gold = 9999; expect(() => new GameCore(DATA).load(bad)).toThrow('損毀');
    const s = c.save(); s.log[1]!.cmd = { type: 'time', m: 50 }; expect(GameCore.replay(DATA, s)).toMatchObject({ ok: false, divergedAt: s.log[1]!.tick });
  });
  it('長日誌前移起點後仍可重播', () => {
    const c = newGame(); for (let i = 0; i < 4200; i++) c.dispatch({ type: 'time', m: 1 });
    expect(c.log.length).toBeLessThan(4000); expect(GameCore.replay(DATA, c.save()).ok).toBe(true);
  });
  it('買賣、庫存、裝備扣除：最後一件正在穿的東西賣不掉', () => {
    const c = newGame(); c.dispatch({ type: 'buy', shop: 'grocery', item: 'herb' }); expect(c.state).toMatchObject({ gold: 12 }); expect(c.state.inventory.herb).toBe(3);
    expect(() => c.dispatch({ type: 'sell', item: 'qingfeng' })).toThrow('正在使用中');
    expect(c.stockOf('grocery').find(x => x.item === 'herb')!.left).toBe(7);
  });
  it('劍意精進要花領悟點', () => {
    const c = newGame(); expect(() => c.dispatch({ type: 'upgrade_skill', skill: 'liuguang' })).toThrow('領悟不足');
    while (c.state.level < 4) c.dispatch({ type: 'slay', zone: 'trail', spawn: 'w1', kind: 'wolf' });
    c.dispatch({ type: 'upgrade_skill', skill: 'liuguang' }); expect(c.state.skills.liuguang).toBe(2); expect(c.state.insight).toBe(2);
  });
});

describe('單一傷害公式', () => {
  it('面板期望值與實際傷害一致（會心關閉時誤差在 ±6% 內，大樣本平均在 1.5% 內）', () => {
    const c = newGame(), st = c.stats, foe = DATA.enemies.blade!;
    const want = expectedDamage({ power: st.atk, mul: 1, def: foe.def }); const rng = { s: 99 }; let sum = 0; const n = 4000;
    for (let i = 0; i < n; i++) { const r = rollDamage({ power: st.atk, mul: 1, def: foe.def, luck: 0 }, rng).amount; expect(Math.abs(r - want)).toBeLessThanOrEqual(want * 0.06 + 1); sum += r; }
    expect(Math.abs(sum / n - want) / want).toBeLessThan(0.015);
  });
  it('武器、防具、淬鍊、等級都改變實戰數字', () => {
    const c = newGame(), a = c.stats; c.state.inventory.tiexian = 1; c.dispatch({ type: 'equip', item: 'tiexian' }); const b = c.stats; expect(b.atk - a.atk).toBe(9);
    c.state.inventory.iron_ore = 1; c.state.gold = 100; c.dispatch({ type: 'refine', item: 'tiexian' }); expect(c.stats.atk - b.atk).toBe(4);
    c.state.inventory.mianpao = 1; c.dispatch({ type: 'equip', item: 'mianpao' }); expect(mitigation(c.stats.def)).toBeLessThan(mitigation(a.def)); expect(c.stats.hp).toBe(a.hp + 20);
    expect(deriveStats(DATA, { ...c.state, level: 5 }).atk).toBe(c.stats.atk + 16);
  });
});

describe('時辰', () => {
  it('快轉到入夜會推到下一個 19:40，不會倒退', () => {
    const c = newGame(); setClock(c, '20:00'); const t = c.state.clock; talk(c, 'obj_bed', ['歇到入夜']); expect(c.state.clock - t).toBe(1440 - 20);
  });
});
