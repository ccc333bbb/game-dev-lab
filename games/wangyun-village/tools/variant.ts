import { FILES, type GameData } from '../src/data/schema.ts';
import { Bindings } from '../src/data/bindings.ts';
import { storyLinks } from './story-links.ts';
import { verifyWorld } from './verify-world.ts';
import { verifyBindings } from './verify-bindings.ts';

// Explicit, offline composition. No variant loader or test scripts enter the runtime.
export function variant(base: GameData, root: string, change: (draft: GameData) => void) {
  const d = structuredClone(base);
  change(d);
  d.bindings = Bindings.parse(d.bindings);
  for (const k of ['quests','events','shops','npcs','items','enemies','skills','moves','endings'] as const) {
    Object.assign(d, { [k]: FILES[k].parse(d[k]) });
  }
  for (const id of Object.keys(d.zones)) d.zones[id] = FILES.zone.parse(d.zones[id]);
  for (const id of Object.keys(d.dialogues)) d.dialogues[id] = FILES.dialogue.parse(d.dialogues[id]);
  if (new Set(d.events.map(e => e.id)).size !== d.events.length) throw Error('重複事件');
  verifyBindings(d, root);
  const { errors } = storyLinks(d);
  if (errors.length) throw Error(errors.join('\n'));
  verifyWorld(d);
  return d;
}
