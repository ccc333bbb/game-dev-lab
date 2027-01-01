import { h } from './dom.ts';
/** 名錄與素材署名。與 framework/assets-manifest.csv 對應。 */
export const CREDITS: [string, string[]][] = [
  ['企劃與製作', ['game-dev-lab']],
  ['人物基模、髮型、衣飾', ['MakeHuman Community（CC0 1.0）', '中式衣袍、甲飾、斗笠、蓑衣：本專案自製']],
  ['骨架與動作', ['Mesh2Motion（CC0 1.0）', 'Quaternius（CC0 1.0，經 Mesh2Motion 收錄）']],
  ['走獸與飛鳥', ['Mesh2Motion 動物骨架與動作（CC0 1.0）', '野豬模型、毛皮：本專案自製']],
  ['材質', ['Poly Haven（CC0 1.0）', '水墨介面、圖示、標題字：本專案自製']],
  ['音樂與音效', ['配樂、環境與兵器聲由本專案即時合成', '人物配音・Kokoro 82M 中文合成']],
  ['字型', ['望雲宋・Noto Serif CJK TC 子集', 'Adobe、Google（SIL OFL 1.1）']],
  ['程式', ['three.js（MIT）', 'Basis Universal 轉碼器（Apache-2.0）', 'Vite、TypeScript、Zod、Vitest']],
];
export function credits(ending: string): HTMLElement { return h('div.cred', null, h('div.in', null, h('h2', null, '望雲村'), ending ? h('p', null, `結局・${ending}`) : null, ...CREDITS.flatMap(([t, l]) => [h('h3', null, t), ...l.map(x => h('div', null, x))]), h('p', { style: 'margin-top:8rem' }, '謝謝你走到這裡。'), h('p', { style: 'height:40vh' }))); }
