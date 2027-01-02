// 在內容編譯時使用和 NPC、遊戲場景相同的路網與碰撞，免等到特定時辰才發現斷路。
import type { GameData } from '../src/data/schema.ts';
import { exitOf, reviveAt } from '../src/sim/door.ts';
import { spaceOf } from '../src/sim/layout.ts';
import { scheduleRoute } from '../src/sim/schedule.ts';

export function verifyWorld(d: GameData): void {
  for (const [id, z] of Object.entries(d.zones)) {
    const at = 'zones.' + id;
    if (!Object.keys(z.spawns).length) throw Error(at + ' 缺少出生點');
    if (z.kind === 'interior' && (!z.size || !exitOf(z))) throw Error(at + ' 缺少室內尺寸或南牆出口');
    // Check both ends of the trail. Only its northern half wakes at the camp.
    for (const depth of [z.bounds[1], z.bounds[3]]) {
      const [zone, spawn] = reviveAt(d, z.kind, depth);
      if (!d.zones[zone]?.spawns[spawn]) throw Error(at + ' 復甦點失效 ' + zone + ':' + spawn);
    }
    const space = spaceOf(id, z);
    for (const [spawn, p] of Object.entries(z.spawns)) {
      if (!space.free(...p.pos, 0.36)) throw Error(at + '.spawns.' + spawn + ' 被阻擋或超出地形');
    }
    for (const key of z.links.flat()) {
      if (!Object.hasOwn(z.places, key)) throw Error(at + '.links → ' + key);
    }
    for (const b of z.layout.buildings ?? []) {
      if (b.door && !z.portals.some(p => p.id === b.door)) throw Error(at + '.' + b.id + '.door → ' + b.door);
    }
  }
  for (const [id, npc] of Object.entries(d.npcs)) {
    const stops = [...npc.schedule].sort((a, b) => a.at.localeCompare(b.at));
    if (new Set(stops.map(s => s.at)).size !== stops.length) throw Error('npcs.' + id + ' 作息時間重複');
    function check(from: string, to: string) {
      try {
        const legs = scheduleRoute(d, from, to);
        for (let i = 1; i < legs.length; i++) {
          const a = legs[i - 1]!.zone, b = legs[i]!.zone;
          if (!d.zones[a]!.portals.some(p => p.to[0] === b)) throw Error('缺少通道 ' + a + ' → ' + b);
        }
      } catch (err) {
        throw Error('npcs.' + id + ' ' + from + ' → ' + to + ' ' + String(err));
      }
    }
    for (const [i, stop] of stops.entries()) {
      check(stops.at(i - 1)!.place, stop.place); // 含前一晚
      if (npc.rain) {
        check(stop.place, npc.rain.place);
        check(npc.rain.place, stop.place);
      }
    }
  }
}
