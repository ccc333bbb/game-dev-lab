import type { Condition, Effect, GameData } from '../../src/data/schema.ts';
import { variant } from '../../tools/variant.ts';

// Change the existing main quest in an isolated copy, including every fog witness.
export function crossroads(base: GameData) {
  return variant(base, 'data', d => {
    // Free retries still need the lost-state transition each time, but earn experience only once.
    const defeat = d.events.find(e => e.id === 'ev_gu_win')!;
    const reward = defeat.effects.filter(e => 'xp' in e);
    defeat.effects = defeat.effects.filter(e => !('xp' in e));
    d.events.push({ ...defeat, id: 'first_defeat', once: true, effects: reward });
    const stages = d.quests.main.stages;
    d.bindings.revision = 3;
    d.bindings.migrations['2'] = { stages: { 'main:ask': ['main', 'night'] }, actors: {}, events: {}, zones: {} };
    stages.inquire = {
      text: '帶著木牌，問兩位相互印證的證人', hint: '問挑水嫂和老農，或找棋翁和柳遲。',
      at: [['water','npc.water_fog'], ['farmer','npc.farmer_fog'], ['chess','npc.chess_fog'],
        ['scholar','npc.scholar_fog'], ['writ','global.writ']],
    };
    delete stages.ask;
    stages.verdict = { text: '到客棧決定證人去留', at: ['innkeeper'] };
    const inn = d.dialogues.innkeeper;
    inn.nodes.fog.lines = ['先去橋頭見顧長亭。拾到木牌，記得帶回來。'];
    inn.nodes.fog.onEnter = [{ quest_stage: ['main','night'] }, { set_var: 'global.room', value: true }];
    inn.nodes.welcome.options!.push({ id: 'later', label: '燈債改日再說' });
    function rewrite(c: Condition | undefined) {
      if (!c) return;
      if ('and' in c) c.and.forEach(rewrite);
      if ('or' in c) c.or.forEach(rewrite);
      if ('not' in c) rewrite(c.not);
      if ('quest' in c && c.quest === 'main') {
        const rename = (s: string) => s === 'ask' ? 'inquire' : s;
        c.stage = Array.isArray(c.stage) ? c.stage.map(rename) : rename(c.stage);
      }
    }
    for (const id of ['innkeeper','water','farmer','chess','wang','scholar']) {
      for (const n of Object.values(d.dialogues[id].nodes)) n.options?.forEach(o => rewrite(o.when));
    }
    const gu = d.dialogues.gu.nodes;
    gu.go.lines = ['井邊與茶田能驗水，棋攤與書生能驗字。拿木牌去問，兩人作保才好上山。'];
    for (const fx of [gu.current.onEnter!, gu.won.onEnter!, gu.lost.options![1].effects!]) {
      for (const e of fx) if ('quest_stage' in e && e.quest_stage[1] === 'climb') e.quest_stage[1] = 'inquire';
    }
    d.items.writ = { kind: 'quest', name: '水牌', desc: '木牌背面有一行褪色的字。', icon: d.items.tassel.icon };
    d.zones.village.pickups.push({ id: 'writ', pos: [33,-0.2], label: '水牌', look: 'herb', effects: [{ add_item: 'writ' }, { set_var: 'global.writ', value: true }] });
    const witness = (id: string): Condition => ({ var: 'npc.' + id + '_fog', value: true });
    const review: Effect[] = [{ fire_event: 'weigh' }];
    // Keep the old event ID as history. Its previous once bit cannot suppress the new review.
    Object.assign(d.events.find(e => e.id === 'ev_ask_done')!, { when: undefined, once: false, effects: review });
    for (const on of ['loot_writ','quest_main_inquire']) {
      d.events.push({ id: 'review_' + on, on, once: false, priority: 0, effects: review });
    }
    d.events.push({ id: 'weighed', on: 'weigh', priority: 0, once: true, when: { and: [
      { quest: 'main', stage: 'inquire' }, { has_item: 'writ' },
      { or: [{ and: [witness('water'), witness('farmer')] }, { and: [witness('chess'), witness('scholar')] }] },
    ] }, effects: [{ quest_stage: ['main','verdict'] }, { gold: 7 }] });
    inn.entries.unshift({ when: { quest: 'main', stage: 'verdict' }, node: 'record' });
    inn.nodes.record = { lines: ['兩個人肯作證，誰來簽名？'], options: ['name','shield'].map(id => ({
      id, label: id === 'name' ? '具名破約' : '代守護人', ink: 'red',
      when: { quest: 'main', stage: 'verdict' },
      effects: [{ set_var: 'global.record', value: id }, { quest_stage: ['main','climb'] }],
    })) };
    // One irreversible decision removes the incompatible ending; old post-bridge saves keep their alternatives.
    const wake = d.dialogues.lu.nodes.wake.options!;
    wake[0].when = { var: 'global.record', op: '!=', value: 'shield' };
    wake[1].when = { var: 'global.record', op: '!=', value: 'name' };
    wake[2].when = { and: [wake[2].when!, { var: 'global.record', value: '' }] };
    d.dialogues.lu.entries.unshift({ when: { quest: 'main', stage: 'complete' }, node: 'closed' });
    d.dialogues.lu.nodes.closed = { lines: ['落筆無悔。'] };
  });
}
