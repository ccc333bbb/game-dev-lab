import { loadGameData } from './yaml-data.ts';
import { spoken } from '../src/spoken.ts';
import type { GameData } from '../src/data/schema.ts';

export function voiceLines(data: GameData) {
  const lines = new Map<string, NonNullable<ReturnType<typeof spoken>>>();
  for (const [id, npc] of Object.entries(data.npcs)) {
    const nodes = data.dialogues[npc.dialogue ?? id]!.nodes;
    const dialogue = Object.values(nodes).filter(n => n.speaker !== '—').flatMap(n => n.lines);
    for (const line of [...dialogue, ...npc.barks.map(b => b.text)]) {
      const v = spoken(id, line);
      if (!v) continue;
      if (lines.has(v.file) && lines.get(v.file)!.text !== v.text) throw Error('同一檔名出現不同台詞 ' + v.file);
      lines.set(v.file, v);
    }
  }
  return Array.from(lines.values());
}
if (process.argv[1]?.endsWith("voice-lines.ts")) console.log(JSON.stringify(voiceLines(loadGameData('data'))));
