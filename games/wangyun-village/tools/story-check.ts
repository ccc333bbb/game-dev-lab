import { loadGameData } from './yaml-data.ts';
import { storyLinks } from './story-links.ts';

const data = loadGameData('data');
const { refs } = storyLinks(data);
const key = process.argv[2];
if (key) {
  const paths = refs.get(key);
  if (!paths) { console.error('查無直接引用，請檢查類別、ID 或其他程式與素材。'); process.exitCode = 1; }
  else console.log(key + '\n' + [...paths].sort().join('\n'));
} else console.log(`通過：${Object.keys(data.npcs).length} 名 NPC、${Object.keys(data.quests).length} 項任務、${data.events.length} 個事件、${refs.size} 個引用目標`);
