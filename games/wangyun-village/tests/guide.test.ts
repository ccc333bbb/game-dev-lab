// 照著箭頭走一定走得到：每個任務的每個階段，從那張圖的每個入口出發，只看箭頭，不會被帶進河裡或牆角。
import { describe, expect, it } from 'vitest';
import { goalsOn } from '../src/sim/goals.ts';
import { Guide } from '../src/sim/guide.ts';
import { spaceOf } from '../src/sim/layout.ts';
import { Space } from '../src/sim/space.ts';
import { DATA, newGame } from './helpers.ts';

const R = 0.36, STEP = 0.16, RUN = 4.7;
const ready = (g: Guide, x: number, z: number) => { g.aim(x, z); for (let i = 0; i < 200; i++) g.work(600); };
/** 跟著箭頭走到離去處兩公尺內，回傳走了幾公尺；走不到是 -1。 */
function follow(s: Space, g: Guide, from: readonly [number, number], gx: number, gz: number): number {
  let { x, z } = s.move(from[0], from[1], 0, 0, R);
  for (let i = 0; i < 1500; i++) { if (Math.hypot(gx - x, gz - z) < 2) return i * STEP; const w = g.step(x, z, gx, gz, STEP / RUN), l = Math.hypot(w.x - x, w.z - z) || 1; ({ x, z } = s.glide(x, z, (w.x - x) / l * STEP, (w.z - z) / l * STEP, R)); } return -1;
}

describe('箭頭帶路', () => {
  it('每個任務的每個階段，從任一入口照著走都走得到', () => {
    const bad: string[] = [], done = new Set<string>(), spaces: Record<string, Space> = {}, guides: Record<string, Guide> = {}; let n = 0;
    for (const [quest, q] of Object.entries(DATA.quests)) for (const [stage, st] of Object.entries(q.stages)) for (const hour of [6.2, 13, 20.5]) {
      if (st.end) continue; const { state: s } = newGame(); s.clock = hour * 60; s.quests[quest] = stage;
      for (const [id, z] of Object.entries(DATA.zones)) for (const g of goalsOn(DATA, s, id).filter(k => k.quest === quest)) {
        const key = `${id} ${g.x.toFixed(0)},${g.z.toFixed(0)}`; if (done.has(key)) continue; done.add(key); const sp = spaces[id] ??= spaceOf(id, z), gd = guides[id] ??= new Guide(sp, z.bounds); ready(gd, g.x, g.z);
        for (const [name, p] of Object.entries(z.spawns)) { n++; if (follow(sp, gd, p.pos, g.x, g.z) < 0) bad.push(`${quest}/${stage} 在 ${id} 從 ${name} 走不到 (${g.x.toFixed(1)}, ${g.z.toFixed(1)})`); }
      }
    }
    expect(bad).toEqual([]); expect(n).toBeGreaterThan(150);
  });
  it('隔著河的去處先指向橋，步數是實際要走的路', () => {
    const z = DATA.zones.village!, s = spaceOf('village', z), g = new Guide(s, z.bounds), [x, y] = z.places.f1!.pos; ready(g, x, y); const w = g.lead(-14, 8, x, y), line = Math.hypot(x + 14, y - 8);
    expect(w.d).toBeGreaterThan(line * 1.05); expect(Math.hypot(w.x - x, w.z - y)).toBeGreaterThan(5); expect(s.clear(-14, 8, w.x, w.z)).toBe(true);
  });
  it('路程一算到腳下就先用，不必等整張圖算完，指的路也一樣', () => {
    const z = DATA.zones.village!, s = spaceOf('village', z), a = new Guide(s, z.bounds), b = new Guide(s, z.bounds), [x, y] = z.places.f1!.pos; ready(b, x, y); const end = b.lead(-14, 8, x, y);
    let n = 0, w = a.step(-14, 8, x, y, 1 / 60); while (w.x === x && w.z === y && n < 200) { n++; w = a.step(-14, 8, x, y, 1 / 60); }
    expect(n).toBeLessThan(80); expect(Math.hypot(w.x - end.x, w.z - end.z)).toBeLessThan(0.7); expect(Math.abs(w.d - end.d)).toBeLessThan(1);
  });
  it('中間沒有東西擋著，就直直指過去', () => { const s = new Space([], () => 0, () => true), g = new Guide(s, [-20, -20, 20, 20]); ready(g, 10, 4); expect(g.lead(-9, -3, 10, 4)).toEqual({ x: 10, z: 4, d: Math.hypot(19, 7) }); });
  it('去處走遠了才重算；算好以前照舊的指，不會停擺', () => {
    const s = new Space([{ box: [0, 0, 1, 12] }], () => 0, () => true), g = new Guide(s, [-20, -20, 20, 20]); ready(g, 8, 0); const a = g.lead(-8, 0, 8, 0); expect(Math.abs(a.z)).toBeGreaterThan(5);
    g.aim(8, 1.5); g.work(5); expect(Math.abs(g.lead(-8, 0, 8, 1.5).z)).toBeGreaterThan(5);
  });
});
