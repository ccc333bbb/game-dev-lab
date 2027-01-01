// 〈借燈〉。一把琴，兩聲短問，隔一口氣再答。第二句收在不同的弦上。
// 每列依次是弦音（MIDI 音高）、到下一音的拍數、力度、按弦上滑的半音數。
type Stroke = readonly [number, number, number, number?];
interface Air {
  beat: number;      // 每拍秒數
  lead: number;      // 先聽環境幾秒
  gap: number;       // 收住之後的留白，秒
  bright: number;
  lines: readonly (readonly Stroke[])[];
}
const ask: Stroke[] = [
  [57, 1.5, .95], [64, .5, .72], [62, 2, 1, .55],
  [69, 1, .86], [66, 1.5, .78], [59, 2, .85, 1],
];
const answer: Stroke[] = [
  [57, 1, .92], [64, .5, .7], [62, 1.5, .89],
  [54, 1.5, .84, 1], [59, .5, .66], [50, 3, 1],
];
const ascent: Stroke[] = [
  [52, 1.5, 1], [59, .5, .78], [57, 2, .96, .8],
  [62, .5, .74], [64, 1, .89], [69, 3, .83, 1],
];
const turn: Stroke[] = [
  [64, .5, .9], [62, .5, .75], [57, 1.5, 1],
  [54, .5, .74], [59, 1, .89, .5], [52, 2, 1],
];
const duel: Stroke[] = [
  [52, 1, 1], [59, .5, .78], [57, .5, .88],
  [62, 1.5, .92, 1], [54, .5, .85], [50, 2, 1],
];
export const AIRS: Record<string, Air> = {
  title:   { beat: .74, lead: 1.8, gap: 3, bright: .52, lines: [ask, answer] },
  village: { beat: .81, lead: 2.3, gap: 19, bright: .49, lines: [answer, ask] },
  night:   { beat: 1.13, lead: 3, gap: 26, bright: .35, lines: [answer, turn] },
  mason:   { beat: .72, lead: 2.7, gap: 21, bright: .44, lines: [turn, answer] },
  shrine:  { beat: 1.22, lead: 3.3, gap: 28, bright: .33, lines: [answer] },
  trail:   { beat: .91, lead: 2.4, gap: 15, bright: .46, lines: [ascent, turn] },
  fight:   { beat: .44, lead: .55, gap: 1.1, bright: .69, lines: [turn, duel] },
  boss:    { beat: .36, lead: .75, gap: .65, bright: .74, lines: [duel, ascent, turn] },
};
