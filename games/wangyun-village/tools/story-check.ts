import { parseArgs } from 'node:util';
import { resolve } from 'node:path';
import { loadGameData } from './yaml-data.ts';
import { storyLinks } from './story-links.ts';
import { mediaIssues } from './verify-media.ts';

const { positionals, values } = parseArgs({ allowPositionals: true, options: {
  root: { type: 'string', default: 'data' },
  public: { type: 'string', default: 'public' },
  media: { type: 'boolean' },
} });
const data = loadGameData(values.root, values.public);
const { refs } = storyLinks(data);
if (values.media) {
  const missing = mediaIssues(data, resolve(values.public));
  if (missing.length) { console.error(missing.join('\n')); process.exitCode = 1; }
  else console.log('模型、動作庫、介面圖片、語音檔案存在');
}
for (const key of positionals) {
  const paths = refs.get(key);
  if (!paths) { console.error(key + ' 查無直接引用，請檢查類別、ID 或其他程式與素材。'); process.exitCode = 1; }
  else console.log(key + '\n' + [...paths].sort().join('\n'));
}
if (!positionals.length) console.log(`通過：${Object.keys(data.npcs).length} 名 NPC、${Object.keys(data.quests).length} 項任務、${data.events.length} 個事件、${refs.size} 個引用目標`);
