export const PLINTH: Record<string, number> = { inn: 0.45, shop: 0.36, smithy: 0.26, home: 0.3, thatch: 0.2, shrine: 0.95, stone: 0.3 };
export const PILLAR: Record<string, number> = { inn: 0.15, shop: 0.125, smithy: 0.13, home: 0.11, thatch: 0.1, shrine: 0.19, stone: 0.09 };
export interface Style { plinth: number; fh: number; eave: number; col: string; roofH: number; tile: string; pillar: number }
export const STYLE: Record<string, Style> = {
  inn: { plinth: PLINTH.inn!, fh: 3.05, eave: 1.15, col: '#8a4a33', roofH: 0.56, tile: '#5b6a70', pillar: PILLAR.inn! }, shop: { plinth: PLINTH.shop!, fh: 2.95, eave: 1.0, col: '#6f4d36', roofH: 0.62, tile: '#59666a', pillar: PILLAR.shop! },
  smithy: { plinth: PLINTH.smithy!, fh: 2.8, eave: 0.95, col: '#584333', roofH: 0.6, tile: '#50585a', pillar: PILLAR.smithy! }, home: { plinth: PLINTH.home!, fh: 2.6, eave: 0.85, col: '#6a5240', roofH: 0.64, tile: '#626a68', pillar: PILLAR.home! },
  thatch: { plinth: PLINTH.thatch!, fh: 2.3, eave: 0.95, col: '#77614a', roofH: 0.86, tile: '#cdbb90', pillar: PILLAR.thatch! }, shrine: { plinth: PLINTH.shrine!, fh: 3.5, eave: 1.5, col: '#7e3426', roofH: 0.6, tile: '#4c5f63', pillar: PILLAR.shrine! },
};
