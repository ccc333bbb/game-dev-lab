// Vite 外掛：把 data/ 下的 YAML 彙整成虛擬模組 `virtual:game-data`，並在建置／測試時以 zod 驗證。
// 驗證失敗直接讓建置失敗，錯誤會指出檔名與欄位路徑。
import { readFileSync, readdirSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { parse } from 'yaml';
import type { Plugin } from 'vite';
import type { z } from 'zod';
import { FILES, type GameData } from '../src/data/schema.ts';

export function loadGameData(root: string): GameData {
  const read = <S extends z.ZodType>(file: string, schema: S): z.infer<S> => {
    const raw = parse(readFileSync(file, 'utf8'));
    const r = schema.safeParse(raw);
    if (!r.success) throw new Error(`資料檔驗證失敗 ${relative(root, file)}\n` + r.error.issues.slice(0, 12).map(i => `  ${i.path.join('.')}: ${i.message}`).join('\n'));
    return r.data;
  };
  const dir = (d: string) => readdirSync(join(root, d)).filter(f => f.endsWith('.yaml')).sort();
  const one = <K extends 'items' | 'moves' | 'skills' | 'enemies' | 'quests' | 'npcs' | 'events' | 'shops' | 'endings'>(k: K) => read(join(root, k + '.yaml'), FILES[k]);
  return {
    items: one('items'), moves: one('moves'), skills: one('skills'), enemies: one('enemies'),
    quests: one('quests'), npcs: one('npcs'), events: one('events'), shops: one('shops'), endings: one('endings'),
    dialogues: Object.fromEntries(dir('dialogues').map(f => [basename(f, '.yaml'), read(join(root, 'dialogues', f), FILES.dialogue)])),
    zones: Object.fromEntries(dir('zones').map(f => [basename(f, '.yaml'), read(join(root, 'zones', f), FILES.zone)])),
  } as GameData;
}

const VIRTUAL = 'virtual:game-data';
export function yamlData(root: string): Plugin {
  return {
    name: 'wangyun-yaml-data',
    resolveId(id) { return id === VIRTUAL ? '\0' + VIRTUAL : undefined; },
    load(id) {
      if (id !== '\0' + VIRTUAL) return;
      for (const f of readdirSync(root, { recursive: true, encoding: 'utf8' })) if (f.endsWith('.yaml')) this.addWatchFile(join(root, f));
      return `export default ${JSON.stringify(loadGameData(root))}`;
    },
    handleHotUpdate({ file, server }) {
      if (!file.endsWith('.yaml')) return;
      const m = server.moduleGraph.getModuleById('\0' + VIRTUAL); if (m) server.moduleGraph.invalidateModule(m);
      server.ws.send({ type: 'full-reload' }); return [];
    },
  };
}
