// Isolated reader. Menus replace free movement. The simulation still owns combat and all rewards.
import { DATA } from '../../../src/data/index.ts';
import { GameCore } from '../../../src/sim/core.ts';
import { Battle, NO_INPUT } from '../../../src/sim/battle.ts';
import { DialogueRunner } from '../../../src/sim/dialogue.ts';
import { evalCondition } from '../../../src/sim/dsl.ts';
import { spaceOf } from '../../../src/sim/layout.ts';
import { npcPose } from '../../../src/sim/schedule.ts';

const el = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const hero = DATA.bindings.start!;
const slot = 'short-rpg:' + hero.id;
const core = new GameCore(DATA, 7);
let talk: DialogueRunner | null = null;
let battle: Battle | null = null;
let shop: string | undefined;
let notice = '';
core.onSignals.push(signals => {
  for (const s of signals) {
    if (s.type === 'signal' && s.name === 'shop') shop = s.arg;
    if (s.type === 'item') {
      const item = DATA.items[s.item];
      notice = item.name + (s.count > 0 ? ' +' : ' ') + s.count;
      if (s.count > 0 && item.kind === 'quest') notice += '　' + item.desc;
    }
    if (s.type === 'gold') notice += '　銀錢 ' + (s.amount > 0 ? '+' : '') + s.amount;
  }
});

function button(label: string, action: () => void, where = '#choices', ink = 'plain') {
  const btn = document.createElement('button');
  btn.textContent = label;
  btn.className = ink;
  btn.onclick = () => {
    notice = '';
    try { action(); } catch (e) { notice = String(e); }
    render();
  };
  el(where).append(btn);
}

function paragraph(where: string, text: string) {
  const p = document.createElement('p');
  p.textContent = text;
  el(where).append(p);
}

// One input per second of simulation. Standing to choose a move never runs down a timer.
function strike(b: Battle, act: 'light' | 'heavy' | 'skill' | 'drink') {
  for (let i = 0; i < 60; i++) {
    b.step(i ? NO_INPUT : { ...NO_INPUT, [act]: true, lock: b.foes[0].id });
    if (core.state.hp <= 0 || b.foes.every(f => f.state === 'dead')) break;
  }
  for (const e of b.drain()) {
    if (e.type === 'hit') notice += (e.id === 'player' ? ' 受傷 ' : ' 命中 ') + e.amount;
    if (e.type === 'cooldown' || e.type === 'no_mp') notice += ' 尚不能出招';
  }
  b.retire();
  if (!core.state.hp) {
    core.dispatch({ type: 'revive', zone: hero.zone, spawn: hero.spawn });
    notice = '負傷回到渡口。'; battle = null;
  } else if (b.foes.every(f => f.state === 'dead')) {
    b.sync();
    battle = null;
  }
}

function render() {
  const state = core.state, zone = DATA.zones[state.zone];
  for (const id of ['#choices', '#lines', 'footer', 'aside']) el(id).replaceChildren();
  el('#notice').textContent = notice;
  el('h1').textContent = zone.name;
  el('#hero').textContent = hero.name + '　體力 ' + state.hp + '　氣 ' + state.mp + '　' + state.gold + ' 文';
  let ending: string | undefined;
  for (const [id, stage] of Object.entries(state.quests)) {
    const q = DATA.quests[id], step = q.stages[stage];
    paragraph('aside', q.name + ' · ' + step.text);
    if (q.main && step.end) ending = stage;
  }
  paragraph('aside', '行囊 · ' + Object.entries(state.inventory).map(([id, n]) => DATA.items[id].name + ' × ' + n).join('、'));
  if (battle) {
    const b = battle, foe = b.foes[0];
    el('h2').textContent = foe.def!.name + '　' + foe.hp + ' / ' + foe.maxHp;
    paragraph('#lines', foe.def!.lore + '　每回合一息。');
    button('輕擊', () => strike(b, 'light'));
    button('重斬', () => strike(b, 'heavy'));
    button(DATA.skills[state.activeSkill].name, () => strike(b, 'skill'));
    if (b.bestTonic()) button('服藥', () => strike(b, 'drink'));
    return;
  }
  if (talk && !talk.done) {
    const r = talk, v = r.view()!;
    el('h2').textContent = v.speaker ?? DATA.npcs[r.npc!].name;
    paragraph('#lines', v.text);
    if (!v.options.length) button('繼續', () => r.advance());
    for (const o of v.options) button(o.label, () => r.choose(o.index), '#choices', o.ink);
    return;
  }
  if (shop) {
    const id = shop;
    el('h2').textContent = DATA.shops[id].name;
    for (const row of core.stockOf(id)) {
      const item = DATA.items[row.item];
      paragraph('#lines', item.name + ' · 體力 +' + item.heal + '　氣 +' + (item.mp ?? 0) + '　餘 ' + row.left);
      if (row.left) button('買' + item.name + ' · ' + row.price + ' 文', () => core.dispatch({ type: 'buy', item: row.item, shop: id }));
    }
    button('收起貨單', () => { shop = undefined; });
    return;
  }
  if (ending) {
    const end = DATA.endings[ending];
    el('h2').textContent = '終卷 · ' + end.name;
    for (const page of end.pages) if (evalCondition(page.when, state)) paragraph('#lines', page.text);
    button('再走一回', () => location.reload());
  } else {
    el('h2').textContent = '渡口手札';
    paragraph('#lines', zone.sub!);
    for (const [id, npc] of Object.entries(DATA.npcs)) {
      if (npcPose(DATA, id, state)?.zone !== state.zone) continue;
      button('問' + npc.name, () => { talk = new DialogueRunner(core, npc.dialogue!, id); talk.start(); });
    }
    for (const p of zone.pickups) if (core.pickupReady(state.zone, p.id)) {
      button('拾取' + p.label, () => core.dispatch({ type: 'pickup', zone: state.zone, id: p.id }));
    }
    for (const foe of zone.enemies) if (core.enemyAlive(foe)) {
      button('迎戰' + DATA.enemies[foe.kind].name, () => {
        battle = new Battle(core, { zone: state.zone, space: spaceOf(state.zone, zone), seed: core.seed });
      });
    }
    for (const p of zone.portals) if (evalCondition(p.when, state)) {
      button('往' + p.label, () => core.dispatch({ type: 'enter', zone: p.to[0], spawn: p.to[1] }));
    }
  }
  button('存檔', () => {
    localStorage.setItem(slot, JSON.stringify(core.save()));
    notice = '已存檔。';
  }, 'footer');
  button('讀檔', () => {
    const raw = localStorage.getItem(slot);
    if (!raw) { notice = '尚無存檔。'; return; }
    core.load(JSON.parse(raw));
    notice = '讀檔成功。';
  }, 'footer');
}
core.dispatch({ type: 'event', name: 'new_game' });
render();
