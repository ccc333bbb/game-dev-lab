import { expect, it } from 'vitest';
import { GameCore } from '../src/sim/core.ts';
import { DATA, talk } from './helpers.ts';
import { coffin } from './fixtures/coffin.ts';

const data = coffin(DATA);
for (const first of ['查槓夫帳', '訪裘三娘'])
  for (const early of [true, false])
    for (const end of ['signed', 'blank', 'split']) {
      it([first, early ? '早取' : '晚取', end].join(' / '), () => {
        let c = new GameCore(data, 7);
        c.dispatch({ type: 'event', name: 'new_game' });
        const pick = (s: string) => talk(c, 'coffin', [s]);
        if (early) pick('拓棺蓋');
        pick('領抄卷');
        pick(first);
        pick(first);
        expect(c.state.quests.coffin).toBe('inquire');
        const save = JSON.parse(JSON.stringify(c.save()));
        c = new GameCore(data, 7);
        c.load(save);
        pick(first === '查槓夫帳' ? '訪裘三娘' : '查槓夫帳');
        if (!early) {
          expect(c.state.quests.coffin).toBe('inquire');
          pick('拓棺蓋');
        }
        expect(c.state.quests.coffin).toBe('bridge');
        if (early) {
          pick('試招失手');
          expect(c.state.quests.coffin).toBe('bridge');
        }
        pick(early ? '比試勝出' : '收劍護燈');
        pick('對付款印');
        pick('比繩頭');
        expect(c.state.quests.coffin).toBe('well');
        pick('讀放人單');
        expect(() => pick('分簿')).toThrow(/沒有選項/);
        if (end === 'split') pick('找副帳');
        pick(end === 'signed' ? '落款' : end === 'blank' ? '留空頁' : '分簿');
        expect(c.state.quests.coffin).toBe(end);
        expect(talk(c, 'coffin')[0]).toContain({ signed: '落款', blank: '空頁', split: '分簿' }[end]!);
        expect(GameCore.replay(data, c.save()).ok).toBe(true);
        expect(DATA.quests.coffin).toBeUndefined();
        expect(DATA.dialogues.coffin).toBeUndefined();
      });
    }
