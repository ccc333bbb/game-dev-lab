import { S, type Surf } from '../data/surface.ts';
export type Win = 'grid' | 'step' | 'ice' | 'bars' | 'moon';
export type LampKind = 'red' | 'paper' | 'hex' | 'oil';
export interface Room {
  H: number; /** 北牆開間數；奇數時正中沒有柱，匾額才不會被切到。 */ nb: number; wood: string; dark: string; log?: boolean; wall: Surf;
  dado?: { h: number; s: Surf; frame?: string }; floor: 'board' | 'tile' | 'flag' | 'earth'; fc: string[]; roof: Surf; rafter: string;
  win: { n: number[]; e: number[]; w: number[]; st: Win; W: number; h: number; y: number }; moon?: [('e' | 'w'), number]; lamps: [number, number, LampKind][];
}
export const ROOMS: Record<string, Room> = {
  // 客棧：紅木、暖白牆、三盞紅燈籠，熱鬧
  inn: { H: 3.7, nb: 6, wood: '#7a4630', dark: '#4b362a', wall: S('linen', '#cbbd9f', { wear: 0.5 }), dado: { h: 0.84, s: S('plank', '#8a6248') }, floor: 'board', fc: ['#b7a084', '#a69077', '#af987c'], roof: S('plank', '#6b5442', { ao: 0.6 }), rafter: '#7d5b42', win: { n: [1, 3, 5], e: [1, 2], w: [1, 2], st: 'grid', W: 1.5, h: 1.15, y: 1.72 }, lamps: [[-3.9, 0.6, 'red'], [3.7, 0.6, 'red'], [0.3, -2.0, 'red']] },
  shrine: { H: 4.4, nb: 5, wood: '#7e3426', dark: '#4b2c24', wall: S('plaster', '#cfc3a8'), dado: { h: 0.84, s: S('brick', '#a9a69e') }, floor: 'flag', fc: ['#a9a699'], roof: S('plank', '#5d4538', { ao: 0.6 }), rafter: '#7d5b42', win: { n: [], e: [1, 2], w: [1, 2], st: 'step', W: 1.5, h: 1.3, y: 1.9 }, lamps: [[-3, 1.0, 'paper'], [3, 1.0, 'paper']] },
  // 鐵匠鋪：磚牆砌到一人高，上頭土牆燻黑；高處只有透氣的直欞小窗，光靠爐火與油燈
  smithy: { H: 3.9, nb: 4, wood: '#4a382c', dark: '#33271f', wall: S('mud', '#8d7a60'), dado: { h: 1.72, s: S('brick', '#8f857a') }, floor: 'flag', fc: ['#938d82'], roof: S('plank', '#43362c', { ao: 0.5 }), rafter: '#54422f', win: { n: [1, 2], e: [1], w: [1], st: 'bars', W: 1.5, h: 0.52, y: 2.86 }, lamps: [[3.9, 0.9, 'oil'], [-1.4, 1.7, 'oil']] },
  // 王家：蜜色松木、米黃牆、一盞紙燈罩著飯桌
  home: { H: 3.0, nb: 3, wood: '#9a7350', dark: '#6b4e37', wall: S('linen', '#d6c39a', { wear: 0.5 }), dado: { h: 0.62, s: S('plank', '#b08a62') }, floor: 'board', fc: ['#cfb08a', '#c2a27c', '#c9aa86'], roof: S('plank', '#8f6f50', { ao: 0.62 }), rafter: '#a07c58', win: { n: [2], e: [1], w: [1], st: 'step', W: 1.7, h: 1.05, y: 1.72 }, lamps: [[0.3, -0.5, 'paper']] },
  // 老農家：夯土地、黃泥牆、原木柱、茅草頂，矮
  farm: { H: 2.72, nb: 3, wood: '#8a7050', dark: '#6d5840', log: true, wall: S('mud', '#cbb083'), dado: { h: 0.36, s: S('block', '#9d998c') }, floor: 'earth', fc: ['#b89f78'], roof: S('thatch', '#a08c60', { ao: 0.7 }), rafter: '#8f7a58', win: { n: [2], e: [], w: [1], st: 'bars', W: 1.15, h: 0.82, y: 1.66 }, lamps: [[0.35, 0.35, 'oil']] },
  // 藥舖：青白牆、方磚地、淺木高裙板、月洞窗、六角宮燈，清爽
  clinic: { H: 3.4, nb: 5, wood: '#8d6c4c', dark: '#5f4836', wall: S('linen', '#d5dccb', { wear: 0.35 }), dado: { h: 1.02, s: S('plank', '#a68560'), frame: '#8d6c4c' }, floor: 'tile', fc: ['#8f938c', '#858982', '#999c93'], roof: S('plank', '#7f6750', { ao: 0.62 }), rafter: '#92735a', win: { n: [0, 4], e: [0], w: [], st: 'ice', W: 1.35, h: 1.2, y: 1.86 }, moon: ['e', 1], lamps: [[-2.9, 0.3, 'hex'], [2.0, 0.9, 'hex']] },
  // 雜貨：綠漆裙板、朱柱、深色地板，櫃檯上一盞紅燈，其餘的顏色靠貨
  shop: { H: 3.3, nb: 3, wood: '#7a3a2a', dark: '#4c2a22', wall: S('plank', '#f6d6a4'), dado: { h: 1.12, s: S('plank', '#5b7464'), frame: '#47604f' }, floor: 'board', fc: ['#8f7560', '#846b57', '#99806a'], roof: S('plank', '#5a4434', { ao: 0.6 }), rafter: '#6f5240', win: { n: [], e: [0, 2], w: [2], st: 'grid', W: 1.3, h: 1.0, y: 1.9 }, lamps: [[2.3, 0.4, 'red'], [-2.5, 1.0, 'paper']] },
};
