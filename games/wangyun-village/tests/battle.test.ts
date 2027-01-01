import { describe, expect, it } from 'vitest';
import { BUFFER_FRAMES, NO_INPUT, PARRY_FRAMES, type Battle, type BattleEvent } from '../src/sim/battle.ts';
import { POST } from '../src/sim/brains.ts';
import { expectedDamage } from '../src/sim/stats.ts';
import { Space } from '../src/sim/space.ts';
import { DATA, duel, flat, newGame, press, run } from './helpers.ts';

const M = DATA.moves;
const of = <T extends BattleEvent['type']>(ev: BattleEvent[], t: T) => ev.filter((e): e is Extract<BattleEvent, { type: T }> => e.type === t);
/** 讓敵人站著不動，以便量測。 */
const calm = (b: Battle) => { for (const f of b.foes) { f.brain.mode = 'engage'; f.alert = true; f.brain.rest = 1e9; f.brain.lastHit = 1e9; } };
const until = (b: Battle, pred: () => boolean, max = 1200, input = NO_INPUT) => { const ev: BattleEvent[] = []; let i = 0; while (!pred() && i++ < max) { b.step(input); ev.push(...b.drain()); } expect(i).toBeLessThan(max); return ev; };

describe('招式三段與取消', () => {
  it('輕攻擊：前搖期間沒有判定，判定只在 active 幀，一招只打中同一個敵人一次', () => {
    const { b } = duel([['dummy', 0, 1.6]]); b.step(press({ light: true })); expect(b.player.moveId).toBe('light1');
    const early = run(b, M.light1!.startup - 1); expect(of(early, 'hit')).toHaveLength(0);
    const rest = run(b, 40); expect(of(rest, 'hit')).toHaveLength(1); expect(b.player.state).toBe('free');
  });
  it('緩衝 150ms：收招中提早按會接上，過期就作廢', () => {
    expect(BUFFER_FRAMES / 60).toBeCloseTo(0.15);
    const chain = (at: number) => { const { b } = duel([]); b.step(press({ light: true })); run(b, at); const ev = [...run(b, 1, press({ light: true })), ...run(b, 30)]; return of(ev, 'start').map(e => e.move); };
    const can = M.light1!.startup + M.light1!.active + M.light1!.cancel.light!;
    expect(chain(can - 6)).toEqual(['light2']); expect(chain(can - BUFFER_FRAMES - 4)).toEqual([]);
  });
  it('連段四式接完回到第一式；收招後半秒再按不會接段', () => {
    const { b } = duel([]); const seq: string[] = [];
    for (let i = 0; i < 230; i++) { b.step(press({ light: i % 6 === 0 })); seq.push(...of(b.drain(), 'start').map(e => e.move)); }
    expect(seq.slice(0, 5)).toEqual(['light1', 'light2', 'light3', 'light4', 'light1']);
  });
  it('判定幀不能取消，收招指定幀起可用閃避取消', () => {
    const { b } = duel([]); const m = M.heavy!; b.step(press({ heavy: true })); run(b, m.startup); b.step(press({ dodge: true })); run(b, 2); expect(b.player.state).toBe('attack');
    run(b, m.active + m.cancel.dodge! - 3); b.step(press({ dodge: true })); run(b, 1); expect(b.player.state).toBe('dodge');
  });
  it('頓幀：命中後雙方都停', () => {
    const { b } = duel([['blade', 0, 1.6]]); calm(b); b.step(press({ heavy: true })); until(b, () => b.foes[0]!.hp < b.foes[0]!.maxHp); expect(b.player.freeze).toBeGreaterThanOrEqual(M.heavy!.hitstop - 1); expect(b.foes[0]!.freeze).toBeGreaterThan(0);
  });
});

describe('防守', () => {
  const swing = (b: Battle) => { calm(b); const f = b.foes[0]!; f.alert = true; f.face = Math.PI; b.begin(f, 'blade_slash1'); return f; };
  it('精準格擋窗 150ms：窗內彈開、削韌、不扣血並換來反擊技', () => {
    expect(PARRY_FRAMES / 60).toBeCloseTo(0.15);
    const { b, core } = duel([['blade', 0, 1.6]]); const f = swing(b); run(b, f.startup - 4); const ev = run(b, 10, press({ guard: true }));
    expect(of(ev, 'parry')).toHaveLength(1); expect(core.state.hp).toBe(core.stats.hp); expect(f.poise).toBeLessThan(f.maxPoise);
    const next = [...run(b, 12), ...run(b, 1, press({ light: true })), ...run(b, 20)]; expect(of(next, 'start')[0]!.move).toBe('riposte');
  });
  it('早按只是普通格擋：少量損血、扣架勢；架勢耗盡會破防', () => {
    const { b, core } = duel([['blade', 0, 1.6]]); const f = swing(b); const ev = run(b, f.startup + 8, press({ guard: true })); expect(of(ev, 'block')).toHaveLength(1);
    const lost = core.stats.hp - core.state.hp; expect(lost).toBeGreaterThan(0); expect(lost).toBeLessThan(6); expect(b.player.poise).toBeLessThan(b.player.maxPoise);
    b.player.poise = 3; run(b, 30, press({ guard: true })); calm(b); b.begin(f, 'blade_slash1'); b.player.poise = 3; b.player.poiseDelay = 999; const ev2 = run(b, f.startup + 8, press({ guard: true })); expect(of(ev2, 'break')).toHaveLength(1); expect(b.player.state).toBe('stagger');
  });
  it('紅光招式不能格擋，但閃避無敵幀能過', () => {
    const a = duel([['blade', 0, 1.6]]); calm(a.b); a.b.begin(a.b.foes[0]!, 'blade_chop'); run(a.b, a.b.foes[0]!.startup + 8, press({ guard: true })); expect(a.core.state.hp).toBeLessThan(a.core.stats.hp - 10);
    const c = duel([['blade', 0, 1.6]]); calm(c.b); const f = c.b.foes[0]!; c.b.begin(f, 'blade_chop'); run(c.b, f.startup - 2); const ev = [...run(c.b, 1, press({ dodge: true, mz: 1 })), ...run(c.b, 12)]; expect(of(ev, 'evade').length).toBeGreaterThan(0); expect(c.core.state.hp).toBe(c.core.stats.hp);
  });
  it('連點格擋會縮短精準窗', () => {
    const { b } = duel([['blade', 0, 1.6]]); const f = swing(b); run(b, f.startup - 18); run(b, 2, press({ guard: true })); run(b, 2); run(b, 8, press({ guard: true })); const ev = run(b, 10, press({ guard: true })); expect(of(ev, 'parry')).toHaveLength(0);
  });
  it('箭可以彈回去打中弓手', () => {
    const { b } = duel([['archer', 0, 7]]); calm(b); const f = b.foes[0]!; f.face = Math.PI; f.alert = true; b.begin(f, 'archer_shot'); until(b, () => b.projectiles.length > 0 && Math.hypot(b.projectiles[0]!.x - b.player.x, b.projectiles[0]!.z - b.player.z) < 2); const ev = run(b, 60, press({ guard: true })); expect(of(ev, 'parry')).toHaveLength(1); expect(of(ev, 'hit').some(e => e.id === f.id)).toBe(true);
  });
});

describe('傷藥', () => {
  it('氣血與真氣都滿就不喝，一帖不少；受了傷才喝得下去', () => {
    const { b, core } = duel([]); core.state.inventory = { herb: 2 }; b.step(press({ drink: true })); const ev = [...b.drain(), ...run(b, 60)]; expect(of(ev, 'no_tonic')).toEqual([{ type: 'no_tonic', full: true }]); expect(core.state.inventory.herb).toBe(2);
    core.state.hp = 100; b.player.hp = 100; b.step(press({ drink: true })); const ok = [...b.drain(), ...run(b, 60)]; expect(of(ok, 'drink')).toHaveLength(1); expect(core.state.inventory.herb).toBe(1); expect(core.state.hp).toBeGreaterThan(150);
  });
  it('沒帶藥也有回應；體力滿而真氣不足時，會挑補真氣的茶', () => {
    const { b, core } = duel([]); core.state.inventory = {}; b.step(press({ drink: true })); expect(of(b.drain(), 'no_tonic')).toEqual([{ type: 'no_tonic', full: false }]);
    core.state.inventory = { herb: 1, cloud_tea: 1 }; core.state.mp = 10; expect(b.bestTonic()).toBe('cloud_tea'); b.step(press({ drink: true })); run(b, 60); expect(core.state.inventory.herb).toBe(1); expect(core.state.mp).toBeGreaterThan(40);
  });
});

describe('四種劍意用途不同', () => {
  const cast = (skill: string, foes: [string, number, number][], rank = 1) => { const core = newGame(); core.state.skills = { liuguang: rank, tingxi: rank, liaoyuan: rank, jingzhe: rank }; core.state.activeSkill = skill; const d = duel(foes, 3, flat(), core); calm(d.b); return d; };
  it('流光穿過敵人，過程不受傷，扣真氣並進冷卻', () => {
    const { b, core } = cast('liuguang', [['boar', 0, 3]]); const mp = core.state.mp; b.step(press({ skill: true, mz: 1 })); const ev = run(b, 40); expect(b.player.z).toBeGreaterThan(4.5); expect(of(ev, 'hit')).toHaveLength(1); expect(core.state.mp).toBe(mp - 10);
    b.step(press({ skill: true })); expect(of([...b.drain(), ...run(b, 1)], 'cooldown')).toHaveLength(1);
  });
  it('流光從貼身到八公尺外都打得到：路徑上的每個人都算，不會因為站太近被越過去', () => {
    for (const kind of ['blade', 'wolf', 'boar', 'wraith', 'dummy']) for (let d = 0.8; d <= 8; d += 0.2) { const { b } = cast('liuguang', [[kind, 0, d]]); b.step(press({ skill: true, mz: 1 })); const ev = [...b.drain(), ...run(b, 40)]; expect(of(ev, 'hit').length, `${kind} 在 ${d.toFixed(1)} 公尺`).toBe(1); }
  });
  it('流光一次掃過一排人，每人各中一下；空地上也照樣衝出去', () => {
    const { b } = cast('liuguang', [['blade', 0, 2], ['blade', 0.4, 3.6], ['blade', -0.4, 5]]); b.step(press({ skill: true, mz: 1 })); const ev = [...b.drain(), ...run(b, 60)]; expect(new Set(of(ev, 'hit').map(e => e.id)).size).toBe(3); expect(of(ev, 'hit')).toHaveLength(3); for (const e of of(ev, 'hit')) expect(e.move).toBe('skill_wind');
    const empty = cast('liuguang', []); empty.b.step(press({ skill: true, mz: 1 })); run(empty.b, 40); expect(empty.b.player.z).toBeGreaterThan(5);
  });
  it('劍意不會被敵人一把架住就白放；普通攻擊仍然會被架住', () => {
    const go = (p: Partial<Parameters<typeof press>[0]>) => { const { b } = cast('liuguang', [['blade', 0, 1.7]]); const f = b.foes[0]!; f.face = Math.PI; f.state = 'guard'; f.t = 0; f.stun = 999; b.step(press(p)); return [...b.drain(), ...run(b, 30)]; };
    expect(of(go({ skill: true, mz: 1 }), 'hit')).toHaveLength(1); const light = go({ light: true }); expect(of(light, 'hit')).toHaveLength(0); expect(of(light, 'block')).toHaveLength(1);
  });
  it('用不出來要說得出原因：真氣不夠、還在調息，都附上數字', () => {
    const { b, core } = cast('liuguang', []); core.state.mp = 3; b.step(press({ skill: true })); expect(of(b.drain(), 'no_mp')).toEqual([{ type: 'no_mp', skill: 'liuguang', need: 10 }]); expect(b.player.state).toBe('free');
    core.state.mp = 60; b.step(press({ skill: true })); run(b, 60); b.step(press({ skill: true })); const [c] = of(b.drain(), 'cooldown'); expect(c!.skill).toBe('liuguang'); expect(c!.left).toBeGreaterThan(3.5); expect(c!.left).toBeLessThan(4.5);
  });
  it('流光二階：穿過去之後立刻接一劍也必定會心，不必等收招', () => {
    const { b } = cast('liuguang', [['blade', 0, 7.4]], 3); b.step(press({ skill: true, mz: 1 })); const m = M.skill_wind!; run(b, m.startup + m.active + m.cancel.light! - 1); const ev = [...run(b, 1, press({ light: true })), ...run(b, 20)]; const h = of(ev, 'hit').find(e => e.move === 'light1'); expect(h?.crit).toBe(true);
  });
  it('挨打時按下的閃避與劍意，能動的那一刻就使出來', () => {
    for (const act of ['dodge', 'skill'] as const) { const { b } = cast('liuguang', [['blade', 0, 1.6]]); const f = b.foes[0]!; f.face = Math.PI; b.begin(f, 'blade_slash1'); until(b, () => b.player.state === 'hurt'); run(b, 2); b.step(press({ [act]: true })); const ev = until(b, () => b.player.state !== 'hurt'); ev.push(...run(b, 3)); expect(act === 'dodge' ? of(ev, 'dodge').length : of(ev, 'start').filter(e => e.id === 'player').length).toBe(1); }
  });
  it('聽溪化解一擊、回血、震開四周；沒人打就沒有輸出', () => {
    const { b, core } = cast('tingxi', [['blade', 0, 1.7]]); core.state.hp = 80; b.player.hp = 80; const f = b.foes[0]!; b.begin(f, 'blade_slash1'); run(b, f.startup - 8); b.step(press({ skill: true })); const ev = run(b, 30); expect(of(ev, 'absorb')).toHaveLength(1); expect(core.state.hp).toBeGreaterThan(80); expect(f.hp).toBeLessThan(f.maxHp);
    const idle = cast('tingxi', [['blade', 0, 1.7]]); idle.b.step(press({ skill: true })); expect(of(run(idle.b, 80), 'hit')).toHaveLength(0);
  });
  it('燎原留下持續火域，對霧傀加倍', () => {
    const { b } = cast('liaoyuan', [['blade', 0, 2.4]]); b.step(press({ skill: true })); const ev = run(b, 200); expect(of(ev, 'hit').length).toBeGreaterThanOrEqual(4);
    const w = cast('liaoyuan', [['wraith', 0, 2.4]]); w.b.step(press({ skill: true })); const hit = of(run(w.b, 60), 'hit')[0]!, base = of(ev, 'hit')[0]!; expect(hit.amount).toBeGreaterThan(base.amount * 1.7);
  });
  it('驚蟄遠距落在目標身上，削韌遠高於其他招；二階縮短前搖', () => {
    const { b } = cast('jingzhe', [['blade', 0, 7]]); b.step(press({ skill: true })); const ev = run(b, 60); expect(of(ev, 'hit')).toHaveLength(1); expect(b.foes[0]!.state).toBe('stagger');
    const r = cast('jingzhe', [], 2); r.b.step(press({ skill: true })); expect(r.b.player.startup).toBe(M.skill_thunder!.startup - 8);
  });
  it('真氣不足時放不出來', () => { const { b, core } = cast('jingzhe', []); core.state.mp = 5; const ev = run(b, 3, press({ skill: true })); expect(of(ev, 'no_mp').length).toBeGreaterThan(0); expect(b.player.state).toBe('free'); });
});

describe('敵人', () => {
  it('不同時圍毆：任一刻最多一名近戰在出招；彼此不重疊', () => {
    const { b, core } = duel([['wolf', 3, 5], ['wolf', -3, 5], ['wolf', 0, 6], ['blade', 4, -4]]); let most = 0, overlap = 0;
    for (let i = 0; i < 3600; i++) {
      core.state.hp = core.stats.hp; b.step(NO_INPUT); b.drain(); most = Math.max(most, b.foes.filter(f => f.state === 'attack' && f.move!.shape.type !== 'projectile').length);
      if (i > 60) for (let x = 0; x < b.foes.length; x++) for (let y = x + 1; y < b.foes.length; y++) { const p = b.foes[x]!, q = b.foes[y]!; if (Math.hypot(p.x - q.x, p.z - q.z) < (p.radius + q.radius) * 0.7) overlap++; }
    }
    expect(most).toBe(1); expect(overlap).toBeLessThan(20);
  });
  it('弓手被逼著退，也不會離開崗位太遠；真的追就追得到', () => {
    for (let s = 1; s <= 6; s++) {
      const { b, core } = duel([['archer', 0, 8]], s), f = b.foes[0]!, p = b.player; f.alert = true; let far = 0, got = 0;
      const chase = (stop: number) => { const dx = f.x - p.x, dz = f.z - p.z, d = Math.hypot(dx, dz) || 1; core.state.hp = core.stats.hp; b.step(d > stop ? press({ lock: f.id, run: true, mx: dx / d, mz: dz / d }) : press({ lock: f.id })); b.drain(); far = Math.max(far, Math.hypot(f.x - f.home[0], f.z - f.home[1])); return d; };
      for (let i = 0; i < 1800; i++) chase(3.2); expect(far, `第 ${s} 次離崗位幾公尺`).toBeLessThan(POST + 1.5);
      while (chase(0) > 2 && ++got < 900); expect(got / 60, `第 ${s} 次追了幾秒`).toBeLessThan(8);
    }
  });
  it('正在跟一群打，遠處沒被驚動的不會加入；走近了才會', () => {
    const { b } = duel([['blade', 0, 3], ['wraith', 0, 9]]), [k, w] = b.foes as [Battle['foes'][number], Battle['foes'][number]]; k.alert = true; k.brain.mode = 'engage'; k.brain.rest = 1e9; w.face = Math.PI; run(b, 90); expect(w.alert).toBe(false);
    k.state = 'dead'; run(b, 30); expect(w.alert).toBe(true);
    const { b: c } = duel([['blade', 0, 3], ['wraith', 0, 5.5]]); c.foes[0]!.alert = true; c.foes[0]!.brain.rest = 1e9; c.foes[1]!.face = Math.PI; run(c, 30); expect(c.foes[1]!.alert).toBe(true);
  });
  it('弓手退到底，也不會把人帶到下一群眼前', () => {
    for (const [id, z] of Object.entries(DATA.zones)) for (const a of z.enemies.filter(e => e.kind === 'archer')) for (const o of z.enemies) if (o.group !== a.group && !o.when) expect(Math.hypot(a.pos[0] - o.pos[0], a.pos[1] - o.pos[1]) - POST - 2, `${id}：${a.id} 與 ${o.id}`).toBeGreaterThan(DATA.enemies[o.kind]!.aggro / 2);
  });
  it('四種敵人行為可分辨：弓手拉距、狼撲咬、野豬衝撞、霧傀瞬移', () => {
    const watch = (kind: string) => { const { b, core } = duel([[kind, 0, 6]]); const moves = new Set<string>(), types = new Set<string>(); let sum = 0; for (let i = 0; i < 2400; i++) { core.state.hp = core.stats.hp; b.step(NO_INPUT); for (const e of b.drain()) { types.add(e.type); if (e.type === 'start') moves.add(e.move); } sum += Math.hypot(b.foes[0]!.x - b.player.x, b.foes[0]!.z - b.player.z); } return { moves, types, avg: sum / 2400 }; };
    const w = watch('wolf'), a = watch('archer'), p = watch('boar'), g = watch('wraith'), k = watch('blade');
    expect(w.moves).toContain('wolf_bite'); expect(a.moves).toContain('archer_shot'); expect(a.avg).toBeGreaterThan(k.avg + 1.5); expect(p.moves).toContain('boar_charge'); expect(g.types).toContain('vanish'); expect(k.moves).toContain('blade_slash1');
  });
  it('每招都有前搖：敵人招式至少 14 幀，會致重傷的至少 30 幀且有預警形狀', () => {
    for (const e of Object.values(DATA.enemies)) if (e.brain !== 'dummy') for (const id of [...Object.values(e.moves), ...e.phases.flatMap(p => Object.values(p.moves))]) { let m = M[id]!; for (; ;) { expect(m.startup, id).toBeGreaterThanOrEqual(14); expect(m.telegraph, id).not.toBe('none'); if (m.power >= 1.5) expect(m.startup, id).toBeGreaterThanOrEqual(30); if (!m.guardable) expect(['red', 'circle'], id).toContain(m.telegraph); if (!m.next) break; m = M[m.next]!; } }
  });
  it('野豬撞牆自暈；蓄勢時被打斷會回到正常狀態（v13 的錯）', () => {
    const wall = new Space([{ box: [0, -4, 20, 1] }], () => 0, () => true); const { b } = duel([['boar', 0, 6]], 3, wall); calm(b); const f = b.foes[0]!; f.face = Math.PI; b.begin(f, 'boar_charge'); b.player.x = 2; const ev = until(b, () => f.state === 'stagger', 200); expect(of(ev, 'crash')).toHaveLength(1);
    const c = duel([['boar', 0, 1.6]]); calm(c.b); const g = c.b.foes[0]!; g.poise = 5; c.b.begin(g, 'boar_charge'); run(c.b, 5); c.b.step(press({ heavy: true })); until(c.b, () => g.state === 'stagger', 60); until(c.b, () => g.state === 'free', 200); expect(g.move).toBeNull(); expect(g.poise).toBe(g.maxPoise);
  });
  it('刀客舉刀格擋後會自己放下', () => { const { b } = duel([['blade', 0, 1.8]]); calm(b); const f = b.foes[0]!; f.stun = 34; b.set(f, 'guard'); run(b, 40); expect(f.state).toBe('free'); });
  it('頭目跌破 55% 進第二階段，換一套招；受傷致死後回報擊倒', () => {
    const { b, core } = duel([['lu', 0, 3]]); const f = b.foes[0]!; f.hp = f.maxHp * 0.56; b.step(press({ heavy: true })); const ev = until(b, () => f.phase === 1, 90); expect(of(ev, 'phase')[0]!.line).toContain('師兄，你又讓我');
    const seen = new Set<string>(); for (let i = 0; i < 4800; i++) { core.state.hp = core.stats.hp; b.step(NO_INPUT); for (const e of b.drain()) if (e.type === 'start') seen.add(e.move); } for (const m of ['lu_wave', 'lu_rain', 'lu_vanish']) expect(seen, m).toContain(m);
    f.hp = 1; f.state = 'free'; f.brain.immune = 0; f.visible = 1; b.player.x = f.x; b.player.z = f.z - 1.5; b.player.face = 0; b.set(b.player, 'free'); b.lock = f.id; until(b, () => core.state.slain.lu === 1, 400, press({ light: true, lock: f.id }));
  });
  it('比試：顧長亭三成血收手；玩家倒下不算死', () => {
    const { b, core } = duel([['gu', 0, 1.6]]); const f = b.foes[0]!; f.hp = f.maxHp * 0.31; calm(b); b.step(press({ heavy: true })); const ev = until(b, () => f.state === 'yield', 60); expect(of(ev, 'yield')).toHaveLength(1); expect(core.state.vars.npc.gu_result).toBe('won');
    const c = duel([['gu', 0, 1.6]]); c.core.state.hp = 3; const g = c.b.foes[0]!; calm(c.b); g.face = Math.PI; c.b.begin(g, 'gu_cut1'); until(c.b, () => c.core.state.vars.npc.gu_result === 'lost', 80); expect(c.core.state.hp).toBe(1); expect(c.core.state.deaths).toBe(0);
  });
});

describe('數值一致與決定性', () => {
  it('實戰傷害落在面板公式的浮動範圍內（會心除外）', () => {
    const { b, core } = duel([['blade', 0, 1.6]]); calm(b); const want = expectedDamage({ power: core.stats.atk, mul: M.light1!.power, def: DATA.enemies.blade!.def }); b.step(press({ light: true })); const h = of(run(b, 20), 'hit')[0]!; const n = h.crit ? h.amount / 1.6 : h.amount; expect(Math.abs(n - want)).toBeLessThanOrEqual(want * 0.06 + 1);
  });
  it('同種子同輸入，逐幀結果相同', () => {
    const go = () => { const { b, core } = duel([['wolf', 2, 5], ['wraith', -3, 6], ['archer', 0, 9]], 42); let s = 0; for (let i = 0; i < 1500; i++) { b.step(press({ light: i % 23 === 0, dodge: i % 97 === 0, guard: i % 50 > 40, mx: Math.sin(i / 40), mz: Math.cos(i / 31), skill: i % 300 === 0 })); s++; } return JSON.stringify([b.player.x, b.player.z, b.foes.map(f => [f.id, f.x, f.z, f.hp, f.state]), core.state]); };
    expect(go()).toBe(go());
  });
});
