// Only the compiler sees package boundaries. Save IDs and declaration order survive assembly.
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { GameData } from '../src/data/schema.ts';

export const parts = ['npcs', 'quests', 'shops', 'events'] as const;
type Part = typeof parts[number];
type Content = Pick<GameData, Part>;

export function assemble(root: string, read: (dir: string, part: Part) => Content[Part]): Content {
  const result: Content = { npcs: {}, quests: {}, shops: {}, events: [] };
  const owners = new Map<string, string>();
  function claim(key: string, dir: string) {
    if (owners.has(key)) throw Error(`重複定義 ${key}（${owners.get(key)} 與 ${dir}）`);
    owners.set(key, dir);
  }
  function add(dir: string, part: Part) {
    const values = read(dir, part);
    if (Array.isArray(values)) {
      for (const event of values) {
        claim('events.' + event.id, dir);
        result.events.push(event);
      }
    } else {
      for (const key of Object.keys(values)) claim(part + '.' + key, dir);
      Object.assign(result[part], values);
    }
  }
  for (const part of parts) add('.', part);
  const base = join(root, 'modules');
  if (!existsSync(base)) return result;
  for (const name of readdirSync(base).sort()) {
    if (name.startsWith('.')) continue;
    if (!/^\d\d_[a-z][a-z0-9_]*$/.test(name)) throw Error('無效模組名稱 ' + name);
    const dir = join('modules', name);
    for (const file of readdirSync(join(root, dir)).sort()) {
      if (!file.endsWith('.yaml') && !file.endsWith('.yml')) continue;
      const part = parts.find(p => file === p + '.yaml');
      if (!part) throw Error('未知模組資料檔 ' + join(dir, file));
      add(dir, part);
    }
  }
  return result;
}
