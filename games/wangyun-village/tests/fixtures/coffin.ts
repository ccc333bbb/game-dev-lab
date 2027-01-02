import type { Condition, DialogueNode, Effect, GameData } from '../../src/data/schema.ts';
import { variant } from '../../tools/variant.ts';
import { tailor } from './tailor.ts';

type Option = NonNullable<DialogueNode['options']>[number];
const has = (key: string): Condition => ({ var: 'global.case_' + key, value: true });
const mark = (key: string): Effect => ({ set_var: 'global.case_' + key, value: true });
const stage = (id: string): Effect => ({ quest_stage: ['coffin', id] });
const at = (id: string): Condition => ({ quest: 'coffin', stage: id });
const clue = (label: string, key: string): Option => ({
  label, next: key, effects: [mark(key), { fire_event: 'case_review' }],
});
const endings = {
  signed: '落款｜我在師父的供詞下寫了自己的名字。船行停渡，龔遇安下獄候審。收走我腰牌的人，順手遞來兩張傳孩子出庭的票。',
  blank: '空頁｜我把孩子送上末班船。裴案仍記著無一生還。次年曬卷，那張空頁上多了一隻線縫的燕子。',
  split: '分簿｜兩埠按印退銀，孩子的證詞另封。祠堂叫我去刮掉師父名下的「義士」二字。我帶了刀去，刮了一下午。',
};

export function coffin(base: GameData) {
  return variant(tailor(base), 'data', d => {
    d.quests.coffin = { name: '第十三口棺', giver: '裴不器', main: false, summary: '三日後交卷。', stages: {
      arrive: { text: '到半升棧領卷', at: [] },
      inquire: { text: '查清多付的槓錢', at: [] },
      bridge: { text: '過缺牙橋', at: [] },
      well: { text: '查啞井與付款印', at: [] },
      testify: { text: '交卷', at: [] },
      ...Object.fromEntries(Object.entries(endings).map(([key, text]) => [key, { text, at: [], end: 'complete' }])),
    } };
    d.events.push(
      { id: 'case_start', on: 'new_game', priority: 0, once: true, effects: [stage('arrive')] },
      { id: 'case_checked', on: 'case_review', priority: 0, once: true,
        when: { and: [at('inquire'), has('book'), has('cloth'), has('lid')] }, effects: [stage('bridge')] },
      { id: 'case_ready', on: 'case_review', priority: 0, once: true,
        when: { and: [at('well'), has('rope'), has('seal'), has('release')] }, effects: [stage('testify')] },
    );
    const lid = clue('拓棺蓋', 'lid');
    d.dialogues.coffin = {
      entries: Object.keys(d.quests.coffin.stages).map(node => ({ node, when: at(node) })),
      nodes: {
        arrive: { lines: ['師父遞來半截劍穗。「姚續，替我問問三娘，那兩個孩子幾歲了？」',
          '歇馬埠，第一日。半升棧外晾著一片新撈起的棺蓋。'],
          options: [lid, { label: '領抄卷', next: 'scroll', effects: [stage('inquire'), { fire_event: 'case_review' }] }] },
        scroll: { lines: ['十七年前，裴家十二具屍。卷末「無一生還」四字，是我三年前替師父謄的。'] },
        inquire: { lines: ['棧裡有人催帳。街對面，三娘把鋪門掩了一半。'],
          options: [clue('查槓夫帳', 'book'), clue('訪裘三娘', 'cloth'), lid] },
        book: { lines: ['「十二口？那多出的一份槓錢，你替我墊？」溫半目把算盤一推。「末一口我親自抬的，過橋還會往左偏。」'] },
        cloth: { lines: ['「娘家昨兒送來的。」三娘伸手搶走劍穗。七斤七歲，阿雁五歲，身量與十七年前的量衣單分毫不差。',
          '阿雁翻起衣襟。半隻燕子正好接上單角的墨跡。「娘，那晚你把我和哥哥塞進去，說抓住蓋子就不怕了。」'] },
        lid: { lines: ['蓋內有兩排指甲印，一長一短。短的那排，摳出一隻歪歪扭扭的燕子。'] },
        bridge: { lines: ['第二日。駱逢春橫刀攔橋。「我當年放過一回追兵。今日要過，先讓我瞧瞧，你的手是護燈還是摸劍。」'],
          options: [{ label: '收劍護燈', effects: [stage('well')] },
            { label: '試招失手', next: 'loss' }, { label: '比試勝出', effects: [stage('well')] }] },
        loss: { lines: ['刀背磕在腕上。駱逢春扶正燈芯。「再來。」'] },
        well: { lines: ['啞井坪。井沿的石軌斷了。鄔素問遞來一把舊鑰匙。'],
          options: [clue('比繩頭與井誌', 'rope'), clue('對付款印', 'seal'), clue('讀放人單', 'release')] },
        rope: { lines: ['井繩上截一捻就碎，下截還滴著染料。十七年前投石三短一長，昨晨才響。七斤說，他只睡了一夜。'] },
        seal: { lines: ['空船領了滿載的賑糧運費。雇刀客滅裴家口的銀票，也是龔遇安的私印。他還把持著渡口，難怪三娘不敢說出孩子的姓。'] },
        release: { lines: ['交裴宅側門鑰匙，換鏢伴三人。落款裴不器。背面另有一行小字，添棺一口，不下釘。'] },
        testify: { lines: ['第三日。龔派人來取卷，船戶在門外等。師父留給我的硯，還夠磨一回墨。'],
          options: [{ label: '落款，連我一併供出', effects: [stage('signed')] },
            { label: '留空頁，護送孩子', effects: [stage('blank')] },
            { label: '找副帳，請兩埠具結', when: { not: has('joint') }, next: 'joint', effects: [mark('joint')] },
            { label: '分簿，另封孩子證詞', when: has('joint'), effects: [stage('split')] }] },
        joint: { lines: ['「當年靠他的米活命，今日退他的銀。」兩埠船戶在副帳上一個接一個按了手印。'] },
        ...Object.fromEntries(Object.entries(endings).map(([key, text]) => [key, { lines: [text, '井底又敲了兩聲。'] }])),
      },
    };
  });
}
