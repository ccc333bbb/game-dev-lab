import type { GameData, Slot } from '../data/schema.ts';
import { START_CLOCK } from './clock.ts';

export interface EnemyRecord { hp?: number; pos?: [number, number]; deadAt?: number }
export interface GameState {
  tick: number;                 // 已執行命令數
  clock: number;                // 遊戲分鐘
  playSeconds: number;
  zone: string;
  pos: [number, number];
  face: number;
  hp: number; mp: number;
  level: number; xp: number; insight: number;       // 領悟點
  gold: number;
  inventory: Record<string, number>;
  aidHerbs?: number;                // 倒下時補到兩株的救急藥，不能折現
  equipment: Record<Slot, string | null>;
  refine: Record<string, number>;                    // 裝備淬鍊等級
  skills: Record<string, number>;                    // 已習得劍意 → 階數（1 起）
  activeSkill: string;
  vars: { u: Record<string, Scalar>; npc: Record<string, Scalar>; global: Record<string, Scalar> };
  quests: Record<string, string>;
  fired: string[];                                   // 已觸發的一次性事件（v13 讀檔後遺失，現在是狀態的一部分）
  looted: Record<string, number>;                    // 拾取物 → 拾取時刻
  slain: Record<string, number>;                     // 敵種 → 擊倒數
  enemies: Record<string, EnemyRecord>;              // 出生點 id → 狀態
  shopSold: Record<string, number>;                  // `${shop}:${item}` → 已買數量
  chronicle: { clock: number; text: string }[];
  deaths: number;
  rng: { s: number };
}
export type Scalar = number | string | boolean;

export function initialState(seed: number, data?: GameData): GameState {
  const state: GameState = {
    tick: 0, clock: START_CLOCK, playSeconds: 0,
    zone: 'village', pos: [34.5, -0.2], face: -Math.PI / 2,
    hp: 160, mp: 60, level: 1, xp: 0, insight: 0,
    gold: 20,
    inventory: { herb: 2, qingfeng: 1, zhuzan: 1, qinglv: 1, mangxie: 1 },
    equipment: { hand: 'qingfeng', head: 'zhuzan', back: null, body: 'qinglv', feet: 'mangxie', acc: null },
    refine: {},
    skills: { liuguang: 1 }, activeSkill: 'liuguang',
    vars: { u: {}, npc: {}, global: {} },
    quests: {}, fired: [], looted: {}, slain: {}, enemies: {}, shopSold: {}, chronicle: [], deaths: 0,
    rng: { s: seed >>> 0 },
  };
  const start = data?.bindings.start;
  if (start) {
    const gate = data?.zones[start.zone]?.spawns[start.spawn];
    if (!gate) throw Error(`出生點不存在 ${start.zone}:${start.spawn}`);
    state.zone = start.zone;
    state.pos = [...gate.pos];
    state.face = gate.face;
    state.inventory = { herb: 2, [start.hand]: 1 };
    state.equipment = { hand: start.hand, head: null, back: null, body: null, feet: null, acc: null };
    state.skills = { [start.skill]: 1 };
    state.activeSkill = start.skill;
  }
  return state;
}

/** 鍵順序無關的正規化序列化，保證存檔經 JSON 往返後雜湊不變。 */
export function canonical(v: unknown): string {
  if (v === null || typeof v !== 'object') return typeof v === 'number' ? String(Math.round(v * 1e4) / 1e4) : JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return '[' + v.map(canonical).join(',') + ']';
  const o = v as Record<string, unknown>;
  return '{' + Object.keys(o).filter(k => o[k] !== undefined).sort().map(k => k + ':' + canonical(o[k])).join(',') + '}';
}
export function stateHash(s: GameState): string {
  const str = canonical(s);
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, '0');
}
