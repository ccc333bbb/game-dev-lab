// Vite 外掛：把 data/ 下的 YAML 彙整成虛擬模組 `virtual:game-data`，並在建置／測試時以 zod 驗證。
// 驗證失敗直接讓建置失敗，錯誤會指出檔名與欄位路徑。
import { readFileSync, readdirSync } from 'node:fs';
import { basename, join, relative, isAbsolute, sep } from 'node:path';
import { parse } from 'yaml';
import type { Plugin } from 'vite';
import type { z } from 'zod';
import { Bindings } from '../src/data/bindings.ts';
import { verifyBindings } from './verify-bindings.ts';
import { verifyWorld } from './verify-world.ts';
import { storyLinks } from './story-links.ts';
import { assemble } from './modules.ts';
import { FILES, type GameData } from '../src/data/schema.ts';

export function loadGameData(root: string, publicDir?: string): GameData {
  const read = <S extends z.ZodType>(file: string, schema: S): z.infer<S> => {
    const raw = parse(readFileSync(file, 'utf8'));
    const r = schema.safeParse(raw);
    if (!r.success) throw new Error(`資料檔驗證失敗 ${relative(root, file)}\n` + r.error.issues.slice(0, 12).map(i => `  ${i.path.join('.')}: ${i.message}`).join('\n'));
    return r.data;
  };
  const dir = (d: string) => readdirSync(join(root, d)).filter(f => f.endsWith('.yaml')).sort();
  const one = <K extends 'items' | 'moves' | 'skills' | 'enemies' | 'endings'>(k: K) => read(join(root, k + '.yaml'), FILES[k]);
  const { npcs, quests, events, shops } = assemble(root, (dir, part) => read(join(root, dir, part + '.yaml'), FILES[part]));
  const data = {
    bindings: read(join(root, 'bindings.json'), Bindings),
    items: one('items'), moves: one('moves'), skills: one('skills'), enemies: one('enemies'),
    quests, npcs, events, shops, endings: one('endings'),
    dialogues: Object.fromEntries(dir('dialogues').map(f => [basename(f, '.yaml'), read(join(root, 'dialogues', f), FILES.dialogue)])),
    zones: Object.fromEntries(dir('zones').map(f => [basename(f, '.yaml'), read(join(root, 'zones', f), FILES.zone)])),
  } as GameData;
  verifyBindings(data, root, publicDir);
  const { errors } = storyLinks(data);
  if (errors.length) throw Error('劇情引用失效\n' + errors.join('\n'));
  verifyWorld(data);
  return data;
}

const VIRTUAL = 'virtual:game-data';
export function yamlData(root: string, publicDir?: string): Plugin {
  return {
    name: 'wangyun-yaml-data',
    resolveId(id) { return id === VIRTUAL ? '\0' + VIRTUAL : undefined; },
    load(id) {
      if (id !== '\0' + VIRTUAL) return;
      for (const f of readdirSync(root, { recursive: true, encoding: 'utf8' })) if (f.endsWith('.yaml') || f === 'bindings.json') this.addWatchFile(join(root, f));
      return `export default ${JSON.stringify(loadGameData(root, publicDir))}`;
    },
    handleHotUpdate({ file, server }) {
      const path = relative(root, file);
      if (isAbsolute(path) || path.startsWith('..' + sep)) return;
      if (!file.endsWith('.yaml') && !file.endsWith('bindings.json')) return;
      const m = server.moduleGraph.getModuleById('\0' + VIRTUAL); if (m) server.moduleGraph.invalidateModule(m);
      server.ws.send({ type: 'full-reload' }); return [];
    },
  };
}
