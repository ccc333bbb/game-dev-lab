// 血條、真氣條、架勢條共用：一層實際值，一層慢慢追上的殘影。
import { h } from './dom.ts';

export interface Bar { el: HTMLElement; lag: HTMLElement; fil: HTMLElement; num: HTMLElement; v: number; l: number }
export function bar(cls: string): Bar { const lag = h('i'), fil = h('i'), num = h('span.num.shadow'); return { el: h('div.row' + cls, null, h('div.bk.msk.m-bar'), h('div.lag.msk.m-bar', null, lag), h('div.fil.msk.m-bar', null, fil), num), lag, fil, num, v: 1, l: 1 }; }
export function setBar(b: { lag: HTMLElement; fil: HTMLElement; v: number; l: number }, v: number, dt: number) { b.v = Math.max(0, Math.min(1, v)); b.l = b.l < b.v ? b.v : Math.max(b.v, b.l - dt * 0.55); b.fil.style.transform = `scaleX(${b.v.toFixed(3)})`; b.lag.style.transform = `scaleX(${b.l.toFixed(3)})`; }
/** 內容真的變了才動 DOM。 */
export function txt(e: HTMLElement, s: string) { if (e.textContent !== s) e.textContent = s; }
