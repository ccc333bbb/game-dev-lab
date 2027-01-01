import { describe, expect, it } from 'vitest';
import { advance, clockAt, DAY, DAY_SECONDS, rainWindow, secondsAt, secondsBetween, START_CLOCK, TIME_STEP, toMin } from '../src/sim/clock.ts';
import { npcPose, tripsOf } from '../src/sim/schedule.ts';
import { DATA, newGame } from './helpers.ts';

const minutes = (from: string, to: string) => { const a = DAY + toMin(from), b = DAY + toMin(to); return secondsBetween(a, b > a ? b : b + DAY) / 60; };

describe('時鐘節奏（試玩報告 P1-4：原本 26 分鐘走掉 22 小時）', () => {
  it('同樣玩 26 分鐘，開場的清晨只走到同一天的中午前後', () => {
    const at = advance(START_CLOCK, 26 * 60); expect(at - START_CLOCK).toBeLessThan(8.5 * 60); expect(at).toBeLessThan(toMin('14:00')); expect(at).toBeGreaterThan(toMin('11:00'));
  });
  it('白天明顯比夜晚長：清晨到天黑至少是入夜到天亮的兩倍半', () => { expect(minutes('05:00', '19:15')).toBeGreaterThan(minutes('19:15', '05:00') * 2.5); expect(DAY_SECONDS / 60).toBeGreaterThan(55); });
  it('時鐘與真實秒數互換沒有誤差、不倒退、交界處不跳動', () => {
    let prev = -1; for (let c = 0; c <= DAY * 3; c += 0.5) { const s = secondsAt(c); expect(s).toBeGreaterThan(prev); expect(clockAt(s)).toBeCloseTo(c, 6); prev = s; }
    for (const c of [0, toMin('05:00'), toMin('19:15'), DAY]) expect(Math.abs(secondsAt(DAY + c + 1e-6) - secondsAt(DAY + c - 1e-6))).toBeLessThan(1e-4);
    expect(secondsBetween(600, 600 + TIME_STEP)).toBeLessThanOrEqual(10.001);
  });
  it('村民走路的速度不受時鐘快慢影響：白天夜裡都是自己的腳程', () => {
    const c = newGame(); let day = 0, night = 0;
    for (const id of Object.keys(DATA.npcs)) for (let t = DAY; t < DAY * 2; t += 0.05) {
      const p = npcPose(DATA, id, c.state, t), q = npcPose(DATA, id, c.state, t + 0.05); if (!p?.moving || !q?.moving || p.zone !== q.zone || Math.abs(p.face - q.face) > 1e-6) continue;
      const v = Math.hypot(q.x - p.x, q.z - p.z) / secondsBetween(t, t + 0.05); if (v < 1e-6) continue; expect(v).toBeCloseTo(DATA.npcs[id]!.speed, 1); if (t % DAY > toMin('19:15')) night++; else day++;
    }
    expect(day).toBeGreaterThan(500); expect(night).toBeGreaterThan(20);
  });
});

describe('作息、任務時段與天氣按新節奏校準', () => {
  const waking = (id: string) => (DATA.npcs[id]!.schedule.length > 1 ? DATA.npcs[id]!.schedule : []);
  it('村民到了一個地方至少停三分鐘，來得及走過去說話', () => {
    const e: string[] = []; for (const id of Object.keys(DATA.npcs)) { const list = waking(id); for (let i = 0; i < list.length; i++) { const a = list[i]!, b = list[(i + 1) % list.length]!, m = minutes(a.at, b.at); if (m < 3) e.push(`${id} ${a.at} 在 ${a.place} 只停 ${m.toFixed(1)} 分鐘`); } } expect(e).toEqual([]);
  });
  it('走路的時間遠比停留短：換地方不超過兩分半鐘', () => {
    const e: string[] = []; for (const id of Object.keys(DATA.npcs)) for (const day of [1, 2, 3]) for (const t of tripsOf(DATA, id, day)) { const s = secondsBetween(t.start, t.end); if (s > 150) e.push(`${id} 走了 ${s.toFixed(0)} 秒`); } expect(e).toEqual([]);
  });
  it('第一日的雨落在開場後 8–14 分鐘，下得夠久看得到村民躲雨', () => { const [a, b] = rainWindow(1)!; const at = secondsBetween(START_CLOCK, a) / 60; expect(at).toBeGreaterThan(8); expect(at).toBeLessThan(14); expect(secondsBetween(a, b) / 60).toBeGreaterThanOrEqual(4.5); });
  it('夜裡限定的事至少有一刻鐘可做；白天要等的人不必空等超過一刻鐘', () => {
    expect(minutes('19:00', '05:30')).toBeGreaterThan(15); // 橋頭、空屋
    const c = newGame(); // 任務會找的人：從開場起算，至少每一刻鐘就能在某個走得到的地方找到
    for (const id of ['innkeeper', 'scholar', 'water', 'chess', 'wang', 'farmer', 'douzi', 'fubo', 'doctor', 'achui', 'gu']) for (let m = 0; m < 45; m += 15) expect(npcPose(DATA, id, c.state, advance(START_CLOCK, m * 60)), id).not.toBeNull();
  });
  it('打倒的野獸與採過的草藥，約一刻鐘到半小時後回來', () => {
    for (const z of Object.values(DATA.zones)) for (const [id, h] of [...z.enemies.map(e => [e.id, e.respawn] as const), ...z.pickups.map(p => [p.id, p.respawnHours] as const)]) { if (h === undefined) continue; const m = secondsBetween(DAY + 480, DAY + 480 + h * 60) / 60; expect(m, id).toBeGreaterThan(12); expect(m, id).toBeLessThan(30); }
  });
  it('長凳只推時間，不會把時鐘往回撥，也不會坐過頭到隔天', () => {
    const run = (at: string, label: string) => { const c = newGame(); c.dispatch({ type: 'time', m: toMin(at) - c.state.clock }); const o = DATA.dialogues.obj_rest!.nodes.sit!.options!, i = o.findIndex(q => q.label === label), t = c.state.clock; c.dispatch({ type: 'choose', file: 'obj_rest', node: 'sit', option: i }); return c.state.clock - t; };
    expect(run('08:00', '坐到晌午')).toBe(240); expect(run('12:00', '坐到黃昏')).toBe(320); expect(run('17:30', '坐到天黑')).toBe(130); expect(run('09:00', '坐半個時辰')).toBe(60);
    expect(() => run('14:00', '坐到晌午')).toThrow(); expect(() => run('17:30', '坐到黃昏')).toThrow();
  });
});
