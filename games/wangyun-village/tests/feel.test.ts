// 打擊的份量（framework/feel-and-camera.md）：輕重分級、決勝時鏡頭收緊、閃避時放寬，還有「照著命中的節奏按，下一劍一定接得上」。
// 這裡驗的是數值與邏輯；拿在手上順不順，仍須真人確認。
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { type Beat, BEATS, gradeOf, type Grade } from '../src/feel.ts';
import { Rig, type View } from '../src/render/camera.ts';
import { HZ } from '../src/sim/battle.ts';
import { DATA, duel, press } from './helpers.ts';

const M = DATA.moves, DT = 1 / 60, still = new THREE.Vector3(), OPEN = { kind: 'village', bounds: [-60, -60, 60, 60] } as View['zone'];
const view = (o: Partial<View> = {}): View => ({ lock: null, space: null, ground: () => 0, zone: OPEN, fight: true, auto: false, height: 1.7, ...o });
type Act = 'light' | 'heavy' | 'dodge' | 'skill';

describe('命中的節奏', () => {
  /** 站在打不倒、不還手的對手前。 */
  const lab = (crit: boolean) => { const { b } = duel([['blade', 0, 1.6]], 3), f = b.foes[0]!, x = b as unknown as { critUntil: number }; return (P: Partial<Record<Act, boolean>>) => { f.hp = f.maxHp = 1e6; f.maxPoise = f.poise = 1e6; x.critUntil = crit ? 1e9 : -1; if (!f.freeze) { f.state = 'free'; f.t = 0; } f.brain.rest = 1e9; f.x = b.player.x + Math.sin(b.player.face) * 1.5; f.z = b.player.z + Math.cos(b.player.face) * 1.5; b.step(press({ ...P, lock: f.id })); return b.drain(); }; };
  it('打中前後按下的下一招，不管早一點晚一點都接得上（一般與會心）', () => {
    const CASES: [Act[], Act][] = [[['light'], 'light'], [['light', 'light'], 'light'], [['light', 'light', 'light'], 'light'], [['light', 'light', 'light', 'light'], 'dodge'], [['heavy'], 'dodge'], [['heavy'], 'skill']];
    for (const crit of [false, true]) for (const [seq, act] of CASES) {
      const play = (due: number) => { const step = lab(crit); let hits = 0, at = -1, k = 1, next = -1, got = false; for (let i = 0; i < 260; i++) { const P: Partial<Record<Act, boolean>> = {}; if (i === 0) P[seq[0]!] = true; if (i === next) P[seq[k++]!] = true; if (i === due) P[act] = true; for (const e of step(P)) if (e.type === 'hit' && e.by === 'player') { if (++hits === seq.length) at = i; else if (hits < seq.length) next = i + 7; } else if (at >= 0 && i > at && (act === 'dodge' ? e.type === 'dodge' : e.type === 'start' && e.id === 'player')) got = true; } return { at, got }; };
      const { at } = play(-1); expect(at).toBeGreaterThan(0); for (let wait = -6; wait <= 14; wait++) expect(play(at + wait).got, `${seq.join('→')}→${act}，命中後 ${wait} 幀`).toBe(true);
    }
  });
  it('揮空時照舊：提早超過 150 毫秒按的不算', () => { const { b } = duel([]); b.step(press({ heavy: true })); for (let i = 0; i < 23; i++) b.step(press({})); b.drain(); b.step(press({ dodge: true })); for (let i = 0; i < 30; i++) b.step(press({})); expect(b.drain().some(e => e.type === 'dodge')).toBe(false); });
});

describe('輕重分級', () => {
  const ms = (f: number) => f / HZ * 1000, q = (g: Grade): Beat => BEATS[g];
  it('頓幀：輕擊 50–70 毫秒、重擊 110–150 毫秒，會心再多兩幀；打到人時雙方都停', () => {
    for (const k of ['light1', 'light2', 'light3', 'dash_cut']) { expect(ms(M[k]!.hitstop)).toBeGreaterThanOrEqual(50); expect(ms(M[k]!.hitstop)).toBeLessThan(70); } for (const k of ['light4', 'heavy', 'riposte']) { expect(ms(M[k]!.hitstop)).toBeGreaterThan(110); expect(ms(M[k]!.hitstop)).toBeLessThanOrEqual(150); }
  });
  it('越重的事收得越緊；輕擊不動鏡頭，破勢收 5–10 度並慢放', () => {
    expect(q('light').zoom).toBeUndefined(); expect(q('light').slow).toBeUndefined(); const up: Grade[] = ['heavy', 'break', 'shatter', 'boss']; for (let i = 1; i < up.length; i++) { expect(q(up[i]!).zoom!).toBeGreaterThan(q(up[i - 1]!).zoom!); expect(q(up[i]!).hold!).toBeGreaterThan(q(up[i - 1]!).hold!); }
    for (const g of ['break', 'shatter', 'last', 'boss', 'yield', 'phase'] as Grade[]) { const b = q(g); expect(b.zoom!, g).toBeGreaterThanOrEqual(5); expect(b.zoom!, g).toBeLessThanOrEqual(10); expect(b.slow![0], g).toBeLessThanOrEqual(0.35); expect(b.hush!, g).toBeGreaterThan(0.4); expect(b.duck!, g).toBeGreaterThan(0.4); } for (const g of ['dodge', 'rush'] as Grade[]) { expect(-q(g).zoom!).toBeGreaterThanOrEqual(3); expect(-q(g).zoom!).toBeLessThanOrEqual(6); }
  });
  it('分得出這一架的最後一個、頭目、對決的對手與木樁', () => {
    const { b } = duel([['wolf', 0, 2], ['wolf', 3, 4]]), [a, c] = b.foes as [typeof b.foes[0], typeof b.foes[0]]; for (const f of b.foes) f.alert = true; a.state = 'dead'; expect(gradeOf({ type: 'death', id: a.id, kind: 'wolf' }, b)).toBe('fall'); c.state = 'dead'; expect(gradeOf({ type: 'death', id: c.id, kind: 'wolf' }, b)).toBe('last');
    const d = duel([['lu', 0, 2], ['gu', 2, 2], ['blade', -2, 2], ['dummy', 0, 4]]).b, id = (k: string) => d.foes.find(f => f.kind === k)!.id; expect(gradeOf({ type: 'death', id: id('lu'), kind: 'lu' }, d)).toBe('boss'); expect(['lu', 'gu', 'blade'].map(k => gradeOf({ type: 'break', id: id(k) }, d))).toEqual(['shatter', 'shatter', 'break']); expect(gradeOf({ type: 'break', id: 'player' }, d)).toBe('broken');
    const hit = { type: 'hit', by: 'player', amount: 1, crit: false, x: 0, z: 0, move: 'light1', broken: false, heavy: false } as const; expect(gradeOf({ ...hit, id: id('dummy') }, d)).toBe('post'); expect(gradeOf({ ...hit, id: id('blade') }, d)).toBe('light'); expect(gradeOf({ ...hit, id: id('blade'), crit: true }, d)).toBe('heavy'); expect(gradeOf({ ...hit, id: 'player', by: id('blade') }, d)).toBe('hurt'); expect(gradeOf({ type: 'dodge', id: id('gu') }, d)).toBeNull();
  });
});

describe('決勝時鏡頭收緊', () => {
  const rig = (aspect: number, shake = 1) => { const r = new Rig(new THREE.PerspectiveCamera(50, aspect, 0.1, 200)); r.shake01 = shake; return r; };
  /** 跟對手相隔 gap 米鎖定站定，觸發一次，回傳每一幀的視野與兩人在畫面上的位置。 */
  const play = (aspect: number, gap: number, g: Grade, shake = 1) => { const r = rig(aspect, shake), h = new THREE.Vector3(), foe = new THREE.Vector3(0, 0, gap), v = view({ lock: foe }); for (let i = 0; i < 180; i++) r.update(DT, h, still, v); const f0 = r.cam.fov, d0 = r.cam.position.distanceTo(h), q: Beat = BEATS[g]; r.punch(q.zoom!, q.near, q.hold); const out: { fov: number; d: number; x: number }[] = []; for (let i = 0; i < 150; i++) { r.update(DT, h, still, v); r.cam.updateMatrixWorld(); const x = [h, foe].flatMap(p => [0.3, 1.1, 1.6].map(y => { const s = new THREE.Vector3(p.x, y, p.z).project(r.cam); return Math.max(Math.abs(s.x), Math.abs(s.y)); })); out.push({ fov: r.cam.fov, d: r.cam.position.distanceTo(h), x: Math.max(...x) }); } return { f0, d0, out }; };
  it('破勢：0.2 秒內收緊 5–10 度並往前，一秒內回到原樣；關掉鏡頭震動就都不動', () => {
    for (const g of ['break', 'shatter', 'last'] as Grade[]) { const { f0, d0, out } = play(16 / 9, 2, g), low = Math.min(...out.map(o => o.fov)); expect(f0 - low, g).toBeGreaterThan(5); expect(f0 - low, g).toBeLessThan(10); expect(f0 - out[12]!.fov, g).toBeGreaterThan(4.5); expect(Math.min(...out.map(o => o.d)) / d0, g).toBeLessThan(0.95); const back = out.findIndex((o, i) => i > 12 && f0 - o.fov < 0.5); expect(back / 60, g).toBeLessThan(1); expect(Math.abs(out.at(-1)!.fov - f0), g).toBeLessThan(0.05); }
    const off = play(16 / 9, 2, 'shatter', 0); expect(Math.max(...off.out.map(o => Math.abs(o.fov - off.f0)))).toBeLessThan(0.05);
  });
  it('正在收緊時再補一劍，不會把決勝的那一下打斷', () => { const r = rig(16 / 9), h = new THREE.Vector3(), v = view(), z = (g: Grade) => { const q: Beat = BEATS[g]; r.punch(q.zoom!, q.near, q.hold); }; for (let i = 0; i < 60; i++) r.update(DT, h, still, v); const f0 = r.cam.fov; z('shatter'); for (let i = 0; i < 9; i++) r.update(DT, h, still, v); z('heavy'); for (let i = 0; i < 12; i++) r.update(DT, h, still, v); expect(f0 - r.cam.fov).toBeGreaterThan(7); });
  it('閃避放寬 3–6 度，半秒內收回', () => { const { f0, out } = play(16 / 9, 2.4, 'dodge'), hi = Math.max(...out.map(o => o.fov)); expect(hi - f0).toBeGreaterThan(3); expect(hi - f0).toBeLessThan(6); expect(out[45]!.fov - f0).toBeLessThan(0.5); });
  it('收緊時兩個人都還在畫面裡，直式也是', () => { for (const aspect of [16 / 9, 9 / 16, 9 / 19.5]) for (const gap of [1.2, 1.8, 2.6, 3.6]) for (const g of ['break', 'shatter', 'last', 'boss'] as Grade[]) { const { out } = play(aspect, gap, g); expect(Math.max(...out.map(o => o.x)), `${g} 相隔 ${gap} 米 ${aspect.toFixed(2)}`).toBeLessThan(0.98); } });
});
