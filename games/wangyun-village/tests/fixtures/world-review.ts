import { cpSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import type { GameData } from '../../src/data/schema.ts';
import { loadGameData } from '../../tools/yaml-data.ts';

// Build a new source tree. Keep the original modules and use the production compiler again.
export function worldReview(tmp: string): string {
  const dir = join(tmp, 'data');
  mkdirSync(dir); // refuse to overwrite any existing tree
  cpSync('data', dir, { recursive: true });
  cpSync('tests/fixtures/world-review', dir, { recursive: true });
  const d = loadGameData('data');
  splitInn(d);
  moveForge(d);
  d.bindings.revision = 3;
  // An encounter is a memory of a particular person, not a credential for their replacement.
  d.bindings.migrations['2'] = { stages: {}, events: {}, actors: {}, zones: { smithy: ['stitch', 'threshold'] } };
  writeFileSync(join(dir, 'bindings.json'), JSON.stringify(d.bindings));
  for (const file of ['dialogues/innkeeper', 'dialogues/smith', 'zones/smithy']) unlinkSync(join(dir, file + '.yaml'));
  const write = (file: string, value: unknown) => writeFileSync(join(dir, file + '.yaml'), stringify(value));
  for (const id of ['achui','obj_notice','scholar','fubo','farmer']) write('dialogues/' + id, d.dialogues[id]);
  for (const [file, table] of [
    ['npcs', d.npcs], ['modules/10_forge/npcs', d.npcs], ['modules/20_valley/npcs', d.npcs], ['quests', d.quests],
  ] as const) {
    const keys = Object.keys(parse(readFileSync(join(dir, file + '.yaml'), 'utf8')));
    write(file, Object.fromEntries(keys.filter(k => Object.hasOwn(table, k)).map(k => [k, table[k]])));
  }
  write('zones/village', d.zones.village);
  write('modules/10_forge/shops', { smithy: d.shops.smithy });
  write('endings', d.endings);
  return dir;
}

function splitInn(d: GameData) {
  const old = d.dialogues.innkeeper.nodes;
  delete d.npcs.innkeeper;
  delete d.bindings.actors.innkeeper;
  delete d.dialogues.innkeeper;
  const scholar = d.dialogues.scholar, merchant = d.dialogues.fubo;
  const arrive = d.quests.main.stages.arrive;
  Object.assign(arrive, { at: ['scholar'], text: '找柳遲認下燈債', hint: '客棧託柳遲記帳，循箭頭找他' });
  d.npcs.scholar.schedule[0] = { at: '05:00', place: 'inn1__counter', act: 'study' };
  d.npcs.scholar.schedule[2].place = 'inn1__counter';
  for (const id of ['chess','gu']) for (const b of d.npcs[id].barks) {
    if (b.must && b.text.includes('掌櫃')) b.text = '燈帳在柳遲手上。';
  }
  scholar.entries.unshift({ when: { quest: 'main', stage: 'arrive' }, node: 'debt' });
  scholar.nodes.debt = {
    lines: ['柳遲代客棧收帳。你手裡那截燈芯的帳，記在令師名下。借一盞，得送一人回家。'],
    options: old.welcome.options,
  };
  scholar.nodes.master = { lines: ['樓上那間屋留給你。'], onEnter: old.master.onEnter, next: 'ask_fog' };
  scholar.nodes.found = { lines: ['先記在你名下。'], next: 'ask_fog' };
  scholar.nodes.ask_fog = { ...old.fog, lines: ['問足三個人山霧的事，入夜去橋頭。福伯還在替客棧找茶。'], next: 'lamp' };
  scholar.nodes.lamp = { lines: ['（柳遲遞來一張欠條，筆跡卻是你自己的。）'], onEnter: [{ chronicle: '客棧的燈，託柳遲記帳。' }] };
  for (const key of ['story','bridge']) {
    scholar.nodes[key] = { lines: old[key].lines, onEnter: old[key].onEnter };
  }
  for (const key of ['hub','night','paste']) {
    scholar.nodes[key].options!.unshift(...old.hub.options!.filter(o => o.next === 'story' || o.next === 'bridge'));
  }

  const tea = d.quests.tea;
  tea.giver = '福伯';
  tea.summary = '福伯替客棧張羅三盞茶。';
  tea.stages.active.text = '替福伯買茶或採茶，送去雜貨鋪';
  tea.stages.active.at = ['peddler','farmer','fubo'];
  tea.stages.swindled.text = '拿粗茶充數，福伯沒作聲';
  for (const node of Object.values(d.dialogues.farmer.nodes)) for (const o of node.options ?? []) {
    o.label = o.label.replace('掌櫃', '福伯');
  }
  for (const key of Object.keys(old).filter(k => k.startsWith('tea_'))) merchant.nodes[key] = old[key];
  merchant.nodes.tea_go.lines = ['我這兒的粗茶，顧大俠一聞就知道。'];
  for (const key of ['hub','night','after']) {
    merchant.nodes[key].options!.unshift(...old.hub.options!.filter(o => o.next?.startsWith('tea_')));
  }
  for (const ending of Object.values(d.endings)) for (const page of ending.pages) {
    const who = page.scene === 'table' ? 'scholar' : 'fubo';
    for (const fig of page.cast ?? []) if (fig.who === 'innkeeper') fig.who = who;
    page.text = page.text.replace('許掌櫃', d.npcs[who].name).replace('掌櫃姓什麼', '記帳人姓什麼');
  }
}

function moveForge(d: GameData) {
  const { actors, training } = d.bindings;
  const smith = d.dialogues.smith.nodes, apprentice = d.dialogues.achui.nodes;
  delete actors.smith;
  delete d.npcs.smith;
  delete d.dialogues.smith;
  actors.weaver = { ...actors.girl };
  actors.junior = { ...actors.douzi, guardian: 'weaver' };
  actors.mei = { ...actors.shiliu, guardian: 'weaver' };
  // Preserve the old shop key (including quantities already sold) independently of the room key.
  d.shops.smithy.name = '阿錘爐邊攤';
  for (const key of ['hub','after']) {
    const menu = apprentice[key].options!;
    delete menu.find(o => o.effects?.some(e => 'signal' in e && e.signal === 'refine'))!.when;
    menu.unshift(...smith.hub.options!.filter(o => o.next === 'sword'));
  }
  apprentice.sword = { lines: smith.sword.lines.map(x => x.replace('我爺爺', '師父的爺爺')) };
  apprentice.after.lines = ['師父走了，鐵砧還是一樣響。'];
  apprentice.tomb = { lines: ['師父留了句話。', smith.tomb.lines[1]!], options: apprentice.hub.options };
  d.dialogues.achui.entries.splice(1, 0, { when: { quest: 'main', stage: 'tomb' }, node: 'tomb' });
  d.npcs.achui.schedule = [
    { at: '06:00', place: 'anvil_side', act: 'hammer' }, { at: '19:00', place: 'inn1__seat_n', act: 'sit' },
  ];
  d.npcs.achui.rain = { place: 'inn1__seat_n', act: 'sit' };
  const change = (s: string) => s.replace('鐵匠鋪', '阿錘爐邊攤');
  training.guide = change(training.guide);
  training.clue = change(training.clue);
  d.dialogues.obj_notice.nodes.board.lines = d.dialogues.obj_notice.nodes.board.lines.map(change);

  const v = d.zones.village;
  delete d.zones.smithy;
  delete v.spawns.smithy;
  delete v.shots.smithy;
  v.spawns.awning = { pos: [12.5, 4], face: Math.PI };
  v.places.door_stitch = v.places.door_smithy;
  delete v.places.door_smithy;
  for (const edge of v.links) for (const i of [0, 1]) if (edge[i] === 'door_smithy') edge[i] = 'door_stitch';
  const house = v.layout.buildings.find((b: { id: string }) => b.id === 'smithy');
  Object.assign(house, { id: 'stitch', sign: '衛記', style: 'home', door: 'd_stitch' });
  Object.assign(v.portals.find(p => p.id === 'd_smithy')!, { id: house.door, label: '衛記衣鋪', to: ['stitch','threshold'] });
}
