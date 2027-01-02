import type { GameData } from '../src/data/schema.ts';
import type { Signal } from '../src/sim/dsl.ts';

// Coverage requires a successful trace to a terminal stage, not merely a reference in a file.
export function routeCoverage(data: GameData, traces: Signal[][]) {
  const witnessed = new Set<string>(), endings = new Set<string>();
  const stages = Object.entries(data.quests).flatMap(([q, def]) => Object.keys(def.stages).map(s => q + ':' + s));
  for (const signals of traces) {
    const paths = new Map<string, string[]>();
    for (const e of signals) {
      if (e.type === 'quest') {
        const path = paths.get(e.quest) ?? [];
        path.push(e.stage);
        paths.set(e.quest, path);
      }
    }
    for (const [q, path] of paths) {
      if (!data.quests[q]?.stages[path.at(-1)!]?.end) continue;
      for (const stage of path) witnessed.add(q + ':' + stage);
    }
    for (const e of signals) if (e.type === 'signal' && e.name === 'ending' && e.arg) endings.add(e.arg);
  }
  return { missing: stages.filter(s => !witnessed.has(s)), count: witnessed.size, endings: [...endings].sort() };
}
