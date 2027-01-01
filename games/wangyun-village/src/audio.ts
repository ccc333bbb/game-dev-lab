// Web Audio 即時合成。配樂只撥一根弦，場景聲、語音與打擊各走音效軌。
import { AIRS } from './score.ts';
import type * as THREE from 'three';
import { type Beat, BEATS, gradeOf } from './feel.ts';
import type { DialogueCue } from './data/schema.ts';
import type { Options } from './save.ts';
import type { Battle, BattleEvent } from './sim/battle.ts';
import { spoken } from './spoken.ts';
import { riverC } from './sim/terrain.ts';

const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
const QIN = .42;
/** 一根撥弦（Karplus–Strong）。一個音十幾萬個取樣點，整個現算畫面會頓一下，所以可以分很多格慢慢算。 */
class Pluck {
  readonly buf: AudioBuffer; private d: Float32Array; private r: Float32Array; private i = 0; private at = 0; private pv = 0; private a: number; private f: number; private k0: number; private k1: number;
  constructor(C: BaseAudioContext, m: number, bright: number, solo: boolean) {
    const sr = C.sampleRate, P = sr / hz(m) - (solo ? .5 - bright * .22 : 0), L = solo ? Math.ceil(P) - 1 : Math.floor(P), dec = bright > 0.8 ? 0.990 : 0.9975 - Math.max(0, m - 60) * 0.0001; this.buf = C.createBuffer(1, Math.floor(sr * (bright > 0.8 ? 1.3 : 3.6)), sr); this.d = this.buf.getChannelData(0); this.f = solo ? L + 1 - P : P - L; this.k0 = (0.5 + bright * 0.22) * dec; this.k1 = (0.5 - bright * 0.22) * dec;
    const r = (this.r = new Float32Array(L + 1)); let lp = 0; for (let i = 0; i <= L; i++) { lp += ((Math.random() * 2 - 1) - lp) * (0.25 + bright * 0.6); r[i] = lp; } const pp = Math.max(1, Math.floor(L * 0.13)), q = r.slice(); for (let i = 0; i <= L; i++) r[i] = q[i]! - q[(i + pp) % (L + 1)]!;
    // 琴弦先被撥離，再放手。保留短促指噪，固定頭幾個泛音，避免一次隨機激發把整支曲子的某根弦抵消。
    // 迴路長 L+1，內插縮短 f，低通再延遲約 .5 - bright * .22 個取樣。
    if (solo) for (let i = 0; i < r.length; i++) {
      const a = 2 * Math.PI * i / r.length;
      r[i] = .28 * r[i]! + .46 * Math.sin(a) + .21 * Math.sin(2*a) + .12 * Math.sin(3*a) + .045 * Math.sin(5*a);
    }
    this.a = r[0]!;
  }
  /** 往下算 k 個取樣點；整個音算完了回傳真。 */
  run(k: number): boolean {
    const { d, r, f, k0, k1 } = this, n = d.length, L = r.length - 1, g = 1 - f; if (this.i >= n) return true; let { i, at, pv, a } = this; for (const end = Math.min(n, i + k); i < end; i++) { let j = at + 1; if (j > L) j = 0; const nx = r[j]!, v = a * g + nx * f; r[at] = v * k0 + pv * k1; pv = v; d[i] = v; a = nx; at = j; } this.i = i; this.at = at; this.pv = pv; this.a = a; if (i < n) return false;
    for (let q = 0; q < 40; q++) d[q]! *= q / 40; const e = Math.floor(this.buf.sampleRate * 0.06); for (let q = 0; q < e; q++) d[n - 1 - q]! *= q / e; return true;
  }
}
/** 場景裡有人在做的事：打鐵、鑿石、拉繩織布。 */
export interface Spot { k: 'chisel' | 'loom' | 'anvil'; x: number; z: number }
export class GameAudio {
  private c: AudioContext | null = null; private master!: GainNode; private mus!: GainNode; private sfx!: GainNode; private amb!: GainNode; /** 配樂與環境音共用的一道閘：決勝時讓開 */ private low!: GainNode; private lowEnd = 0; private fxSend!: GainNode; private wet!: GainNode; private noise!: AudioBuffer; private ks = new Map<string, Pluck>(); private todo: [number, number][] = []; private ahead: string | null = null; private opt: Options | null = null;
  private zoneTheme = 'title';
  private cur: { k: string; g: GainNode; next: number; line: number; note: number } | null = null;
  private pauseUntil = 0;
  private preview?: GainNode;
  private amb_: Record<string, GainNode> = {}; private ambience = 'village'; private kind = 'village'; private rippleT = 0.7; private birdT = 2; private crackT = 1; private hold = 0; private tick_ = 0; private env = { hour: 6, rain: 0 }; private last: Record<string, number> = {};
  get playing() { return this.c?.state === 'running'; }
  private warned = false;
  onBlocked?: () => void;
  private blocked() {
    if (this.playing || this.warned || !this.opt?.master || (!this.opt.sfx && !this.opt.music)) return;
    this.warned = true;
    this.onBlocked?.();
  }
  /** 直接在手勢內啟動。Safari 來電後可能是 interrupted，觸控按下時也可能尚未獲准。 */
  unlock() {
    if (this.playing) return;
    if (!this.c || this.c.state === 'closed') {
      try {
        const session = (globalThis.navigator as Navigator & { audioSession?: { type: string } })?.audioSession;
        if (session && this.opt?.master) session.type = 'playback';
      } catch { /* 瀏覽器未開放切換音訊類別 */ }
      try {
        this.stopVoice();
        this.cur = null;
        this.pauseUntil = 0;
        this.preview = undefined;
        this.ks.clear();
        this.ahead = null;
        this.todo = [];
        this.tick_ = this.lowEnd = 0;
        this.last = {};
        this.init();
      } catch (err) {
        console.warn('無法啟動遊戲音訊', err);
        void this.c?.close().catch(() => {});
        this.c = null;
        this.blocked();
        return;
      }
    }
    if (!this.playing) this.resume();
    else this.warned = false;
  }
  private resume() {
    const c = this.c!;
    // 沒有使用者手勢時（例如只按手把）resume 可能一直等，下一次點按仍要重試。
    void c.resume().then(() => { this.warned = false; }, () => this.blocked());
    setTimeout(() => { if (this.c === c && !globalThis.document?.hidden) this.blocked(); }, 1500);
  }
  private init() {
    const C = (this.c = new AudioContext({ latencyHint: 'interactive' })); this.master = C.createGain(); const cp = C.createDynamicsCompressor(); cp.threshold.value = -14; cp.ratio.value = 4; cp.attack.value = 0.004; cp.release.value = 0.18; const end = C.createGain(); end.gain.value = 0.92; /* 音量開到最大時，幾下重擊疊在一起偶爾會頂到 1.06 而破音，出口留一點餘裕 */ this.master.connect(cp).connect(end).connect(C.destination); const g = (to = this.master) => { const q = C.createGain(); q.connect(to); return q; }; this.low = g(); this.mus = g(this.low); this.sfx = g(); this.amb = g(this.low); const room = C.createConvolver(); const n = Math.floor(C.sampleRate * 2.4), ir = C.createBuffer(2, n, C.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += ((Math.random() * 2 - 1) - lp) * (0.75 - 0.6 * t); d[i] = lp * (1 - t) ** 3.2 * (i < 400 ? i / 400 : 1); } } room.buffer = ir; this.wet = C.createGain(); this.wet.gain.value = 0.7; room.connect(this.wet).connect(this.master);
    // 混響也要跟著音量走。配樂從淡入與壓低之後的總線取，音效各自決定送多少。
    this.fxSend = C.createGain(); this.fxSend.connect(room);
    const send = C.createGain(); send.gain.value = 0.38; this.low.connect(send).connect(room);
    const N = C.sampleRate * 3; this.noise = C.createBuffer(1, N, C.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < N; i++) d[i] = Math.random() * 2 - 1; const bed = (k: string, type: BiquadFilterType, f: number, q: number, lfo: number, depth: number) => { const s = C.createBufferSource(); s.buffer = this.noise; s.loop = true; s.playbackRate.value = 0.9 + Math.random() * 0.2; const fl = C.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const w = C.createGain(); w.gain.value = 0; if (lfo) { const o = C.createOscillator(), od = C.createGain(); o.frequency.value = lfo; od.gain.value = depth; o.connect(od).connect(fl.frequency); o.start(); } s.connect(fl).connect(w).connect(this.amb); s.start(0, Math.random() * 2); this.amb_[k] = w; };
    bed('wind', 'bandpass', 420, 0.7, 0.07, 210); bed('wind2', 'bandpass', 900, 2.4, 0.11, 420); bed('water', 'bandpass', 1500, 0.5, 0.5, 280); bed('water2', 'lowpass', 420, 0.4, 0.3, 90); bed('rain', 'highpass', 2600, 0.3, 0, 0); bed('rain2', 'lowpass', 900, 0.3, 0.2, 100); bed('room', 'lowpass', 180, 0.5, 0.05, 30); bed('murmur', 'bandpass', 380, 3, 1.9, 130); if (this.opt) this.volumes(this.opt, true);
    // 在使用者手勢裡就把底聲接好，載入過場或首格編譯中也能聽到。
    this.amb_.wind!.gain.setTargetAtTime(this.kind === 'interior' ? .03 : .18, C.currentTime, .08);
    this.amb_.wind2!.gain.setTargetAtTime(.035, C.currentTime, .08);
    this.score(C.currentTime);
  }
  suspend(on: boolean) {
    if (!this.c || this.c.state === 'closed') return;
    if (on) void this.c.suspend().catch(() => {});
    else this.resume();
  }
  volumes(o: Options, initial = false) {
    this.opt = o; if (!o.master || !o.sfx || !o.speech) this.stopVoice(); if (!this.c) return;
    const set = (node: GainNode, v: number) => {
      if (initial) node.gain.value = v;
      else node.gain.setTargetAtTime(v, this.c!.currentTime, 0.035);
    };
    set(this.master, o.master); set(this.mus, o.music * 0.84);
    set(this.sfx, o.sfx); set(this.amb, o.sfx * 0.8); set(this.fxSend, o.sfx);
  }
  /** 配樂與環境音退到一半（−6 dB），刀劍聲不變；s 秒後慢慢回來。 */
  duck(s: number) { if (!this.c) return; const t = this.c.currentTime, g = this.low.gain; this.lowEnd = Math.max(this.lowEnd, t + s); g.cancelScheduledValues(t); g.setTargetAtTime(0.5, t, 0.035); g.setTargetAtTime(1, this.lowEnd, 0.22); }
  scene(music: string, ambience: string, kind: string) {
    this.stopVoice();
    this.stopPreview();
    this.zoneTheme = music;
    this.ambience = ambience;
    this.kind = kind;
    this.hold = this.tick_ = 0;
    this.boss = this.combat = false;
  }
  // ---------- 樂器 ----------
  private string(m: number, bright: number, solo = false) {
    const key = [m, bright, solo].join('|');
    let s = this.ks.get(key);
    if (!s) this.ks.set(key, (s = new Pluck(this.c!, m, bright, solo)));
    return s;
  }
  /** 閒時分幀算好下一場可能用到的琴弦，開打不必現算整個樂句。 */
  private prep(k: string) {
    if (this.ahead !== k) {
      this.ahead = k;
      const next = k === 'trail' || k === 'village' || k === 'night' ? 'fight' : k === 'boss_calm' ? 'boss' : '';
      this.todo = [];
      for (const name of [next, k]) {
        const air = AIRS[name];
        if (!air) continue;
        const pitches = new Set(air.lines.flat().map(([m]) => m));
        for (const m of [...pitches].reverse()) this.todo.push([m, air.bright]);
      }
    }
    const q = this.todo.at(-1);
    if (q && this.string(...q, true).run(12000)) this.todo.pop();
  }
  private pluck(t: number, m: number, v: number, out: AudioNode, o: { bright?: number; bend?: number; duration?: number } = {}) {
    const C = this.c!, s = C.createBufferSource(), g = C.createGain();
    const q = this.string(m, o.bright ?? QIN, o.duration !== undefined);
    q.run(Infinity);
    s.buffer = q.buf;
    g.gain.value = v;
    if (o.duration && o.duration > .8) {
      // 長音落指後才吟，短促的戰鬥撥弦不加顫音。
      const vib = C.createOscillator(), depth = C.createGain();
      vib.frequency.value = 4.3;
      depth.gain.setValueAtTime(0, t + .23);
      depth.gain.linearRampToValueAtTime(10, t + .56);
      vib.connect(depth).connect(s.detune);
      vib.start(t); vib.stop(t + o.duration);
    }
    if (o.bend) {
      s.playbackRate.setValueAtTime(2 ** (-o.bend / 12), t);
      s.playbackRate.linearRampToValueAtTime(1, t + .17);
    }
    if (o.duration) {
      // 落下一指前，左手止住前一弦。混響可留下，直達聲只走一條旋律。
      const end = t + Math.min(o.duration, 3.5);
      g.gain.setValueAtTime(v, t);
      g.gain.exponentialRampToValueAtTime(v * .2, end - Math.min(.12, o.duration * .3));
      g.gain.linearRampToValueAtTime(0, end);
      s.start(t, 0, end - t);
    } else s.start(t);
    s.connect(g).connect(out);
    if (out === this.sfx) {
      const w = C.createGain(); w.gain.value = .35; g.connect(w).connect(this.fxSend);
    }
  }
  private burst(t: number, f: number, q: number, dur: number, v: number, out: AudioNode, type: BiquadFilterType = 'bandpass', f2?: number, atk = 0.002) { const C = this.c!, s = C.createBufferSource(); s.buffer = this.noise; const fl = C.createBiquadFilter(); fl.type = type; fl.frequency.setValueAtTime(f, t); if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t + dur); fl.Q.value = q; const g = C.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v), t + atk); g.gain.exponentialRampToValueAtTime(0.0001, t + atk + dur); s.connect(fl).connect(g).connect(out); s.start(t, Math.random() * 2); s.stop(t + dur + atk + 0.05); return g; }
  private tone(t: number, f: number, dur: number, v: number, out: AudioNode, o: { type?: OscillatorType; f2?: number; wet?: number; atk?: number } = {}) { const C = this.c!, s = C.createOscillator(), g = C.createGain(); s.type = o.type ?? 'sine'; s.frequency.setValueAtTime(f, t); if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + (o.atk ?? 0.004)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(g).connect(out); if (o.wet) { const w = C.createGain(); w.gain.value = o.wet; g.connect(w).connect(this.fxSend); } s.start(t); s.stop(t + dur + 0.05); }
  /** 金屬：幾個不成整數比的泛音。 */
  private metal(t: number, f: number, dur: number, v: number, out: AudioNode, wet = 0.3) { for (const [m, a, k] of [[1, 1, 1], [2.76, 0.6, 0.7], [5.4, 0.42, 0.45], [8.93, 0.25, 0.28], [11.3, 0.14, 0.2]] as const) this.tone(t, f * m * (0.995 + Math.random() * 0.01), dur * k, v * a, out, { wet }); }
  // ---------- 配樂 ----------
  private boss = false;
  private combat = false;
  private cue() {
    if (this.zoneTheme === 'boss') return this.boss ? 'boss' : 'boss_calm'; // 守劍人出手前只留山風
    if (this.combat) return 'fight';
    if (this.kind === 'interior' && this.zoneTheme !== 'shrine') return '';
    const h = this.env.hour;
    if ((this.zoneTheme === 'village' || this.zoneTheme === 'mason') && (h < 5 || h > 19.2)) return 'night';
    return this.zoneTheme;
  }
  private hush(t: number) {
    const old = this.cur;
    if (!old) return;
    old.g.gain.setTargetAtTime(0, t, .055);
    this.cur = null; // 後續音源最多已排半秒，也會隨舊軌一起淡掉
  }
  private score(t: number) {
    const k = this.cue(), air = AIRS[k];
    if (this.cur && this.cur.k !== k) this.hush(t);
    this.prep(k);
    if (!air || t < this.pauseUntil) return;
    if (!this.cur) {
      const g = this.c!.createGain();
      g.connect(this.mus);
      this.cur = { k, g, next: t + air.lead, line: 0, note: 0 };
    }
    const q = this.cur;
    // 以聲卡時鐘排程。背景分頁或卡幀後從下一音續，不把錯過的音一起擠出來。
    if (q.next < t) q.next = t + .04;
    while (q.next < t + .5) {
      const line = air.lines[q.line]!;
      const [pitch, beats, strength, bend] = line[q.note++]!;
      const duration = beats * air.beat;
      this.pluck(q.next, pitch, .64 * strength, q.g, { bright: air.bright, bend, duration });
      q.next += duration;
      if (q.note === line.length) {
        q.note = 0;
        q.line = (q.line + 1) % air.lines.length;
        q.next += air.gap;
      }
    }
  }
  // ---------- 每幀：環境與切換 ----------
  update(dt: number, s: { hour: number; rain: number; combat: boolean; boss: boolean; indoor: boolean; wind: number; pos: THREE.Vector3; yaw: number; spots: Spot[] }) {
    if (!this.c || this.c.state !== 'running') return;
    this.env.hour = s.hour; this.env.rain = s.rain; this.boss = s.boss;
    if (s.combat) { this.combat = true; this.hold = 3.2; }
    else if ((this.hold -= dt) <= 0) this.combat = false;
    this.score(this.c.currentTime);
    this.tick_ -= dt;
    if (this.tick_ <= 0) {
      this.tick_ = .2;
      const out = !s.indoor, t = this.c.currentTime, set = (k: string, v: number) => this.amb_[k]!.gain.setTargetAtTime(v, t, 0.7), mt = this.kind === 'trail' ? 1.5 : this.kind === 'mason' ? 1.3 : this.kind === 'arena' ? 2.6 : 0.8, dr = this.kind === 'village' ? Math.abs(s.pos.z - riverC(s.pos.x)) : 99, wv = out ? 0.16 / (1 + (dr / 6) ** 2) : 0; set('wind', out ? .15 * mt : .02); set('wind2', out ? .036 * mt : .003); set('water', wv); set('water2', wv * 1.5); set('rain', s.rain * (out ? 0.065 : 0.018)); set('rain2', s.rain * (out ? 0.15 : 0.12)); set('room', out ? 0 : 0.2); set('murmur', this.ambience === 'inn' && s.hour > 7 && s.hour < 22 ? 0.055 : 0); this.wet.gain.setTargetAtTime(s.indoor ? 0.45 : this.kind === 'arena' ? 1.0 : 0.7, t, 0.5); }
    // 溪邊石縫的水泡，隨遠近淡出，和持續的水聲分開。
    if (this.kind === 'village' && !s.indoor && (this.rippleT -= dt) <= 0) {
      this.rippleT = 0.65 + Math.random() * 2;
      const d = Math.abs(s.pos.z - riverC(s.pos.x));
      if (d < 10) for (const delay of [0, 0.09, 0.24]) {
        const f = 430 + Math.random() * 750;
        this.tone(this.c.currentTime + delay, f, 0.095, 0.045 * (1 - d / 10), this.amb, { f2: f * 1.8 });
      }
    }
    this.birdT -= dt; const day = s.hour > 5 && s.hour < 18.6, t = this.c.currentTime + 0.02; if (this.birdT <= 0 && !s.indoor && s.rain < 0.3) { if (this.kind === 'arena') { this.birdT = 9 + Math.random() * 9; this.burst(t, 500, 9, 2.2, .08, this.amb, 'bandpass', 760, .7); } else if (day) { this.birdT = 1.2 + Math.random() * (this.kind === 'trail' ? 6 : 4); this.bird(t); } else { this.birdT = 0.5 + Math.random() * 0.8; this.cricket(t); if (this.kind === 'village' && Math.random() < 0.12) this.frog(t); } } this.crackT -= dt; if (this.crackT <= 0 && s.indoor && /inn|home|forge|shop/.test(this.ambience)) { this.crackT = 0.06 + Math.random() * 0.5; this.burst(t, 1400 + Math.random() * 3200, 3, 0.012, 0.05 * Math.random(), this.amb); if (this.ambience === 'forge' && Math.random() < 0.05) this.metal(t, 900, 0.5, 0.02, this.amb, 0.5); }
    for (const p of s.spots) this.spot(p, dt, t, s.pos, s.yaw);
  }
  /** 定點的聲音：走遠了就小，左右照鏡頭的方向分。 */
  private spotT: Record<string, number> = {};
  private spot(p: Spot, dt: number, t: number, at: THREE.Vector3, yaw: number) {
    if ((this.spotT[p.k] = (this.spotT[p.k] ?? 1.5) - dt) > 0) return; const chisel = p.k === 'chisel', dx = p.x - at.x, dz = p.z - at.z, d = Math.hypot(dx, dz), v = 1 / (1 + (d / (chisel ? 9 : 7)) ** 2); this.spotT[p.k] = chisel ? 4.6 + Math.random() * 2.4 : 5.5 + Math.random() * 5; if (v < 0.03) return;
    const o = this.c!.createStereoPanner(); o.pan.value = Math.max(-0.8, Math.min(0.8, (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / Math.max(d, 3))); o.connect(this.sfx); setTimeout(() => o.disconnect(), 6000);
    if (p.k === 'anvil') {
      // 阿錘只在砧邊動錘時有聲。遠處少高頻，近處能分出錘面與砧座。
      this.metal(t, 785, .78, .115 * v, o, .18);
      this.burst(t, 600 + 2400 * v, 1, .085, .32 * v, o);
      this.tone(t, 236, .14, .17 * v, o, { f2: 149 });
      this.spotT.anvil = 1.45;
    } else if (chisel) for (const [i, q] of [0, 1.05, 2.3].entries()) { this.metal(t + q, 2050 + i * 40 + Math.random() * 60, 0.2, 0.05 * v, o, 0.6); this.burst(t + q, 4200, 1.2, 0.025, 0.12 * v, o); this.burst(t + q + 0.05, 2600, 0.6, 0.10, 0.03 * v, o, 'bandpass', 900); }
    else for (const q of [0, 0.52]) { this.tone(t + q, 210, 0.07, 0.16 * v, o, { f2: 120 }); this.burst(t + q, 760, 1.6, 0.05, 0.22 * v, o); this.burst(t + q - 0.002 + 0.16, 1500, 0.8, 0.12, 0.05 * v, o, 'bandpass', 2600, 0.04); }
  }
  private bird(t: number) { const f = 2300 + Math.random() * 2200, n = 2 + Math.floor(Math.random() * 5), p = this.c!.createStereoPanner(); p.pan.value = Math.random() * 1.8 - 0.9; p.connect(this.amb); const v = 0.012 + Math.random() * 0.02, up = Math.random() < 0.5; for (let i = 0; i < n; i++) this.tone(t + i * (0.09 + Math.random() * 0.05), f * (1 + (Math.random() - 0.5) * 0.14), 0.07 + Math.random() * 0.05, v, p, { f2: f * (up ? 1.25 : 0.8), wet: 0.5, atk: 0.012 }); }
  private cricket(t: number) { const f = 4200 + Math.random() * 500, p = this.c!.createStereoPanner(); p.pan.value = Math.random() * 1.6 - 0.8; p.connect(this.amb); for (let i = 0; i < 4; i++) this.tone(t + i * 0.045, f, 0.03, 0.009, p, { atk: 0.006 }); }
  private frog(t: number) { for (let i = 0; i < 2; i++) this.tone(t + i * 0.22, 190, 0.13, 0.035, this.amb, { type: 'sawtooth', f2: 130, atk: 0.02 }); }
  // ---------- 音效 ----------
  private ready(k: string, gap: number) { if (!this.c || this.c.state !== 'running') return 0; const t = this.c.currentTime + 0.003; if (t - (this.last[k] ?? -9) < gap) return 0; this.last[k] = t; return t; }
  step(surface: string, run: boolean) { const t = this.ready('step', 0.12); if (!t) return; const v = (run ? 0.22 : 0.14) * (0.8 + Math.random() * 0.4), r = 0.9 + Math.random() * 0.2; if (this.env.rain > 0.4 && surface !== 'wood') this.burst(t, 1900 * r, 0.8, 0.12, v * 0.8, this.sfx, 'bandpass', 700); if (surface === 'wood') { this.tone(t, 128 * r, 0.09, v * 1.5, this.sfx, { f2: 78 }); this.burst(t, 520 * r, 1.4, 0.075, v * 1.25, this.sfx); } else if (surface === 'stone') { this.burst(t, 2300 * r, 1.3, 0.055, v * 0.94, this.sfx); this.tone(t, 160 * r, 0.05, v, this.sfx, { f2: 90 }); } else if (surface === 'grass') { this.burst(t, 3100 * r, 0.6, 0.135, v * 0.72, this.sfx, 'bandpass', 1700, 0.02); this.tone(t, 92 * r, 0.06, v * 0.8, this.sfx, { f2: 60 }); } else { this.burst(t, 950 * r, 0.8, 0.075, v, this.sfx, 'bandpass', 420); this.tone(t, 95 * r, 0.06, v, this.sfx, { f2: 58 }); } }
  private request?: AbortController;
  private speech?: AudioBufferSourceNode;
  private barking = false;
  stopBark() { if (this.barking) this.stopVoice(); }
  stopVoice() {
    this.barking = false;
    this.request?.abort();
    this.request = undefined;
    this.speech?.stop();
    this.speech = undefined;
  }
  /** 只串流當前一句。即使翻頁發生在解碼中，上一句也不能追上來播放。 */
  voice(id: string | null, line: string, bark = false) {
    this.stopVoice();
    const c = this.c, part = id && spoken(id, line);
    if (!part || !c || !this.playing || !this.opt?.speech || !this.opt.sfx || !this.opt.master) return;
    this.barking = bark;
    const request = this.request = new AbortController();
    const { signal } = request;
    const load = async () => {
      const res = await fetch(import.meta.env.BASE_URL + 'assets/voice/' + part.file, { signal });
      if (!res.ok || signal.aborted) return;
      const buf = await c.decodeAudioData(await res.arrayBuffer());
      if (signal.aborted || c !== this.c || !this.playing) return;
      const src = this.speech = c.createBufferSource(), gain = c.createGain();
      src.buffer = buf;
      gain.gain.value = bark ? .72 : 1.45;
      src.connect(gain).connect(this.sfx);
      src.onended = () => { if (this.speech === src) this.speech = undefined; };
      src.start();
    };
    void load().catch(() => { /* 缺檔或離線時保留字幕與手動翻頁。 */ });
  }
  /** 目光轉到水面時，劍仍在鞘裡。碑裡的回聲與山上的劍鞘用不同材質。 */
  dialogue(cue: DialogueCue) {
    if (cue === 'call') return this.swordCall('call');
    const t = this.ready(cue, .1);
    if (!t) return;
    this.stopPreview();
    this.hush(t);
    this.pauseUntil = t + 1.6;
    if (cue === 'gust' || cue === 'return') {
      const back = cue === 'return';
      this.burst(t, back ? 1860 : 340, 1.35, .7, .24, this.sfx, 'bandpass', back ? 340 : 1860, .19);
      if (back) this.burst(t + .18, 1250, .8, .5, .16, this.sfx, 'lowpass', 550, .05);
      return;
    }
    const f = cue === 'strike' ? 686 : cue === 'echo' ? 264 : 381;
    for (const dt of [0, .36]) {
      this.burst(t + dt, 3 * f, 1.3, .06, .17, this.sfx);
      this.tone(t + dt, f, .23, .17, this.sfx, { f2: .74 * f, wet: cue === 'echo' ? .9 : .2 });
    }
    if (cue === 'strike') this.burst(t + .4, 355, .5, 1.1, .48, this.sfx, 'lowpass', 72, .07);
  }
  /** 彈劍問安。木杵、劍鞘、兩人搶答分別對應三個結局。 */
  swordCall(cue: 'call' | 'wood' | 'reply' | 'both') {
    const t = this.ready('swordCall', .2);
    if (!t) return;
    this.stopPreview();
    this.hush(t);
    this.pauseUntil = t + 2;
    this.metal(t, 716, 1.35, .12, this.sfx, .22);
    if (cue === 'call') return;
    const wood = cue === 'wood';
    const tap = (dt: number, f: number) => {
      this.burst(t + dt, wood ? 970 : 1720, 1.2, .052, .17, this.sfx);
      this.tone(t + dt, f, .13, .17, this.sfx, { f2: f * .7, wet: .12 });
    };
    for (const time of [.78, 1.14]) {
      tap(time, wood ? 236 : 381);
      if (cue === 'both') tap(time + .14, 485);
    }
  }
  private stopPreview() {
    if (this.preview && this.c) this.preview.gain.setTargetAtTime(0, this.c.currentTime, .025);
    this.preview = undefined;
  }
  testSound() {
    this.unlock();
    const c = this.c;
    if (!c) return;
    const play = () => {
      if (c !== this.c || !this.playing || !this.opt?.master) return;
      const t = this.ready('preview', .5);
      if (!t) return;
      this.stopPreview();
      if (this.opt.sfx) this.metal(t, 587, 1.4, .2, this.sfx, .14);
      if (!this.opt.music) return;
      this.hush(t);
      const g = this.preview = c.createGain();
      g.connect(this.mus);
      let next = this.opt.sfx ? t + .65 : t;
      for (const [m, beats, strength, bend] of AIRS.title!.lines[0]!.slice(0, 3)) {
        const duration = beats * .46;
        this.pluck(next, m, .64 * strength, g, { duration, bend, bright: AIRS.title!.bright });
        next += duration;
      }
      this.pauseUntil = next;
    };
    if (this.playing) play();
    else void c.resume().then(play, () => this.blocked());
  }
  ui(k: string) {
    const t = this.ready('ui' + k, 0.03); if (!t) return; const S = this.sfx; switch (k) {
      case 'tick': this.burst(t, 2600, 3, 0.02, 0.05, S); break; case 'page': this.burst(t, 2600, 0.5, 0.11, 0.07, S, 'bandpass', 5200, 0.03); break; case 'choose': this.tone(t, 160, 0.12, 0.14, S, { f2: 90 }); this.burst(t, 900, 1, 0.05, 0.12, S); break; case 'open': this.burst(t, 1400, 0.5, 0.22, 0.10, S, 'bandpass', 4200, 0.06); this.pluck(t, 57, 0.10, S); break; case 'close': this.burst(t, 3800, 0.5, 0.16, 0.08, S, 'bandpass', 1200, 0.03); break; case 'pickup': case 'item': this.pluck(t, 74, 0.16, S, { bright: 0.6 }); this.pluck(t + 0.08, 78, 0.13, S, { bright: 0.6 }); break; case 'coin': for (let i = 0; i < 3; i++) this.metal(t + i * 0.05, 2300 + i * 180, 0.16, 0.035, S, 0.1); break; case 'equip': this.burst(t, 700, 0.7, 0.16, 0.12, S, 'bandpass', 2200, 0.03); this.metal(t + 0.05, 1500, 0.22, 0.02, S, 0.15); break; case 'drink': for (let i = 0; i < 3; i++) this.tone(t + i * 0.15, 260 + i * 40, 0.09, 0.09, S, { f2: 480 + i * 40 }); break; case 'forge': for (let i = 0; i < 3; i++) { this.metal(t + i * 0.34, 760, 0.7, 0.10, S, 0.5); this.burst(t + i * 0.34, 3000, 1, 0.04, 0.16, S); } this.burst(t + 1.15, 3500, 0.4, 1.1, 0.10, S, 'highpass', 1500, 0.05); break; case 'door': this.tone(t, 118, 0.22, 0.10, S, { type: 'sawtooth', f2: 86, atk: 0.05 }); this.burst(t + 0.2, 300, 1, 0.09, 0.22, S); break; case 'deny': this.tone(t, 196, 0.07, 0.16, S, { type: 'triangle', f2: 150 }); this.tone(t + 0.085, 165, 0.09, 0.14, S, { type: 'triangle', f2: 122 }); break; case 'ready': this.pluck(t, 81, 0.09, S, { bright: 0.5 }); this.metal(t + 0.02, 1760, 0.35, 0.012, S, 0.5); break; case 'locked': for (const q of [0, 0.13]) this.burst(t + q, 380, 2, 0.06, 0.2, S); break; case 'lock': this.metal(t, 1900, 0.18, 0.03, S, 0.1); break;
      case 'quest': this.pluck(t, 62, 0.22, S); this.pluck(t + 0.14, 69, 0.2, S); this.pluck(t + 0.30, 74, 0.2, S); break; case 'level': [62, 66, 69, 74, 78, 81].forEach((m, i) => this.pluck(t + i * 0.085, m, 0.2, S, { bright: 0.55 })); this.metal(t + 0.5, 520, 2.4, 0.045, S, 0.9); break; case 'learn': this.metal(t, 392, 3.2, 0.09, S, 1); [69, 74, 76, 81].forEach((m, i) => this.pluck(t + 0.2 + i * 0.13, m, 0.18, S)); break; default: break;
    }
  }
  private swing(t: number, v: number, f = 900, dur = 0.16) { this.burst(t, f, 1.1, dur, v, this.sfx, 'bandpass', f * 3.2, dur * 0.45); this.burst(t + dur * 0.3, f * 4, 2.5, dur * 0.7, v * 0.35, this.sfx, 'bandpass', f * 7, 0.02); }
  battle(ev: BattleEvent[], b: Battle) {
    if (!this.c || this.c.state !== 'running') return; const t = this.c.currentTime + 0.002, S = this.sfx; for (const e of ev) { const q = gradeOf(e, b), d = q && (BEATS[q] as Beat).duck; if (d) this.duck(d); } for (const e of ev) switch (e.type) {
      case 'start': { const a = b.find(e.id), sfx = b.core.data.moves[e.move]!.sfx; if (e.id === 'player' && sfx === 'skill_wind') this.burst(t, 420, 0.9, 0.16, 0.30, S, 'bandpass', 1500, 0.08); if (a?.team === 'foe') this.foeCue(t, sfx ?? '', a.kind, e.startup / 60); break; }
      case 'swing': { const m = b.core.data.moves[e.move]!, k = m.sfx ?? ''; if (k === 'swing_light') this.swing(t, 0.30, 900 + Math.random() * 250); else if (k === 'swing_heavy' || k === 'slam') this.swing(t, 0.46, 420, 0.26); else if (k === 'skill_wind') { this.swing(t, 0.62, 620, 0.32); this.burst(t, 900, 0.6, 0.55, 0.30, S, 'bandpass', 4200, 0.06); this.metal(t + 0.02, 1318, 1.1, 0.055, S, 0.9); this.burst(t + 0.20, 5200, 1.4, 0.40, 0.16, S, 'bandpass', 1500, 0.03); /* 前鋒先鳴，風聲接在後面 */ this.metal(t, 1976, 0.42, 0.05, S, 0.65); } else if (k === 'skill_fire') { this.burst(t, 180, 0.6, 0.9, 0.55, S, 'lowpass', 900, 0.03); this.burst(t + 0.05, 1400, 0.5, 0.9, 0.16, S, 'bandpass', 500, 0.05); } else if (k === 'skill_water') { this.metal(t, 700, 1.6, 0.07, S, 1); this.burst(t, 900, 1, 0.7, 0.16, S, 'bandpass', 2600, 0.15); } else if (k === 'skill_thunder') { this.burst(t, 4200, 0.3, 0.09, 0.8, S, 'highpass'); this.burst(t + 0.03, 120, 0.4, 1.7, 0.95, S, 'lowpass', 50, 0.01); this.tone(t, 70, 1.1, 0.5, S, { f2: 30 }); } else if (k === 'bow') { this.tone(t, 340, 0.13, 0.16, S, { type: 'triangle', f2: 120 }); this.swing(t, 0.2, 1500, 0.12); } else if (/wraith/.test(k)) this.burst(t, 600, 3, 0.5, 0.25, S, 'bandpass', 220, 0.08); else if (/boss/.test(k)) { this.swing(t, 0.5, 520, 0.3); this.metal(t, 1240, 1.3, 0.035, S, 1); } else if (/wolf/.test(k)) this.burst(t, 700, 2, 0.1, 0.3, S); else this.swing(t, 0.32, 760); break; }
      case 'hit': if (e.id !== 'player' && b.find(e.id)?.kind === 'dummy') { this.tone(t, 150, 0.1, 0.4, S, { f2: 90 }); this.burst(t, 800, 1, 0.06, 0.4, S); } else { const h = e.heavy || e.crit; this.burst(t, h ? 900 : 1500, 0.7, h ? 0.13 : 0.08, h ? 0.62 : 0.42, S, 'bandpass', 380); this.tone(t, h ? 120 : 160, h ? 0.2 : 0.11, h ? 0.6 : 0.38, S, { f2: 48 }); // 手機小喇叭聽不清低頻，補一層短促的劍身振動。揮空不響。
        this.tone(t + 0.006, h ? 410 : 630, h ? 0.105 : 0.065, h ? 0.15 : 0.1, S, { type: 'triangle', f2: h ? 170 : 260 });
        if (e.id !== 'player') this.metal(t, 1700, 0.12, 0.03, S, 0.1); if (e.crit) this.metal(t, 980, 0.7, 0.06, S, 0.6); if (e.by === 'player' && /^skill_/.test(e.move)) { this.metal(t + 0.01, 2349, 0.5, 0.05, S, 0.7); this.burst(t, 3800, 1.2, 0.12, 0.30, S, 'bandpass', 1300); } } break;
      case 'block': this.metal(t, 1180 + Math.random() * 200, 0.4, 0.14, S, 0.35); this.burst(t, 3200, 1, 0.05, 0.4, S); break; case 'parry': this.metal(t, 1680, 1.4, 0.15, S, 0.75); this.metal(t, 2240, 1.1, 0.08, S, 0.75); this.burst(t, 5200, 0.8, 0.09, 0.5, S); this.tone(t, 90, 0.25, 0.4, S, { f2: 45 }); break; case 'absorb': this.metal(t, 523, 2, 0.14, S, 1); this.burst(t, 700, 0.8, 0.5, 0.3, S, 'bandpass', 2400, 0.04); break; case 'break': this.metal(t, 420, 1.4, 0.16, S, 0.7); this.burst(t, 260, 0.6, 0.4, 0.6, S, 'lowpass'); break;
      case 'dodge': this.burst(t, 600, 0.8, 0.18, 0.2, S, 'bandpass', 1500, 0.04); break; case 'evade': this.burst(t, 2400, 1.5, 0.22, 0.12, S, 'bandpass', 6000, 0.03); break; case 'drink': this.ui('drink'); break; case 'no_mp': case 'cooldown': case 'no_tonic': this.ui('deny'); break; case 'death': { const k = b.find(e.id)?.kind; if (k === 'wolf') this.tone(t, 620, 0.5, 0.12, S, { type: 'triangle', f2: 240, atk: 0.03, wet: 0.3 }); else if (k === 'boar') this.tone(t, 210, 0.7, 0.22, S, { type: 'sawtooth', f2: 80, atk: 0.03 }); else this.tone(t, 180, 0.35, 0.14, S, { type: 'sawtooth', f2: 90, atk: 0.02 }); this.burst(t + 0.28, 220, 0.6, 0.2, 0.4, S, 'lowpass'); break; } case 'vanish': this.burst(t, 1800, 1.4, 0.5, 0.18, S, 'bandpass', 300, 0.05); break; case 'appear': this.burst(t, 300, 1.4, 0.35, 0.2, S, 'bandpass', 1900, 0.2); break; case 'crash': this.burst(t, 200, 0.5, 0.5, 0.9, S, 'lowpass'); this.tone(t, 80, 0.4, 0.5, S, { f2: 40 }); break;
      case 'phase': this.metal(t, 196, 4, 0.22, S, 1); this.burst(t, 200, 0.6, 1.6, 0.6, S, 'lowpass', 1200, 0.5); break; case 'alert': { const k = b.find(e.id)?.kind; if (k === 'wolf') this.growl(t, 0.6); else if (k === 'boar') this.growl(t, 0.5, 70); else if (k === 'wraith') this.burst(t, 500, 6, 1.2, 0.2, S, 'bandpass', 800, 0.4); break; } case 'player_down': this.metal(t, 147, 4, 0.2, S, 1); break; case 'yield': this.metal(t, 880, 1.6, 0.1, S, 0.8); break; default: break;
    }
  }
  private growl(t: number, dur: number, f = 95) { const C = this.c!, o = C.createOscillator(), m = C.createOscillator(), md = C.createGain(), fl = C.createBiquadFilter(), g = C.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(f * 1.35, t + dur); m.frequency.value = 31; md.gain.value = f * 0.4; m.connect(md).connect(o.frequency); fl.type = 'bandpass'; fl.frequency.value = f * 6; fl.Q.value = 1.2; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.32, t + dur * 0.3); g.gain.linearRampToValueAtTime(0.0001, t + dur); o.connect(fl).connect(g).connect(this.sfx); o.start(t); m.start(t); o.stop(t + dur); m.stop(t + dur); }
  /** 敵人起手的聲音預告，長度對齊前搖。 */
  private foeCue(t: number, k: string, kind: string, d: number) { const S = this.sfx; if (kind === 'wolf') this.growl(t, Math.min(0.5, d), 120); else if (kind === 'boar') { this.growl(t, Math.max(0.3, d * 0.9), 66); for (let i = 0; i < 3; i++) this.burst(t + i * d / 3.4, 300, 1, 0.07, 0.35, S); } else if (k === 'bow') this.tone(t, 190, Math.max(0.2, d), 0.06, S, { type: 'sawtooth', f2: 310, atk: d * 0.7 }); else if (kind === 'wraith') this.burst(t, 300, 5, Math.max(0.25, d), 0.2, S, 'bandpass', 900, d * 0.7); else { this.metal(t + Math.max(0, d - 0.22), kind === 'lu' ? 1560 : 1100, 0.3, 0.035, S, 0.5); this.burst(t, 700, 1.5, 0.12, 0.10, S); if (/heavy|slam|draw|rain/.test(k)) this.tone(t, 74, d, 0.2, S, { f2: 120, atk: d * 0.8 }); } }
}
