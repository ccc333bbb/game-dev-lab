// 雨（試玩報告 P3-11）：屋簷下不下雨、簷口才滴水。線條好不好看由截圖判斷，這裡只看位置算得對不對。
import { describe, expect, it } from 'vitest';
import type { Cover } from '../src/render/kit.ts';
import { coverMap, drips } from '../src/render/rain.ts';

const house = (o: Partial<Cover> = {}): Cover => ({ x: 0, y: 3, z: 0, c: 1, s: 0, w: 4, d: 3, up: 0, hip: false, ...o });
describe('遮雨', () => {
  it('屋頂範圍內記著簷口高度，外面沒有遮蔽', () => {
    const m = coverMap([house()]); expect(m.at(0, 0)).toBeCloseTo(3); expect(m.at(3.6, 2.6)).toBeCloseTo(3); expect(m.at(4.5, 0)).toBe(-99); expect(m.at(0, 3.5)).toBe(-99); expect(m.at(80, 80)).toBe(-99);
  });
  it('屋子轉了向，遮蔽範圍跟著轉', () => {
    const a = 0.6, m = coverMap([house({ c: Math.cos(a), s: Math.sin(a), w: 5, d: 1.5 })]), at = (u: number, v: number) => m.at(u * Math.cos(a) + v * Math.sin(a), -u * Math.sin(a) + v * Math.cos(a)); expect(at(4.3, 0)).toBeCloseTo(3); expect(at(-4.3, 0.9)).toBeCloseTo(3); expect(at(0, 2.3)).toBe(-99);
  });
  it('兩片屋簷重疊時以高的為準；沒有屋頂的地方照常下雨', () => { const m = coverMap([house(), house({ x: 3, y: 5 })]); expect(m.at(2.5, 0)).toBeCloseTo(5); expect(m.at(-2.5, 0)).toBeCloseTo(3); expect(coverMap([]).at(0, 0)).toBe(-99); });
});
describe('滴水', () => {
  const ground = () => 0;
  it('沿著前後簷口排開；四坡頂再加兩側', () => {
    const two = [house()], d = drips(two, ground, coverMap(two).at); expect(d.length).toBeGreaterThan(20); for (const q of d) { expect(Math.abs(q.z)).toBeCloseTo(3, 5); expect(Math.abs(q.x)).toBeLessThanOrEqual(4); expect(q.y).toBeCloseTo(2.96, 5); }
    const four = [house({ hip: true })], e = drips(four, ground, coverMap(four).at); expect(e.length).toBeGreaterThan(d.length); expect(e.some(q => Math.abs(Math.abs(q.x) - 4) < 1e-6)).toBe(true);
  });
  it('上面還有更高的屋簷，或離地太近，就不滴', () => { const all = [house(), house({ x: 0, z: 3, y: 6, w: 8, d: 2 })], low = drips(all, ground, coverMap(all).at).filter(q => q.y < 3.5); expect(low.length).toBeGreaterThan(0); expect(low.every(q => q.z < 0)).toBe(true); expect(drips([house({ y: 1 })], ground, () => -99)).toHaveLength(0); });
});
