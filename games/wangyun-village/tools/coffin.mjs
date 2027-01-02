// Isolated, in-memory text reading. Never open or replace a player's save.
import { createInterface } from 'node:readline/promises';
import { loadGameData } from './yaml-data.ts';
import { GameCore } from '../src/sim/core.ts';
import { DialogueRunner } from '../src/sim/dialogue.ts';
import { coffin } from '../tests/fixtures/coffin.ts';

const data = coffin(loadGameData('data'));
const c = new GameCore(data, 7);
c.dispatch({ type: 'event', name: 'new_game' });
const io = createInterface({ input: process.stdin, output: process.stdout });
console.log('《第十三口棺》文字試讀｜輸入數字選擇，q 離開。比試結果由試讀者指定。');
try {
  outer: while (true) {
    const r = new DialogueRunner(c, 'coffin', null);
    r.start();
    const end = data.quests.coffin.stages[c.state.quests.coffin].end;
    while (!r.done) {
      const v = r.view();
      console.log(v.text);
      if (!v.options.length) { r.advance(); continue; }
      v.options.forEach((o, i) => console.log(i + 1, o.label));
      const answer = (await io.question('> ')).trim();
      if (answer === 'q') break outer;
      const option = v.options[Number(answer) - 1];
      if (option) r.choose(option.index);
    }
    if (end) break;
  }
} finally { io.close(); }
