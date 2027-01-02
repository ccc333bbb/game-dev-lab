// 資料與畫面的對應：資料裡寫到的每一種東西，渲染層都要有對應的外形、動作或圖示，否則在這裡就失敗，不留到執行期。
import { existsSync, readFileSync, statSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import icons from '../src/ui/icons.json';
import { ACTS, actAt, BEAST_MOVES, HUMAN_MOVES } from '../src/render/actors.ts';
import { AnimLib } from '../src/render/anim.ts';
import { titleCast } from '../src/render/shots.ts';
import { FOE_MODEL } from '../src/render/director.ts';
import { HELD } from '../src/render/held.ts';
import { LAYERS } from '../src/render/layers.ts';
import { DECOR } from '../src/render/decor.ts';
import { CRAFT } from '../src/render/mason.ts';
import { PROPS } from '../src/render/props.ts';
import { LOOKS, PLANT_PROP } from '../src/render/zoneview.ts';
import { CREDITS } from '../src/ui/credits.ts';
// @ts-expect-error 建置腳本是純 JS
import { LAYERS as SRC_LAYERS } from '../tools/assets/layers.mjs';
import { npcPose } from '../src/sim/schedule.ts';
import { DATA, root, newGame } from './helpers.ts';

const pub = (p: string) => join(root, 'public/assets', p), clips = (f: string, r: string, feet: string[]) => { const b = readFileSync(pub('chars/' + f)); return new AnimLib(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer, r, feet); };
const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(join(d, e.name)) : [join(d, e.name)]));

describe('素材', () => {
  it('材質層的順序與打包腳本一致，每層都有顏色與法線粗糙貼圖', () => { expect(LAYERS.map(l => l.name)).toEqual(SRC_LAYERS.map((l: [string]) => l[0])); for (const l of LAYERS) for (const k of ['a', 'n']) expect(existsSync(pub(`tex/${l.name}_${k}.ktx2`)), l.name + '_' + k).toBe(true); });
  it('每個 public 檔案都登記在素材清單', () => {
    const csv = readFileSync(join(root, '../../framework/assets-manifest.csv'), 'utf8'), pats = [...csv.matchAll(/games\/wangyun-village\/(public\/[^\s;,"]+)/g)].map(m => new RegExp('^' + m[1]!.replace(/[.]/g, '\\.').replace(/\*/g, '[^/]*') + '$'));
    const miss = files(join(root, 'public')).map(f => f.slice(root.length).replace(/^\//, '')).filter(f => !f.endsWith('.json') && !pats.some(p => p.test(f))); expect(miss).toEqual([]);
  });
  it('遊戲內名錄列出了每個外部來源', () => { const t = JSON.stringify(CREDITS); for (const s of ['MakeHuman', 'Mesh2Motion', 'Quaternius', 'Poly Haven', 'three.js', 'Basis Universal']) expect(t).toContain(s); });
  it('首次可玩下載不超過 25 MB', () => { // 進村所需：全部材質、植被、介面、動作，加上村內角色；敵人與換裝模型延後載入。程式以 gzip 後 0.4 MB 計
    // 對話按句請求，其他區域的居民、裝備與敵人亦按需載入。開局村內即使看不到也全計。
    const s = newGame().state;
    // Keep the historical two models in the budget too, even if the title camera moves.
    const visible = new Set(['innkeeper', 'fubo', ...titleCast(DATA, s), ...DATA.zones.village!.enemies.map(e => e.kind)]);
    for (const id of Object.keys(DATA.npcs)) if (npcPose(DATA, id, s)?.zone === 'village') visible.add(id);
    const models = new Set([...visible].map(id => DATA.bindings.actors[id]?.model ?? id));
    const first = files(join(root, 'public')).filter(f => {
      if (/[/\\]voice[/\\][^/\\]+\.mp3$/.test(f)) return false;
      const id = /[/\\]chars[/\\](\w+)\.glb$/.exec(f)?.[1];
      if (!id || models.has(id)) return true;
      return !DATA.npcs[id] && !DATA.enemies[id] && !/^(hero_|gear_)/.test(id);
    }).reduce((a, f) => a + statSync(f).size, 0);
    expect(first / 1e6 + 0.4).toBeLessThan(25);
  });
});
describe('資料 → 畫面', () => {
  it('道具都有外形', () => { const miss = new Set<string>(); for (const z of Object.values(DATA.zones)) for (const p of z.layout.props) if (!PROPS[p.k] && !DECOR[p.k] && !CRAFT[p.k] && !PLANT_PROP[p.k]) miss.add(p.k); expect([...miss]).toEqual([]); });
  it('招式的動作都有對應的切段，且切段引用的片段存在', () => {
    const h = clips('human.anim', 'pelvis', ['foot_l', 'foot_r']), b = clips('beast.anim', 'hips', ['front_leg_foot_l', 'back_leg_foot_l']); for (const [k, m] of Object.entries(DATA.moves)) if (k !== 'dummy_none') expect(HUMAN_MOVES[m.anim] ?? BEAST_MOVES[m.anim], `${k} → ${m.anim}`).toBeTruthy();
    for (const [k, c] of Object.entries(HUMAN_MOVES)) expect(() => h.clip(c.c), k).not.toThrow(); for (const [k, c] of Object.entries(BEAST_MOVES)) expect(() => b.clip(c.c), k).not.toThrow(); for (const [k, a] of Object.entries(ACTS)) { if (a.c) expect(() => h.clip(a.c), k).not.toThrow(); if (a.held) expect(HELD[a.held], a.held).toBeTruthy(); }
  });
  it('結局每頁的人物都有模型與動作', () => { for (const [id, e] of Object.entries(DATA.endings)) for (const p of e.pages) for (const f of p.cast ?? []) { expect(ACTS[f.act], `${id}：${f.who} ${f.act}`).toBeTruthy(); expect(existsSync(pub(`chars/${DATA.bindings.actors[f.who]?.model ?? f.who}.glb`)), f.who).toBe(true); } });
  it('村民作息的動作都有演出', () => { for (const [id, n] of Object.entries(DATA.npcs)) for (const s of n.schedule) expect(ACTS[actAt(s.act, s.place)], `${id}：${s.act}`).toBeTruthy(); });
  it('敵人與村民都有模型檔', () => { for (const k of Object.keys(DATA.enemies)) { expect(FOE_MODEL[k], k).toBeTruthy(); if (FOE_MODEL[k] !== 'none') expect(existsSync(pub(`chars/${k}.glb`)), k).toBe(true); } for (const k of Object.keys(DATA.npcs)) expect(existsSync(pub(`chars/${DATA.bindings.actors[k].model}.glb`)), k).toBe(true); });
  it('物品與劍意都有圖示', () => { for (const [k, i] of Object.entries(DATA.items)) expect(icons.names, `${k}：${i.icon}`).toContain(i.icon); for (const s of Object.values(DATA.skills)) expect(icons.names).toContain(s.element); });
  it('每個區域都有氣氛設定', () => { for (const z of Object.values(DATA.zones)) expect(LOOKS[z.kind], z.kind).toBeTruthy(); });
});
