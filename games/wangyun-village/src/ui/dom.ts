import ICONS from './icons.json';
type Kid = Node | string | null | undefined | false;
/** h('div.cls#id', {attrs/on*}, ...子節點) */
export function h<K extends keyof HTMLElementTagNameMap = 'div'>(sel: string, a?: Record<string, unknown> | null, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const [tag, ...cls] = sel.split('.'), e = document.createElement(tag || 'div'); if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(a ?? {})) if (v === undefined || v === false || v === null) continue; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v as EventListener); else if (k === 'style') e.style.cssText = v as string; else if (k === 'html') e.innerHTML = v as string; else e.setAttribute(k, v === true ? '' : String(v));
  e.append(...kids.filter((x): x is Node | string => x !== null && x !== undefined && x !== false)); return e as HTMLElementTagNameMap[K];
}
export function icon(n: string, cls = ''): HTMLElement { const i = Math.max(0, ICONS.names.indexOf(n)), x = i % ICONS.cols, y = Math.floor(i / ICONS.cols); return h('i.ic' + (cls ? '.' + cls : ''), { style: `background-position:${(x / (ICONS.cols - 1)) * 100}% ${(y / (ICONS.rows - 1)) * 100}%`, 'aria-hidden': 'true' }); }
/** 斷行先挑句讀，再挑詞界：一句一個行內塊，詞不拆開，標點黏著前一個詞。 */
const seg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter('zh-Hant', { granularity: 'word' }) : null;
const KEEP = /^(石獅子|小石獅|小豆子|王大娘|顧長亭|陸聽雪|許掌櫃|老農|望雲村|石匠村|灶婆婆|老石頭|開眼鑿|貨郎|唐七|柳遲|阿蘅|沈雲歸|藏聲劍塚|問鞘山道)/;
export function words(t: string): Node[] { const out: string[] = []; for (let i = 0; i < t.length;) { const k = KEEP.exec(t.slice(i))?.[0]; let w = k ?? t[i]!; if (!k && seg) { for (const q of seg.segment(t.slice(i))) { w = q.segment; break; } } i += w.length; if (/^[，。、；：！？」』）…—・]+$/.test(w) && out.length) out[out.length - 1] += w; else if (out.length && /[「『（]$/.test(out[out.length - 1]!)) out[out.length - 1] += w; else out.push(w); } const cl: HTMLElement[] = []; let c = h('i'); for (const w of out) { c.append(w.length > 1 && w.length < 9 ? h('span', null, w) : document.createTextNode(w)); if (/[，。；：！？」』）…]$/.test(w)) { cl.push(c); c = h('i'); } } if (c.childNodes.length) cl.push(c); return cl; }
export const key = (s: string) => h('span.key', null, s);
export const wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms));
/** 方向鍵與手把在可選元素之間移動：依畫面位置挑最近的。 */
export function spatial(root: HTMLElement, cur: HTMLElement | null, dir: 'up' | 'down' | 'left' | 'right'): HTMLElement | null {
  const all = [...root.querySelectorAll<HTMLElement>('.nav')].filter(e => e.offsetParent !== null && !(e as HTMLButtonElement).disabled); if (!all.length) return null; if (!cur || !all.includes(cur)) return all[0]!; const c = cur.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2; let best: HTMLElement | null = null, bs = 1e9;
  for (const e of all) { if (e === cur) continue; const r = e.getBoundingClientRect(), dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy, f = dir === 'up' ? -dy : dir === 'down' ? dy : dir === 'left' ? -dx : dx, s = Math.abs(dir === 'up' || dir === 'down' ? dx : dy); if (f < 3) continue; const v = f + s * 2.4; if (v < bs) { bs = v; best = e; } } return best;
}
