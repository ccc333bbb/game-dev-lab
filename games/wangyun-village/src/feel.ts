// 一擊的份量。頓幀寫在 moves.yaml（打中時雙方一起停），其餘都在這張表：震動、鏡頭收緊、慢放、四周收暗、配樂與環境音讓開。
// 依 framework/feel-and-camera.md 第二、三、五節：集中＝其他一切退後。輕擊只靠頓幀，越是決定勝負的事收得越緊。
import type { Battle, BattleEvent } from './sim/battle.ts';

export interface Beat {
  /** 震動 0..1；鏡頭照平方算，0.2 幾乎看不出來。 */ shake?: number;
  /** 視野收窄幾度；負的是放寬，給閃避與衝刺的速度感。 */ zoom?: number;
  /** 鏡頭同時往前幾成。 */ near?: number;
  /** 收緊之後停幾秒才放開（真實時間，不受慢放影響）。 */ hold?: number;
  /** 慢放倍率、秒數。 */ slow?: readonly [number, number];
  /** 四周收暗、褪色 0..1。 */ hush?: number;
  /** 配樂與環境音壓低一半，幾秒。 */ duck?: number;
}
export const BEATS = {
  post: { shake: 0.16 }, light: { shake: 0.2 }, heavy: { shake: 0.42, zoom: 3, hold: 0.06 }, hurt: { shake: 0.4 }, wound: { shake: 0.6 }, block: { shake: 0.24 },
  parry: { shake: 0.34, zoom: 5.5, near: 0.05, hold: 0.12, slow: [0.28, 0.2], hush: 0.4, duck: 0.3 }, absorb: { zoom: 4, hold: 0.1, slow: [0.4, 0.14], hush: 0.3 },
  /* 破勢是「現在該打」的訊號；頭目與對決的對手久久才破一次，停得更久 */ break: { shake: 0.4, zoom: 6, near: 0.08, hold: 0.28, slow: [0.3, 0.26], hush: 0.6, duck: 0.45 }, shatter: { shake: 0.45, zoom: 8, near: 0.14, hold: 0.42, slow: [0.25, 0.5], hush: 0.85, duck: 0.8 }, broken: { shake: 0.45, hush: 0.5 },
  fall: { slow: [0.45, 0.14] }, /* 這一架的最後一個 */ last: { zoom: 6, near: 0.08, hold: 0.32, slow: [0.3, 0.42], hush: 0.5, duck: 0.6 }, boss: { zoom: 9, near: 0.16, hold: 0.9, slow: [0.18, 1.1], hush: 1, duck: 1.6 }, yield: { zoom: 7, near: 0.12, hold: 0.4, slow: [0.3, 0.5], hush: 0.7, duck: 0.8 },
  phase: { shake: 0.8, zoom: 6, near: 0.1, hold: 0.5, slow: [0.35, 0.5], hush: 0.9, duck: 1 }, down: { zoom: 5, near: 0.1, hold: 1, slow: [0.3, 1.2], hush: 1, duck: 1.6 }, crash: { shake: 0.7 },
  dodge: { zoom: -4, hold: 0.1 }, rush: { zoom: -6, hold: 0.16 }, sweep: { shake: 0.22 }, fire: { shake: 0.35 }, thunder: { shake: 0.9 },
} as const satisfies Record<string, Beat>;
export type Grade = keyof typeof BEATS;

/** 這件事該有多重。沒有份量的回傳 null。 */
export function gradeOf(e: BattleEvent, b: Pick<Battle, 'find' | 'inCombat' | 'core'>): Grade | null {
  switch (e.type) {
    case 'hit': return b.find(e.id)?.kind === 'dummy' ? 'post' : e.id === 'player' ? (e.heavy || e.crit ? 'wound' : 'hurt') : e.heavy || e.crit ? 'heavy' : 'light';
    case 'break': { if (e.id === 'player') return 'broken'; const d = b.find(e.id)?.def; return d?.boss || d?.brain === 'duelist' ? 'shatter' : 'break'; }
    case 'death': return b.find(e.id)?.def?.boss ? 'boss' : b.inCombat ? 'fall' : 'last';
    case 'swing': { const m = b.core.data.moves[e.move]!, mine = b.find(e.id)?.team === 'player'; return m.vfx === 'wind' ? 'rush' : m.vfx === 'fire' ? 'fire' : m.vfx === 'thunder' && m.shape.type === 'circle' ? 'thunder' : mine && /slash_big|dust/.test(m.vfx ?? '') ? 'sweep' : null; }
    case 'dodge': return e.id === 'player' ? 'dodge' : null;
    case 'yield': case 'duel_lost': return 'yield'; case 'player_down': return 'down';
    case 'block': case 'parry': case 'absorb': case 'phase': case 'crash': return e.type; default: return null;
  }
}
