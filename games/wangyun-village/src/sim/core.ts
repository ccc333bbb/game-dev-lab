// RPG 核心：所有會進存檔的變更都經過 dispatch()，寫入命令日誌並附雜湊。
// 存檔可用兩種方式讀回：快照（快）或從 logStart 重播日誌（驗證），兩者雜湊必須一致。
import { migrateSnapshot } from './migrate.ts';
import { Story } from './story.ts';
import type { Effect, GameData, Slot } from '../data/schema.ts';
import { type EnemyRecord, type GameState, initialState, stateHash } from './state.ts';
import { type Signal, addItem, advanceMinutes, applyEffect, clampVitals, evalCondition } from './dsl.ts';
import { nextRandom, randInt } from './rng.ts';
import { deriveStats, type Stats } from './stats.ts';

export type Command =
  | { type: 'time'; m: number; sec?: number }
  | { type: 'sync'; pos: [number, number]; face: number; enemies?: Record<string, EnemyRecord> }
  | { type: 'enter'; zone: string; spawn: string }
  | { type: 'talk'; npc: string }
  | { type: 'node'; file: string; node: string }
  | { type: 'choose'; file: string; node: string; option: number; choice?: string }
  | { type: 'pickup'; zone: string; id: string }
  | { type: 'use_item'; item: string }
  | { type: 'equip'; item: string }
  | { type: 'unequip'; slot: Slot }
  | { type: 'buy'; shop: string; item: string }
  | { type: 'sell'; item: string }
  | { type: 'refine'; item: string }
  | { type: 'set_skill'; skill: string }
  | { type: 'upgrade_skill'; skill: string }
  | { type: 'hurt'; amount: number; by: string }
  | { type: 'mp'; by: number }
  | { type: 'heal'; by: number }
  | { type: 'slay'; zone: string; spawn: string; kind: string }
  | { type: 'event'; name: string }
  | { type: 'revive'; zone: string; spawn: string };

export interface LogEntry { tick: number; cmd: Command; checkup: string }
export interface SaveData {
  meta: { version: number; rules?: number; game?: string; seed: number; hash: string; savedAt: number; label?: string };
  snapshot: GameState; logStart: GameState; log: LogEntry[];
}
export interface ReplayResult { ok: boolean; commands: number; hash: string; divergedAt?: number; expected?: string; got?: string }

export const SAVE_VERSION = 1;
/** 日誌超過此長度就把起點前移，避免存檔無限膨脹；前移前後雜湊鏈不變。 */
const REBASE_AT = 4000, REBASE_KEEP = 1500;
const clone = <T>(o: T): T => structuredClone(o);
export const refineCost = (level: number) => ({ gold: 40 + level * 45, ore: 1 + level });
export const MAX_REFINE = 3;

export class GameCore {
  private readonly story: Story;
  readonly data: GameData;
  private currentSeed: number;
  get seed() { return this.currentSeed; }
  state: GameState;
  log: LogEntry[] = [];
  logStart: GameState;
  /** 每次 dispatch 後同步通知；表現層與 UI 訂閱，不得在裡面改 state。 */
  onSignals: ((signals: Signal[], cmd: Command) => void)[] = [];

  constructor(data: GameData, seed = 20261229) {
    this.story = new Story(data);
    this.data = data; this.currentSeed = seed;
    this.state = initialState(seed, data);
    const st = deriveStats(data, this.state); this.state.hp = st.hp; this.state.mp = st.mp;
    this.logStart = clone(this.state);
  }

  get stats(): Stats { return deriveStats(this.data, this.state); }

  dispatch(cmd: Command, record = true): Signal[] {
    const out: Signal[] = [];
    if (cmd.type === 'choose' && cmd.choice === undefined) {
      const id = this.node(cmd.file, cmd.node).options?.[cmd.option]?.id;
      if (id) cmd = { ...cmd, choice: id };
    }
    const before = clone(this.state);
    try { this.execute(cmd, out); } catch (err) { this.state = before; throw err; } // 命令是原子的：失敗不留半套狀態
    this.state.tick++;
    if (record) {
      this.log.push({ tick: this.state.tick, cmd: clone(cmd), checkup: stateHash(this.state) });
      if (this.log.length > REBASE_AT) this.rebase();
      for (const f of this.onSignals) f(out, cmd);
    }
    return out;
  }

  private rebase(): void {
    const cut = this.log.length - REBASE_KEEP;
    const c = new GameCore(this.data, this.seed);
    c.state = clone(this.logStart);
    for (let i = 0; i < cut; i++) c.dispatch(this.log[i]!.cmd, false);
    this.logStart = c.state; this.log = this.log.slice(cut);
  }

  private effects(list: Effect[] | undefined, out: Signal[]): void {
    this.story.effects(this.state, list, out);
  }
  private fire(name: string, out: Signal[]): void {
    this.story.fire(this.state, name, out);
  }

  private execute(cmd: Command, out: Signal[]): void {
    const s = this.state, d = this.data;
    switch (cmd.type) {
      case 'time': {
        s.playSeconds += cmd.sec ?? 0;
        advanceMinutes(s, cmd.m, name => this.fire(name, out));
        break;
      }
      case 'sync':
        s.pos = [round(cmd.pos[0]), round(cmd.pos[1])]; s.face = round(cmd.face);
        for (const [k, v] of Object.entries(cmd.enemies ?? {})) s.enemies[k] = clone(v);
        break;
      case 'enter':
        applyEffect(d, { teleport: { zone: cmd.zone, spawn: cmd.spawn } }, s, out, n => this.fire(n, out)); break;
      case 'talk':
        if (!d.npcs[cmd.npc]) throw new Error('未知村民 ' + cmd.npc);
        s.vars.npc['met_' + cmd.npc] = Number(s.vars.npc['met_' + cmd.npc] ?? 0) + 1;
        this.fire('talk_' + cmd.npc, out); break;
      case 'node': this.effects(this.node(cmd.file, cmd.node).onEnter, out); break;
      case 'choose': {
        const options = this.node(cmd.file, cmd.node).options;
        const o = cmd.choice === undefined ? options?.[cmd.option] : options?.find(item => item.id === cmd.choice);
        if (!o) throw new Error(`沒有選項 ${cmd.file}:${cmd.node}#${cmd.option}`);
        if (!evalCondition(o.when, s)) throw new Error(`選項條件不成立 ${cmd.file}:${cmd.node}#${cmd.option}`);
        this.effects(o.effects, out);
        if (o.gamble) {
          const won = randInt(s.rng, 100) < o.gamble.chance;
          s.vars.global.last_gamble = won;
          this.effects(won ? o.gamble.win : o.gamble.lose, out);
        }
        break;
      }
      case 'pickup': {
        const p = d.zones[cmd.zone]?.pickups.find(x => x.id === cmd.id);
        if (!p) throw new Error('未知拾取物 ' + cmd.id);
        if (!this.pickupReady(cmd.zone, cmd.id)) throw new Error('已拾取 ' + cmd.id);
        s.looted[cmd.id] = s.clock; out.push({ type: 'loot', id: cmd.id });
        this.effects(p.effects, out); this.fire('loot_' + cmd.id, out); break;
      }
      case 'use_item': {
        const def = d.items[cmd.item];
        if (def?.kind !== 'consumable') throw new Error('不能使用 ' + cmd.item);
        // 自用先吃救急藥。賣出則只從自備的藥草扣。
        if (cmd.item === 'herb' && s.aidHerbs) {
          s.aidHerbs--;
          if (s.aidHerbs === 0) delete s.aidHerbs;
        }
        addItem(s, cmd.item, -1); s.hp += def.heal ?? 0; s.mp += def.mp ?? 0; clampVitals(d, s);
        out.push({ type: 'message', text: `使用${def.name}` + (def.heal ? `，體力 +${def.heal}` : '') + (def.mp ? `，真氣 +${def.mp}` : '') });
        this.fire('use_' + cmd.item, out); break;
      }
      case 'equip': {
        const def = d.items[cmd.item];
        if (def?.kind !== 'equip' || !def.slot) throw new Error('不能裝備 ' + cmd.item);
        if (!s.inventory[cmd.item]) throw new Error('行囊裡沒有 ' + cmd.item);
        s.equipment[def.slot] = cmd.item; clampVitals(d, s); this.fire('equip_' + cmd.item, out); break;
      }
      case 'unequip': s.equipment[cmd.slot] = null; clampVitals(d, s); break;
      case 'buy': {
        const left = this.stockOf(cmd.shop).find(x => x.item === cmd.item);
        const price = d.items[cmd.item]?.price;
        if (!left || left.left <= 0 || price === undefined) throw new Error('缺貨 ' + cmd.item);
        if (s.gold < price) throw new Error('銀錢不足');
        const key = `${cmd.shop}:${cmd.item}`;
        s.shopSold[key] = (s.shopSold[key] ?? 0) + 1; this.effects([{ gold: -price }, { add_item: cmd.item }], out); break;
      }
      case 'sell': {
        const def = d.items[cmd.item];
        if (def?.sell === undefined) throw new Error('賣不掉 ' + cmd.item);
        if (cmd.item === 'herb' && this.aidOnly()) throw new Error('救急藥不能出售');
        if (Object.values(s.equipment).includes(cmd.item) && s.inventory[cmd.item] === 1) throw new Error('正在使用中');
        this.effects([{ remove_item: cmd.item }, { gold: def.sell }], out); break;
      }
      case 'refine': {
        const lv = s.refine[cmd.item] ?? 0, cost = refineCost(lv);
        if (d.items[cmd.item]?.slot !== 'hand' && d.items[cmd.item]?.slot !== 'body') throw new Error('不能淬鍊');
        if (!s.inventory[cmd.item] || lv >= MAX_REFINE || s.gold < cost.gold) throw new Error('條件不足');
        this.effects([{ remove_item: 'iron_ore', count: cost.ore }, { gold: -cost.gold }, { refine: cmd.item, by: 1 }], out);
        this.fire('refined', out); break;
      }
      case 'set_skill':
        if (!s.skills[cmd.skill]) throw new Error('尚未習得 ' + cmd.skill);
        s.activeSkill = cmd.skill; break;
      case 'upgrade_skill': {
        const lv = s.skills[cmd.skill], next = lv ? d.skills[cmd.skill]!.ranks[lv - 1] : undefined;
        if (!lv || !next) throw new Error('不能精進 ' + cmd.skill);
        if (s.insight < next.cost) throw new Error('領悟不足');
        s.insight -= next.cost; s.skills[cmd.skill] = lv + 1; break;
      }
      case 'hurt': s.hp = Math.max(0, s.hp - cmd.amount); break;
      case 'mp': s.mp += cmd.by; clampVitals(d, s); if (s.mp < 0) s.mp = 0; break;
      case 'heal': s.hp += cmd.by; clampVitals(d, s); break;
      case 'slay': {
        const def = d.enemies[cmd.kind]; if (!def) throw new Error('未知敵人 ' + cmd.kind);
        s.enemies[cmd.spawn] = { deadAt: s.clock };
        s.slain[cmd.kind] = (s.slain[cmd.kind] ?? 0) + 1;
        const fx: Effect[] = [];
        if (def.xp > 0) fx.push({ xp: def.xp });
        if (def.gold) fx.push({ gold: def.gold[0] + randInt(s.rng, def.gold[1] - def.gold[0] + 1) });
        for (const dr of def.drops) if (nextRandom(s.rng) < dr.chance) fx.push({ add_item: dr.item });
        this.effects(fx, out);
        this.fire('slay_' + cmd.kind, out); this.fire('slay_at_' + cmd.spawn, out); break;
      }
      case 'event': this.fire(cmd.name, out); break;
      case 'revive': {
        s.deaths++;
        const st = deriveStats(d, s); s.hp = st.hp; s.mp = st.mp; const grant = 2 - (s.inventory.herb ?? 0);
        if (grant > 0) {
          addItem(s, 'herb', grant);
          s.aidHerbs = (s.aidHerbs ?? 0) + grant;
        } // 倒下的代價是路程，不是藥草見底後越打越難
        applyEffect(d, { teleport: { zone: cmd.zone, spawn: cmd.spawn } }, s, out, n => this.fire(n, out));
        this.fire('revived', out); break;
      }
      default: throw new Error('未知命令 ' + JSON.stringify(cmd satisfies never));
    }
  }

  node(file: string, node: string) {
    const n = this.data.dialogues[file]?.nodes[node];
    if (!n) throw new Error(`沒有對話節點 ${file}:${node}`);
    return n;
  }
  pickupReady(zone: string, pid: string): boolean {
    const p = this.data.zones[zone]?.pickups.find(x => x.id === pid);
    if (!p || !evalCondition(p.when, this.state)) return false;
    const at = this.state.looted[pid];
    return at === undefined || (p.respawnHours !== undefined && this.state.clock - at >= p.respawnHours * 60);
  }
  enemyAlive(spawn: { id: string; respawn?: number | undefined; when?: import('../data/schema.ts').Condition | undefined }): boolean {
    if (!evalCondition(spawn.when, this.state)) return false;
    const r = this.state.enemies[spawn.id];
    return r?.deadAt === undefined || (spawn.respawn !== undefined && this.state.clock - r.deadAt >= spawn.respawn * 60);
  }
  aidOnly(): boolean { return !!this.state.aidHerbs && this.state.inventory.herb === this.state.aidHerbs; }
  stockOf(shop: string): { item: string; left: number; price: number }[] {
    const sh = this.data.shops[shop]; if (!sh) throw new Error('未知商店 ' + shop);
    return sh.stock.filter(x => evalCondition(x.when, this.state))
      .map(x => ({ item: x.item, left: x.count - (this.state.shopSold[`${shop}:${x.item}`] ?? 0), price: this.data.items[x.item]!.price ?? 0 }));
  }

  // ---------- 存讀檔 ----------
  save(label?: string): SaveData {
    return {
      meta: { ...(this.data.bindings.start ? { game: this.data.bindings.start.id } : {}),
        version: SAVE_VERSION, rules: this.data.bindings.revision, seed: this.seed, hash: stateHash(this.state), savedAt: 0, ...(label ? { label } : {}) },
      snapshot: clone(this.state), logStart: clone(this.logStart), log: clone(this.log),
    };
  }
  load(save: SaveData): 'migrated' | 'rebased' | 'restored' {
    if (!save?.meta || !save.snapshot || !Number.isSafeInteger(save.meta.seed)) throw Error('存檔已損毀：缺少必要資料');
    if (save.meta.version !== SAVE_VERSION) throw Error(`存檔版本不符（${save.meta.version}）`);
    if (save.meta.game !== this.data.bindings.start?.id) throw Error('存檔屬於其他作品');
    if (stateHash(save.snapshot) !== save.meta.hash) throw Error('存檔已損毀：雜湊不符');
    const revision = save.meta.rules ?? 2;
    const snapshot = migrateSnapshot(this.data, save.snapshot, revision);
    // 舊索引可能已指向另一個選項。只從已核對過的快照續記，不把舊操作套在新規則上。
    const changed = revision !== this.data.bindings.revision;
    const rebase = changed || !GameCore.replay(this.data, save).ok;
    const start = clone(rebase ? snapshot : save.logStart);
    const log = rebase ? [] : clone(save.log);
    this.state = snapshot;
    this.currentSeed = save.meta.seed;
    this.logStart = start;
    this.log = log;
    return changed ? 'migrated' : rebase ? 'rebased' : 'restored';
  }
  /** 從 logStart 重跑日誌逐條比對；不動到目前這局。 */
  static replay(data: GameData, save: SaveData): ReplayResult {
    const invalid = { ok: false, commands: 0, hash: '' };
    if (!save?.meta || save.meta.game !== data.bindings.start?.id || save.meta.version !== SAVE_VERSION ||
        (save.meta.rules ?? 2) !== data.bindings.revision || !save.logStart || !Array.isArray(save.log) ||
        save.log.length > REBASE_AT || !save.snapshot || stateHash(save.snapshot) !== save.meta.hash) return invalid;
    const c = new GameCore(data, save.meta.seed);
    c.state = clone(save.logStart);
    for (const e of save.log) {
      if (!e?.cmd || e.tick !== c.state.tick + 1) return invalid;
      try { c.dispatch(e.cmd, false); } catch (err) {
        return { ok: false, commands: save.log.length, hash: '', divergedAt: e.tick, expected: e.checkup, got: String(err) };
      }
      const got = stateHash(c.state);
      if (got !== e.checkup) return { ok: false, commands: save.log.length, hash: got, divergedAt: e.tick, expected: e.checkup, got };
    }
    const hash = stateHash(c.state);
    return { ok: hash === save.meta.hash, commands: save.log.length, hash };
  }
}
const round = (v: number) => Math.round(v * 1000) / 1000;
