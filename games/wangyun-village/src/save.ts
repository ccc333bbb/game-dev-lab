// 存檔欄位：localStorage。0 為自動存檔，1–3 為手動。內容是核心給的快照＋日誌，不另存任何狀態。
import type { SaveData } from './sim/core.ts';
const KEY = 'wangyun.save.', OPT = 'wangyun.options';
export interface Options { tier: 'auto' | 'low' | 'mid' | 'high'; master: number; music: number; sfx: number; speech: boolean; shake: number; flash: number; sens: number; invert: boolean; autoCam: boolean; easy: boolean; bigText: boolean }
export const DEFAULTS: Options = { tier: 'auto', master: 0.8, music: 0.6, sfx: 0.8, speech: true, shake: 1, flash: 1, sens: 1, invert: false, autoCam: true, easy: false, bigText: false };
const store = (): Storage | null => { try { return window.localStorage; } catch { return null; } };
export function readSlot(i: number): SaveData | null {
  try {
    const s = store()?.getItem(KEY + i);
    const save = s ? JSON.parse(s) as SaveData : null;
    return save?.meta && Number.isSafeInteger(save.meta.seed) && save.snapshot && Number.isFinite(save.snapshot.level)
      && Number.isFinite(save.snapshot.playSeconds) ? save : null;
  } catch { return null; }
}
export function writeSlot(i: number, s: SaveData): boolean { try { s.meta.savedAt = Date.now(); const st = store(); if (!st) return false; st.setItem(KEY + i, JSON.stringify(s)); return true; } catch { return false; } }
export function clearSlot(i: number) { store()?.removeItem(KEY + i); }
export function readOptions(): Options { try { return { ...DEFAULTS, ...(JSON.parse(store()?.getItem(OPT) ?? '{}') as Partial<Options>) }; } catch { return { ...DEFAULTS }; } }
export function writeOptions(o: Options) { try { store()?.setItem(OPT, JSON.stringify(o)); } catch { /* 私密模式：只在本次有效 */ } }
