import type { GameData } from '../../src/data/schema.ts';
import { variant } from '../../tools/variant.ts';

// Independent test script. Characters borrow existing rigs and outfits, not the NPCs' state.
export function tailor(base: GameData, root = 'data') {
  return variant(base, root, d => {
    const b = d.bindings;
    b.revision = 3;
    b.migrations['2'] = { stages: {}, events: {}, zones: { smithy: ['smithy','door'] }, actors: { smith: 'tailor' } };
    delete b.actors.smith;
    delete d.npcs.smith;
    const legacy = d.dialogues.smith;
    delete d.dialogues.smith;
    const apprentice = d.dialogues.achui.nodes;
    for (const id of ['hub','after']) {
      const options = apprentice[id].options!;
      // Move the old smith's service and lore to his apprentice, keeping existing option indices.
      delete options.find(o => o.effects?.some(e => 'signal' in e && e.signal === 'refine'))!.when;
      options.push(legacy.nodes.hub.options![1]!);
    }
    apprentice.sword = legacy.nodes.sword;
    apprentice.sword.lines[0] = apprentice.sword.lines[0]!.replace('我爺爺', '師父的爺爺');
    apprentice.hub.lines.push(legacy.nodes.tomb.lines[1]!);
    d.npcs.achui.schedule = [{ at: '06:00', place: 'anvil_side', act: 'hammer' }];
    d.npcs.achui.rain = { place: 'anvil_side', act: 'idle' };
    d.shops.smithy.name = '阿錘修刀攤';
    b.training.guide = b.training.guide.replace('鐵匠鋪','修刀攤');
    b.training.clue = b.training.clue.replace('鐵匠鋪','修刀攤');
    d.dialogues.obj_notice.nodes.board.lines = d.dialogues.obj_notice.nodes.board.lines.map(x => x.replace('鐵匠鋪','修刀攤'));

    const village = d.zones.village, room = d.zones.smithy;
    const house = village.layout.buildings.find((x: { id: string }) => x.id === 'smithy');
    Object.assign(house, { style: 'home', sign: '裘記', wall: '#e3d4be' });
    village.portals.find(p => p.id === house.door)!.label = room.portals[0]!.label = room.name = '三娘針線鋪';
    room.ambience = 'home'; room.surface = 'wood';
    room.layout = { style: 'home', props: [
      { k: 'loom', x: -3.3, z: 0, rot: 1.5708 },
      { k: 'cloth_rolls', x: -4.2, z: -2.5, rot: 1.57, n: 6 },
      { k: 'cabinet', x: 0, z: -3.5 }, { k: 'quilts', x: 0, y: 1.88, z: -3.5, n: 2 },
      { k: 'table_s', x: 2.6, z: -2.4 }, { k: 'coat', x: 5.24, y: 2.3, z: 1, rot: -1.5708 },
      { k: 'bed', x: -2.8, z: -2.6 }, { k: 'basket', x: 3.8, z: -2.5, r: .35, h: .35, c: '#876543' },
    ] };
    room.places = { exit: room.places.exit, mid: room.places.mid, loom: { pos: [-2.3,0], face: -1.571, seat: true },
      son: { pos: [1.2,-1], face: 0 }, daughter: { pos: [3,0], face: -.7 } };
    room.links = [['exit','mid'], ['mid','loom'], ['mid','son'], ['mid','daughter']];
    for (const [id, name, model, place, act] of [
      ['tailor','裘三娘','girl','loom','loom'], ['seven','七斤','douzi','son','idle'], ['yan','阿雁','shiliu','daughter','idle']
    ] as const) {
      b.actors[id] = { ...b.actors[model], ...(id === 'tailor' ? {} : { guardian: 'tailor' }) };
      const work = { place: 'smithy__' + place, act };
      d.npcs[id] = { name, dialogue: id, look: { ...d.npcs[model].look }, speed: 1, schedule: [{ at: '00:00', ...work }],
        rain: work, barks: [], overrides: [] };
    }
    d.quests.family = { name: '一針兩姓', main: false, giver: '裘三娘', summary: '問清二人的身世。', stages: {
      ask: { text: '問兩個孩子', at: [['seven','npc.seven'],['yan','npc.yan']] },
      report: { text: '向裁縫覆核', at: ['tailor'] },
      home: { text: '兩個孩子都是她收養的', at: [], end: 'complete' },
    } };
    d.dialogues.tailor = {
      entries: [{ when: { quest: 'family', stage: 'home' }, node: 'done' },
        { when: { quest: 'family', stage: 'report' }, node: 'truth' },
        { when: { quest: 'family', stage: 'ask' }, node: 'wait' }, { node: 'offer' }],
      nodes: {
        offer: { lines: ['兩件小襖，為何繡著兩個姓？你問問他倆。'], options: [
          { label: '問個明白', effects: [{ quest_stage: ['family','ask'] }, { fire_event: 'family_review' }] },
          { label: '改天再說' }] },
        wait: { lines: ['兩個人都問過了麼？'] },
        truth: { lines: ['那晚我翻牆去偷契書，出來時，一手抱著一個。兩個都是我收養的。'],
          options: [{ label: '替她守密', effects: [{ quest_stage: ['family','home'] }, { gold: 3 }] }] },
        done: { lines: ['兩件小襖，一家人。'] },
      },
    };
    for (const [id, text] of [['seven','娘說，名字是我爹取的，不能改。'], ['yan','她救我那晚，手上還攥著牆頭的瓦。']] as const) {
      d.dialogues[id] = { entries: [{ node: 'tell' }], nodes: { tell: { lines: [text], onEnter: [
        { set_var: 'npc.' + id, value: true }, { fire_event: 'family_review' },
      ] } } };
    }
    d.events.push({ id: 'ev_family', on: 'family_review', priority: 0, once: true, when: { and: [
      { quest: 'family', stage: 'ask' }, { var: 'npc.seven', value: true }, { var: 'npc.yan', value: true },
    ] }, effects: [{ quest_stage: ['family','report'] }] });
  });
}
