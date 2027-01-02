// 即時戰鬥模擬：固定 60Hz、無 three.js 依賴、同種子同輸入必得同結果。
// 位置與敵人血量是即時狀態；凡是要進存檔的結果（受傷、耗氣、擊殺）一律走 core.dispatch()。
import type { Enemy, HitShape, Move } from '../data/schema.ts';
import type { GameCore } from './core.ts';
import type { Space } from './space.ts';
import { nextRandom, type RngState } from './rng.ts';
import { rollDamage } from './stats.ts';
import { evalCondition } from './dsl.ts';
import { BRAINS, type BrainState, newBrain } from './brains.ts';

export const HZ = 60, DT = 1 / HZ;
export const BUFFER_FRAMES = 9;            // 輸入緩衝 150ms
export const PARRY_FRAMES = 9;             // 精準格擋窗 150ms
const DODGE = { frames: 27, i0: 2, i1: 15, dist: 3.5, cancelAt: 17 };
const STAGGER = 130, STAGGER_BONUS = 1.5;
const RUN = 4.7, WALK = 1.6, STRAFE = 3.4;
/** 起步、煞車、回頭的加速度（公尺／秒²）：跑起來約 0.15 秒，放手約 0.11 秒停住，回頭先重煞再起步，全程約 0.22 秒。 */
const ACCEL = 32, BRAKE = 42, REVERSE = 64;
/** 推桿力道（0..1）→ 速度：半桿以內是走，往上連續加到跑，中間沒有跳階。 */
export const paceOf = (mag: number, run: boolean, top = RUN): number => !run ? WALK * mag : Math.min(top, mag <= 0.5 ? WALK * mag * 2 : WALK + (RUN - WALK) * (mag - 0.5) * 2);

export type ActorState = 'free' | 'attack' | 'dodge' | 'guard' | 'hurt' | 'stagger' | 'drink' | 'dead' | 'yield';
export interface PlayerInput {
  mx: number; mz: number;                  // 世界座標方向，長度 0..1
  run: boolean; light: boolean; heavy: boolean; dodge: boolean; guard: boolean; skill: boolean; drink: boolean;
  lock?: string | null;
}
export const NO_INPUT: PlayerInput = { mx: 0, mz: 0, run: false, light: false, heavy: false, dodge: false, guard: false, skill: false, drink: false };

export interface Actor {
  id: string; team: 'player' | 'foe'; kind: string; def: Enemy | null;
  x: number; z: number; face: number; radius: number;
  kx: number; kz: number;                  // 擊退速度
  vx: number; vz: number;                  // 本幀位移速度（給動畫對齊步幅）
  hp: number; maxHp: number; poise: number; maxPoise: number; poiseDelay: number;
  state: ActorState; t: number; stun: number;
  moveId: string | null; move: Move | null; hitSet: Set<string>; lunged: number; startup: number;
  dodgeDir: [number, number]; freeze: number; phase: number;
  home: [number, number]; brain: BrainState; alert: boolean; visible: number;
}
export interface Projectile { id: number; owner: string; team: 'player' | 'foe'; move: Move; x: number; z: number; y: number; vx: number; vz: number; life: number; radius: number; vfx: string }
export interface Hazard { id: number; owner: string; team: 'player' | 'foe'; move: Move; x: number; z: number; radius: number; life: number; every: number; next: number; arm: number; vfx: string }
export type BattleEvent =
  | { type: 'start'; id: string; move: string; startup: number }
  | { type: 'swing'; id: string; move: string }
  | { type: 'hit'; id: string; by: string; amount: number; crit: boolean; x: number; z: number; move: string; broken: boolean; heavy: boolean }
  | { type: 'block'; id: string; by: string; x: number; z: number }
  | { type: 'parry'; id: string; by: string; x: number; z: number }
  | { type: 'evade'; id: string; by: string }
  | { type: 'absorb'; id: string; by: string }
  | { type: 'break'; id: string }
  | { type: 'death'; id: string; kind: string }
  | { type: 'dodge'; id: string }
  | { type: 'drink'; id: string }
  | { type: 'alert'; id: string }
  | { type: 'phase'; id: string; phase: number; line?: string }
  | { type: 'vanish'; id: string } | { type: 'appear'; id: string }
  | { type: 'crash'; id: string }
  | { type: 'yield'; id: string; kind: string } | { type: 'duel_lost'; id: string }
  | { type: 'shoot'; pid: number; move: string } | { type: 'hazard'; hid: number; move: string }
  /** 按了卻沒用出來，都要說得出原因：真氣不夠、還在調息、沒帶藥、不需要喝。 */
  | { type: 'no_mp'; skill: string; need: number } | { type: 'cooldown'; skill: string; left: number } | { type: 'no_tonic'; full: boolean }
  | { type: 'player_down' };

export interface BattleOptions { zone: string; space: Space; seed: number; onlyDuel?: string }
const angDiff = (a: number, b: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };

export class Battle {
  readonly core: GameCore; readonly zone: string; readonly space: Space;
  readonly rng: RngState;
  frame = 0;
  player: Actor; foes: Actor[] = [];
  projectiles: Projectile[] = []; hazards: Hazard[] = [];
  events: BattleEvent[] = [];
  cooldowns: Record<string, number> = {};
  lock: string | null = null;
  /** 難度：1 = 江湖，0.7 = 遊山（受傷減少、前搖變長）。 */
  assist = 1;
  private buffer: { act: 'light' | 'heavy' | 'dodge' | 'skill' | 'drink'; at: number } | null = null;
  private guardAt = -999; private lastParryTry = -999; private riposteUntil = -1; private critUntil = -1;
  private nextId = 1;
  /** 主角腳下的速度，跨幀保留；離開移動狀態就歸零。 */
  private pace: [number, number] = [0, 0];
  /** 攻擊權杖：同時只有一名近戰、一名遠程在出手，其餘的繞圈等候。 */
  tokens = { melee: null as string | null, ranged: null as string | null, gapUntil: 0 };

  constructor(core: GameCore, o: BattleOptions) {
    this.core = core; this.zone = o.zone; this.space = o.space; this.rng = { s: o.seed >>> 0 };
    const s = core.state;
    this.player = this.makeActor('player', 'player', 'player', null, s.pos[0], s.pos[1], s.face);
    this.player.hp = s.hp;
    for (const sp of core.data.zones[o.zone]!.enemies) this.trySpawn(sp);
  }
  private makeActor(id: string, team: 'player' | 'foe', kind: string, def: Enemy | null, x: number, z: number, face: number): Actor {
    const st = this.core.stats;
    return {
      id, team, kind, def, x, z, face, radius: def?.radius ?? 0.36, kx: 0, kz: 0, vx: 0, vz: 0,
      hp: def?.hp ?? this.core.state.hp, maxHp: def?.hp ?? st.hp, poise: def?.poise ?? st.poise, maxPoise: def?.poise ?? st.poise, poiseDelay: 0,
      state: 'free', t: 0, stun: 0, moveId: null, move: null, hitSet: new Set(), lunged: 0, startup: 0, dodgeDir: [0, 1], freeze: 0, phase: 0,
      home: [x, z], brain: newBrain(), alert: false, visible: 1,
    };
  }
  trySpawn(sp: { id: string; kind: string; pos: [number, number]; face: number; when?: import('../data/schema.ts').Condition | undefined; respawn?: number | undefined }): Actor | null {
    if (this.foes.some(f => f.id === sp.id) || !this.core.enemyAlive(sp)) return null;
    const def = this.core.data.enemies[sp.kind]!; const rec = this.core.state.enemies[sp.id];
    const p = rec?.pos ?? sp.pos;
    const a = this.makeActor(sp.id, 'foe', sp.kind, def, p[0], p[1], sp.face);
    a.home = [...sp.pos]; if (rec?.hp) a.hp = Math.min(def.hp, rec.hp);
    a.phase = def.phases.filter(ph => a.hp / a.maxHp <= ph.below).length;
    this.foes.push(a); return a;
  }
  /** 條件不再成立、又沒在交手的敵人退場：灶都點著了，霧就散；石敢回了家，弟兄們也走了。回傳離開的，畫面拿去淡出。 */
  retire(): Actor[] {
    const list = this.core.data.zones[this.zone]!.enemies, gone = this.foes.filter(f => !f.alert && f.state !== 'dead' && f.state !== 'yield' && list.some(e => e.id === f.id && e.when && !evalCondition(e.when, this.core.state)));
    if (gone.length) this.foes = this.foes.filter(f => !gone.includes(f));
    return gone;
  }
  /** 存檔前把即時狀態收攏成一條 sync 命令。 */
  sync(): void {
    const enemies: Record<string, { hp: number; pos: [number, number] }> = {};
    for (const f of this.foes) if (f.state !== 'dead' && f.state !== 'yield' && f.def!.brain !== 'dummy') {
      const moved = Math.hypot(f.x - f.home[0], f.z - f.home[1]) > 0.5 || f.hp < f.maxHp || this.core.state.enemies[f.id];
      if (moved) enemies[f.id] = { hp: Math.round(f.hp), pos: [Math.round(f.x * 100) / 100, Math.round(f.z * 100) / 100] };
    }
    this.core.dispatch({ type: 'sync', pos: [this.player.x, this.player.z], face: this.player.face, enemies });
  }
  get inCombat(): boolean { return this.foes.some(f => f.alert && f.state !== 'dead' && f.state !== 'yield'); }
  find(id: string | null | undefined): Actor | null { return id === 'player' ? this.player : this.foes.find(f => f.id === id) ?? null; }
  isInvulnerable(a: Actor): boolean {
    if (a.state === 'dodge') return a.t >= DODGE.i0 && a.t <= DODGE.i1;
    const i = a.move?.iframes; return (a.state === 'attack' && !!i && a.t >= i[0] && a.t <= i[1]) || a.visible < 0.35;
  }
  cooldownLeft(skill: string): number { return Math.max(0, (this.cooldowns[skill] ?? 0) - this.frame) / HZ; }

  // ---------- 主迴圈 ----------
  step(input: PlayerInput): void {
    this.frame++;
    this.stepPlayer(input);
    for (const f of this.foes) {
      if (f.freeze > 0) { f.freeze--; f.vx = f.vz = 0; continue; }
      this.regen(f);
      if (f.state === 'free' && f.def!.brain !== 'dummy' && this.player.state !== 'dead') BRAINS[f.def!.brain](this, f);
      this.stepActor(f);
    }
    this.separate(); this.holdSeal(); this.stepProjectiles(); this.stepHazards();
    if (this.tokens.melee && !this.holds(this.tokens.melee)) { this.tokens.melee = null; this.tokens.gapUntil = this.frame + 26; }
    if (this.tokens.ranged && !this.holds(this.tokens.ranged)) this.tokens.ranged = null;
    this.foes = this.foes.filter(f => f.state !== 'dead' || f.t < 240);
  }
  private holds(id: string): boolean { const a = this.find(id); return !!a && a.state === 'attack'; }
  takeToken(kind: 'melee' | 'ranged', id: string): boolean {
    if (this.tokens[kind] || (kind === 'melee' && this.frame < this.tokens.gapUntil)) return false;
    this.tokens[kind] = id; return true;
  }
  private regen(a: Actor): void {
    if (a.poiseDelay > 0) { a.poiseDelay--; return; }
    if (a.state !== 'stagger') a.poise = Math.min(a.maxPoise, a.poise + (a.def?.poiseRegen ?? 18) * DT);
  }

  private stepPlayer(input: PlayerInput): void {
    const p = this.player; const st = this.core.stats;
    p.maxHp = st.hp; p.maxPoise = st.poise; p.hp = this.core.state.hp;
    if (input.lock !== undefined) this.lock = input.lock;
    if (this.lock) { const t = this.find(this.lock); if (!t || t.state === 'dead' || t.state === 'yield') this.lock = null; }
    for (const act of ['light', 'heavy', 'dodge', 'skill', 'drink'] as const) if (input[act]) this.buffer = { act, at: this.frame };
    const q = this.buffer; if (q) {
      if (p.state === 'hurt' && (q.act === 'dodge' || q.act === 'skill')) q.at = this.frame; // 挨打時按下的閃避與劍意留到能動的那一刻，不會白按
      else if (p.freeze > 0) q.at++; // 頓幀不算時間
      const landed = p.state === 'attack' && p.hitSet.size > 0 && q.act !== 'drink' && p.move?.cancel[q.act] !== undefined; // 照著命中的節奏按的下一招，不管早晚都等收招一到就接上；揮空才算過期
      if (!landed && this.frame - q.at > BUFFER_FRAMES) this.buffer = null;
    }
    if (p.freeze > 0) { p.freeze--; p.vx = p.vz = 0; return; }
    if (p.state === 'dead') { p.t++; return; }
    this.regen(p);
    this.playerActions(input);
    const mag = Math.min(1, Math.hypot(input.mx, input.mz)), was = p.state, V = this.pace; p.vx = p.vz = 0;
    if (p.state === 'free' || p.state === 'guard' || p.state === 'drink') {
      const foe = this.lock ? this.find(this.lock) : null, near = !!foe && Math.hypot(foe.x - p.x, foe.z - p.z) < 7.5, moving = mag > 0.03, dir = moving ? Math.atan2(input.mx, input.mz) : p.face;
      const spd = moving ? (p.state === 'free' ? paceOf(mag, input.run, near ? STRAFE : RUN) : 1.3 * mag) * (1 + (st.spd - 10) * 0.012) : 0, wx = Math.sin(dir) * spd, wz = Math.cos(dir) * spd;
      const dx = wx - V[0], dz = wz - V[1], d = Math.hypot(dx, dz), a = (!moving ? BRAKE : wx * V[0] + wz * V[1] < 0 ? REVERSE : ACCEL) * DT; if (d <= a) { V[0] = wx; V[1] = wz; } else { V[0] += dx / d * a; V[1] += dz / d * a; }
      if (moving) p.face += angDiff(p.face, foe && (near || !input.run) ? Math.atan2(foe.x - p.x, foe.z - p.z) : dir) * Math.min(1, 14 * DT); // 鎖定時面向對手側移，拉開距離才轉身跑
      else if (this.lock || p.state === 'guard') { const t = this.find(this.lock) ?? this.nearestFoe(6); if (t) p.face += angDiff(p.face, Math.atan2(t.x - p.x, t.z - p.z)) * 0.2; }
      if (V[0] || V[1]) { const top = Math.hypot(V[0], V[1]); if (this.translate(p, V[0] * DT, V[1] * DT, true)) { /* 撞上東西：只留下沿著牆面的那一份 */ const l = Math.hypot(p.vx, p.vz), k = l > top ? top / l : 1; V[0] = p.vx * k; V[1] = p.vz * k; } }
    } else V[0] = V[1] = 0;
    this.stepActor(p);
    if (was === 'dodge' && p.state === 'free' && mag > 0.3 && input.mx * p.dodgeDir[0] + input.mz * p.dodgeDir[1] > 0) { V[0] = p.dodgeDir[0] * STRAFE; V[1] = p.dodgeDir[1] * STRAFE; } // 閃完接著跑，不從零起步
  }
  private playerActions(input: PlayerInput): void {
    const p = this.player, s = p.state;
    if (s === 'hurt' || s === 'stagger') return;
    const canCancel = (k: 'light' | 'heavy' | 'dodge' | 'guard' | 'skill' | 'move'): boolean => {
      if (s === 'free' || s === 'guard') return true;
      if (s === 'dodge') return p.t >= DODGE.cancelAt;
      if (s === 'drink') return k === 'dodge' && p.t > 10;
      if (s !== 'attack' || !p.move) return false;
      const c = p.move.cancel[k]; return c !== undefined && p.t >= p.startup + p.move.active + c;
    };
    const b = this.buffer;
    if (b) {
      if (b.act === 'dodge' && canCancel('dodge')) {
        const mag = Math.hypot(input.mx, input.mz); this.buffer = null;
        p.dodgeDir = mag > 0.1 ? [input.mx / mag, input.mz / mag] : [-Math.sin(p.face), -Math.cos(p.face)];
        this.set(p, 'dodge'); this.events.push({ type: 'dodge', id: p.id }); return;
      }
      if (b.act === 'skill' && canCancel('skill')) {
        this.buffer = null; const id = this.core.state.activeSkill, sk = this.core.data.skills[id]!;
        if (this.cooldownLeft(id) > 0) { this.events.push({ type: 'cooldown', skill: id, left: this.cooldownLeft(id) }); return; }
        if (this.core.state.mp < sk.mp) { this.events.push({ type: 'no_mp', skill: id, need: sk.mp }); return; }
        this.core.dispatch({ type: 'mp', by: -sk.mp });
        this.cooldowns[id] = this.frame + Math.round((sk.cooldown + this.mod('cooldown')) * HZ);
        this.aim(input, 9); this.begin(p, sk.move, Math.max(4, this.core.data.moves[sk.move]!.startup + this.mod('startup'))); return;
      }
      if ((b.act === 'light' || b.act === 'heavy') && canCancel(b.act)) {
        this.buffer = null;
        let move: string = b.act === 'heavy' ? 'heavy' : 'light1';
        if (b.act === 'light') {
          if (this.frame <= this.riposteUntil) { move = 'riposte'; this.riposteUntil = -1; }
          else if (s === 'dodge') move = 'dash_cut';
          else if (s === 'attack' && p.move?.next) move = p.move.next;
          else if (s === 'free' && this.comboFrom && this.frame - this.comboAt < 14) move = this.comboFrom;
        }
        this.aim(input, 4.2); this.begin(p, move); return;
      }
      if (b.act === 'drink' && s === 'free') {
        this.buffer = null; const item = this.bestTonic(); if (!item || !this.helps(item)) { this.events.push({ type: 'no_tonic', full: !!item }); return; }
        this.set(p, 'drink'); p.brain.item = item; this.events.push({ type: 'drink', id: p.id }); return;
      }
    }
    if (input.guard) {
      if (s !== 'guard' && canCancel('guard') && s !== 'dodge') {
        // 連點格擋會縮短精準窗，避免亂按
        this.guardAt = this.frame - (this.frame - this.lastParryTry < 24 ? 5 : 0); this.lastParryTry = this.frame; this.set(p, 'guard');
      }
    } else if (s === 'guard') this.set(p, 'free');
    if (s === 'attack' && canCancel('move') && Math.hypot(input.mx, input.mz) > 0.3) { this.remember(p); this.set(p, 'free'); }
  }
  private comboFrom: string | null = null; private comboAt = -99;
  private remember(p: Actor): void { this.comboFrom = p.move?.next ?? null; this.comboAt = this.frame; }
  /** 快捷鍵會喝哪一帖：補體力的裡面挑分量最接近缺口的；體力滿了就改挑補真氣的。 */
  bestTonic(): string | null {
    const s = this.core.state, D = this.core.data.items, st = this.core.stats, k = s.hp < st.hp ? 'heal' : 'mp', need = k === 'heal' ? st.hp - s.hp : st.mp - s.mp;
    const all = Object.keys(s.inventory).filter(i => D[i]?.kind === 'consumable' && D[i]!.heal), some = all.filter(i => D[i]![k]), gap = (i: string) => Math.abs((D[i]![k] ?? 0) - need);
    return (some.length ? some : all).sort((a, b) => gap(a) - gap(b))[0] ?? null;
  }
  /** 現在喝下去有沒有用。什麼都不缺還喝，等於把藥倒掉。 */
  private helps(item: string): boolean { const it = this.core.data.items[item]!, s = this.core.state, st = this.core.stats; return (!!it.heal && s.hp < st.hp) || (!!it.mp && s.mp < st.mp); }
  mod(key: string, id = this.core.state.activeSkill): number {
    const lv = this.core.state.skills[id] ?? 1; let v = 0;
    for (const r of this.core.data.skills[id]!.ranks.slice(0, lv - 1)) v += r.mods[key] ?? 0; return v;
  }
  /** 出手前轉向：優先鎖定目標，其次輸入方向上最近的敵人。 */
  private aim(input: PlayerInput, range: number): void {
    const p = this.player; const mag = Math.hypot(input.mx, input.mz);
    const locked = this.find(this.lock); if (locked) { p.face = Math.atan2(locked.x - p.x, locked.z - p.z); return; }
    const want = mag > 0.2 ? Math.atan2(input.mx, input.mz) : p.face; let best: Actor | null = null, score = Infinity;
    for (const f of this.foes) {
      if (f.state === 'dead' || f.state === 'yield') continue; const d = Math.hypot(f.x - p.x, f.z - p.z); if (d > range) continue;
      const a = Math.abs(angDiff(want, Math.atan2(f.x - p.x, f.z - p.z))); if (a > (mag > 0.2 ? 1.2 : 2.2)) continue;
      const v = d + a * 2; if (v < score) { score = v; best = f; }
    }
    p.face = best ? Math.atan2(best.x - p.x, best.z - p.z) : want;
  }
  nearestFoe(range: number): Actor | null {
    let best: Actor | null = null, bd = range;
    for (const f of this.foes) { if (f.state === 'dead' || f.state === 'yield') continue; const d = Math.hypot(f.x - this.player.x, f.z - this.player.z); if (d < bd) { bd = d; best = f; } }
    return best;
  }

  // ---------- 動作 ----------
  set(a: Actor, state: ActorState): void { a.state = state; a.t = 0; if (state !== 'attack') { a.move = null; a.moveId = null; } }
  begin(a: Actor, moveId: string, startup?: number): void {
    const m = this.core.data.moves[moveId]; if (!m) throw new Error('未知招式 ' + moveId);
    a.state = 'attack'; a.t = 0; a.moveId = moveId; a.move = m; a.hitSet = new Set(); a.lunged = 0;
    a.startup = startup ?? (a.team === 'foe' ? Math.round(m.startup / this.assist ** 0.5) : m.startup);
    this.events.push({ type: 'start', id: a.id, move: moveId, startup: a.startup });
  }
  translate(a: Actor, dx: number, dz: number, walk = false): boolean {
    const r = walk ? this.space.glide(a.x, a.z, dx, dz, a.radius, a === this.player) : this.space.move(a.x, a.z, dx, dz, a.radius);
    a.vx += (r.x - a.x) / DT; a.vz += (r.z - a.z) / DT; a.x = r.x; a.z = r.z; return r.hit;
  }
  private stepActor(a: Actor): void {
    a.t++; const enemy = a.team === 'foe'; if (enemy && a.state !== 'free') a.vx = a.vz = 0;
    if (Math.abs(a.kx) + Math.abs(a.kz) > 0.01) {
      this.space.move(a.x, a.z, 0, 0, a.radius);
      const r = this.space.move(a.x, a.z, a.kx * DT, a.kz * DT, a.radius); a.x = r.x; a.z = r.z; a.kx *= 0.86; a.kz *= 0.86;
    }
    switch (a.state) {
      case 'dodge': {
        const k = a.t <= DODGE.frames ? Math.sin(Math.PI * Math.min(1, a.t / DODGE.frames + 0.12)) : 0;
        this.translate(a, a.dodgeDir[0] * k * DODGE.dist * 1.66 / DODGE.frames, a.dodgeDir[1] * k * DODGE.dist * 1.66 / DODGE.frames);
        if (a.t >= DODGE.frames) this.set(a, 'free'); break;
      }
      case 'attack': this.stepAttack(a); break;
      case 'guard': if (enemy && a.t >= a.stun) this.set(a, 'free'); break;
      case 'hurt': if (a.t >= a.stun) this.set(a, 'free'); break;
      case 'stagger': if (a.t >= a.stun) { a.poise = a.maxPoise; this.set(a, 'free'); } break;
      case 'drink':
        if (a.t === 34 && a.brain.item && this.core.state.inventory[a.brain.item]) this.core.dispatch({ type: 'use_item', item: a.brain.item });
        if (a.t >= 48) this.set(a, 'free'); break;
      default: break;
    }
  }
  private stepAttack(a: Actor): void {
    const m = a.move!, foe = a.team === 'foe', end = a.startup + m.active;
    const target = foe ? this.player : this.find(this.lock);
    if (a.t <= a.startup * 0.82 && m.track && target) {
      const want = Math.atan2(target.x - a.x, target.z - a.z); a.face += Math.max(-m.track * DT, Math.min(m.track * DT, angDiff(a.face, want)));
    }
    // 位移集中在前搖末段到判定結束
    if (m.lunge && a.t > a.startup - 4 && a.t <= end) {
      let step = m.lunge / (m.active + 4);
      if (target && m.lunge < 5 && !m.iframes) { const d = Math.hypot(target.x - a.x, target.z - a.z) - a.radius - target.radius - 0.35; step = Math.min(step, Math.max(0, d)); }
      let sx = Math.sin(a.face) * step, sz = Math.cos(a.face) * step;
      if (foe && target && m.lunge >= 5 && a.def?.brain !== 'boar') { // 長突刺從身側掠過，不從人身上穿過去
        const dx = target.x - a.x, dz = target.z - a.z, fx = Math.sin(a.face), fz = Math.cos(a.face), ahead = dx * fx + dz * fz, side = dx * fz - dz * fx, need = a.radius + target.radius + 0.42 - Math.abs(side);
        if (need > 0 && ahead > -0.6 && ahead < 2.6) { const k = Math.min(need, 0.42) * (side > 0 ? -1 : 1); sx += fz * k; sz -= fx * k; }
      }
      const hit = this.translate(a, sx, sz);
      if (hit && a.def?.brain === 'boar' && a.moveId === 'boar_charge' && a.t > a.startup + 4) {
        this.events.push({ type: 'crash', id: a.id }); a.poise = 0; a.stun = STAGGER + 20; this.set(a, 'stagger'); return;
      }
    }
    if (a.t === a.startup + 1) {
      this.events.push({ type: 'swing', id: a.id, move: a.moveId! });
      const sh = m.shape; if (sh.type === 'projectile') this.shoot(a, m, sh); else if (sh.type === 'zone') this.placeHazard(a, m, sh);
    }
    // 穿身的招（流光）人一衝出去就算數：位移比判定早四格起步，只等判定幀的話，貼身的敵人在那之前就被越過去了，永遠打不到
    const live = m.lunge && m.iframes ? a.startup - 4 : a.startup;
    if (a.t > live && a.t <= end && m.shape.type !== 'projectile' && m.shape.type !== 'zone' && a.moveId !== 'skill_water')
      for (const v of foe ? [this.player] : this.foes) if (!a.hitSet.has(v.id) && v.state !== 'dead' && v.state !== 'yield' && this.inShape(a, m.shape, v)) { a.hitSet.add(v.id); this.resolve(a, v, m); }
    if (a.t === end + 1 && a.moveId === 'skill_wind') this.noteSkillEnd(); // 人一穿過去就算數，收招被下一劍取消也不會落空
    if (a.t >= end + m.recovery) {
      const next = m.next, brain = a.brain;
      if (foe && next && brain.chain > 0) { brain.chain--; this.begin(a, next); return; }
      if (!foe) this.remember(a);
      this.set(a, 'free'); if (foe) brain.rest = this.frame + 24 + Math.floor(nextRandom(this.rng) * 40);
    }
  }
  inShape(a: Actor, s: HitShape, v: Actor): boolean {
    const dx = v.x - a.x, dz = v.z - a.z, d = Math.hypot(dx, dz), fx = Math.sin(a.face), fz = Math.cos(a.face);
    if (s.type === 'arc') return d <= s.reach + v.radius && (d < 0.6 || Math.abs(angDiff(a.face, Math.atan2(dx, dz))) <= s.arc * Math.PI / 360);
    if (s.type === 'line') { const f = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx); return f >= -0.3 && f <= s.reach + v.radius && side <= s.width / 2 + v.radius; }
    if (s.type === 'circle') return Math.hypot(v.x - a.x - fx * this.reachOf(a, s.offset), v.z - a.z - fz * this.reachOf(a, s.offset)) <= s.radius + v.radius;
    return false;
  }
  /** 驚蟄落點：有鎖定就落在目標身上，否則落在固定距離。 */
  reachOf(a: Actor, offset: number): number {
    if (a.team !== 'player' || offset < 3) return offset;
    const t = this.find(this.lock) ?? this.nearestFoe(9); return t ? Math.min(9, Math.hypot(t.x - a.x, t.z - a.z)) : offset;
  }

  // ---------- 命中結算：唯一入口 ----------
  private resolve(a: Actor | null, v: Actor, m: Move, from?: { x: number; z: number; owner: string; team: 'player' | 'foe'; onReflect?: () => void }): void {
    const by = a?.id ?? from!.owner, ax = a?.x ?? from!.x, az = a?.z ?? from!.z, team = a?.team ?? from!.team;
    if (this.isInvulnerable(v)) { if (v.team === 'player') this.events.push({ type: 'evade', id: v.id, by }); return; }
    const toward = Math.atan2(ax - v.x, az - v.z), facing = Math.abs(angDiff(v.face, toward)) < 1.25;
    // 聽溪：架勢中受擊即化解並反震
    if (v.team === 'player' && v.moveId === 'skill_water' && v.t > v.startup && v.t <= v.startup + v.move!.active) {
      this.events.push({ type: 'absorb', id: v.id, by }); const water = v.move!;
      this.core.dispatch({ type: 'heal', by: Math.round(this.core.stats.hp * 0.1 * (this.mod('heal', 'tingxi') || 1)) });
      if (this.mod('refund', 'tingxi')) this.core.dispatch({ type: 'mp', by: this.mod('refund', 'tingxi') });
      from?.onReflect?.();
      for (const f of this.foes) if (f.state !== 'dead' && f.state !== 'yield' && this.inShape(v, water.shape, f)) this.damage(v, f, water, by);
      v.t = v.startup + water.active; return;
    }
    if (v.team === 'player' && v.state === 'guard' && facing && m.guardable) {
      if (m.parryable && this.frame - this.guardAt <= PARRY_FRAMES) {
        this.events.push({ type: 'parry', id: v.id, by, x: (ax + v.x) / 2, z: (az + v.z) / 2 });
        v.freeze = 6; this.riposteUntil = this.frame + 50; v.poise = Math.min(v.maxPoise, v.poise + 20); this.lastParryTry = -999;
        this.core.dispatch({ type: 'mp', by: 5 });
        if (from) { from.onReflect?.(); return; }
        a!.freeze = 9; this.hurtPoise(a!, 34 + m.poise * 0.5); if (a!.state !== 'stagger') { a!.stun = 42; a!.brain.chain = 0; this.set(a!, 'hurt'); }
        return;
      }
      this.events.push({ type: 'block', id: v.id, by, x: (ax + v.x) / 2, z: (az + v.z) / 2 });
      v.freeze = 3; if (a) a.freeze = 3;
      this.push(v, ax, az, m.knockback * 0.5 + 0.2);
      v.poise -= m.poise; v.poiseDelay = 50;
      const st = this.core.stats; const chip = rollDamage({ power: this.power(by, m, team), mul: m.power * this.assist, def: st.def, guard: 0.15 }, this.rng).amount;
      this.core.dispatch({ type: 'hurt', amount: Math.min(chip, Math.max(0, this.core.state.hp - 1)), by }); // 格擋不致死
      if (v.poise <= 0) { v.poise = 0; v.stun = 62; this.set(v, 'stagger'); this.events.push({ type: 'break', id: v.id }); }
      return;
    }
    if (v.team === 'foe' && v.state === 'guard' && facing && m.guardable && m.poise < 25 && m.scale !== 'ling') { // 劍意花了真氣，不會被一把架住就白放
      this.events.push({ type: 'block', id: v.id, by, x: (ax + v.x) / 2, z: (az + v.z) / 2 }); v.freeze = 3; if (a) a.freeze = 4; this.hurtPoise(v, m.poise * 0.8); return;
    }
    this.damage(a, v, m, by, from);
  }
  private power(by: string, m: Move, team: 'player' | 'foe'): number {
    if (team === 'player') { const st = this.core.stats; return m.scale === 'ling' ? st.ling + st.atk * 0.45 : st.atk; }
    return this.find(by)?.def?.atk ?? 20;
  }
  private damage(a: Actor | null, v: Actor, m: Move, by: string, from?: { x: number; z: number; owner: string; team: 'player' | 'foe' }): void {
    const team = a?.team ?? from!.team, st = this.core.stats, broken = v.state === 'stagger';
    let mul = m.power; if (team === 'foe') mul *= this.assist; if (broken) mul *= STAGGER_BONUS;
    if (broken && a?.moveId === 'skill_thunder' && this.mod('vs_broken', 'jingzhe')) mul *= this.mod('vs_broken', 'jingzhe');
    if (v.kind === 'wraith' && m === this.core.data.moves.skill_fire) mul *= 2.2;       // 霧傀怕火
    const sure = team === 'player' && this.frame <= this.critUntil;
    const r = rollDamage({ power: this.power(by, m, team), mul, def: v.team === 'player' ? st.def : v.def!.def, luck: team === 'player' ? (sure ? 100 : st.luck) : 3 }, this.rng);
    if (sure) { this.critUntil = -1; if (!r.crit) { r.amount = Math.round(r.amount * 1.6); r.crit = true; } }
    const heavy = m.poise >= 24;
    this.events.push({ type: 'hit', id: v.id, by, amount: r.amount, crit: r.crit, x: v.x, z: v.z, move: a?.moveId ?? '', broken, heavy });
    const stop = m.hitstop + (r.crit ? 2 : 0); v.freeze = Math.max(v.freeze, stop + 1); if (a) a.freeze = Math.max(a.freeze, stop);
    this.push(v, a?.x ?? from!.x, a?.z ?? from!.z, m.knockback * (v.def?.boss ? 0.3 : v.def?.brain === 'boar' ? 0.5 : 1));
    if (v.team === 'player') {
      const victory = a && this.core.data.bindings.duels[a.kind]?.victory;
      if (a && victory && r.amount >= this.core.state.hp) { // 比試不致死：點到為止
        this.core.dispatch({ type: 'hurt', amount: Math.max(0, this.core.state.hp - 1), by }); v.hp = 1; v.stun = 90; this.set(v, 'hurt');
        this.set(a, 'yield'); a.alert = false; this.events.push({ type: 'duel_lost', id: a.id }); this.core.dispatch({ type: 'event', name: victory }); return;
      }
      this.core.dispatch({ type: 'hurt', amount: r.amount, by }); v.hp = this.core.state.hp; v.poise = Math.max(0, v.poise - m.poise * 0.6); v.poiseDelay = 60;
      if (v.hp <= 0) { this.set(v, 'dead'); this.events.push({ type: 'player_down' }); return; }
      if (!(v.state === 'attack' && v.move?.armor && !heavy)) { v.stun = m.stun; this.set(v, 'hurt'); }
      return;
    }
    if (v.def!.brain === 'dummy') { v.stun = 10; this.trainingHit(a?.moveId ?? '', m); return; }
    v.hp -= r.amount; v.alert = true;
    if (m.scale === 'atk') this.core.dispatch({ type: 'mp', by: heavy ? 3 : 2 });       // 出劍養氣
    if (this.checkYield(v)) return;
    if (v.hp <= 0) { this.kill(v); return; }
    const ph = v.def!.phases[v.phase];
    if (ph && v.hp / v.maxHp <= ph.below) {
      v.phase++; v.brain.queue = ['phase']; v.poise = v.maxPoise; v.stun = 110; this.set(v, 'hurt'); v.brain.immune = this.frame + 130;
      this.events.push({ type: 'phase', id: v.id, phase: v.phase, ...(ph.line ? { line: ph.line } : {}) }); return;
    }
    if (broken) return;
    const elite = v.def!.boss || v.def!.brain === 'duelist', armored = v.state === 'attack' && ((v.move?.armor && v.t > v.startup * 0.45) || (elite && !heavy));
    this.hurtPoise(v, m.poise); if ((v.state as ActorState) === 'stagger') return;
    // 頭目與出招中的精英只被重擊打斷；其餘在硬直中
    if (this.frame - v.brain.lastHit > 45) v.brain.juggle = 0; v.brain.lastHit = this.frame; const guts = v.def!.guts; if (v.brain.juggle >= guts) { v.brain.juggle = 0; v.brain.immuneStun = this.frame + 80; v.brain.rest = this.frame; }
    if (!armored && this.frame >= v.brain.immuneStun && (!v.def!.boss || heavy)) { v.brain.juggle++; v.stun = Math.round(m.stun * (v.def!.boss ? 0.6 : 1)); v.brain.chain = 0; this.set(v, 'hurt'); }
  }
  private trainingHit(moveId: string, m: Move): void {
    const { quest, stage, steps } = this.core.data.bindings.training;
    if (this.core.state.quests[quest] !== stage) return;
    const step = steps.find(s => 'move' in s ? moveId === s.move : m.scale === s.scale);
    if (step && !this.core.state.vars.global[step.flag]) this.core.dispatch({ type: 'event', name: step.event });
  }
  private hurtPoise(v: Actor, amount: number): void {
    if (v.team === 'player' || v.state === 'stagger' || this.frame < v.brain.immune) return;
    v.poise -= amount; v.poiseDelay = 90;
    if (v.poise <= 0) { v.poise = 0; v.stun = v.def?.boss ? STAGGER + 40 : STAGGER; v.brain.chain = 0; this.set(v, 'stagger'); this.events.push({ type: 'break', id: v.id }); }
  }
  /** 比試：打到三成血就收手，不取性命。石敢可由劇情設定為可勸降。 */
  private checkYield(v: Actor): boolean {
    const rule = this.core.data.bindings.duels[v.kind];
    if (v.def!.brain !== 'duelist' || !rule || v.hp / v.maxHp > rule.threshold) return false;
    v.hp = Math.max(1, v.hp); this.set(v, 'yield'); v.alert = false; this.events.push({ type: 'yield', id: v.id, kind: v.kind });
    this.core.dispatch({ type: 'event', name: rule.yieldEvent }); return true;
  }
  kill(v: Actor): void {
    v.hp = 0; this.set(v, 'dead'); v.alert = false; const near = 1.75 - Math.hypot(v.x - this.player.x, v.z - this.player.z); if (near > 0 && !v.def!.boss) this.push(v, this.player.x, this.player.z, near); /* 倒下時退開，不疊在腳上 */ this.events.push({ type: 'death', id: v.id, kind: v.kind });
    this.core.dispatch({ type: 'slay', zone: this.zone, spawn: v.id, kind: v.kind });
  }
  private push(v: Actor, ax: number, az: number, dist: number): void {
    const dx = v.x - ax, dz = v.z - az, d = Math.hypot(dx, dz) || 1, k = dist * HZ * 0.14; v.kx = dx / d * k; v.kz = dz / d * k;
  }

  // ---------- 投射物與區域 ----------
  private shoot(a: Actor, m: Move, s: Extract<HitShape, { type: 'projectile' }>): void {
    const n = s.count ?? 1;
    for (let i = 0; i < n; i++) {
      const ang = a.face + (n > 1 ? (i / (n - 1) - 0.5) * (s.spread ?? 0) * Math.PI / 180 : 0); const pid = this.nextId++;
      this.projectiles.push({ id: pid, owner: a.id, team: a.team, move: m, x: a.x + Math.sin(ang) * 0.6, z: a.z + Math.cos(ang) * 0.6, y: 1.2, vx: Math.sin(ang) * s.speed, vz: Math.cos(ang) * s.speed, life: s.life, radius: s.radius, vfx: m.vfx ?? 'arrow' });
      this.events.push({ type: 'shoot', pid, move: a.moveId! });
    }
  }
  private stepProjectiles(): void {
    for (const p of this.projectiles) {
      p.life -= DT; const nx = p.x + p.vx * DT, nz = p.z + p.vz * DT;
      if (this.space.raycast(p.x, p.z, nx, nz) < 1) { p.life = 0; continue; }
      p.x = nx; p.z = nz;
      for (const v of p.team === 'foe' ? [this.player] : this.foes) {
        if (p.life <= 0 || v.state === 'dead' || v.state === 'yield' || Math.hypot(v.x - p.x, v.z - p.z) > p.radius + v.radius) continue;
        let reflected = false;
        this.resolve(null, v, p.move, { x: p.x - p.vx * 0.1, z: p.z - p.vz * 0.1, owner: p.owner, team: p.team, onReflect: () => {
          reflected = true; const o = this.find(p.owner), sp = Math.hypot(p.vx, p.vz) * 1.15; const ang = o ? Math.atan2(o.x - p.x, o.z - p.z) : Math.atan2(-p.vx, -p.vz);
          p.team = 'player'; p.owner = 'player'; p.vx = Math.sin(ang) * sp; p.vz = Math.cos(ang) * sp; p.life = 1.5;
        } });
        if (!reflected && !this.isInvulnerable(v)) p.life = 0;
      }
    }
    this.projectiles = this.projectiles.filter(p => p.life > 0);
  }
  private placeHazard(a: Actor, m: Move, s: Extract<HitShape, { type: 'zone' }>): void {
    const own = a.team === 'player'; const spots: [number, number][] = [];
    if (a.moveId === 'lu_rain') for (let i = 0; i < 4; i++) { const r = i ? 3 + nextRandom(this.rng) * 4 : 0, g = nextRandom(this.rng) * 6.283; spots.push([this.player.x + Math.sin(g) * r, this.player.z + Math.cos(g) * r]); }
    else spots.push([a.x + Math.sin(a.face) * s.offset, a.z + Math.cos(a.face) * s.offset]);
    spots.forEach(([x, z], i) => {
      const hid = this.nextId++;
      this.hazards.push({ id: hid, owner: a.id, team: a.team, move: m, x, z, radius: s.radius * (own ? this.mod('radius', 'liaoyuan') || 1 : 1), life: s.life + (own ? this.mod('life', 'liaoyuan') : 0), every: s.every, next: 0, arm: own ? 0 : 0.7 + i * 0.12, vfx: m.vfx ?? 'fire' });
      this.events.push({ type: 'hazard', hid, move: a.moveId! });
    });
  }
  private stepHazards(): void {
    for (const h of this.hazards) {
      if (h.arm > 0) { h.arm -= DT; continue; }
      h.life -= DT; h.next -= DT; if (h.next > 0) continue; h.next = h.every;
      for (const v of h.team === 'foe' ? [this.player] : this.foes)
        if (v.state !== 'dead' && v.state !== 'yield' && Math.hypot(v.x - h.x, v.z - h.z) <= h.radius + v.radius) this.resolve(null, v, h.move, { x: h.x, z: h.z, owner: h.owner, team: h.team });
    }
    this.hazards = this.hazards.filter(h => h.life > 0);
  }
  /** 退路封住沒有。主角進到裡面才封，封上後誰都不能再下去。 */
  sealed = false;
  private holdSeal(): void {
    const q = this.core.data.zones[this.zone]?.seal; if (!q) return; const p = this.player, on = evalCondition(q.when, this.core.state);
    if (!on) this.sealed = false; else if (!this.sealed && p.z < q.z - 1.2) this.sealed = true;
    if (on) for (const a of this.sealed ? [p, ...this.foes] : this.foes) if (a.x > q.x[0]! && a.x < q.x[1]! && a.z > q.z - (a === p ? 0 : 1)) a.z = q.z - (a === p ? 0 : 1); // 對手離劍影牆再遠一步，不會站到牆外
  }
  /** 角色彼此推開，敵人不重疊、也不穿過主角。 */
  private separate(): void {
    const all = [this.player, ...this.foes].filter(a => a.state !== 'dead' && a.visible > 0.35);
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i]!, b = all[j]!, min = a.radius + b.radius + (a.team === b.team ? 0.6 : 0.30);
      let dx = b.x - a.x, dz = b.z - a.z; const d = Math.hypot(dx, dz); if (d >= min) continue;
      if ((a.team === 'player' && (a.state === 'dodge' || a.moveId === 'skill_wind'))) continue; // 閃避與流光可穿身
      if (d < 1e-5) { dx = 1; dz = 0; } else { dx /= d; dz /= d; }
      const fixed = (x: Actor) => x.def?.brain === 'dummy' || x.state === 'yield'; const wa = fixed(a) ? 0 : fixed(b) ? 1 : a.team === 'player' ? 0.25 : 0.5, pen = Math.min(min - d, 0.12);
      const ra = this.space.move(a.x, a.z, -dx * pen * wa, -dz * pen * wa, a.radius); a.x = ra.x; a.z = ra.z;
      const rb = this.space.move(b.x, b.z, dx * pen * (1 - wa), dz * pen * (1 - wa), b.radius); b.x = rb.x; b.z = rb.z;
    }
  }
  drain(): BattleEvent[] { const e = this.events; this.events = []; return e; }
  /** 流光二階：穿身後短時間內必會心。 */
  noteSkillEnd(): void { const s = this.mod('crit_after', 'liuguang'); if (s) this.critUntil = this.frame + s * HZ; }
}
export { angDiff };
