// 介面總管：HUD、對話、字幕、提示、標題、敗北。面板內容在 panels.ts。只讀遊戲狀態，動作一律回呼 Game。
import * as THREE from 'three';
import './style.css';
import type { GameData } from '../data/schema.ts';
import { type Game, han } from '../game.ts';
import { type Act, HINT } from '../input.ts';
import type { BattleEvent } from '../sim/battle.ts';
import type { DialogueView } from '../sim/dialogue.ts';
import type { Signal } from '../sim/dsl.ts';
import { credits } from './credits.ts';
import { bar, setBar, txt } from './bars.ts';
import { h, icon, key, spatial, wait, words } from './dom.ts';
import { Hud } from './hud.ts';
import { Panels } from './panels.ts';

interface Foe { el: HTMLElement; hp: { lag: HTMLElement; fil: HTMLElement; v: number; l: number }; po: HTMLElement; seen: number }
interface Num { el: HTMLElement; p: THREE.Vector3; t: number; vx: number; /** 跟著誰走、掛在身高幾倍處；不填就留在原地 */ who?: string; k?: number; /** 半個字寬：貼著人的字不會被畫面邊緣切掉 */ w?: number }
export class Ui {
  root = document.getElementById('ui')!; private fader = h('div.fade'); hd: Hud; private lockEl = h('div.lock.msk.m-ring.hide'); private world = h('div.world'); private foes = new Map<string, Foe>(); private nums: Num[] = []; private boss: HTMLElement; private bossBar = bar('.x'); private bossPo = h('i'); private bossNm = h('div.nm.shadow'); private barkEl = h('div.bark.hide'); private barkId = ''; private barkT = 0; private toasts = h('div.toasts'); private bannerEl = h('div.banner.shadow.hide'); private qban = h('div.qban.hide'); private teachEl = h('div.teach.hide'); private teachDone: ((g: Game) => boolean) | null = null; private teachT = 0; private talkEl: HTMLElement; private who = h('div.who'); private tx = h('div.tx'); private more = h('div.more'); private opts = h('div.opts.hide'); private optI = 0; private optCb: ((i: number) => void) | null = null; private optList: DialogueView['options'] = []; private nextCb: (() => void) | null = null; private pageEl = h('div.page.shadow.hide'); titleEl: HTMLElement | null = null; private deadEl: HTMLElement | null = null; panels: Panels; private navCur: HTMLElement | null = null; private v = new THREE.Vector3(); private g!: Game; private boot: HTMLElement; private bootI = h('i.msk.m-bar'); private bannerT = 0; private qbanT = 0; private qgap = 0; private qq: (() => void)[] = []; credOn = false;
  constructor(private data: GameData) {
    this.boss = h('div.boss.hide', null, this.bossNm, h('div.bar', null, ...Array.from(this.bossBar.el.children)), h('div.po', null, this.bossPo)); this.hd = new Hud(data, this.world, this.lockEl, this.boss, this.barkEl);
    this.talkEl = h('div.talk.hide', { onclick: () => this.confirm() }, this.who, this.tx, this.more); this.boot = h('div.boot', null, h('div.logo', null, h('i')), h('div.b', null, h('u.msk.m-bar'), this.bootI), h('div.tip', null, '霧裡有燈')); this.pageEl.addEventListener('click', () => this.g?.input.press('interact')); this.panels = new Panels(data, this);
    this.hd.cards = [this.qban, this.bannerEl]; this.root.append(this.hd.el, this.bannerEl, this.qban, this.teachEl, this.toasts, this.talkEl, this.opts, this.panels.el, this.fader, this.pageEl, this.boot);
  }
  /** 觸控介面只在手指真的碰到螢幕之後出現；滑鼠、鍵盤、手把一動就收起來。 */
  attach(g: Game) { this.g = g; this.hd.attach(g); const dev = () => { document.body.classList.toggle('t-on', g.input.device === 'touch'); this.hd.device(); this.panels.refreshDevice(g); if (!this.teachEl.classList.contains('hide') && this.teachK) this.teach(this.teachK, g); }; g.input.onDevice = dev; dev(); document.documentElement.classList.toggle('big', g.opt.bigText); }
  progress(k: number, tip?: string) { this.bootI.style.setProperty('--p', Math.round(k * 100) + '%'); if (tip) this.boot.querySelector('.tip')!.textContent = tip; if (k >= 1) { this.boot.classList.add('hide'); setTimeout(() => this.boot.remove(), 900); } }
  fail(msg: string) { this.boot.querySelector('.tip')!.textContent = msg; }
  // ---------- HUD ----------
  hud(on: boolean) { this.root.classList.toggle('busy', !on); this.hd.show(on); if (!on) { this.g.audio.stopBark(); this.barkT = 0; this.bannerT = 0; this.bannerEl.classList.add('hide'); this.barkEl.classList.add('hide'); } }
  update(dt: number, g: Game) {
    if (this.titleEl) {
      const foot = this.titleEl.querySelector('.foot')!;
      const o = g.opt;
      const state = !o.master || (!o.sfx && !o.music) ? '已靜音' : !g.audio.playing ? '點按或按鍵開聲'
        : !o.music ? '配樂已關' : !o.sfx ? '音效已關' : '風起，琴聲入霧';
      const tip = state + '　設定裡有遊戲手冊';
      if (foot.textContent !== tip) foot.textContent = tip;
    }
    if (this.panels.open) this.panels.tick(dt, g); if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.bannerEl.classList.add('hide'); if (g.mode !== 'play' && g.mode !== 'dead') return;
    // 牽掛橫幅排隊出：交手時不出，前一則收了隔一下再出
    const fight = !!g.battle?.inCombat; if (this.qbanT > 0 && (this.qbanT -= dt) <= 0) { this.qban.classList.add('hide'); this.qgap = 0.6; } if (fight && this.qbanT > 0) { this.qbanT = 0; this.qban.classList.add('hide'); } if (fight && this.zoneOn && this.bannerT > 0) { this.bannerT = 0; this.bannerEl.classList.add('hide'); }
    this.teachEl.classList.toggle('wait', (fight && !/^(lock|parry)$/.test(this.teachK)) || this.qbanT > 0 || this.bannerT > 0); this.teachEl.classList.toggle('high', fight && this.boss.classList.contains('hide')); this.teachEl.classList.toggle('fight', fight); if (!fight && this.qq.length && this.qbanT <= 0 && this.bannerT <= 0 && (this.qgap -= dt) <= 0) this.qq.shift()!();
    this.hd.update(dt, g, this.qbanT > 0 || this.crowded()); this.under(fight); this.drawWorld(dt, g); this.drawBark(dt, g, fight);
    if (this.teachDone && g.mode === 'play') { if (!this.teachEl.classList.contains('wait')) this.teachT += dt; if (this.teachT > 1.2 && (this.teachDone(g) || this.teachT > 26)) { this.teachDone = null; setTimeout(() => this.teachEl.classList.add('hide'), 900); } }
  }
  /** 小螢幕上，一疊拾物字或大字地名會碰到左上的牽掛：牽掛先讓開，字收了再回來。 */
  private crowdK = ''; private crowd = false; private qb = 0;
  /** 手機的教學卡接在牽掛底下，牽掛幾行就讓幾行。 */
  private under(fight: boolean) { const on = !this.teachEl.classList.contains('hide'); this.root.classList.toggle('teaching', on && fight && !this.teachEl.classList.contains('wait')); if (!on) return; const q = this.hd.quest, b = q.offsetTop + q.offsetHeight + 6; if (b !== this.qb) { this.qb = b; this.teachEl.style.setProperty('--qb', b + 'px'); } }
  private crowded(): boolean { const n = this.toasts.childElementCount, z = this.bannerT > 0, k = `${n}${z}`; if (k !== this.crowdK) { this.crowdK = k; const b = this.hd.quest.getBoundingClientRect(); this.crowd = [n ? this.toasts : null, z ? this.bannerEl : null].some(e => { if (!e) return false; const a = e.getBoundingClientRect(); return a.top < b.bottom && a.bottom > b.top && a.left < b.right && a.right > b.left; }); } return this.crowd; }
  /** 村民的招呼：跟著頭頂走，不出畫面、不壓教學與觸控按鈕。 */
  private drawBark(dt: number, g: Game, fight: boolean) {
    if (this.barkT <= 0) return; this.barkT -= dt; const e = this.barkEl, p = g.dir.headOf(this.barkId), touch = g.input.device === 'touch', teach = !this.teachEl.classList.contains('hide'); if (p) p.y += 0.34; const near = !!p && Math.hypot(p.x - g.dir.heroAt.x, p.z - g.dir.heroAt.z) < 12;
    if (fight || this.barkT <= 0) { this.barkT = 0; g.audio.stopBark(); }
    this.place(e, this.barkT > 0 && near && !(touch && teach) ? p : null, g); if (e.classList.contains('hide')) return;
    const w = e.offsetWidth / 2 + 10, x = parseFloat(e.style.left) || 0, R = touch && innerWidth > innerHeight ? innerWidth * 0.67 : innerWidth; e.style.left = Math.max(w, Math.min(R - w, x)) + 'px';
    if (teach) { const a = e.getBoundingClientRect(), c = this.teachEl.getBoundingClientRect(); if (a.left < c.right && a.right > c.left && a.top < c.bottom && a.bottom > c.top) e.classList.add('hide'); }
    if (g.target?.id === this.barkId && !e.classList.contains('hide')) this.hd.mark.classList.add('hide'); // 字泡已經指出是誰，頭上的記號會壓到字
  }
  private place(e: HTMLElement, p: THREE.Vector3 | null, g: Game) { const q = p ? g.dir.project(p) : null; const on = !!q?.on; e.classList.toggle('hide', !on); if (on) { e.style.left = Math.max(90, Math.min(innerWidth - 90, q!.x)) + 'px'; e.style.top = Math.max(70, q!.y) + 'px'; } }
  private drawWorld(dt: number, g: Game) {
    const b = g.battle!, D = g.dir; let boss = null as null | (typeof b.foes)[number]; for (const f of b.foes) {
      if (f.def?.brain === 'dummy') continue; if (f.def?.boss || f.def?.brain === 'duelist') { if (f.alert || f.state === 'yield') boss = f; continue; } let q = this.foes.get(f.id); const show = f.alert && f.state !== 'dead' && f.visible > 0.4 && Math.hypot(f.x - b.player.x, f.z - b.player.z) < 18; if (!q) { if (!show) continue; const lag = h('i'), fil = h('i'), po = h('i'); q = { el: h('div.foe', null, h('div.bk.msk.m-bar'), h('div.fil.msk.m-bar', null, lag, fil), h('div.po', null, po)), hp: { lag, fil, v: 1, l: 1 }, po, seen: 0 }; lag.style.background = '#dcc9a0'; q.el.style.position = 'absolute'; this.world.append(q.el); this.foes.set(f.id, q); }
      setBar(q.hp, f.hp / f.maxHp, dt); q.po.style.transform = `scaleX(${Math.max(0, f.poise / f.maxPoise)})`; const p = D.at(f.id, 1, this.v); p.y += f.def?.brain === 'wolf' || f.def?.brain === 'boar' ? 0.42 : 0.32; this.place(q.el, show ? p : null, g); q.seen = 1; if (show) { const tx = parseFloat(q.el.style.left), ty = parseFloat(q.el.style.top), ny = this.below(tx, ty, 30); if (ny !== ty) q.el.style.top = ny + 'px'; const x = tx / innerWidth, y = parseFloat(q.el.style.top) / innerHeight, o = (this.toasts.childElementCount && x < 0.24 && y > 0.62) || (x > 0.76 && y > 0.70) ? '0' : ''; if (q.el.style.opacity !== o) q.el.style.opacity = o; /* 左下的拾物字與右下的招式盤優先 */ }
    } for (const [k, q] of this.foes) if (!b.foes.some(f => f.id === k)) { q.el.remove(); this.foes.delete(k); }
    { // 並肩的敵人血條會疊在一起：由下往上排，撞到就往上讓
      const on = [...this.foes.values()].filter(q => !q.el.classList.contains('hide')).map(q => ({ e: q.el, x: parseFloat(q.el.style.left), y: parseFloat(q.el.style.top) })).sort((a, c) => c.y - a.y), rem = parseFloat(getComputedStyle(document.documentElement).fontSize); for (let i = 1; i < on.length; i++) { const a = on[i]!; for (let j = 0; j < i; j++) { const c = on[j]!; if (Math.abs(a.x - c.x) < 11.4 * rem && Math.abs(a.y - c.y) < 1.7 * rem) { a.y = c.y - 1.7 * rem; a.e.style.top = a.y + 'px'; } } }
    }
    this.boss.classList.toggle('hide', !boss); if (boss) { txt(this.bossNm, boss.def!.name); setBar(this.bossBar, boss.hp / boss.maxHp, dt); this.bossPo.style.transform = `scaleX(${Math.max(0, boss.poise / boss.maxPoise)})`; }
    const lk = g.lock ? b.find(g.lock) : null; if (lk) { const q = D.project(D.chest(lk.id, this.v)); this.lockEl.classList.toggle('hide', !q.on); this.lockEl.style.left = q.x + 'px'; this.lockEl.style.top = q.y + 'px'; const sc = Math.max(0.55, Math.min(1.2, 6 / q.d)); this.lockEl.style.transform = `translate(-50%,-50%) scale(${sc}) rotate(${(performance.now() / 40) % 360}deg)`; } else this.lockEl.classList.add('hide');
    this.nums = this.nums.filter(n => { n.t += dt; if (n.t > 0.95) { n.el.remove(); return false; } if (n.who) D.at(n.who, n.k! + n.t * 0.16, n.p); else n.p.y += dt * (n.t < 0.2 ? 1.9 : 0.35); const q = D.project(n.p); let nx = q.x + n.vx * (1 + n.t * 0.8) * Math.max(0.55, Math.min(1.2, 6 / q.d)); if (n.w) nx = Math.max(n.w, Math.min(innerWidth - n.w, nx)); n.el.style.left = nx + 'px'; n.el.style.top = this.below(nx, q.y, 24) + 'px'; n.el.style.opacity = q.on ? String(Math.min(1, (0.95 - n.t) * 3.2)) : '0'; const s = n.t < 0.1 ? 1.5 - n.t * 5 : 1; n.el.style.transform = `translate(-50%,-50%) scale(${s})`; return true; });
  }
  /** 頭上的字與血條不壓到左上的氣血和正中的頭目血條：撞到就往下讓。 */
  private below(x: number, y: number, m: number): number { const now = performance.now(); if (now - this.keepT > 400) { this.keepT = now; this.keep = [this.hd.vit, this.boss].map(e => e.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0 && r.top < innerHeight * 0.3).map(r => [r.left, r.right, r.bottom]); } for (const [a, b, c] of this.keep) if (x > a! - m * 2 && x < b! + m * 2 && y < c! + m) y = c! + m; return y; }
  private keep: number[][] = []; private keepT = 0;
  private pop(text: string, cls: string, p: THREE.Vector3) { const el = h('div.num' + cls, { style: 'position:absolute' }, text); this.world.append(el); const word = cls === '.word'; this.side = -this.side; /* 數字往兩側跳開，不蓋住血條 */ this.nums.push({ el, p, t: 0, vx: word ? 0 : this.side * (74 + Math.random() * 30) }); } private side = 1;
  /** 掛在主角身邊、跟著人走的一行字：劍意的名字，或按了沒用出來的原因。同一種只留最新的一行，連按不會疊成一排。 */
  private over(text: string, cls: string, k: number, vx = 0) { this.nums = this.nums.filter(n => { if (n.who && n.el.classList.contains(cls)) { n.el.remove(); return false; } return true; }); const el = h(`div.num.${cls}`, { style: 'position:absolute' }, text); this.world.append(el); this.nums.push({ el, p: new THREE.Vector3(), t: 0, vx, who: 'player', k, w: el.offsetWidth / 2 + 8 }); return el; }
  /** 戰鬥事件 → 浮字與按鈕的反應。打中了要看得到數字，按了沒用出來要當場說原因。 */
  battle(ev: BattleEvent[], g: Game) {
    const D = this.data, at = (id: string, k = 1) => g.dir.at(id, k, new THREE.Vector3()).add(new THREE.Vector3((Math.random() - 0.5) * 0.5, 0.1, (Math.random() - 0.5) * 0.3)), skillOf = (move: string) => Object.values(D.skills).find(q => q.move === move);
    for (const e of ev) switch (e.type) {
      case 'start': { const q = e.id === 'player' ? skillOf(e.move) : undefined; if (q) { this.hd.fx('skill', 'cast'); this.over(q.name, 'cast', 1.16).classList.add(q.element); } break; }
      case 'hit': { const q = e.by === 'player' ? skillOf(e.move) : undefined; this.pop(String(e.amount), (e.id === 'player' ? '.me' : e.crit ? '.crit' : '') + (q ? `.sk.${q.element}` : ''), at(e.id, 0.78)); break; }
      case 'block': if (e.id !== 'player') this.pop('架住', '.low', at(e.id, 0.9)); break; case 'parry': this.pop('精準格擋', '.word', at('player', 1.05)); break; case 'absorb': this.pop('化解', '.word', at('player', 1.05)); break; case 'evade': this.pop('避', '', at('player', 1)); break;
      case 'break': this.pop(e.id === 'player' ? '架勢潰散' : '破勢', '.word', at(e.id, 1.34)); break; case 'crash': this.pop('撞暈了', '.word', at(e.id, 1.4)); break; case 'phase': if (e.line) this.line(e.line); break;
      case 'drink': this.hd.fx('drink', 'cast'); break;
      case 'cooldown': this.hd.fx('skill', 'deny'); this.over(`${D.skills[e.skill]!.name}還要 ${Math.ceil(e.left)} 秒`, 'deny', 1.16); break;
      case 'no_mp': this.hd.fx('skill', 'deny'); this.hd.fx('mp', 'deny'); this.over(`真氣不足，要 ${e.need}`, 'deny', 1.16); break;
      case 'no_tonic': this.hd.fx('drink', 'deny'); this.over(e.full ? '氣血已滿，藥先留著' : '身上沒有傷藥', 'deny', 1.16); break;
      default: break;
    }
  }
  private line(t: string) { this.zoneOn = false; this.bannerEl.replaceChildren(h('span', null, t)); this.bannerEl.classList.remove('hide'); this.bannerT = 3; }
  bark(id: string, text: string) { this.barkId = id; this.barkT = 5.2; this.barkEl.replaceChildren(...words(text)); }
  zone(name: string, sub: string) { if (this.qbanT > 0 && this.qnow) { this.qbanT = 0; this.qban.classList.add('hide'); this.qq.unshift(this.qnow); } /* 地名先出，正在顯示的手札卡退回去排隊 */ this.zoneOn = true; this.barkT = 0; this.barkEl.classList.add('hide'); this.bannerEl.replaceChildren(h('b', null, name), h('em'), h('span', null, sub)); this.bannerEl.classList.remove('hide'); this.bannerT = 3.4; }
  toast(text: string, kind = '', ic?: string) { const e = h('div.toast' + (kind ? '.' + kind : ''), null, ic ? icon(ic) : null, text); this.toasts.prepend(e); while (this.toasts.children.length > (innerHeight < 66 * parseFloat(getComputedStyle(document.documentElement).fontSize) ? 3 : 5)) this.toasts.lastElementChild!.remove(); setTimeout(() => { e.classList.add('out'); setTimeout(() => e.remove(), 700); }, 3600 + text.length * 60); }
  signal(s: Signal, g: Game) {
    if (s.type === 'message') this.toast(s.text); else if (s.type === 'item' && s.count > 0) { const it = this.data.items[s.item]!; this.toast(`${it.name}${s.count > 1 ? ` ×${s.count}` : ''}`, '', it.icon); } else if (s.type === 'gold' && s.amount) this.toast(`${s.amount > 0 ? '得' : '付'}銀 ${Math.abs(s.amount)} 文`); else if (s.type === 'chronicle') { this.toast('手札添了一筆'); } else if (s.type === 'level') this.qshow('修為精進', `第${han(s.level)}重`, '體力與真氣回復，得一點領悟'); else if (s.type === 'learn') { const k = this.data.skills[s.skill]!; this.qshow('習得劍意', k.name, k.role); } else if (s.type === 'quest') { const q = this.data.quests[s.quest]!, st = q.stages[s.stage]!; this.qshow(st.end === 'complete' ? '事了' : st.end ? '錯過' : g.core.state.quests[s.quest] && Object.keys(q.stages)[0] === s.stage ? '新的牽掛' : '手札', q.name, st.text); this.hd.track(st.end ? 'main' : s.quest); }
  }
  private qshow(a: string, b: string, c: string) { const f = () => { this.qban.replaceChildren(h('small', null, a), h('b', null, b), h('span', null, c)); this.qban.classList.remove('hide'); this.qbanT = 3.6; this.qnow = f; }; if (this.qbanT > 0 || this.qq.length || this.bannerT > 0 || this.g?.battle?.inCombat || this.root.classList.contains('busy')) this.qq.push(f); else f(); }
  // ---------- 引導 ----------
  private teachK = ''; private zoneOn = false; private qnow: (() => void) | null = null;
  teach(k: string, g: Game) {
    const touch = g.input.device === 'touch', K = HINT[g.input.device], q = (s?: string) => key(s ?? ''), p = (...x: (Node | string)[]) => { const out: HTMLElement[] = []; let t: HTMLElement | null = null; for (const n of x) if (n instanceof HTMLElement && n.tagName !== 'B') out.push(h('span.kp', null, n, t = h('span'))); else { if (!t) out.push(t = h('span')); t.append(n); } return h('p', null, ...out); }; /* 按鍵和它的說明綁在一起，折行時不拆開 */ const x0 = g.dir.heroAt.clone(); const T: Record<string, [HTMLElement[], (g: Game) => boolean, string?]> = {
      move: [touch ? [p(q(K.move), '走動，推到底是跑'), p(q(K.look), '看四周')] : [p(q(K.move), '走動', q(K.look), '看四周'), p(q(K.run), g.input.device === 'keys' ? '按住放慢腳步' : '跑')], z => z.dir.heroAt.distanceTo(x0) > 7, 'talk'], talk: [touch ? [p('走近人或物，', q(K.interact), '就能交談、察看、進門'), p(q(K.bag), '行囊、地圖、手札')] : [p('走近人或物，按', q(K.interact), '交談、察看、進門'), p(q(K.bag), '行囊', q(K.map), '地圖', q(K.journal), '手札')], z => z.mode === 'talk' || z.zone.kind === 'interior'], exit: [[p('要出去，回頭走出大門就行'), p(...(touch ? ['靠近門口', q(K.interact), '也可以'] : ['站在門邊按', q(K.interact), '也可以']))], z => z.zone.kind !== 'interior'], [g.data.bindings.training.tutorial]: [[p(g.data.bindings.training.hint), p(q(K.light), '輕擊四次成連斬', q(K.heavy), '重劈', q(K.skill), '劍意')], z => !!z.core.state.vars.global[z.data.bindings.training.done]], lock: [[p(q(K.lock), '鎖定對手', q(K.dodge), '閃避。紅圈只能閃'), p(q(K.guard), '格擋；恰在刀落時按下，', h('b', null, '精準格擋'), '能破開架勢')], z => !z.battle?.inCombat && z.dir.heroAt.distanceTo(x0) > 26], parry: [[p('他出劍前，劍尖會先亮。', q(K.guard), '在劍到的一刻按下'), p('擋準了，立刻', q(K.light), '還一劍')], z => !z.battle?.inCombat], spring: [[p('山泉能補滿體力與真氣，隨時可以回來喝')], () => false],
    }; const t = T[k]; if (!t) return; this.teachK = k; this.teachEl.replaceChildren(...t[0]); this.teachEl.classList.remove('hide'); this.teachT = 0; this.teachDone = z => { const ok = t[1](z); if (ok && t[2]) setTimeout(() => g.teach(t[2]!), 1600); return ok; };
  }
  // ---------- 對話 ----------
  say(who: string | null, text: string | null, options: DialogueView['options'] = [], more = false, choose?: (i: number) => void, next?: () => void) {
    if (text === null) { this.talkEl.classList.add('hide'); this.opts.classList.add('hide'); return; } this.talkEl.classList.remove('hide'); this.talkEl.classList.toggle('nar', !who || /^（.*）$/.test(text)); txt(this.who, who ?? ''); this.who.style.visibility = who ? 'visible' : 'hidden'; this.tx.textContent = text; this.talkEl.classList.toggle('long', text.length > 44); this.optCb = choose ?? null; this.nextCb = next ?? null; this.optList = options; this.optI = 0; this.more.style.display = options.length ? 'none' : 'flex'; this.more.replaceChildren(this.g.input.device === 'touch' ? '輕點' : key(HINT[this.g.input.device].interact!), more ? '完' : '續');
    this.opts.classList.toggle('hide', !options.length); this.opts.classList.toggle('many', options.length > 3); this.opts.classList.toggle('most', options.length > 5); this.opts.replaceChildren(...options.map((o, i) => h('button.' + (o.ink === 'red' ? 'red' : 'pl'), { onclick: () => { this.optI = i; this.confirm(); }, onmousemove: (e: MouseEvent) => { if ((e.movementX || e.movementY) && this.optI !== i) { this.optI = i; this.mark(); } } }, o.label))); this.mark();
  }
  private mark() { [...this.opts.children].forEach((e, i) => e.classList.toggle('sel', i === this.optI)); }
  pick(d: number) { if (this.optList.length) { this.optI = (this.optI + d + this.optList.length) % this.optList.length; this.mark(); } }
  /** 選項排成兩欄（直著排，每欄三個）時，左右鍵換到隔壁那一欄。 */
  across(d: number) { const n = this.optList.length, i = this.optI; if (n > 3 && (d > 0 ? i < 3 : i > 2) && getComputedStyle(this.opts).display === 'grid') { this.optI = Math.min(n - 1, i + d * 3); this.mark(); } }
  choose(i: number) { if (this.optList[i]) { this.optI = i; this.confirm(); } }
  confirm() { if (this.optList.length) { const o = this.optList[this.optI]!; this.optList = []; this.optCb?.(o.index); } else this.nextCb?.(); }
  // ---------- 轉場與字幕 ----------
  async fade(to: number, ms = 450) { this.fader.style.transitionDuration = ms + 'ms'; void this.fader.offsetWidth; this.fader.style.opacity = String(to); await wait(ms + 30); }
  page(t: string | null, last = false, mid = false) { if (t === null) { this.pageEl.classList.add('hide'); return; } this.pageEl.classList.toggle('mid', mid || this.fader.style.opacity === '1'); this.pageEl.replaceChildren(h('span', null, ...words(t)), mid ? '' : h('small', null, this.g.input.device === 'touch' ? '輕點' : key(HINT[this.g.input.device].interact!), last ? '完' : '續')); this.pageEl.classList.remove('hide'); }
  async credits(ending: string) { this.credOn = true; const el = credits(ending); this.root.append(el); await this.fade(0, 10); const inn = el.firstElementChild as HTMLElement; let y = innerHeight, done = false; const stop = () => { done = true; }; this.credStop = stop; el.addEventListener('click', stop); const key2 = (e: KeyboardEvent) => { if (['Escape', 'Enter', 'KeyE', 'Space'].includes(e.code)) stop(); }; addEventListener('keydown', key2); let last = performance.now(); while (!done && y > -inn.offsetHeight) { await new Promise(r => requestAnimationFrame(r)); const n = performance.now(); y -= Math.min(80, n - last) * 0.055; last = n; inn.style.top = y + 'px'; } removeEventListener('keydown', key2); await this.fade(1, 500); el.remove(); this.credOn = false; }
  // ---------- 標題與敗北 ----------
  title(on: boolean) { this.titleEl?.remove(); this.titleEl = null; if (!on) return; const g = this.g, has = [0, 1, 2, 3].some(i => !!g.peek(i)); const B = (t: string, f: () => void, c = '') => h('button.btn.nav' + c, { onclick: f }, t); const start = () => { void this.leaveTitle(() => g.newGame()); }; this.titleEl = h('div.title' + (has ? '.saved' : ''), null, h('div.veil'), h('div.logo', { role: 'img', 'aria-label': '望雲村' }, h('i')), h('div.seal2', null, ...[...'水墨武俠'].map(c => h('i', null, c))), h('div.sub.shadow', null, '霧裡有燈，燈下有人'), h('nav', null, has ? B('續　行', () => { const i = g.latest(); void this.leaveTitle(() => g.load(i)); }, '.red') : null, B('新的旅程', start, has ? '' : '.red'), has ? B('讀取存檔', () => this.panels.show('save', g)) : null, B('設　定', () => this.panels.show('opt', g)), B('名　錄', () => { void this.fade(1).then(() => this.credits('')).then(() => this.fade(0)); })), h('div.foot.shadow', null, '點按或按鍵開聲　設定裡有遊戲手冊')); this.root.insertBefore(this.titleEl, this.panels.el); this.navCur = null; this.navMove('down'); }
  private leaving = false;
  async leaveTitle(f: () => Promise<boolean | void>) {
    if (this.leaving) return;
    this.leaving = true;
    try {
      this.g.audio.unlock();
      await this.fade(1, 600);
      this.title(false);
      this.closeAll();
      // A visible slot can still fail revision or snapshot checks. Keep other choices reachable.
      if (await f() === false) {
        this.title(true);
        await this.fade(0);
      }
    } finally { this.leaving = false; }
  }
  death(g: Game) {
    const go = async (f: () => Promise<boolean | void>) => {
      this.deadEl?.remove();
      this.deadEl = null;
      if (await f() === false) this.death(g);
    };
    const last = !!g.peek(0); this.deadEl = h('div.dead.shadow', null, h('b', null, '霧　沉'), h('div', null, '你聽見有人在很遠的地方，叫你的名字。'), h('div.btns', null, h('button.btn.red.nav', { onclick: () => void go(() => g.revive()) }, '從就近處醒來'), g.core.state.deaths >= 1 && !g.opt.easy ? h('button.btn.nav', { onclick: () => void go(() => { g.setOption('easy', true); return g.revive(); }) }, '改走遊山（受傷減三成）') : null, last ? h('button.btn.nav', { onclick: () => void go(() => g.load(0)) }, '回到上次歇腳') : null, h('button.btn.nav', { onclick: () => void go(async () => { await this.fade(1); await g.title(); }) }, '回標題'))); this.root.append(this.deadEl); this.navCur = null; this.navMove('down'); }
  // ---------- 導覽 ----------
  private get scope(): HTMLElement | null { return this.panels.open ? this.panels.el : (this.deadEl ?? this.titleEl); }
  private navMove(d: 'up' | 'down' | 'left' | 'right') { const s = this.scope; if (!s) return; const n = spatial(s, this.navCur && s.contains(this.navCur) ? this.navCur : null, d); if (n) { this.navCur?.classList.remove('sel'); this.navCur = n; n.classList.add('sel'); n.scrollIntoView({ block: 'nearest' }); n.dispatchEvent(new Event('navfocus')); } }
  resetNav() { this.navCur = null; }
  private credStop = () => { /* 名錄未開 */ };
  nav(acts: Act[]) { if (this.credOn) { if (acts.some(a => a === 'back' || a === 'interact' || a === 'dodge' || a === 'menu')) this.credStop(); return; } for (const a of acts) { const s = this.scope; if (!s) return; if (a === 'up' || a === 'down' || a === 'left' || a === 'right') { if (!this.panels.pan(a)) this.navMove(a); this.g.audio.ui('tick'); } else if (a === 'interact' || a === 'dodge') { if (this.navCur && s.contains(this.navCur)) this.navCur.click(); else this.navMove('down'); } else if (this.panels.open && (a === 'back' || a === 'bag' || a === 'menu' || a === 'map' || a === 'journal')) { this.exit(); return; } else if (this.panels.open && (a === 'tabL' || a === 'tabR')) this.panels.cycle(a === 'tabL' ? -1 : 1, this.g); } }
  exit() { if (this.panels.tab === 'guide') { this.open('opt', this.g); return; } if (this.g.mode === 'title') { this.panels.hide(); this.g.dir.dollOn = false; this.title(true); return; } this.g.close(); }
  open(tab: string, g: Game, arg?: string) { this.panels.show(tab, g, arg); this.navCur = null; }
  closeAll() { this.panels.hide(); if (this.g) this.g.dir.dollOn = false; this.navCur = null; this.deadEl?.remove(); this.deadEl = null; }
  /** 自動化測試與截圖用：把漸變直接跳到底。 */
  settle() { this.fader.style.transitionDuration = '0ms'; }
}
