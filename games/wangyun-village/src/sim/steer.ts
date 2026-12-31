// 相機相對移動：輸入（x 右、y 前）加鏡頭水平角，換成世界方向。鍵盤、觸控搖桿、手把共用這一份。
// 約定：鏡頭站在主角的 (sin yaw, cos yaw) 方向上往回看，所以「前」是 (-sin, -cos)，畫面右方是 (cos, -sin)。
/** 畫面深處。 */
export const forwardOf = (yaw: number): [number, number] => [-Math.sin(yaw), -Math.cos(yaw)];
/** 畫面右方。 */
export const rightOf = (yaw: number): [number, number] => [Math.cos(yaw), -Math.sin(yaw)];
/** 保留輸入的長短：搖桿輕推就慢走。 */
export function steer(yaw: number, x: number, y: number): [number, number] {
  const f = forwardOf(yaw), r = rightOf(yaw); return [r[0] * x + f[0] * y, r[1] * x + f[1] * y];
}
