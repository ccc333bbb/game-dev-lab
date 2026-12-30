// 模擬用隨機數。狀態只有一個 u32，直接入存檔，讀檔即還原，不必重放呼叫次數。
export interface RngState { s: number }

export function nextRandom(r: RngState): number {
  r.s = (r.s + 0x6d2b79f5) >>> 0;
  let t = r.s;
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
export const randInt = (r: RngState, n: number) => Math.floor(nextRandom(r) * n);

/** 無狀態雜湊噪聲：同樣輸入永遠同樣輸出，給天氣與外觀用。 */
export function hash01(...n: number[]): number {
  let h = 2166136261;
  for (const v of n) { h ^= Math.floor(v * 1000) | 0; h = Math.imul(h, 16777619); h ^= h >>> 13; }
  h = Math.imul(h ^ (h >>> 16), 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
