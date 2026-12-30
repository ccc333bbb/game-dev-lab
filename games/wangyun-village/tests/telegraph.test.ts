import { describe, expect, it } from 'vitest';
import { wrapGeo } from '../src/render/vfx.ts';

/** 往前五公尺、寬一公尺的直線預警，回傳畫出來的面積占比與最高點。 */
const line = (h: (x: number, z: number) => number, n = 24) => { const g = wrapGeo(0, 0, 0, 0.5, 0, 5, h, n), ix = g.index!, p = g.getAttribute('position'); let top = -1e9; for (let i = 0; i < ix.count; i++) top = Math.max(top, p.getY(ix.getX(i))); return { part: ix.count / 6 / (n * n), top }; };

describe('預警圖案貼地', () => {
  it('平地與走得上去的長坡整塊鋪滿', () => { expect(line(() => 0).part).toBe(1); expect(line((_x, z) => z * 0.8).part).toBe(1); });
  it('碰到山壁就停，不往上爬', () => { const r = line((_x, z) => Math.max(0, z - 2) * 2.5); expect(r.part).toBeGreaterThan(0.3); expect(r.part).toBeLessThan(0.5); expect(r.top).toBeLessThan(0.8); });
  it('橋邊、崖邊不垂下去', () => { const r = line((_x, z) => (z > 3 ? -4 : 0)); expect(r.part).toBeGreaterThan(0.5); expect(r.part).toBeLessThan(0.65); });
  it('台階只畫踏面，但會一路畫到最上面', () => { const r = line((_x, z) => Math.floor(z / 0.8) * 0.17, 60); expect(r.part).toBeGreaterThan(0.6); expect(r.part).toBeLessThan(1); expect(r.top).toBeGreaterThan(0.17 * 5); });
});
