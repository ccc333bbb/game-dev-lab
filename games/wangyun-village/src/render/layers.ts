// 材質層索引。順序必須與 tools/assets/layers.mjs 相同（tests/render-data.test.ts 會比對）。rep＝一次重複幾公尺；grain＝木紋沿貼圖的哪一軸。
export const LAYERS = [
  { name: 'plaster', rep: 2.4 }, { name: 'plaster_worn', rep: 2.8 }, { name: 'mud', rep: 2.6 }, { name: 'timber', rep: 1.3, grain: 'v' }, { name: 'plank', rep: 1.8, grain: 'v' },
  { name: 'floor', rep: 2.2, grain: 'u' }, { name: 'furn', rep: 1.4, grain: 'u' }, { name: 'block', rep: 2.6 }, { name: 'flag', rep: 3.0 }, { name: 'crazy', rep: 3.2 }, { name: 'brick', rep: 1.9 }, { name: 'clay', rep: 0.9 },
  { name: 'thatch', rep: 1.8, grain: 'v' }, { name: 'bamboo', rep: 1.6 }, { name: 'sack', rep: 0.5 }, { name: 'linen', rep: 0.35 }, { name: 'iron', rep: 1.0 }, { name: 'grass', rep: 2.6 }, { name: 'forest', rep: 3.0 }, { name: 'litter', rep: 3.2 },
  { name: 'dirt', rep: 3.0 }, { name: 'path', rep: 3.2 }, { name: 'pebble', rep: 2.0 }, { name: 'silt', rep: 3.0 }, { name: 'rock', rep: 3.4 }, { name: 'cliff', rep: 6.0 }, { name: 'bark_pine', rep: 1.1, grain: 'v' }, { name: 'bark', rep: 1.3, grain: 'v' },
] as const satisfies readonly { name: string; rep: number; grain?: 'u' | 'v' }[];
export type LayerName = (typeof LAYERS)[number]['name'];
export const LAYER = Object.fromEntries(LAYERS.map((l, i) => [l.name, i])) as Record<LayerName, number>;
