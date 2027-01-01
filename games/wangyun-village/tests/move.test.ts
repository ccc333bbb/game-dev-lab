// 移動手感裡量得出來的部分：起步、煞車、回頭要多久，推桿力道對應的速度有沒有斷階。好不好走仍須真人確認。
import { describe, expect, it } from 'vitest';
import { DT, NO_INPUT, paceOf } from '../src/sim/battle.ts';
import { duel, press } from './helpers.ts';

const go = (x: number, z: number, run = true) => press({ mx: x, mz: z, run });
describe('起步與煞車', () => {
  it('0.2 秒內跑到全速，不是瞬間、也不拖', () => { const { b } = duel([]); b.step(go(0, 1)); expect(b.player.vz).toBeGreaterThan(0.2); expect(b.player.vz).toBeLessThan(2); for (let i = 0; i < 11; i++) b.step(go(0, 1)); expect(b.player.vz).toBeGreaterThan(4.6); });
  it('放手後 0.15 秒內停住，滑行不超過 0.35 公尺', () => { const { b } = duel([]); for (let i = 0; i < 40; i++) b.step(go(0, 1)); const z = b.player.z; for (let i = 0; i < 9; i++) b.step(NO_INPUT); expect(b.player.vz).toBe(0); expect(b.player.z - z).toBeLessThan(0.35); });
  it('回頭：0.09 秒內煞住轉向，0.24 秒內反向全速', () => { const { b } = duel([]); for (let i = 0; i < 40; i++) b.step(go(0, 1)); let n = 0, flip = 0; while (b.player.vz > -4.6 && n < 60) { b.step(go(0, -1)); n++; if (!flip && b.player.vz < 0) flip = n; } expect(flip * DT).toBeLessThan(0.09); expect(n * DT).toBeLessThan(0.24); });
  it('閃避結束接著跑，不從零起步', () => { const { b } = duel([]); b.step(press({ mz: 1, run: true, dodge: true })); while (b.player.state === 'dodge') b.step(go(0, 1)); b.step(go(0, 1)); expect(b.player.vz).toBeGreaterThan(3); });
});
describe('推桿力道', () => {
  it('從輕推到推滿速度連續遞增，沒有走跑跳階', () => { let last = 0; for (let m = 0.02; m <= 1.0001; m += 0.02) { const v = paceOf(m, true); expect(v).toBeGreaterThan(last); expect(v - last).toBeLessThan(0.15); last = v; } expect(last).toBeCloseTo(4.7, 6); });
  it('按住慢走鍵就是走路的速度', () => { const { b } = duel([]); for (let i = 0; i < 30; i++) b.step(go(1, 0, false)); expect(b.player.vx).toBeGreaterThan(1.4); expect(b.player.vx).toBeLessThan(1.8); });
});
