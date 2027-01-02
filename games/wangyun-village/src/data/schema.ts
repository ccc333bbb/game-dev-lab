// 資料檔 schema：data/*.yaml 的唯一形狀定義。
// 建置與測試時驗證（vite 外掛 tools/yaml-data.ts），執行期只用型別，不把 zod 打進遊戲。
import { z } from 'zod';

const id = z.string().regex(/^[a-z0-9_]+$/, 'id 只能用小寫英數與底線');
const vec2 = z.tuple([z.number(), z.number()]);
const hhmm = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const variable = z.string().regex(/^(u|npc|global)\.[a-z0-9_]+$/);

// ---------- 條件 / 效果 DSL ----------
export type Condition =
  | { and: Condition[] } | { or: Condition[] } | { not: Condition }
  | { has_item: string; count?: number }
  | { quest: string; stage: string | string[] }
  | { gold_gte: number } | { level_gte: number }
  | { var: string; op?: '==' | '!=' | '>=' | '<=' | '>' | '<'; value: number | string | boolean }
  | { time: [string, string] } | { raining: boolean } | { zone: string }
  | { skill: string } | { equipped: string } | { slain: string; count?: number } | { looted: string };

export const Condition: z.ZodType<Condition> = z.lazy(() => z.union([
  z.strictObject({ and: z.array(Condition) }),
  z.strictObject({ or: z.array(Condition) }),
  z.strictObject({ not: Condition }),
  z.strictObject({ has_item: id, count: z.number().int().positive().optional() }),
  z.strictObject({ quest: id, stage: z.union([id, z.array(id).min(1)]) }),
  z.strictObject({ gold_gte: z.number() }),
  z.strictObject({ level_gte: z.number() }),
  z.strictObject({
    var: variable,
    op: z.enum(['==', '!=', '>=', '<=', '>', '<']).optional(),
    value: z.union([z.number(), z.string(), z.boolean()]),
  }),
  z.strictObject({ time: z.tuple([hhmm, hhmm]) }),
  z.strictObject({ raining: z.boolean() }),
  z.strictObject({ zone: id }),
  z.strictObject({ skill: id }),
  z.strictObject({ equipped: id }),
  z.strictObject({ slain: id, count: z.number().int().positive().optional() }),
  z.strictObject({ looted: id }),
]));

export const Effect = z.union([
  z.strictObject({ set_var: variable, value: z.union([z.number(), z.string(), z.boolean()]) }),
  z.strictObject({ inc_var: variable, by: z.number() }),
  z.strictObject({ add_item: id, count: z.number().int().positive().optional() }),
  z.strictObject({ remove_item: id, count: z.number().int().positive().optional() }),
  z.strictObject({ equip: id }),
  z.strictObject({ quest_stage: z.tuple([id, id]) }),
  z.strictObject({ gold: z.number() }),
  z.strictObject({ hp: z.number() }),
  z.strictObject({ mp: z.number() }),
  z.strictObject({ full_restore: z.literal(true) }),
  z.strictObject({ xp: z.number().positive() }),
  z.strictObject({ learn_skill: id }),
  z.strictObject({ refine: id, by: z.number().int().positive() }),
  z.strictObject({ message: z.string() }),
  z.strictObject({ chronicle: z.string() }),
  z.strictObject({ fire_event: id }),
  z.strictObject({ wait_until: hhmm }),
  z.strictObject({ pass_minutes: z.number().positive() }),
  z.strictObject({ teleport: z.strictObject({ zone: id, spawn: id }) }),
  // 只給表現層的信號，不改狀態
  z.strictObject({ signal: z.enum(['shop', 'cutscene', 'duel', 'ending', 'tutorial', 'refine', 'journal']), arg: z.string().optional() }),
]);
export type Effect = z.infer<typeof Effect>;

// ---------- 物品 ----------
export const Slot = z.enum(['hand', 'head', 'back', 'body', 'feet', 'acc']);
export type Slot = z.infer<typeof Slot>;
export const StatKey = z.enum(['atk', 'def', 'ling', 'spd', 'luck', 'hp', 'mp', 'poise']);
export type StatKey = z.infer<typeof StatKey>;
export const Item = z.strictObject({
  name: z.string(),
  kind: z.enum(['consumable', 'material', 'quest', 'equip']),
  desc: z.string(),
  icon: z.string(),
  price: z.number().int().nonnegative().optional(),
  sell: z.number().int().nonnegative().optional(),
  heal: z.number().optional(),
  mp: z.number().optional(),
  slot: Slot.optional(),
  stats: z.partialRecord(StatKey, z.number()).optional(),
  tier: z.enum(['fan', 'liang', 'zhen']).optional(), // 凡品 / 良品 / 珍品
}).superRefine((v, ctx) => {
  if (v.kind === 'equip' && !v.slot) ctx.addIssue('裝備必須有 slot');
  if (v.kind === 'consumable' && !v.heal && !v.mp) ctx.addIssue('消耗品必須有 heal 或 mp');
});
export type Item = z.infer<typeof Item>;

// ---------- 招式 ----------
// 時間單位：60Hz 幀。前搖 startup → 判定 active → 收招 recovery。
export const HitShape = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('arc'), reach: z.number(), arc: z.number() }),              // 扇形（度）
  z.strictObject({ type: z.literal('line'), reach: z.number(), width: z.number() }),            // 直線
  z.strictObject({ type: z.literal('circle'), radius: z.number(), offset: z.number() }),        // 身前圓
  z.strictObject({ type: z.literal('projectile'), speed: z.number(), radius: z.number(), life: z.number(), count: z.number().int().optional(), spread: z.number().optional() }),
  z.strictObject({ type: z.literal('zone'), radius: z.number(), offset: z.number(), life: z.number(), every: z.number() }), // 留在地上的區域
]);
export type HitShape = z.infer<typeof HitShape>;
export const Move = z.strictObject({
  name: z.string(),
  startup: z.number().int().nonnegative(),
  active: z.number().int().positive(),
  recovery: z.number().int().nonnegative(),
  power: z.number().nonnegative(),                          // 傷害倍率
  scale: z.enum(['atk', 'ling']).default('atk'),
  poise: z.number().nonnegative(),                          // 削韌
  knockback: z.number().default(0),                         // 米
  hitstop: z.number().int().default(3),                     // 頓幀
  stun: z.number().int().default(16),                       // 命中硬直
  lunge: z.number().default(0),                             // 判定結束前向前位移（米）
  track: z.number().default(0),                             // 前搖期間轉向速度（弧度/秒）
  shape: HitShape,
  hits: z.number().int().positive().default(1),
  // 收招第幾幀起可取消成哪些動作（從 recovery 起算）
  cancel: z.partialRecord(z.enum(['light', 'heavy', 'dodge', 'guard', 'skill', 'move']), z.number().int().nonnegative()).default({}),
  iframes: z.tuple([z.number().int(), z.number().int()]).optional(),
  armor: z.boolean().default(false),                        // 霸體
  guardable: z.boolean().default(true),
  parryable: z.boolean().default(true),
  telegraph: z.enum(['none', 'arc', 'line', 'circle', 'red']).default('none'),
  anim: z.string(),
  sfx: z.string().optional(),
  vfx: z.string().optional(),
  next: id.optional(),                                      // 連段下一式
});
export type Move = z.infer<typeof Move>;

// ---------- 劍意 ----------
export const Skill = z.strictObject({
  name: z.string(),
  element: z.enum(['wind', 'fire', 'water', 'thunder']),
  move: id,
  mp: z.number().int().positive(),
  cooldown: z.number().positive(),        // 秒
  role: z.string(),                       // 一句話說明用途
  desc: z.string(),
  ranks: z.array(z.strictObject({ desc: z.string(), cost: z.number().int(), mods: z.record(z.string(), z.number()) })).max(3),
});
export type Skill = z.infer<typeof Skill>;

// ---------- 敵人 ----------
export const Enemy = z.strictObject({
  name: z.string(),
  model: z.string(),
  hp: z.number().positive(),
  atk: z.number(),
  def: z.number(),
  poise: z.number().positive(),            // 架勢上限，歸零即破勢
  poiseRegen: z.number(),                  // 每秒恢復
  speed: z.number(),
  run: z.number(),
  radius: z.number(),
  aggro: z.number(),
  leash: z.number(),
  guts: z.number().int().default(4),       // 連吃幾下硬直後霸體還手
  xp: z.number().int(),
  gold: z.tuple([z.number().int(), z.number().int()]).optional(),
  drops: z.array(z.strictObject({ item: id, chance: z.number().min(0).max(1) })).default([]),
  brain: z.enum(['wolf', 'boar', 'blade', 'archer', 'wraith', 'duelist', 'guardian', 'dummy']),
  moves: z.record(z.string(), id),         // 角色化招式槽 → 招式 id
  phases: z.array(z.strictObject({ below: z.number(), moves: z.record(z.string(), id), line: z.string().optional() })).default([]),
  boss: z.boolean().default(false),
  lore: z.string(),
});
export type Enemy = z.infer<typeof Enemy>;

// ---------- 任務 ----------
export const Quest = z.strictObject({
  name: z.string(),
  main: z.boolean().default(false),
  giver: z.string(),
  summary: z.string(),
  // at：地圖上蓋朱印的去處（村民、出入口、查看點或地點）；[去處, 變數] 表示變數成立後就不再標
  // 五態：inactive（隱含）/ 進行中的各步 / complete / failed / obsolete
  stages: z.record(id, z.strictObject({ text: z.string(), hint: z.string().optional(), at: z.array(z.union([id, z.tuple([id, variable])])).default([]), end: z.enum(['complete', 'failed', 'obsolete']).optional() })),
});
export type Quest = z.infer<typeof Quest>;

// ---------- 對話 ----------
export const DialogueCue = z.enum(['call', 'gust', 'return', 'strike', 'echo', 'reply']);
export type DialogueCue = z.infer<typeof DialogueCue>;
export const DialogueNode = z.strictObject({
  speaker: z.string().optional(),          // 省略 = 對話者；'—' = 旁白
  lines: z.array(z.string()).min(1),
  // 第一句索引為 0。聲音和字幕一起翻頁，不靠推算玩家閱讀速度。
  cues: z.array(DialogueCue.nullable()).optional(),
  back: z.boolean().optional(),            // 開頭的旁白說完、真的開口之前，人不轉過來
  onEnter: z.array(Effect).optional(),
  options: z.array(z.strictObject({
    id: id.optional(),  // 長期保存的選項以節點內穩定 ID 重播。
    label: z.string(),
    when: Condition.optional(),
    effects: z.array(Effect).optional(),
    gamble: z.strictObject({ chance: z.number(), win: z.array(Effect), lose: z.array(Effect), winNext: id, loseNext: id }).optional(),
    next: id.optional(),
    ink: z.enum(['red', 'plain']).optional(), // 朱筆＝有後果的選擇
  })).optional(),
  next: id.optional(),
}).refine(n => !n.cues || n.cues.length <= n.lines.length, '音效標到台詞之外');
export type DialogueNode = z.infer<typeof DialogueNode>;
export const DialogueFile = z.strictObject({
  entries: z.array(z.strictObject({ when: Condition.optional(), node: id })).min(1), // 由上往下第一個成立者
  nodes: z.record(id, DialogueNode),
});
export type DialogueFile = z.infer<typeof DialogueFile>;

// ---------- 村民 ----------
export const Npc = z.strictObject({
  name: z.string(),
  title: z.string().optional(),
  dialogue: id.optional(),
  look: z.record(z.string(), z.any()),
  speed: z.number().positive(),
  /** 路過時說的一句；must 是有事要告訴玩家，先說這句。 */
  barks: z.array(z.strictObject({ when: Condition.optional(), must: z.boolean().optional(), text: z.string() })).default([]),
  schedule: z.array(z.strictObject({ at: hhmm, place: id, act: z.string() })).min(1),
  rain: z.strictObject({ place: id, act: z.string() }).optional(),   // 下雨時改去哪
  when: Condition.optional(),                                       // 不成立則不在場
  overrides: z.array(z.strictObject({ when: Condition, place: id, act: z.string() })).default([]),
});
export type Npc = z.infer<typeof Npc>;

// ---------- 事件 ----------
export const GameEvent = z.strictObject({
  id, on: id.refine(s => !s.startsWith('hour_') || /^hour_([01]\d|2[0-3])$/.test(s), '整點事件限 hour_00 至 hour_23'), when: Condition.optional(),
  once: z.boolean().default(false), priority: z.number().default(0),
  effects: z.array(Effect),
});
export type GameEvent = z.infer<typeof GameEvent>;

export const Shop = z.strictObject({
  name: z.string(), keeper: id,
  stock: z.array(z.strictObject({ item: id, count: z.number().int().positive(), when: Condition.optional() })),
});
export type Shop = z.infer<typeof Shop>;

// ---------- 結局 ----------
/** 結局頁上的人物：站位、朝向、動作，走動的附速度。 */
export const Figure = z.strictObject({ who: id, at: z.tuple([z.number(), z.number()]), face: z.number(), act: z.string().default('idle'), go: z.tuple([z.number(), z.number()]).optional(), up: z.number().optional() });
export type Figure = z.infer<typeof Figure>;
/** 只在這一頁出現的道具；kite 會飛（go 是速度）。 */
export const StageProp = z.strictObject({ k: z.string(), x: z.number(), z: z.number(), y: z.number().optional(), rot: z.number().optional(), s: z.number().optional(), t: z.string().optional(), go: z.tuple([z.number(), z.number()]).optional() });
export type StageProp = z.infer<typeof StageProp>;
export const Ending = z.strictObject({ name: z.string(), pages: z.array(z.strictObject({ scene: z.string(), cue: z.enum(['call', 'wood', 'reply', 'both']).optional(), when: Condition.optional(), text: z.string().min(1), cast: z.array(Figure).optional(), props: z.array(StageProp).optional(), clear: z.boolean().optional(), broken: z.boolean().optional() })) });
export type Ending = z.infer<typeof Ending>;

// ---------- 區域 ----------
export const Collider = z.union([
  z.strictObject({ box: z.tuple([z.number(), z.number(), z.number(), z.number()]), rot: z.number().optional(), h: z.number().optional(), wall: z.boolean().optional() }), // cx cz w d；wall 是鏡頭穿不過的實牆
  z.strictObject({ circle: z.tuple([z.number(), z.number(), z.number()]), h: z.number().optional(), wall: z.boolean().optional() }),
]);
export type Collider = z.infer<typeof Collider>;
export const Zone = z.strictObject({
  name: z.string(),
  kind: z.enum(['village', 'trail', 'arena', 'mason', 'interior']),
  sub: z.string().optional(),
  bounds: z.tuple([z.number(), z.number(), z.number(), z.number()]), // x0 z0 x1 z1
  size: z.tuple([z.number(), z.number()]).optional(),
  music: z.string(),
  ambience: z.string(),
  surface: z.string(),
  spawns: z.record(id, z.strictObject({ pos: vec2, face: z.number() })),
  places: z.record(id, z.strictObject({ pos: vec2, face: z.number().default(0), y: z.number().optional(), seat: z.boolean().optional() })).default({}),
  links: z.array(z.tuple([id, id])).default([]),            // 路網（給村民走）
  portals: z.array(z.strictObject({ id, pos: vec2, r: z.number(), /** 提示寫成「動詞　去處」 */ verb: z.string().default('進入'), label: z.string(), to: z.tuple([id, id]), auto: z.boolean().default(false), /** 橫在路上的出入口：從 pos 往兩邊各伸這麼多，走近這條線就算到了，貼著路邊也繞不過去 */ span: vec2.optional(), /** 門洞或樓梯：朝這個方向（弧度，0 為南）走進去就過去，不必按鍵 */ into: z.number().optional(), when: Condition.optional(), locked: z.string().optional(), /** 還過不去時擋在路上的霧牆：中心 x、z、寬，以及路往哪個方向去（弧度，0 為南） */ veil: z.tuple([z.number(), z.number(), z.number(), z.number()]).optional() })).default([]),
  colliders: z.array(Collider).default([]),
  enemies: z.array(z.strictObject({ id, kind: id, pos: vec2, face: z.number().default(0), when: Condition.optional(), respawn: z.number().optional(), group: z.string().optional() })).default([]),
  pickups: z.array(z.strictObject({ id, pos: vec2, label: z.string(), look: z.string(), effects: z.array(Effect), when: Condition.optional(), respawnHours: z.number().optional() })).default([]),
  inspects: z.array(z.strictObject({ id, pos: vec2, r: z.number().default(1.6), label: z.string(), verb: z.string().default('察看'), dialogue: id, when: Condition.optional() })).default([]),
  seal: z.strictObject({ x: vec2, z: z.number(), when: Condition }).optional(), // 進到裡面後封住的退路（頭目戰）：x 兩端、z 位置
  shots: z.record(z.string(), z.strictObject({ eye: z.tuple([z.number(), z.number(), z.number()]), look: z.tuple([z.number(), z.number(), z.number()]), fov: z.number().optional(), player: z.tuple([z.number(), z.number(), z.number()]).optional() })).default({}),
  layout: z.record(z.string(), z.any()).default({}),        // 建築/道具擺放，渲染層與碰撞層共用
});
export type Zone = z.infer<typeof Zone>;

export const FILES = {
  items: z.record(id, Item),
  moves: z.record(id, Move),
  skills: z.record(id, Skill),
  enemies: z.record(id, Enemy),
  quests: z.record(id, Quest),
  npcs: z.record(id, Npc),
  events: z.array(GameEvent),
  shops: z.record(id, Shop),
  endings: z.record(id, Ending),
  dialogue: DialogueFile,
  zone: Zone,
} as const;

export interface GameData {
  bindings: import('./bindings.ts').Bindings;
  items: Record<string, Item>; moves: Record<string, Move>; skills: Record<string, Skill>;
  enemies: Record<string, Enemy>; quests: Record<string, Quest>; npcs: Record<string, Npc>;
  events: GameEvent[]; shops: Record<string, Shop>; endings: Record<string, Ending>;
  dialogues: Record<string, DialogueFile>; zones: Record<string, Zone>;
}
