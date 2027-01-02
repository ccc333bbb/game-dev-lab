import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { DATA } from './helpers.ts';
import { assemble } from '../tools/modules.ts';
import { storyLinks } from '../tools/story-links.ts';
import { GameCore } from '../src/sim/core.ts';

describe('內容組裝', () => {
  it('同名人物及事件不能被另一個模組悄悄覆蓋', () => {
    const root = mkdtempSync(join(tmpdir(), 'wy-modules-'));
    try {
      const dir = join(root, 'modules', '10_copy');
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'npcs.yaml'), '');
      expect(() => assemble(root, (_, part) => DATA[part])).toThrow('重複定義 npcs.innkeeper');
      writeFileSync(join(dir, 'events.yaml'), '');
      expect(() => assemble(root, (_, part) => DATA[part])).toThrow('重複定義 events.ev_start');
    } finally { rmSync(root, { recursive: true }); }
  });
  it('鐵匠鋪整合後仍保留職責分工和引用', () => {
    const { refs, errors } = storyLinks(DATA);
    expect(errors).toEqual([]);
    expect(refs.get('npc:achui')).toEqual(new Set(['shops.smithy', 'quests.trial.report']));
    expect(refs.get('dialogue:smith')).toContain('npcs.smith');
    expect(refs.get('stage:trial:report')).toContain('events.ev_trial_ok');
  });
  it('刪除交差階段、入口及店主時一次列出斷鏈', () => {
    const d = structuredClone(DATA);
    delete d.quests.trial.stages.report;
    delete d.dialogues.smith.nodes.hub;
    delete d.npcs.achui;
    const { errors } = storyLinks(d);
    expect(errors).toContain('events.ev_trial_ok → stage:trial:report');
    expect(errors).toContain('shops.smithy → npc:achui');
    expect(errors).toContain('dialogues.smith.entries.1 → node:smith:hub');
  });
  it('跨檔移動後同一觸發器仍按宣告順序，重複觸發不重送玉牌', () => {
    const c = new GameCore(DATA);
    c.dispatch({ type: 'event', name: 'shigan_home' });
    expect(c.state.inventory.half_jade).toBe(1);
    expect(c.state.vars.npc.shigan).toBe('home');
    c.dispatch({ type: 'event', name: 'shigan_home' });
    expect(c.state.inventory.half_jade).toBe(1);
  });
  it('遞迴失敗後回滾，下一個事件使用還原後的狀態', () => {
    const d = structuredClone(DATA);
    d.events.push({ id: 'loop', on: 'loop', once: false, priority: 0, effects: [{ gold: 5 }, { fire_event: 'loop' }] });
    const c = new GameCore(d), before = structuredClone(c.state);
    expect(() => c.dispatch({ type: 'event', name: 'loop' })).toThrow('遞迴過深');
    expect(c.state).toEqual(before);
    c.dispatch({ type: 'event', name: 'new_game' });
    expect(c.state.quests.main).toBe('arrive');
  });
});
