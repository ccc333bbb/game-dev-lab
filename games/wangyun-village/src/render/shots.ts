// 標題、開場與結局各頁的機位。data/endings.yaml 的 scene 填的就是這裡的名字。
import type { GameData } from '../data/schema.ts';
import type { GameState } from '../sim/state.ts';
import { npcPose } from '../sim/schedule.ts';
import * as THREE from 'three';
import type { Pose } from './camera.ts';

type V3 = [number, number, number];
interface View { eye: V3; look: V3; eye2: V3; look2?: V3; fov: number }
/** 在哪個區域、起訖鏡位、視野與時辰。tall 是直拿手機時另取的機位；沒寫就照橫式的，再依那一頁的人物轉向、放寬。 */
export interface Shot extends View { zone: string; hour: number; tall?: View }
const v3 = (a: V3) => new THREE.Vector3(...a);
export const poseOf = (s: View): Pose => ({ eye: v3(s.eye), look: v3(s.look), eye2: v3(s.eye2), look2: v3(s.look2 ?? s.look), fov: s.fov });
export const SHOTS: Record<string, Shot> = {
  mason_street: { zone: 'mason', eye: [38, 7.6, 4.5], look: [-6, 4.6, -7], eye2: [35, 7.0, 3.6], fov: 44, hour: 7.4 }, mason_lion: { zone: 'mason', eye: [-22.4, 8.3, -0.6], look: [-33.2, 9.2, -1.6], eye2: [-24.2, 8.7, -1.1], fov: 40, hour: 7.6 }, mason_hearth: { zone: 'mason', eye: [1.0, 2.75, -6.0], look: [2.1, 2.2, -10.9], eye2: [1.25, 2.65, -6.6], fov: 44, hour: 6.3, tall: { eye: [0.7, 2.85, -4.8], look: [2.3, 2.15, -10.9], eye2: [0.9, 2.75, -5.4], fov: 44 } }, mason_shed: { zone: 'mason', eye: [-20.7, 4.6, -4.4], look: [-22.6, 3.95, -8.7], eye2: [-21.0, 4.5, -5.0], fov: 42, hour: 16.6, tall: { eye: [-20.2, 4.7, -3.4], look: [-22.7, 3.95, -8.7], eye2: [-20.5, 4.6, -4.0], fov: 42 } }, mason_gate: { zone: 'mason', eye: [32.4, 2.0, -4.9], look: [18, 2.6, 0.3], eye2: [31.0, 2.1, -4.3], fov: 48, hour: 17.3 },
  title: { zone: 'village', eye: [44, 7.5, 9], look: [18, 3.6, -3], eye2: [36, 5.2, 6.5], fov: 42, hour: 5.9, /* 正面，牌坊完整入鏡 */ tall: { eye: [47, 2.3, -2.6], look: [29, 3.3, 0.3], look2: [29, 3.5, 0.2], eye2: [43.5, 2.1, -1.8], fov: 46 } }, overview: { zone: 'village', eye: [40, 20, 34], look: [0, 1, -4], eye2: [32, 16, 30], fov: 44, hour: 5.7 }, gate_in: { zone: 'village', eye: [45, 1.9, 1.6], look: [24, 3.2, -1], eye2: [39.5, 1.8, 0.9], fov: 46, hour: 5.6 },
  altar: { zone: 'arena', eye: [-4.2, 1.5, -5.0], look: [0.6, 2.2, -14], eye2: [-3.2, 1.35, -6.2], fov: 44, hour: 6.3 }, steps: { zone: 'arena', eye: [3.0, 1.35, -7.4], look: [-1.9, 0.75, -12.4], eye2: [2.2, 1.3, -8.2], fov: 38, hour: 17.4 }, tablets: { zone: 'shrine', eye: [1.75, 1.55, -0.95], look: [-0.4, 1.82, -4.0], eye2: [1.62, 1.57, -1.1], fov: 44, hour: 19, tall: { eye: [-1.45, 1.75, 1.1], look: [-0.2, 1.75, -4.0], eye2: [-1.6, 1.75, 0.5], look2: [-0.25, 1.75, -4.0], fov: 41 } },
  yard: { zone: 'village', eye: [-13.4, 1.5, 3.6], look: [-16.7, 1.25, 9.4], eye2: [-14.2, 1.45, 4.3], fov: 42, hour: 8.4 }, hut: { zone: 'village', eye: [-16.4, 1.7, -0.4], look: [-22.0, 0.75, 4.4], eye2: [-17.4, 1.5, 0.5], fov: 38, hour: 6.4 }, chess: { zone: 'village', eye: [-2.0, 1.7, 1.4], look: [-6.0, 0.55, -2.6], eye2: [-2.6, 1.55, 0.8], fov: 42, hour: 8.2 }, table: { zone: 'inn1', eye: [-1.7, 1.5, 3.9], look: [-4.3, 0.92, 1.4], eye2: [-2.1, 1.42, 3.6], fov: 40, hour: 19.5 },
  trail: { zone: 'trail', eye: [3.2, 3.6, 66], look: [-2, 2.9, 42], eye2: [1.6, 3.2, 60], fov: 50, hour: 6.4 }, arena: { zone: 'arena', eye: [-6.5, 1.5, 9], look: [1.5, 3.8, -14], eye2: [-3.4, 1.9, 5], fov: 46, hour: 6.3 }, village_dawn: { zone: 'village', eye: [2.4, 2.0, 10.5], look: [-1.5, 3.0, -14], eye2: [1.6, 1.8, 7.6], fov: 50, hour: 6.8 }, tea: { zone: 'village', eye: [6.4, 3.4, 34], look: [-8, 1.0, 26], eye2: [2.4, 2.8, 33], fov: 46, hour: 7.4 }, bridge: { zone: 'village', eye: [8.6, 1.0, 17.6], look: [4.6, -0.45, 14.0], eye2: [8.0, 0.95, 17.2], fov: 42, hour: 21.6 }, gate: { zone: 'village', eye: [38, 2.6, 2.6], look: [22, 1.15, -1.2], eye2: [41, 3.0, 3.4], fov: 46, hour: 17.6 }, altar_sit: { zone: 'arena', eye: [2.7, 1.05, -8.2], look: [-0.5, 1.15, -13], eye2: [2.5, 0.85, -9.1], fov: 46, hour: 6.6 }, altar_three: { zone: 'arena', eye: [0.6, 1.25, -6.0], look: [0.2, 2.5, -14], eye2: [0.5, 1.45, -7.0], fov: 48, hour: 18.3, tall: { eye: [0.9, 1.5, -2.2], look: [0.2, 2.8, -14], eye2: [0.7, 1.4, -3.0], fov: 48 } }, carve: { zone: 'arena', eye: [-1.75, 1.05, -8.5], look: [-1.55, 0.58, -11.0], eye2: [-1.7, 1.0, -8.85], fov: 40, hour: 17.8 },
  mountains: { zone: 'village', eye: [16, 15, 30], look: [-6, 15.5, -40], eye2: [13, 14, 26], fov: 54, hour: 7.2 }, chase: { zone: 'village', eye: [2.6, 1.5, 6.4], look: [-1.6, 1.05, 0.6], eye2: [2.0, 1.45, 5.6], fov: 44, hour: 7.6 }, tea_send: { zone: 'village', eye: [-0.6, 2.7, 34.0], look: [-6.4, 0.9, 27.6], eye2: [-1.4, 2.5, 33.2], fov: 42, hour: 16.6 }, bridge_high: { zone: 'village', eye: [9.6, 1.5, 24.5], look: [-1.5, 3.4, 4], eye2: [8.6, 1.45, 23.6], fov: 50, hour: 20.7 }, brook: { zone: 'village', eye: [7.2, 0.75, 19.6], look: [5.2, 0.0, 14.8], eye2: [6.8, 0.7, 19.1], fov: 38, hour: 19.1 },
  post: { zone: 'trail', eye: [0.9, 1.15, 60.4], look: [2.5, 0.75, 57.0], eye2: [1.2, 1.05, 59.9], fov: 44, hour: 6.4, tall: { eye: [0.6, 1.25, 61.2], look: [2.2, 0.8, 57.0], eye2: [0.75, 1.2, 60.7], fov: 44 } }, kite_sky: { zone: 'village', eye: [24.2, 1.8, 3.0], look: [20.2, 2.95, -6.0], eye2: [25.0, 1.75, 2.6], fov: 60, hour: 9.4 }, lion: { zone: 'village', eye: [0.9, 1.35, 7.6], look: [-0.6, 0.72, 4.2], eye2: [0.5, 1.25, 7.0], fov: 40, hour: 6.8 }, counter: { zone: 'inn1', eye: [-2.7, 1.52, -0.7], look: [-4.3, 1.16, -3.3], eye2: [-2.95, 1.48, -0.95], fov: 44, hour: 20.5 },
  inn: { zone: 'inn1', eye: [3.6, 1.9, 3.4], look: [-4.2, 1.1, 1.2], eye2: [2.0, 1.7, 3.2], fov: 48, hour: 19.5 },
};

/** 預載標題鏡位附近的兩名 NPC，依角色 ID 交給 Director 解析模型。 */
export function titleCast(data: GameData, state: GameState) {
  const title = SHOTS.title!;
  const first = Object.keys(data.npcs).flatMap(id => {
    const p = npcPose(data, id, state, title.hour * 60);
    return p?.zone === title.zone ? [{ id, d: Math.hypot(p.x - title.look[0], p.z - title.look[2]) }] : [];
  }).sort((a, b) => a.d - b.d).slice(0, 2);
  return ['hero', ...first.map(n => n.id)];
}
