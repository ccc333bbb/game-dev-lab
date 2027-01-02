import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { GameData } from '../src/data/schema.ts';
import { voiceLines } from './voice-lines.ts';

// Optional release preflight. Draft and subtitled packs can still run before recording.
export function mediaIssues(data: GameData, publicDir: string) {
  const files = new Set(['chars/hero.glb', 'chars/atlas.ktx2', 'chars/human.anim', 'chars/beast.anim', 'chars/bird.anim']);
  for (const id of ['hero_mianpao', 'hero_xuanyi', 'gear_douli', 'gear_suoyi']) files.add('chars/' + id + '.glb');
  for (const id of Object.keys(data.enemies)) {
    if (id !== 'dummy') files.add('chars/' + (data.bindings.actors[id]?.model ?? id) + '.glb');
  }
  for (const actor of Object.values(data.bindings.actors)) files.add('chars/' + actor.model + '.glb');
  for (const voice of voiceLines(data)) files.add('voice/' + voice.file);
  for (const sheet of ['style', 'hud']) {
    const css = readFileSync(new URL('../src/ui/' + sheet + '.css', import.meta.url), 'utf8');
    for (const match of css.matchAll(/url\(['"]?\/assets\/(ui\/[\w-]+\.webp)/g)) files.add(match[1]!);
  }
  return [...files].filter(file => {
    const info = statSync(join(publicDir, 'assets', file), { throwIfNoEntry: false });
    return !info?.isFile() || !info.size;
  }).sort();
}
