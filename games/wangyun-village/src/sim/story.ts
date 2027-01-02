// One interpreter per core. State is supplied by the caller because replay and rollback replace it.
import type { Effect, GameData, GameEvent } from '../data/schema.ts';
import type { GameState } from './state.ts';
import { applyEffect, evalCondition, type Signal } from './dsl.ts';

export class Story {
  private readonly listeners = new Map<string, GameEvent[]>();
  private readonly data: GameData;

  constructor(data: GameData) {
    this.data = data;
    for (const event of data.events) {
      const group = this.listeners.get(event.on) ?? [];
      group.push(event); // Declaration order matters. Later conditions see earlier writes.
      this.listeners.set(event.on, group);
    }
  }

  effects(state: GameState, list: Effect[] | undefined, out: Signal[], depth = 0) {
    for (const effect of list ?? []) {
      applyEffect(this.data, effect, state, out, name => this.fire(state, name, out, depth));
    }
  }

  fire(state: GameState, name: string, out: Signal[], depth = 0): void {
    if (depth > 8) throw new Error('事件遞迴過深：' + name);
    for (const ev of this.listeners.get(name) ?? []) {
      if ((ev.once && state.fired.includes(ev.id)) || !evalCondition(ev.when, state)) continue;
      if (ev.once) state.fired.push(ev.id);
      this.effects(state, ev.effects, out, depth + 1);
    }
  }
}
