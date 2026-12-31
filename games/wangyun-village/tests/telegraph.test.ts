import { describe, expect, it } from 'vitest';
import { wrapGeo } from '../src/render/vfx.ts';

/** 往前五公尺、寬一公尺的直線預警，回傳畫出來的面積占比與最高點。 */
const line = (h: (x: number, z: number) => number, n = 24) => { const g = wrapGeo(0, 0, 0, 0.5, 0, 5, h, n), ix = g.index!, p = g.getAttribute('position'); let top = -1e9; for (let i = 0; i < ix.count; i++) top = Math.max(top, p.getY(ix.getX(i))); return { part: ix.count / 6 / (n * n), top }; };

describe('預警圖案貼地', () => {
  it('平地與走得上去的長坡整塊鋪滿', () => { expect(line(() => 0).part).toBe(1); expect(line((_x, z) => z * 0.8).part).toBe(1); });
  it('碰到山壁就停，不往上爬', () => { const r = line((_x, z) => Math.max(0, z - 2) * 2.5); expect(r.part).toBeGreaterThan(0.3); expect(r.part).toBeLessThan(0.5); expect(r.top).toBeLessThan(0.8); });
  it('橋邊、崖邊不垂下去', () => { const r = line((_x, z) => (z > 3 ? -4 : 0)); expect(r.part).toBeGreaterThan(0.5); expect(r.part).toBeLessThan(0.65); });
  it('台階上鋪成一片連續的斜面，不低於踏面也不離地太高', () => {
    const h = (_x: number, z: number) => Math.floor(z / 0.4) * 0.16, g = wrapGeo(0, 0, 0, 0.5, 0, 5, h, 32), p = g.getAttribute('position'), used = new Set(g.index!.array); expect(g.index!.count / 6).toBe(32 * 32);
    let jump = 0; for (let i = 0; i < p.count; i++) { if (!used.has(i)) continue; const y = p.getY(i), q = h(0, p.getZ(i)); expect(y).toBeGreaterThanOrEqual(q); expect(y - q).toBeLessThan(0.36); if (i + 33 < p.count) jump = Math.max(jump, Math.abs(p.getY(i + 33) - y)); } expect(jump).toBeLessThan(0.1);
  });
});
