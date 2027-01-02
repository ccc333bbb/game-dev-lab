import { z } from 'zod';

const id = z.string().regex(/^[a-z][a-z0-9_]*$/);
const hook = { event: id, flag: id };
export const Bindings = z.strictObject({
  revision: z.number().int().positive(),
  // Independent games opt in. Omitted for the original village and its existing saves.
  start: z.strictObject({
    id, name: z.string().trim().min(1), zone: id, spawn: id, hand: id, skill: id,
  }).optional(),
  migrations: z.record(z.string().regex(/^\d+$/), z.strictObject({
    stages: z.record(z.string().regex(/^[a-z0-9_]+:[a-z0-9_]+$/), z.tuple([id, id])).default({}),
    events: z.record(id, id).default({}),
    zones: z.record(id, z.tuple([id, id])).default({}),
    actors: z.record(id, id).default({}),
    items: z.record(id, id).optional(),
    skills: z.record(id, id).optional(),
    shops: z.record(id, id).optional(),
    pickups: z.record(id, id).optional(),
    foes: z.record(id, id).optional(),
    enemyKinds: z.record(id, id).optional(),
  })).default({}),
  actors: z.record(id, z.strictObject({
    model: id,
    voice: z.tuple([id, z.number().positive(), z.number().positive()]),
    guardian: id.optional(),
  })),
  training: z.strictObject({
    quest: id, stage: id, tutorial: id, done: id, hint: z.string().min(1), guide: z.string(), clue: z.string(),
    steps: z.array(z.union([
      z.strictObject({ ...hook, move: id }),
      z.strictObject({ ...hook, scale: z.enum(['atk', 'ling']) }),
    ])).min(1),
  }),
  duels: z.record(id, z.strictObject({
    threshold: z.number().positive().lt(1), victory: id.optional(), yieldEvent: id,
  })),
  aftermath: z.record(id, z.strictObject({ npc: id, zone: id, delay: z.number().int().nonnegative() })),
});
export type Bindings = z.infer<typeof Bindings>;
