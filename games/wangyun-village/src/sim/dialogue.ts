// 對話引擎。逐句推進屬於演出，不入日誌；選擇（choose）與節點進入效果（node）入日誌。
import type { DialogueCue, DialogueNode } from '../data/schema.ts';
import type { GameCore } from './core.ts';
import { evalCondition } from './dsl.ts';

export interface DialogueView { cue?: DialogueCue; speaker: string | null; text: string; options: { index: number; label: string; ink: 'red' | 'plain' }[]; last: boolean; /** 這一句還是背對著人的旁白 */ aside: boolean }

export class DialogueRunner {
  readonly core: GameCore; readonly file: string; readonly npc: string | null;
  nodeId: string | null = null; line = 0;
  constructor(core: GameCore, file: string, npc: string | null) { this.core = core; this.file = file; this.npc = npc; }

  start(node?: string): void {
    const f = this.core.data.dialogues[this.file];
    if (!f) throw new Error('沒有對話檔 ' + this.file);
    if (this.npc) this.core.dispatch({ type: 'talk', npc: this.npc });
    this.enter(node ?? f.entries.find(e => evalCondition(e.when, this.core.state))?.node ?? null);
  }
  private enter(id: string | null): void {
    this.nodeId = id; this.line = 0;
    if (id && this.core.node(this.file, id).onEnter) this.core.dispatch({ type: 'node', file: this.file, node: id });
  }
  private get node(): DialogueNode | null { return this.nodeId ? this.core.node(this.file, this.nodeId) : null; }
  get done(): boolean { return this.nodeId === null; }

  view(): DialogueView | null {
    const n = this.node; if (!n) return null;
    const last = this.line >= n.lines.length - 1;
    const options = last ? (n.options ?? []).map((o, index) => ({ o, index })).filter(({ o }) => evalCondition(o.when, this.core.state))
      .map(({ o, index }) => ({ index, label: o.label, ink: o.ink ?? 'plain' as const })) : [];
    const text = n.lines[this.line]!; return { cue: n.cues?.[this.line] ?? undefined, speaker: n.speaker ?? null, text, options, last, aside: !!n.back && /^（[^）]*）$/.test(text) };
  }
  /** 推進一句；有選項時必須用 choose()。回傳是否仍在對話。 */
  advance(): boolean {
    const n = this.node; if (!n) return false;
    if (this.line < n.lines.length - 1) { this.line++; return true; }
    if (this.view()!.options.length) return true;
    this.enter(n.next ?? null); return !this.done;
  }
  choose(index: number): boolean {
    const o = this.node?.options?.[index]; if (!o) throw new Error('沒有這個選項');
    this.core.dispatch({ type: 'choose', file: this.file, node: this.nodeId!, option: index });
    const next = o.gamble ? (this.core.state.vars.global.last_gamble ? o.gamble.winNext : o.gamble.loseNext) : o.next;
    this.enter(next ?? null); return !this.done;
  }
}
