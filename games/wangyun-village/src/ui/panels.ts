// 面板：裝備（即時 3D 紙娃娃）、行囊、劍意、手札、地圖、存檔、設定、買賣、淬鍊。共用紙框、墨線、印章元件。
import type { GameData, Item, Slot, StatKey } from '../data/schema.ts';
import type { Game } from '../game.ts';
import { han } from '../game.ts';
import { HINT } from '../input.ts';
import type { Options } from '../save.ts';
import { dayOf, shichen } from '../sim/clock.ts';
import { MAX_REFINE, refineCost } from '../sim/core.ts';
import { evalCondition } from '../sim/dsl.ts';
import { deriveStats, type Stats, xpToNext } from '../sim/stats.ts';
import { h, icon, key } from './dom.ts';
import { guide } from './guide.ts';
import { drawMap } from './map.ts';
import type { Ui } from './ui.ts';

export const SLOTS: [Slot, string][] = [['hand', '兵器'], ['head', '頭飾'], ['body', '衣袍'], ['back', '披掛'], ['feet', '鞋履'], ['acc', '佩飾']];
export const STATS: [keyof Stats, string][] = [['atk', '攻擊'], ['def', '防禦'], ['ling', '靈力'], ['spd', '身法'], ['luck', '會心'], ['poise', '架勢'], ['hp', '體力'], ['mp', '真氣']];
const TIER: Record<string, string> = { fan: '凡品', liang: '良品', zhen: '珍品' };
const TABS: [string, string][] = [['gear', '裝備'], ['bag', '行囊'], ['skill', '劍意'], ['journal', '手札'], ['map', '地圖'], ['save', '存檔'], ['opt', '設定']];
const ELEM: Record<string, string> = { wind: '#3f7a63', water: '#38687a', fire: '#a2452a', thunder: '#5b5787' };
const line = () => h('div.ln');
export class Panels {
  el = h('div.menu.hide'); open = false; tab = ''; private sel: Record<string, string> = {}; private arg = ''; private map: HTMLCanvasElement | null = null; private shopMode: 'buy' | 'sell' = 'buy'; private ask = -1;
  constructor(private data: GameData, private ui: Ui) {}
  hide() { this.open = false; this.el.classList.add('hide'); this.el.replaceChildren(); this.tab = ''; this.ask = -1; }
  show(tab: string, g: Game, arg = '') { this.open = true; this.arg = arg; this.tab = tab; this.el.classList.remove('hide'); this.draw(g); }
  cycle(d: number, g: Game) { if (!TABS.some(t => t[0] === this.tab) || g.mode === 'title') return; const i = TABS.findIndex(t => t[0] === this.tab); this.go(TABS[(i + d + TABS.length) % TABS.length]![0], g); }
  private go(t: string, g: Game) { this.tab = t; this.ask = -1; this.ui.resetNav(); g.audio.ui('page'); this.draw(g); }
  tick(_dt: number, g: Game) { if (this.tab === 'gear') g.dir.dollOn = true; }
  redraw(g: Game) { const s = [...this.el.querySelectorAll('.scroll')].map(q => q.scrollTop); this.draw(g); this.el.querySelectorAll('.scroll').forEach((q, i) => { q.scrollTop = s[i] ?? 0; }); }
  private draw(g: Game) {
    const main = TABS.some(t => t[0] === this.tab), title = g.mode === 'title'; g.dir.dollOn = this.tab === 'gear'; this.el.className = 'menu' + (this.tab === 'gear' ? ' doll' : '') + (!main || title ? ' over' : ''); const body = ({ gear: () => this.gear(g), bag: () => this.bag(g), skill: () => this.skill(g), journal: () => this.journal(g), map: () => this.mapp(g), save: () => this.saves(g), opt: () => this.options(g), guide: () => [guide(g.input.device, this.chapter, i => this.read(g, i), g.data.bindings.training.guide)], shop: () => this.shop(g), refine: () => this.refine(g) } as Record<string, () => HTMLElement[]>)[this.tab]!();
    this.el.replaceChildren(h('div.shade'), ...(main && !title ? [h('div.tabs', null, ...TABS.map(([k, n]) => h('button' + (k === this.tab ? '.on' : ''), { onclick: () => this.go(k, g) }, n)))] : []), ...body, h('button.close', { onclick: () => this.ui.exit(), 'aria-label': '關閉' }, '收'));
    for (const q of this.el.querySelectorAll<HTMLElement>('.scroll')) { const box = q.closest<HTMLElement>('.panel'); if (!box || q.scrollHeight < q.clientHeight + 12) continue; const a = q.getBoundingClientRect(), b = box.getBoundingClientRect(), e = h('i.hint', { style: `left:${a.left - b.left - box.clientLeft + a.width / 2}px` }); box.append(e); const f = () => { e.style.opacity = q.scrollTop + q.clientHeight > q.scrollHeight - 12 ? '0' : '.8'; }; q.addEventListener('scroll', f, { passive: true }); f(); } // 還有內容就在底下畫個箭頭
    if (this.tab === 'gear') { const sh = this.el.querySelector<HTMLElement>('.shade')!; sh.style.display = 'block'; sh.style.background = 'none'; let px = 0, on = false; sh.addEventListener('pointerdown', e => { on = true; px = e.clientX; sh.setPointerCapture(e.pointerId); }); sh.addEventListener('pointermove', e => { if (on) { g.dir.doll?.spin((e.clientX - px) * 0.008); px = e.clientX; } }); sh.addEventListener('pointerup', () => { on = false; }); }
  }
  private item(id: string): Item { return this.data.items[id]!; }
  private bonus(it: Item) { return Object.entries(it.stats ?? {}).map(([k, v]) => `${STATS.find(s => s[0] === k)![1]} ${v! > 0 ? '+' : ''}${v}`).join('　'); }
  private effect(it: Item) { return [it.heal ? `體力 +${it.heal}` : '', it.mp ? `真氣 +${it.mp}` : '', it.stats ? this.bonus(it) : ''].filter(Boolean).join('　'); }
  private name(g: Game, id: string) { const r = g.core.state.refine[id] ?? 0; return this.item(id).name + (r ? `・淬${han(r)}` : ''); }
  // ---------- 裝備 ----------
  private gear(g: Game): HTMLElement[] {
    const s = g.core.state, st = g.core.stats, cur = (this.sel.slot ?? 'hand') as Slot, list = Object.keys(s.inventory).filter(i => this.item(i)?.slot === cur && s.inventory[i]! > 0); const cand = this.sel.gear && list.includes(this.sel.gear) ? this.sel.gear : (s.equipment[cur] ?? list[0] ?? null); if (g.dir.doll) g.dir.doll.focus = cur;
    const after = cand ? deriveStats(this.data, { level: s.level, refine: s.refine, equipment: { ...s.equipment, [cur]: cand } }) : st; const L = h('div.panel.gear-l', null, h('div.scroll', null, h('h2', null, '沈雲歸'), line(), h('p.mut', null, `第${han(s.level)}重　${Number.isFinite(xpToNext(s.level)) ? `修為 ${s.xp}／${xpToNext(s.level)}` : '修為圓滿'}　銀 ${s.gold} 文`), h('div.slots', null, ...SLOTS.map(([k, n]) => { const id = s.equipment[k]; return h('button.slotb.nav' + (k === cur ? '.cur' : ''), { onclick: () => { this.sel.slot = k; delete this.sel.gear; g.audio.ui('tick'); this.redraw(g); } }, h('span.slot' + (id ? '.' + (this.item(id).tier ?? 'fan') : '') + (k === cur ? '.sel' : ''), null, id ? icon(this.item(id).icon) : null), h('span.nm', null, h('small', null, n), id ? this.name(g, id) : '—')); })), h('h3', null, '根骨'), h('div.stat', null, ...STATS.flatMap(([k, n]) => { const d = Math.round((after[k] - st[k]) * 10) / 10; return [h('span', null, n), h('div', null, String(Math.round(st[k])), d ? h('b.' + (d > 0 ? 'up' : 'dn'), { style: 'font-weight:400' }, ` ${d > 0 ? '↑' : '↓'}${Math.abs(d)}`) : null)]; }))));
    const it = cand ? this.item(cand) : null, worn = cand && s.equipment[cur] === cand; const R = h('div.panel.gear-r', null, h('div.scroll', null, h('h2', null, SLOTS.find(q => q[0] === cur)![1]), line(), h('div.grid', null, ...list.map(i => h('button.slot.nav.' + (this.item(i).tier ?? 'fan') + (i === cand ? '.sel' : ''), { onclick: () => { if (this.sel.gear === i || cand === i) this.wear(g, i, cur); else { this.sel.gear = i; g.audio.ui('tick'); this.redraw(g); this.el.querySelector('.gear-r .btns')?.scrollIntoView({ block: 'nearest' }); /* 小螢幕上「換上」在格子底下，挑了就捲過去 */ } }, title: this.item(i).name }, icon(this.item(i).icon), s.equipment[cur] === i ? h('span.ct', null, '佩') : null))), ...(it ? [h('h3', null, this.name(g, cand!) + '　', h('span.mut', null, TIER[it.tier ?? 'fan']!)), h('p', null, this.bonus(it)), h('p.mut', null, it.desc), h('div.btns', null, h('button.btn.nav' + (worn ? '' : '.red'), { onclick: () => this.wear(g, cand!, cur) }, worn ? '卸下' : '換上'))] : [h('p.mut', null, '還沒有合適的東西。')]), h('p.mut.rot', null, '拖曳中央可以轉身。')));
    return [L, R];
  }
  private wear(g: Game, id: string, slot: Slot) { const s = g.core.state; if (s.equipment[slot] === id) { if (slot === 'body') { this.ui.toast('總不能不穿衣裳', 'warn'); return; } g.core.dispatch({ type: 'unequip', slot }); } else g.core.dispatch({ type: 'equip', item: id }); delete this.sel.gear; g.audio.ui('equip'); this.redraw(g); }
  // ---------- 行囊 ----------
  private bag(g: Game): HTMLElement[] {
    const s = g.core.state, ids = Object.keys(s.inventory).filter(i => s.inventory[i]! > 0 && this.item(i)), G: [string, string][] = [['consumable', '飲食藥石'], ['material', '材料'], ['quest', '信物'], ['equip', '衣物兵器']]; const cur = this.sel.bag && ids.includes(this.sel.bag) ? this.sel.bag : (ids.find(i => this.item(i).kind === 'consumable') ?? ids[0] ?? null), it = cur ? this.item(cur) : null;
    return [h('div.panel.wide', null, h('div.scroll', null, h('h2', null, '行囊'), line(), ...G.flatMap(([k, n]) => { const l = ids.filter(i => this.item(i).kind === k); return l.length ? [h('h3', null, n), h('div.grid', null, ...l.map(i => h('button.slot.nav' + (this.item(i).tier ? '.' + this.item(i).tier : '') + (i === cur ? '.sel' : ''), { onclick: () => { this.sel.bag = i; g.audio.ui('tick'); this.redraw(g); }, title: this.item(i).name }, icon(this.item(i).icon), s.inventory[i]! > 1 ? h('span.ct', null, String(s.inventory[i])) : null)))] : []; })), h('div.side', null, it ? h('div', null, h('div.det', null, icon(it.icon), h('div', null, h('h3', null, it.name), h('div.mut', null, `持有 ${s.inventory[cur!]}`))), h('p', null, this.effect(it)), h('p', null, it.desc), it.kind === 'consumable' ? h('div.btns', null, h('button.btn.red.nav', { onclick: () => { const st = g.core.stats; if (s.hp >= st.hp && (!it.mp || s.mp >= st.mp)) { this.ui.toast('眼下用不著', 'warn'); return; } g.core.dispatch({ type: 'use_item', item: cur! }); if (g.battle) g.battle.player.hp = g.core.state.hp; g.audio.ui('drink'); this.redraw(g); } }, '使用')) : null) : h('p.mut', null, '行囊空空。'), h('p.mut', null, `銀 ${s.gold} 文`)))];
  }
  // ---------- 劍意 ----------
  private skill(g: Game): HTMLElement[] {
    const s = g.core.state, ids = Object.keys(this.data.skills), cur = this.sel.skill ?? s.activeSkill, sk = this.data.skills[cur]!, lv = s.skills[cur] ?? 0, mv = this.data.moves[sk.move]!, next = lv ? sk.ranks[lv - 1] : undefined; const wh: Record<string, string> = { liuguang: '師父教的第一式。', tingxi: '橋頭那個人，或許肯教。', liaoyuan: this.data.bindings.training.clue, jingzhe: '山道旁的石碑，字縫裡有焦痕。' };
    return [h('div.panel.wide', null, h('div.scroll.side', null, h('h2', null, '劍意'), line(), ...ids.map((k, i) => { const q = this.data.skills[k]!, l = s.skills[k] ?? 0; return h('button.sk.nav' + (l ? '' : '.no') + (s.activeSkill === k ? '.on' : '') + (cur === k ? '.sel' : ''), { style: `--c:${ELEM[q.element]}`, onclick: () => { this.sel.skill = k; g.audio.ui('tick'); this.redraw(g); } }, h('span.orb', null, h('i.msk.m-blot'), icon(q.element)), h('span', null, h('div.nm', null, l ? q.name : '？？'), h('div.mut', null, l ? `第${han(l)}階　鍵 ${i + 1}` : '未習得'))); }), h('p.mut', null, `領悟 ${s.insight} 點，升一重得一點。`)), h('div.scroll', null, h('h2', null, lv ? sk.name : '未習得'), line(), h('p', null, lv ? sk.role : (wh[cur] ?? '')), lv ? h('p.mut', null, sk.desc) : null, lv ? h('div.stat', { style: 'grid-template-columns:repeat(4,auto)' }, ...([['真氣', String(sk.mp)], ['冷卻', `${sk.cooldown} 秒`], ['起手', `${(mv.startup / 60).toFixed(2)} 秒`], ['削勢', String(mv.poise)], ['倍率', `${mv.power}`], ['所依', mv.scale === 'ling' ? '靈力' : '攻擊']] as const).flatMap(([a, b]) => [h('span', null, a), h('div', null, b)])) : null, lv ? h('h3', null, '精進') : null, ...(lv ? sk.ranks.map((r, i) => h('p', { style: i < lv - 1 ? '' : 'opacity:.62' }, `${i < lv - 1 ? '●' : '○'} ${r.desc}`, h('span.mut', null, i < lv - 1 ? '' : `　領悟 ${r.cost}`))) : []), lv ? h('div.btns', null, h('button.btn.nav' + (s.activeSkill === cur ? '' : '.red'), { disabled: s.activeSkill === cur, onclick: () => { g.core.dispatch({ type: 'set_skill', skill: cur }); g.audio.ui('equip'); this.redraw(g); } }, s.activeSkill === cur ? '掛用中' : '掛用'), next ? h('button.btn.nav', { disabled: s.insight < next.cost, onclick: () => { g.core.dispatch({ type: 'upgrade_skill', skill: cur }); g.audio.ui('learn'); this.redraw(g); } }, `精進（${next.cost}）`) : null) : null, h('h3', null, '身手'), h('p.mut', null, `輕擊四連：第二下起可接重劈。閃避前四分之一秒刀劍不沾。格擋按得恰好，能破架勢。目前按鍵：輕擊 ${HINT[g.input.device].light}、重劈 ${HINT[g.input.device].heavy}、閃避 ${HINT[g.input.device].dodge}、格擋 ${HINT[g.input.device].guard}、劍意 ${HINT[g.input.device].skill}。`)))];
  }
  // ---------- 手札 ----------
  private journal(g: Game): HTMLElement[] {
    const s = g.core.state, all = Object.entries(s.quests).filter(([k]) => this.data.quests[k]), act = all.filter(([k, v]) => !this.data.quests[k]!.stages[v]?.end), done = all.filter(([k, v]) => this.data.quests[k]!.stages[v]?.end); act.sort((a, b) => Number(this.data.quests[b[0]]!.main) - Number(this.data.quests[a[0]]!.main)); const card = ([k, v]: [string, string], fin: boolean) => { const q = this.data.quests[k]!, st = q.stages[v]!; return h('div', { style: fin ? 'opacity:.62' : '' }, h('h3', null, q.name + (q.main ? '　主' : '')), fin ? null : h('p.mut', null, q.summary), h('p', null, st.text), st.hint && !fin ? h('p.mut', null, st.hint) : null); };
    return [h('div.panel.wide', null, h('div.scroll', null, h('h2', null, '牽掛'), line(), ...(act.length ? act.map(q => card(q, false)) : [h('p.mut', null, '眼下沒有放不下的事。')]), done.length ? h('h2', { style: 'margin-top:1.6rem' }, '了結') : null, done.length ? line() : null, ...done.map(q => card(q, true))), h('div.scroll', null, h('h2', null, '手札'), line(), ...[...s.chronicle].reverse().map(c => h('p', null, h('span.mut', null, `第${han(dayOf(c.clock))}日　${shichen(c.clock)}　`), c.text))))];
  }
  // ---------- 地圖 ----------
  /** 手機塞不下整張地圖：紙放大到看得清字，開圖時對準自己，手指或滑鼠拖著看。 */
  private mapp(g: Game): HTMLElement[] {
    const tall = innerHeight >= innerWidth, roam = tall || innerHeight <= 500, c = h<'canvas'>('canvas.mapc', tall ? { width: 1000, height: 1250 } : { width: 1500, height: 900 }), w = h('div.mapw', null, c); this.map = c; const [u, v] = drawMap(c, this.data, g); if (!roam) return [h('div.panel.wide', { style: 'padding:0' }, w)];
    requestAnimationFrame(() => { w.scrollLeft = u * w.scrollWidth - w.clientWidth / 2; w.scrollTop = v * w.scrollHeight - w.clientHeight / 2; }); const tip = this.tip = h('p.mut.drag', null, '拖曳看四周'); w.addEventListener('pointerdown', () => tip.classList.add('done'));
    w.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && e.buttons & 1) { w.scrollLeft -= e.movementX; w.scrollTop -= e.movementY; } }); return [h('div.panel.wide', { style: 'padding:0' }, w, tip)];
  }
  private chapter = 0;
  private read(g: Game, i: number) {
    this.chapter = (i + 4) % 4;
    this.go('guide', g);
  }
  refreshDevice(g: Game) {
    if (this.tab === 'opt') {
      const side = this.el.querySelector('.scroll.side');
      if (side) side.replaceChildren(...this.bindings(g).childNodes);
      return;
    }
    if (this.tab !== 'guide') return;
    // 裝置可能在 pointerdown 換掉。只換正文，保留手指剛按住的章節按鈕。
    const sheet = this.el.querySelector('.scroll')!;
    const next = guide(g.input.device, this.chapter, i => this.read(g, i), g.data.bindings.training.guide);
    sheet.replaceChildren(...next.querySelector('.scroll')!.childNodes);
  }
  private tip: HTMLElement | null = null;
  /** 方向鍵與手把推地圖。 */
  pan(d: 'up' | 'down' | 'left' | 'right'): boolean {
    if (this.tab === 'guide') {
      if (d === 'left' || d === 'right') {
        const buttons = this.el.querySelectorAll<HTMLButtonElement>('.guide-nav button');
        buttons[(this.chapter + (d === 'left' ? 3 : 1)) % 4]!.click();
      } else {
        const sheet = this.el.querySelector('.scroll')!;
        sheet.scrollBy({ top: (d === 'up' ? -1 : 1) * sheet.clientHeight * .6, behavior: 'smooth' });
      }
      return true;
    }
    const w = this.tab === 'map' ? this.map?.parentElement : null; if (!w) return false; this.tip?.classList.add('done');
    w.scrollBy({ left: (+(d === 'right') - +(d === 'left')) * w.clientWidth * 0.35, top: (+(d === 'down') - +(d === 'up')) * w.clientHeight * 0.35, behavior: 'smooth' }); return true;
  }
  // ---------- 存檔 ----------
  private saves(g: Game): HTMLElement[] {
    const title = g.mode === 'title', fight = !!g.battle?.inCombat; const row = (i: number) => { const s = g.peek(i), d = s ? new Date(s.meta.savedAt) : null, when = d ? `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` : ''; return h('div.row', { style: 'min-height:7.4rem' }, h('div', null, h('h3', { style: 'margin:0' }, i ? `第${han(i)}冊` : '隨行（自動）'), s ? h('div', null, s.meta.label ?? '') : h('div.mut', null, '空白'), s ? h('div.mut', null, `第${han(s.snapshot.level)}重　行走 ${Math.floor(s.snapshot.playSeconds / 60)} 分鐘　${when}`) : null), h('div.r.btns', { style: 'margin-top:0' }, i && !title ? h('button.btn.nav', { disabled: fight, onclick: () => { if (s && this.ask !== i) { this.ask = i; this.redraw(g); return; } this.ask = -1; this.ui.toast(g.save(i) ? `記入第${han(i)}冊` : '存檔失敗：瀏覽器不允許寫入', g.peek(i) ? '' : 'warn'); g.audio.ui('quest'); this.redraw(g); } }, this.ask === i ? '蓋過舊的？' : '記下') : null, s ? h('button.btn.red.nav', { onclick: () => { const f = () => g.load(i); if (title) void this.ui.leaveTitle(f); else void f(); } }, '翻開') : null)); };
    return [h('div.panel.wide', { style: 'width:min(76rem,94vw)' }, h('div.scroll', null, h('h2', null, '存檔'), line(), fight ? h('p.dn', null, '交手中，先放下筆。') : null, ...[0, 1, 2, 3].map(row), h('p.mut', null, '存在這台裝置的瀏覽器裡。進出門、歇腳時會自動記一筆。'), title ? null : h('div.btns', null, h('button.btn.nav', { onclick: () => { void this.ui.fade(1).then(() => { this.ui.closeAll(); return g.title(); }); } }, '回到標題'))))];
  }
  // ---------- 設定 ----------
  private options(g: Game): HTMLElement[] {
    const o = g.opt, seg = <K extends keyof Options>(k: K, list: [Options[K], string][]) => h('div.seg', null, ...list.map(([v, n]) => h('button.nav' + (o[k] === v ? '.on' : ''), { onclick: () => { g.setOption(k, v); g.audio.ui('tick'); this.redraw(g); } }, n))); const lv: [number, string][] = [[0, '無'], [0.3, '輕'], [0.6, '中'], [0.8, '高'], [1, '滿']];
    return [h('div.panel.wide', null, h('div.scroll', null, h('div.setting-head', null, h('h2', null, '設定'),
      h('button.btn.nav.red', { onclick: () => this.read(g, 0) }, '遊戲手冊'),
      h('button.btn.nav', { onclick: () => {
        if (!o.master || (!o.music && !o.sfx)) { this.ui.toast('請調高總音量，再開配樂或音效', 'warn'); return; }
        g.audio.testSound();
      } }, '試聽')), line(), h('div.opt', null, h('span', null, '畫質'), seg('tier', [['auto', '自動'], ['low', '低'], ['mid', '中'], ['high', '高']]), h('span', null, '難度'), seg('easy', [[true, '遊山'], [false, '江湖']]), h('span', null, '總音量'), seg('master', lv), h('span', null, '配樂'), seg('music', lv), h('span', null, '音效'), seg('sfx', lv), h('span', null, '人物配音'), seg('speech', [[true, '開'], [false, '關']]), h('span', null, '鏡頭震動'), seg('shake', [[0, '關'], [0.4, '輕'], [1, '原本']]), h('span', null, '閃光'), seg('flash', [[0, '關'], [0.4, '輕'], [1, '原本']]), h('span', null, '視角速度'), seg('sens', [[0.6, '慢'], [1, '中'], [1.5, '快']]), h('span', null, '上下反轉'), seg('invert', [[false, '否'], [true, '是']]), h('span', null, '鏡頭跟隨'), seg('autoCam', [[true, '開'], [false, '關']]), h('span', null, '大字'), seg('bigText', [[false, '關'], [true, '開']])), h('p.mut', null, '「遊山」受傷較輕、對手起手較慢，不影響劇情。')), this.bindings(g))];
  }
  private bindings(g: Game) {
    const K = HINT[g.input.device];
    return h('div.scroll.side', null, h('h2', null, '按鍵'), line(), ...([['move', '走動'], ['look', '視角'], ['run', g.input.device === 'keys' ? '慢步' : '奔跑'], ['light', '輕擊'], ['heavy', '重劈'], ['dodge', '閃避'], ['guard', '格擋'], ['skill', '劍意'], ['lock', '鎖定'], ['drink', '用藥'], ['interact', '交談、察看'], ['bag', '選單'], ['map', '地圖'], ['journal', '手札']] as const).map(([k, n]) => h('p', { style: 'display:flex;gap:1rem;align-items:center;margin:.35rem 0' }, h('span', { style: 'min-width:8rem' }, n), key(K[k] ?? ''))));
  }
  // ---------- 買賣 ----------
  private shop(g: Game): HTMLElement[] {
    const id = this.arg, sh = this.data.shops[id]!, s = g.core.state, stock = g.core.stockOf(id), buy = this.shopMode === 'buy', sell = Object.keys(s.inventory).filter(i => s.inventory[i]! > 0 && this.item(i)?.sell !== undefined && this.item(i).kind !== 'quest'); const list = buy ? stock.map(x => x.item) : sell; const cur = this.sel.shop && list.includes(this.sel.shop) ? this.sel.shop : (list[0] ?? null), it = cur ? this.item(cur) : null, left = buy ? (stock.find(x => x.item === cur)?.left ?? 0) : (s.inventory[cur ?? ''] ?? 0), price = it ? (buy ? it.price! : it.sell!) : 0; const reserve = !buy && cur === 'herb' && g.core.aidOnly(); const worn = !buy && !!cur && Object.values(s.equipment).includes(cur) && s.inventory[cur] === 1;
    return [h('div.panel.shop', null, h('div', null, h('h2', null, sh.name), line(), h('div.seg', null, ...(['buy', 'sell'] as const).map(m => h('button.nav' + (this.shopMode === m ? '.on' : ''), { onclick: () => { this.shopMode = m; delete this.sel.shop; this.redraw(g); } }, m === 'buy' ? '買' : '賣'))), h('div.scroll', null, ...(list.length ? list.map(i => { const q = this.item(i), n = buy ? stock.find(x => x.item === i)!.left : s.inventory[i]!; return h('button.row.nav' + (i === cur ? '.sel' : ''), { style: n > 0 ? '' : 'opacity:.4', onclick: () => { this.sel.shop = i; g.audio.ui('tick'); this.redraw(g); } }, h('span.slot', null, icon(q.icon)), h('span', null, q.name, h('div.mut', null, buy ? (n > 0 ? `餘 ${n}` : '賣完了') : `持有 ${n}`)), h('span.r', null, `${buy ? q.price : q.sell} 文`)); }) : [h('p.mut', null, buy ? '今日沒貨。' : '沒有能賣的東西。')]))), h('div', null, h('h2', null, `銀 ${s.gold} 文`), line(), it ? h('div.scroll', null, h('div.det', null, icon(it.icon), h('div', null, h('h3', null, it.name), h('p', null, this.effect(it)))), h('p.mut', null, it.desc), it.slot ? this.compare(g, cur!) : null, h('div.btns', null, h('button.btn.red.nav', { disabled: left <= 0 || (buy && s.gold < price) || worn || reserve, onclick: () => { g.core.dispatch(buy ? { type: 'buy', shop: id, item: cur! } : { type: 'sell', item: cur! }); g.audio.ui('coin'); this.redraw(g); } }, reserve ? '救急藥不賣' : worn ? '正佩著' : buy ? (s.gold < price ? '銀錢不足' : `買下　${price} 文`) : `賣出　${price} 文`))) : null))];
  }
  private compare(g: Game, id: string) { const s = g.core.state, it = this.item(id), a = g.core.stats, b = deriveStats(this.data, { level: s.level, refine: s.refine, equipment: { ...s.equipment, [it.slot!]: id } }); return h('p', null, '換上後：', ...STATS.filter(([k]) => Math.abs(b[k] - a[k]) > 0.05).map(([k, n]) => h('span.' + (b[k] > a[k] ? 'up' : 'dn'), null, `${n} ${b[k] > a[k] ? '+' : ''}${Math.round((b[k] - a[k]) * 10) / 10}　`))); }
  // ---------- 淬鍊 ----------
  private refine(g: Game): HTMLElement[] {
    const s = g.core.state, list = Object.keys(s.inventory).filter(i => s.inventory[i]! > 0 && (this.item(i)?.slot === 'hand' || this.item(i)?.slot === 'body')), cur = this.sel.ref && list.includes(this.sel.ref) ? this.sel.ref : (s.equipment.hand ?? list[0]!), lv = s.refine[cur] ?? 0, cost = refineCost(lv), ore = s.inventory.iron_ore ?? 0, max = lv >= MAX_REFINE, it = this.item(cur); const a = deriveStats(this.data, { level: s.level, refine: s.refine, equipment: { ...s.equipment, [it.slot!]: cur } }), b = deriveStats(this.data, { level: s.level, refine: { ...s.refine, [cur]: lv + 1 }, equipment: { ...s.equipment, [it.slot!]: cur } });
    return [h('div.panel.shop', null, h('div', null, h('h2', null, '淬鍊'), line(), h('div.scroll', null, ...list.map(i => h('button.row.nav' + (i === cur ? '.sel' : ''), { onclick: () => { this.sel.ref = i; g.audio.ui('tick'); this.redraw(g); } }, h('span.slot', null, icon(this.item(i).icon)), h('span', null, this.name(g, i), h('div.mut', null, this.bonus(this.item(i)))))))), h('div', null, h('h2', null, this.name(g, cur)), line(), max ? h('p', null, '已經淬到頭了。再打，就是另一把劍了。') : h('div', null, ...STATS.filter(([k]) => Math.abs(b[k] - a[k]) > 0.01).map(([k, n]) => h('p', null, `${n}　${Math.round(a[k])} → `, h('span.up', null, String(Math.round(b[k] * 10) / 10)))), h('p.' + (ore >= cost.ore ? 'ok' : 'dn'), null, `帶紋鐵石　${ore}／${cost.ore}`), h('p.' + (s.gold >= cost.gold ? 'ok' : 'dn'), null, `銀　${s.gold}／${cost.gold} 文`), h('div.btns', null, h('button.btn.red.nav', { disabled: ore < cost.ore || s.gold < cost.gold, onclick: () => { g.core.dispatch({ type: 'refine', item: cur }); g.audio.ui('forge'); this.redraw(g); } }, '下爐'))), h('p.mut', null, '河灘、山道邊能撿到帶紋的鐵石；山賊身上也有。')))];
  }
  /** 地點是否已去過，地圖上只標去過的室內。 */
  static known(g: Game, c: Parameters<typeof evalCondition>[0]) { return evalCondition(c, g.core.state); }
}
export type { StatKey };
