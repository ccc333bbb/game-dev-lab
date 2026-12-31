// 敵人行為。每種敵人只決定「往哪走、何時出哪招」；命中、削韌、擊退由 battle.ts 統一結算。
import type { Actor, Battle } from './battle.ts';
import { nextRandom } from './rng.ts';

export interface BrainState {
  mode: 'roam' | 'engage' | 'return'; timer: number; tx: number; tz: number; dir: 1 | -1;
  rest: number; chain: number; lastHit: number; immune: number; queue: string[]; item: string | null; last: string; vanish: number;
  /** 連續被打出硬直的次數；到上限就硬撐著還手，避免被一路連到死。 */
  juggle: number; immuneStun: number; seen: number;
  /** 被欄杆或牆角卡住的格數與繞路剩餘格數。 */
  stuck: number; detour: number;
}
export const newBrain = (): BrainState => ({ mode: 'roam', timer: 0, tx: 0, tz: 0, dir: 1, rest: 0, chain: 0, lastHit: -999, immune: 0, queue: [], item: null, last: '', vanish: 0, juggle: 0, immuneStun: 0, seen: -1, stuck: 0, detour: 0 });

const DT = 1 / 60;
const wrap = (d: number) => { d %= Math.PI * 2; return d > Math.PI ? d - Math.PI * 2 : d < -Math.PI ? d + Math.PI * 2 : d; };
const dist = (b: Battle, a: Actor) => Math.hypot(b.player.x - a.x, b.player.z - a.z);
const toPlayer = (b: Battle, a: Actor) => Math.atan2(b.player.x - a.x, b.player.z - a.z);
const rnd = (b: Battle) => nextRandom(b.rng);

function walk(b: Battle, a: Actor, dir: number, speed: number, faceDir: number | null = null): boolean {
  a.vx = a.vz = 0; const want = faceDir ?? dir;
  a.face += Math.max(-7 * DT, Math.min(7 * DT, wrap(want - a.face)));
  const br = a.brain; if (br.detour > 0) { br.detour--; dir += 1.25 * br.dir; }
  // 其他敵人占著的方位就繞開，避免疊成一線
  let sx = Math.sin(dir) * speed, sz = Math.cos(dir) * speed;
  for (const o of b.foes) {
    if (o === a || o.state === 'dead') continue; const dx = a.x - o.x, dz = a.z - o.z, d = Math.hypot(dx, dz), r = a.radius + o.radius + 1.1;
    if (d < r && d > 1e-3) { const k = (r - d) / r * 1.6; sx += dx / d * k; sz += dz / d * k; }
  }
  const x = a.x, z = a.z, hit = b.translate(a, sx * DT, sz * DT, true);
  if (Math.hypot(a.x - x, a.z - z) < speed * DT * 0.35) { if (++br.stuck > 18) { br.stuck = 0; if (br.detour > 0) br.dir = br.dir === 1 ? -1 : 1; br.detour = 55; } } else if (br.stuck > 0) br.stuck--;
  return hit;
}
/** 弓手最多退到離崗位幾公尺。 */
export const POST = 6;
const face = (b: Battle, a: Actor, rate = 5) => { a.vx = a.vz = 0; a.face += Math.max(-rate * DT, Math.min(rate * DT, wrap(toPlayer(b, a) - a.face))); };

const groupOf = (b: Battle, a: Actor) => b.core.data.zones[b.zone]!.enemies.find(e => e.id === a.id)?.group;
/** 玩家正在跟別群交手。這時沒被驚動的敵人要走到一半距離才會發現人，一場才不會滾成三場。 */
const busy = (b: Battle, a: Actor) => { const g = groupOf(b, a); return b.foes.some(o => o !== a && o.alert && o.state !== 'dead' && o.state !== 'yield' && !(g && groupOf(b, o) === g)); };
/** 共用：巡遊、警覺、追丟後回巢。回傳 true 表示已進入交戰。 */
function engage(b: Battle, a: Actor): boolean {
  const br = a.brain, d = dist(b, a), def = a.def!; const fromHome = Math.hypot(a.x - a.home[0], a.z - a.home[1]);
  if (br.mode === 'engage') {
    if (fromHome > def.leash && !def.boss) { br.mode = 'return'; a.alert = false; }
    else return true;
  }
  if (br.mode === 'return') {
    const dx = a.home[0] - a.x, dz = a.home[1] - a.z; if (Math.hypot(dx, dz) < 0.8) { br.mode = 'roam'; a.hp = a.maxHp; a.poise = a.maxPoise; }
    else { walk(b, a, Math.atan2(dx, dz), def.run * 0.7); if (d > def.aggro * 0.6) return false; }
  }
  const facing = Math.abs(wrap(toPlayer(b, a) - a.face)) < 1.4, see = def.aggro * (facing ? 1 : 0.6);
  if (a.alert || (d < see && (d < see * 0.5 || !busy(b, a)) && b.space.raycast(a.x, a.z, b.player.x, b.player.z) === 1)) {
    br.mode = 'engage'; a.alert = true; br.rest = b.frame + 30 + Math.floor(rnd(b) * 30); br.dir = rnd(b) < 0.5 ? 1 : -1; b.events.push({ type: 'alert', id: a.id }); if (def.boss) b.core.dispatch({ type: 'event', name: 'alert_' + a.kind });
    const g = groupOf(b, a); // 同夥一起警覺
    if (g) for (const o of b.foes) if (o !== a && !o.alert && groupOf(b, o) === g) { o.alert = true; }
    return true;
  }
  if (--br.timer <= 0) { br.timer = 120 + Math.floor(rnd(b) * 200); const r = rnd(b) * 3, t = rnd(b) * 6.283; br.tx = a.home[0] + Math.sin(t) * r; br.tz = a.home[1] + Math.cos(t) * r; }
  const dx = br.tx - a.x, dz = br.tz - a.z; if (Math.hypot(dx, dz) > 0.3 && br.timer > 90) walk(b, a, Math.atan2(dx, dz), def.speed * 0.6); else a.vx = a.vz = 0;
  return false;
}
/** 在指定距離帶上繞圈，等攻擊權杖。 */
function orbit(b: Battle, a: Actor, near: number, far: number, speed: number): void {
  const d = dist(b, a), dir = toPlayer(b, a), br = a.brain;
  if (--br.timer <= 0) { br.timer = 70 + Math.floor(rnd(b) * 110); if (rnd(b) < 0.45) br.dir = br.dir === 1 ? -1 : 1; }
  const bias = d < near ? Math.PI * 0.8 : d > far ? 0.35 : Math.PI / 2;
  if (walk(b, a, dir + bias * br.dir, speed, dir)) br.dir = br.dir === 1 ? -1 : 1;
}
/** 練過的人看見劍起會架擋；被連著砍時更常架。 */
function deflect(b: Battle, a: Actor, chance: number): boolean {
  const p = b.player, br = a.brain; const start = b.frame - p.t; if (p.state !== 'attack' || p.t < 2 || p.t > p.startup || br.seen === start || dist(b, a) > 3.4) return false; br.seen = start; if ( Math.abs(wrap(toPlayer(b, a) - a.face)) > 1.2 || rnd(b) >= chance) return false;
  b.set(a, 'guard'); a.stun = 26; br.rest = b.frame + 4; return true;
}
const ready = (b: Battle, a: Actor) => b.frame >= a.brain.rest;

export const BRAINS: Record<string, (b: Battle, a: Actor) => void> = {
  dummy() { },

  // 霧狼：遠遠繞圈，拿到權杖才撲；撲完退開
  wolf(b, a) {
    if (!engage(b, a)) return; const d = dist(b, a), m = a.def!.moves;
    if (ready(b, a) && d < 1.9 && b.takeToken('melee', a.id)) { b.begin(a, m.near!); return; }
    if (ready(b, a) && d > 2.4 && d < 5.2 && b.space.clear(a.x, a.z, b.player.x, b.player.z) && Math.abs(wrap(toPlayer(b, a) - a.face)) < 0.5 && b.takeToken('melee', a.id)) { b.begin(a, m.main!); return; }
    if (!ready(b, a) && d < 4) { walk(b, a, toPlayer(b, a) + Math.PI - 0.5 * a.brain.dir, a.def!.run * 0.7, toPlayer(b, a)); return; }
    if (d > 7) walk(b, a, toPlayer(b, a), a.def!.run); else orbit(b, a, 3.4, 4.8, a.def!.speed * 1.5);
  },

  // 野豬：拉開距離再衝；貼身用獠牙挑。衝撞撞到障礙會自暈（battle.ts）
  boar(b, a) {
    if (!engage(b, a)) return; const d = dist(b, a), m = a.def!.moves;
    if (ready(b, a) && d < 2.0 && b.takeToken('melee', a.id)) { b.begin(a, m.near!); return; }
    if (ready(b, a) && d > 4 && d < 11 && b.space.clear(a.x, a.z, b.player.x, b.player.z)) {
      face(b, a); if (Math.abs(wrap(toPlayer(b, a) - a.face)) < 0.2 && b.takeToken('melee', a.id)) b.begin(a, m.main!); return;
    }
    if (d > 9) walk(b, a, toPlayer(b, a), a.def!.run); else if (d < 5) walk(b, a, toPlayer(b, a) + Math.PI + 0.6 * a.brain.dir, a.def!.run * 0.55, toPlayer(b, a) + Math.PI * 0.6 * a.brain.dir); else face(b, a, 3);
  },

  // 刀客：逼近、二連斬；玩家連打時會舉刀格擋，格擋後立刻還擊
  blade(b, a) {
    if (!engage(b, a)) return; const d = dist(b, a), m = a.def!.moves, br = a.brain;
    if (deflect(b, a, 0.42)) return;
    if (ready(b, a) && d < 2.7 && b.takeToken('melee', a.id)) { const heavy = rnd(b) < 0.28 && br.last !== 'heavy'; br.last = heavy ? 'heavy' : 'main'; br.chain = heavy ? 0 : rnd(b) < 0.65 ? 1 : 0; b.begin(a, heavy ? m.heavy! : m.main!); return; }
    if (ready(b, a) && !b.tokens.melee) walk(b, a, toPlayer(b, a), d > 5 ? a.def!.run : a.def!.speed * 1.4); else orbit(b, a, 3.0, 4.6, a.def!.speed);
  },

  // 弓手：保持距離、瞄準線可見；被貼身就蹬開後撤，但不離開崗位太遠
  archer(b, a) {
    if (!engage(b, a)) return; const d = dist(b, a), m = a.def!.moves, dir = toPlayer(b, a);
    if (d < 2.1 && ready(b, a) && b.takeToken('melee', a.id)) { b.begin(a, m.near!); return; }
    const clear = b.space.raycast(a.x, a.z, b.player.x, b.player.z) === 1;
    if (ready(b, a) && clear && d > 4 && d < 15 && b.takeToken('ranged', a.id)) { b.begin(a, m.main!); a.brain.rest = b.frame + 150; return; }
    if (d < 6) {
      const hx = a.home[0] - a.x, hz = a.home[1] - a.z, in_ = (w: number) => Math.sin(w) * hx + Math.cos(w) * hz; let way = dir + Math.PI + 0.5 * a.brain.dir;
      if (Math.hypot(hx, hz) > POST && in_(way) < 0) way = dir + (in_(dir + Math.PI / 2) > 0 ? 1 : -1) * Math.PI / 2; // 退到底了就從旁邊繞回去：追得到，也不會把人一路引進下一群
      if (walk(b, a, way, a.def!.run * 0.75, d < 4 ? null : dir)) a.brain.dir = a.brain.dir === 1 ? -1 : 1;
    }
    else if (d > 12 || !clear) walk(b, a, dir + (clear ? 0 : 0.7 * a.brain.dir), a.def!.run * 0.7); else orbit(b, a, 7, 11, a.def!.speed * 0.8);
  },

  // 霧傀：飄移、瞬移到身側、放霧彈；瞬移前後有明顯淡出淡入
  wraith(b, a) {
    const br = a.brain;
    if (br.vanish > 0) {
      br.vanish--; a.vx = a.vz = 0; a.visible = br.vanish > 24 ? Math.max(0, a.visible - 0.06) : Math.min(1, a.visible + 0.05);
      if (br.vanish === 24) {
        const g = b.player.face + Math.PI + (rnd(b) - 0.5) * 2.2, r = b.space.move(b.player.x, b.player.z, Math.sin(g) * 3.0, Math.cos(g) * 3.0, a.radius);
        a.x = r.x; a.z = r.z; a.face = toPlayer(b, a); b.events.push({ type: 'appear', id: a.id });
      }
      if (br.vanish === 0) { a.visible = 1; br.rest = b.frame + 8; } return;
    }
    if (!engage(b, a)) return; const d = dist(b, a), m = a.def!.moves;
    if (ready(b, a) && d < 2.6 && b.takeToken('melee', a.id)) { b.begin(a, m.near!); br.last = 'near'; return; }
    if (ready(b, a) && d > 3.5 && d < 11) {
      if (br.last !== 'vanish' && rnd(b) < 0.45) { br.last = 'vanish'; br.vanish = 48; b.events.push({ type: 'vanish', id: a.id }); return; }
      if (b.takeToken('ranged', a.id)) { b.begin(a, m.main!); br.last = 'orbs'; a.brain.rest = b.frame + 110; return; }
    }
    if (d > 9) walk(b, a, toPlayer(b, a), a.def!.run); else orbit(b, a, 4.5, 7, a.def!.speed);
  },

  // 比試／石敢：有遠近招與連斬，節奏公平；三成血收手
  duelist(b, a) {
    if (!engage(b, a)) return; const d = dist(b, a), m = a.def!.moves, br = a.brain; if (deflect(b, a, 0.55)) return;
    if (ready(b, a)) {
      if (d < 3 && b.takeToken('melee', a.id)) { const near = m.near && rnd(b) < 0.35 && br.last !== 'near'; br.last = near ? 'near' : 'main'; br.chain = near ? 0 : 1; b.begin(a, near ? m.near! : m.main!); return; }
      if (m.far && d > 4 && d < 8 && br.last !== 'far' && b.takeToken('melee', a.id)) { br.last = 'far'; b.begin(a, m.far); return; }
      walk(b, a, toPlayer(b, a), d > 5 ? a.def!.run : a.def!.speed * 1.5); if (d < 4) br.last = br.last === 'far' ? '' : br.last; return;
    }
    orbit(b, a, 3.4, 5.4, a.def!.speed);
  },

  // 守劍人：招式依距離與階段加權，不連用同一招；重招後留出反擊空檔
  guardian(b, a) {
    const br = a.brain; if (!engage(b, a)) return; const d = dist(b, a), ph = a.phase > 0 ? a.def!.phases[a.phase - 1]! : null, m = ph?.moves ?? a.def!.moves;
    if (br.vanish > 0) {
      br.vanish--; a.vx = a.vz = 0; a.visible = br.vanish > 16 ? Math.max(0, a.visible - 0.07) : Math.min(1, a.visible + 0.08);
      if (br.vanish === 16) { const g = b.player.face + Math.PI + (rnd(b) - 0.5) * 1.6, r = b.space.move(b.player.x, b.player.z, Math.sin(g) * 3.4, Math.cos(g) * 3.4, a.radius); a.x = r.x; a.z = r.z; a.face = toPlayer(b, a); b.events.push({ type: 'appear', id: a.id }); }
      if (br.vanish === 0) { a.visible = 1; b.tokens.melee = a.id; b.begin(a, m.vanish!); br.last = 'vanish'; } return;
    }
    if (deflect(b, a, a.phase > 0 ? 0.6 : 0.5)) return;
    if (!ready(b, a)) { orbit(b, a, 3.2, 5.5, a.def!.speed); return; }
    const table: [string, number][] = [];
    if (d < 3.4) table.push(['main', 5], ['heavy', a.phase ? 2 : 1.4]);
    else if (d < 9) table.push(['far', 3], ['heavy', d < 5 ? 1.5 : 0]);
    if (ph) table.push(['wave', d > 4 ? 3 : 0.6], ['rain', 1.1], ['vanish', d > 3 ? 2.2 : 0.8]);
    const list = table.filter(([k, w]) => m[k] && w > 0 && k !== br.last);
    if (!list.length) { walk(b, a, toPlayer(b, a), d > 5 ? a.def!.run : a.def!.speed * 1.6); br.last = ''; return; }
    let roll = rnd(b) * list.reduce((s, x) => s + x[1], 0); const pick = list.find(x => (roll -= x[1]) <= 0) ?? list[0]!;
    if (pick[0] === 'vanish') { br.vanish = 40; br.last = 'vanish'; b.events.push({ type: 'vanish', id: a.id }); return; }
    if (!b.takeToken('melee', a.id)) return;
    br.last = pick[0]; br.chain = pick[0] === 'main' ? (rnd(b) < 0.7 ? 2 : 1) : 0; b.begin(a, m[pick[0]]!);
  },
};
