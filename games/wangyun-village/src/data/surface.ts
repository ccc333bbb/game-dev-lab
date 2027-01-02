import type { LayerName } from '../render/layers.ts';
export interface Surf { l: LayerName; c?: string; ao?: number; e?: number; band?: boolean; tri?: boolean; rep?: number; wear?: number }
export const S = (l: LayerName, c?: string, x: Partial<Surf> = {}): Surf => ({ l, c, ...x });
