// 石匠村：兩條任務各兩種結果、霧傀何時現身與退散、石敢回家，以及擺放資料裡的條件。
import { describe, expect, it } from 'vitest';
import { Condition } from '../src/data/schema.ts';
import { Battle } from '../src/sim/battle.ts';
import { GameCore } from '../src/sim/core.ts';
import { evalCondition } from '../src/sim/dsl.ts';
import { goalsOn, portalGap } from '../src/sim/goals.ts';
import { spaceOf } from '../src/sim/layout.ts';
import { npcPose } from '../src/sim/schedule.ts';
import { stateHash } from '../src/sim/state.ts';
import { DATA, newGame, talk } from './helpers.ts';

const Z = DATA.zones.mason!, quest = (c: GameCore, q: string) => c.state.quests[q], where = (c: GameCore, n: string) => npcPose(DATA, n, c.state), alive = (c: GameCore, g: string) => Z.enemies.filter(e => e.group === g && c.enemyAlive(e)).map(e => e.id);
const replayOk = (c: GameCore) => expect(GameCore.replay(DATA, JSON.parse(JSON.stringify(c.save())))).toMatchObject({ ok: true, hash: stateHash(c.state) });
/** 走到灶都點完、去看過老石頭。 */
function toTell(): GameCore {
  const c = newGame(); talk(c, 'innkeeper', ['我師父'], 'innkeeper'); c.dispatch({ type: 'enter', zone: 'mason', spawn: 'village' }); talk(c, 'zaopo', ['村裡的人', '我去點'], 'zaopo'); expect(quest(c, 'stove')).toBe('light');
  talk(c, 'obj_stove_a'); expect(alive(c, 'terrace')).toEqual([]); talk(c, 'obj_stove_c'); expect(alive(c, 'terrace')).toEqual(['ms_w1', 'ms_w2']);
  expect(goalsOn(DATA, c.state, 'mason').filter(g => g.quest === 'stove')).toHaveLength(1); talk(c, 'obj_stove_b'); expect(quest(c, 'stove')).toBe('report'); expect(alive(c, 'terrace')).toEqual([]);
  talk(c, 'zaopo', ['張家老二'], 'zaopo'); expect(c.state.inventory.roast_yam).toBe(3); talk(c, 'shitou', ['早就知道', '不告訴她'], 'shitou'); expect(quest(c, 'stove')).toBe('tell'); return c;
}
function toChisel(c: GameCore): void { talk(c, 'shitou', ['沒有眼睛', '看煙'], 'shitou'); expect(quest(c, 'lion')).toBe('chisel'); expect(alive(c, 'pit')).toEqual(['ms_w3', 'ms_w4']); c.dispatch({ type: 'pickup', zone: 'mason', id: 'eye_chisel' }); expect(quest(c, 'lion')).toBe('return'); expect(alive(c, 'pit')).toEqual(['ms_w3', 'ms_w4', 'ms_w5']); }
const eyes = (c: GameCore) => evalCondition((Z.layout.props as { k: string; when?: Condition }[]).find(p => p.k === 'lion_eyes')!.when, c.state);

describe('石匠村', () => {
  it('剛進村霧還厚，見過掌櫃才翻得過山梁', () => { const c = newGame(), p = DATA.zones.village!.portals.find(q => q.id === 'd_mason')!; expect(evalCondition(p.when, c.state)).toBe(false); talk(c, 'innkeeper', ['我師父'], 'innkeeper'); expect(evalCondition(p.when, c.state)).toBe(true); });
  it('兩頭的路口橫跨整條路，貼著路邊走也繞不過去；出生點不在路口裡', () => {
    for (const [zone, id, past] of [['village', 'd_mason', (x: number) => x < -47.6], ['mason', 'd_ms_village', (x: number) => x > 37]] as const) {
      const z = DATA.zones[zone]!, p = z.portals.find(q => q.id === id)!, sp = spaceOf(zone, z), C = 0.3, key = (i: number, j: number) => i * 4096 + j, seen = new Set<number>(), [back] = Object.values(DATA.zones).flatMap(q => q.portals).filter(q => q.to[0] === zone && q.auto), at = z.spawns[back!.to[1]]!.pos; expect(portalGap(p, ...at), id).toBeGreaterThan(p.r + 0.8);
      const open: [number, number][] = [[Math.round(at[0] / C), Math.round(at[1] / C)]]; let out = 0; while (open.length) { const [i, j] = open.pop()!, k = key(i + 1024, j + 1024), x = i * C, w = j * C, m = sp.move(x, w, 0, 0, 0.36); if (seen.has(k) || !sp.walkable(x, w) || Math.hypot(m.x - x, m.z - w) > 0.02 || portalGap(p, x, w) < p.r) continue; seen.add(k); if (past(x)) out++; open.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]); }
      expect(seen.size, id).toBeGreaterThan(500); expect(out, id).toBe(0);
    }
  });
  it('灶是溫的：瞞著她，或告訴她', () => {
    const a = toTell(); talk(a, 'zaopo', ['信。'], 'zaopo'); expect(quest(a, 'stove')).toBe('kept'); expect(where(a, 'zaopo')).toMatchObject({ zone: 'mason' }); replayOk(a);
    const b = toTell(); talk(b, 'zaopo', ['早就知道', '頭一天', '狗學得最像'], 'zaopo'); expect(quest(b, 'stove')).toBe('shared'); expect(talk(b, 'obj_sign_w').join()).toContain('只剩一個「來」'); talk(b, 'peddler', ['有人點的'], 'peddler'); expect(b.state.vars.npc.peddler_rice).toBe(true); replayOk(b);
  });
  it('三口灶哪個先點都行', () => { for (const order of ['abc', 'cba', 'bca']) { const c = newGame(); talk(c, 'zaopo', ['村裡的人', '我去點'], 'zaopo'); for (const k of order) talk(c, 'obj_stove_' + k); expect(quest(c, 'stove'), order).toBe('report'); } });
  it('灶都點著了，沒在交手的霧傀就退場；正在交手的不會憑空消失', () => {
    const c = newGame(); c.state.zone = 'mason'; c.state.quests.stove = 'light'; Object.assign(c.state.vars.npc, { stove_a: true, stove_b: true }); const b = new Battle(c, { zone: 'mason', space: spaceOf('mason', Z), seed: 3 }); expect(b.foes.map(f => f.id).sort()).toEqual(['ms_w1', 'ms_w2']);
    expect(b.retire()).toEqual([]); b.foes[0]!.alert = true; c.state.quests.stove = 'report'; const kept = b.foes[0]!.id; expect(b.retire()).toHaveLength(1); expect(b.foes.map(f => f.id)).toEqual([kept]);
  });
  it('開眼：看煙，或等人回來；兩種都拿得到小石獅', () => {
    const a = toTell(); toChisel(a); talk(a, 'shitou', ['直的'], 'shitou'); expect(quest(a, 'lion')).toBe('opened'); expect(eyes(a)).toBe(true); expect(alive(a, 'pit')).toEqual([]);
    const b = toTell(); toChisel(b); talk(b, 'shitou', ['再等等'], 'shitou'); expect(quest(b, 'lion')).toBe('unopened'); expect(eyes(b)).toBe(false);
    for (const c of [a, b]) { expect(c.state.inventory.stone_cat).toBe(1); expect(c.state.inventory.eye_chisel).toBeUndefined(); const d = c.stats.def; c.dispatch({ type: 'equip', item: 'stone_cat' }); expect(c.stats.def).toBe(d + 5); replayOk(c); }
    b.state.vars.npc.shigan = 'home'; expect(eyes(b)).toBe(true); expect(talk(b, 'shitou', [], 'shitou').join()).toContain('兩個人的腳步聲');
  });
  it('石敢聽說爹還在，就回家：沒交過手的、和解的、被饒過的都行；弟兄散了，玉牌不會少也不會多', () => {
    for (const [was, jade] of [['', 1], ['friend', 0], ['spared', 0]] as const) {
      const c = newGame(); c.state.quests.main = 'climb'; c.state.zone = 'trail'; c.state.vars.npc.shigan = was; expect(() => talk(c, 'shigan', ['灶是溫的'], 'shigan')).toThrow(/選項/);
      talk(c, 'shitou', ['崖上那頭'], 'shitou'); talk(c, 'shigan', ['灶是溫的', '還在刻'], 'shigan'); expect(c.state.vars.npc.shigan, was).toBe('home'); expect(c.state.inventory.half_jade ?? 0, was).toBe(jade);
      expect(where(c, 'shigan'), was).toMatchObject({ zone: 'mason', act: 'hammer' }); expect(DATA.zones.trail!.enemies.filter(e => e.group === 'camp' && c.enemyAlive(e)), was).toEqual([]);
      for (const s of ['tomb', 'complete']) { c.state.quests.main = s; expect(where(c, 'shigan'), s).not.toBeNull(); }
    }
  });
  it('石榴與老石頭互相捎話；石敢死了，老石頭只問懷裡有沒有東西', () => {
    const c = newGame(); talk(c, 'shitou', ['崖上那頭'], 'shitou'); c.state.vars.npc.shiliu = 'friend'; c.state.vars.npc.shiliu_met = true; talk(c, 'shiliu', ['你阿爺', '瘦了沒有'], 'shiliu'); expect(c.state.vars.npc.shiliu_told).toBe(true);
    talk(c, 'shitou', ['石榴還活著', '沒餓著', '像貓'], 'shitou'); expect(c.state.vars.npc.shitou_girl).toBe(true);
    const d = newGame(); d.state.vars.npc.shigan = 'slain'; talk(d, 'shitou', ['死在我的劍下', '沒刻完'], 'shitou'); expect(d.state.vars.npc.shitou_son).toBe(true); expect(() => talk(d, 'shitou', ['死在我的劍下'], 'shitou')).toThrow('沒有選項');
  });
  it('結局：獅子與灶的每一種結果都剛好一頁', () => {
    for (const ending of ['broken', 'guard', 'oath']) for (const lion of ['opened', 'unopened']) for (const home of [true, false]) for (const stove of ['kept', 'shared']) {
      const c = newGame(); Object.assign(c.state.quests, { lion, stove }); c.state.vars.global.ending = ending; if (home) c.state.vars.npc.shigan = 'home'; const list = DATA.endings.common!.pages.filter(p => p.scene.startsWith('mason') && evalCondition(p.when, c.state)); const n = (re: RegExp) => list.filter(p => re.test(p.text)).length, tag = [ending, lion, home, stove].join();
      expect(n(/獅子睜著眼|石獅子。|開了眼|開眼的那把/), tag).toBe(1); expect(n(/灶婆婆/), tag).toBe(1); expect(n(/石敢/), tag).toBe(home ? 1 : 0);
    }
  });
  it('擺放裡的條件（灶火、霧、瞳仁）都合格式，讀的變數都有人寫', () => {
    const out: Condition[] = []; const dig = (o: unknown): void => { if (Array.isArray(o)) o.forEach(dig); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) if ((k === 'when' || k === 'fire') && typeof v === 'object') out.push(v as Condition); else dig(v); }; dig(Z.layout);
    expect(out.length).toBeGreaterThanOrEqual(8); const text = JSON.stringify([DATA.dialogues, DATA.events, DATA.endings]); for (const c of out) { expect(Condition.safeParse(c).success, JSON.stringify(c)).toBe(true); for (const m of JSON.stringify(c).matchAll(/"var":"([^"]+)"/g)) expect(m[1] === 'global.ending' || text.includes(`"set_var":"${m[1]}"`), m[1]).toBe(true); }
  });
});
