// 時辰與天氣。clock 單位是「遊戲分鐘」，第 1 日 00:00 = 0。
import { hash01 } from './rng.ts';

export const DAY = 1440;
export const START_CLOCK = 5 * 60 + 40; // 第 1 日 卯時
/** 時鐘走多快（遊戲分鐘／真實秒），從左邊的時刻起算。白天放慢，夜裡加快：
 *  卯時到黃昏約 48 分鐘，入夜到天亮約 16 分鐘，一日約 64 分鐘；一輪遊玩差不多就是一個白天。 */
export const PACE: readonly (readonly [from: number, rate: number])[] = [[0, 0.6], [5 * 60, 0.3], [19 * 60 + 15, 0.6]];
/** 命令日誌每次推進幾個遊戲分鐘（白天約 10 秒一筆），表現層在其間插值。 */
export const TIME_STEP = 3;
const SPAN = PACE.map(([from, rate], i) => ({ from, rate, sec: 0, to: PACE[i + 1]?.[0] ?? DAY })); let sum = 0; for (const p of SPAN) { p.sec = sum; sum += (p.to - p.from) / p.rate; }
/** 走完一日要幾秒。 */
export const DAY_SECONDS = sum;
/** 時鐘與真實秒數互換。村民走路、日照插值都經過這裡：時鐘快慢可以改，人走路的速度不變。 */
export function secondsAt(clock: number): number { const d = Math.floor(clock / DAY), t = clock - d * DAY, p = SPAN.findLast(q => t >= q.from)!; return d * DAY_SECONDS + p.sec + (t - p.from) / p.rate; }
export function clockAt(sec: number): number { const d = Math.floor(sec / DAY_SECONDS), t = sec - d * DAY_SECONDS, p = SPAN.findLast(q => t >= q.sec)!; return d * DAY + p.from + (t - p.sec) * p.rate; }
/** 從某個時刻起，過了幾秒之後是什麼時刻。 */
export const advance = (clock: number, sec: number) => clockAt(secondsAt(clock) + sec);
/** 兩個時刻之間隔了幾秒。 */
export const secondsBetween = (a: number, b: number) => secondsAt(b) - secondsAt(a);

export const toMin = (s: string) => { const [h, m] = s.split(':').map(Number); return h! * 60 + m!; };
export const timeOfDay = (clock: number) => ((clock % DAY) + DAY) % DAY;
export const dayOf = (clock: number) => Math.floor(clock / DAY) + 1;
export function inWindow(tod: number, from: string, to: string): boolean {
  const a = toMin(from), b = toMin(to);
  return a <= b ? tod >= a && tod < b : tod >= a || tod < b;
}
const BRANCH = '子丑寅卯辰巳午未申酉戌亥';
const KE = ['初', '一刻', '二刻', '三刻', '正', '正一刻', '正二刻', '正三刻'];
export function shichen(clock: number): string {
  const t = (timeOfDay(clock) + 60) % DAY;
  const i = Math.floor(t / 120);
  return `${BRANCH[i]}時${KE[Math.floor((t % 120) / 15)]}`;
}
export type Phase = 'dawn' | 'day' | 'dusk' | 'night';
export function phaseOf(clock: number): Phase {
  const t = timeOfDay(clock) / 60;
  return t >= 5 && t < 8.5 ? 'dawn' : t >= 8.5 && t < 16.5 ? 'day' : t >= 16.5 && t < 19.25 ? 'dusk' : 'night';
}

/** 天氣是日期的純函數，不必入存檔。第 1 日固定上午落雨（開場約 11 分鐘後、下 5 分鐘），正在村裡走動的玩家看得到村民避雨。 */
export function rainWindow(day: number): [number, number] | null {
  if (day === 1) return [9 * 60, 10 * 60 + 30];
  if (hash01(day, 7) > 0.45) return null;
  const start = 8 * 60 + Math.floor(hash01(day, 11) * 9) * 60;
  return [start, start + 90 + Math.floor(hash01(day, 13) * 4) * 30];
}
export function isRaining(clock: number): boolean {
  const w = rainWindow(dayOf(clock)); const t = timeOfDay(clock);
  return !!w && t >= w[0] && t < w[1];
}
/** 0..1 的雨勢，頭尾各 20 分鐘漸變，給表現層用。 */
export function rainAmount(clock: number): number {
  const w = rainWindow(dayOf(clock)); if (!w) return 0;
  const t = timeOfDay(clock);
  return Math.max(0, Math.min(1, (t - w[0]) / 20, (w[1] - t) / 20));
}
