import { describe, expect, it, vi } from 'vitest';
import { join, resolve } from 'node:path';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import type { Effect, GameData, GameEvent } from '../src/data/schema.ts';
import { GameCore } from '../src/sim/core.ts';
import { storyLinks } from '../tools/story-links.ts';
import { mediaIssues } from '../tools/verify-media.ts';
import { voiceLines } from '../tools/voice-lines.ts';
import { variant } from '../tools/variant.ts';
import { yamlData } from '../tools/yaml-data.ts';
import { DATA, newGame } from './helpers.ts';

const event = (on: string, effects: Effect[], when?: GameEvent['when']): GameEvent =>
  ({ id: 'probe_' + on, on, when, effects, priority: 0, once: false });

describe('編譯器與交付物', () => {
  const faults: [string, (d: GameData) => void, string][] = [
    ['刪起始衣物', d => { delete d.items.qinglv; }, 'item:qinglv'],
    ['技能遺失', d => d.events[0].effects.push({ learn_skill: 'gone' }), 'skill:gone'],
    ['無效敵種', d => { d.zones.trail.enemies[0].kind = 'gone'; }, 'enemy:gone'],
    ['跨圖拾取撞名', d => d.zones.trail.pickups.push(d.zones.village.pickups[0]), 'pickup:herb_v1'],
    ['跨圖敵人撞名', d => d.zones.trail.enemies.push(d.zones.arena.enemies[0]), 'foe:lu'],
    ['選項撞名', d => d.dialogues.innkeeper.nodes.welcome.options!.forEach(o => o.id = 'ok'), '重複選項'],
    ['任務已刪仍監聽', d => d.events.push(event('quest_missing_done', [])), 'quest_missing_done'],
    ['隱式循環', d => d.events.push(event('quest_main_ask', [{ quest_stage: ['main','ask'] }])), '事件循環'],
    ['跨事件循環', d => d.events.push(event('a', [{ fire_event: 'b' }]), event('b', [{ fire_event: 'a' }])), 'a → b → a'],
    ['睡到同一整點無限跨日', d => d.events.push(event('hour_06', [{ wait_until: '06:00' }])), '事件循環'],
    ['失效時刻', d => d.events.push(event('hour_99', [])), '整點事件'],
    ['錯寫變數域', d => d.events[0].effects.push({ set_var: 'glboal.x', value: true }), 'set_var'],
    ['裝備誤指藥草', d => d.events[0].effects.push({ equip: 'herb' }), 'item:herb'],
  ];
  for (const [label, change, message] of faults) it(label, () => {
    expect(() => variant(DATA, 'data', change)).toThrow(message);
  });
  it('反查依賴包含自動事件、條件、出生點與戰鬥', () => {
    const { refs } = storyLinks(DATA);
    expect(refs.get('enemy:lu')).toContain('events.ev_lu_down.on');
    expect(refs.get('var:global.fog_talks')).toContain('events.ev_ask_done');
    expect(refs.get('spawn:village:start')).toContain('initialState');
    expect(refs.get('zone:trail')).toContain('events.ev_trail_first.on');
  });
  it('打包漏掉模型、整套動作、圖集或一句配音可逐一定位', () => {
    const tmp = mkdtempSync(join(tmpdir(), 'wy-missing-'));
    try {
      const missing = ['chars/smith.glb','chars/human.anim','ui/icons.webp','voice/' + voiceLines(DATA)[0].file].sort();
      expect(mediaIssues(DATA, 'public')).toEqual([]);
      for (const sub of ['chars','ui','voice']) mkdirSync(join(tmp, 'assets', sub), { recursive: true });
      for (const file of mediaIssues(DATA, tmp)) if (!missing.includes(file)) {
        copyFileSync(join('public/assets', file), join(tmp, 'assets', file));
      }
      expect(mediaIssues(DATA, tmp)).toEqual(missing);
    } finally { rmSync(tmp, { recursive: true }); }
  });
  it('編輯隔離 YAML 不會要求正式 dev server 重載', () => {
    const update = yamlData(resolve('data')).handleHotUpdate;
    const send = vi.fn();
    if (typeof update !== 'function') throw Error('缺少監看函式');
    const run = (file: string) => update.call({} as never, { file: resolve(file), server: {
      ws: { send }, moduleGraph: { getModuleById: () => null },
    } } as never);
    run('tests/fixtures/harbor/events.yaml');
    expect(send).not.toHaveBeenCalled();
    run('data/events.yaml');
    expect(send).toHaveBeenCalledOnce();
  });
});

describe('整點與事件順序', () => {
  it('正常走時、休息和跨日睡眠逐點判定，時窗內只發一次', () => {
    const d = structuredClone(DATA);
    d.events.push(
      event('hour_06', [{ gold: 1 }], { time: ['06:00','06:01'] }),
      event('hour_07', [{ gold: 2 }]), event('hour_00', [{ gold: 10 }]),
      event('nap', [{ pass_minutes: 150 }]), event('sleep', [{ wait_until: '06:00' }]),
    );
    for (const cmd of [{ type: 'time', m: 150 }, { type: 'event', name: 'nap' }] as const) {
      const c = new GameCore(d);
      c.dispatch(cmd);
      expect([c.state.clock, c.state.gold]).toEqual([490, 23]);
      c.dispatch({ type: 'event', name: 'sleep' });
      expect([c.state.clock, c.state.gold]).toEqual([1800, 34]);
      expect(GameCore.replay(d, c.save()).ok).toBe(true);
    }
  });
  it('允許 once 截斷的自觸發，失敗的條件循環整筆回滾', () => {
    const data = variant(DATA, 'data', d => {
      d.events.push({ ...event('single', [{ gold: 3 }, { fire_event: 'single' }]), once: true },
        event('loop', [{ gold: 1 }, { fire_event: 'loop' }], { gold_gte: 1 }));
    });
    const c = new GameCore(data);
    c.dispatch({ type: 'event', name: 'single' });
    expect(c.state.gold).toBe(23);
    const before = c.save();
    expect(() => c.dispatch({ type: 'event', name: 'loop' })).toThrow('遞迴過深');
    expect(c.save()).toEqual(before);
  });
});
