// 時辰與天氣。clock 單位是「遊戲分鐘」，第 1 日 00:00 = 0。
import { hash01 } from './rng.ts';

export const DAY = 1440;
export const START_CLOCK = 5 * 60 + 40; // 第 1 日 卯時
/** 真實 1 秒 = 遊戲 1 分鐘：一日 24 分鐘，一輪遊玩約經歷兩日。 */
export const MINUTES_PER_SECOND = 1;
/** 命令日誌以這個粒度推進時間，表現層在其間插值。 */
export const TIME_STEP = 10;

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

/** 天氣是日期的純函數，不必入存檔。第 1 日固定午後落雨，讓玩家看得到村民避雨。 */
export function rainWindow(day: number): [number, number] | null {
  if (day === 1) return [13 * 60 + 30, 15 * 60 + 30];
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
