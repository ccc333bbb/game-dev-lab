// 看每項量測：npm test -- tests/gait.test.ts --silent=false
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Texture, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Human, type CharLib } from '../src/render/actors.ts';
import { AnimLib } from '../src/render/anim.ts';
import { heldMaterial } from '../src/render/held.ts';
import { DT, paceOf } from '../src/sim/battle.ts';
import { duel, root } from './helpers.ts';

function asset(name: string) {
  const b = readFileSync(root + 'public/assets/chars/' + name);
  return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer;
}
const human = new AnimLib(asset('human.anim'), 'pelvis', ['foot_l', 'foot_r']);
const chars = { human, atlas: new Texture(), held: heldMaterial() } as CharLib;
const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const range = (v: number[]) => Math.max(...v) - Math.min(...v);

/** 套上正式模型，平地等速走兩秒。扣掉角色位移，投影到行進方向的橫軸，取峰峰值。 */
async function measure(id: string, speed: number, face = 0, armed = false) {
  const h = new Human(chars, id, await gltf.parseAsync(asset(id + '.glb'), ''));
  const body = h.body, player = duel([]).b.player;
  if (armed) { h.armed = 1; h.equipSword('qingfeng'); }
  body.cloth = false;
  h.gait.ph = h.time = 0;
  h.gait.v = speed;
  const forward = new Vector3(Math.sin(face), 0, Math.cos(face)), side = new Vector3(forward.z, 0, -forward.x);
  const vx = forward.x * speed, vz = forward.z * speed;
  const pos = (bone: string) => new Vector3().setFromMatrixPosition(body.by.get(bone)!.matrixWorld);
  const x = (bone: string) => pos(bone).sub(body.root.position).dot(side) * 100;
  const turn = (joint: string) => pos(joint + '_l').sub(pos(joint + '_r')).dot(forward);
  const pelvis: number[] = [], head: number[] = [], feet: Vector3[][] = [];
  let cycles = 0, opposite = 0;
  for (let i = 0; i < 120; i++) {
    const d = { x: vx * i * DT, y: 0, z: vz * i * DT, vx, vz, face };
    const last = h.gait.ph;
    if (id === 'hero') h.fight(player, d, DT, () => 0, armed);
    else h.live(d, 'idle', DT, () => 0);
    cycles += (h.gait.ph - last + 1) % 1;
    pelvis.push(x('pelvis'));
    head.push(x('head'));
    if (turn('upperarm') * turn('thigh') < 0) opposite++;
    feet.push([pos('foot_l'), pos('foot_r')]);
  }
  // 與 tools/slide.mjs 一致，只量貼地的連續兩格。
  const slide: number[] = [], lo = Math.min(...feet.flat().map(f => f.y)) + 0.035;
  for (let i = 1; i < feet.length; i++) for (const k of [0, 1]) {
    const a = feet[i - 1]![k]!, b = feet[i]![k]!;
    if (Math.max(a.y, b.y) < lo) slide.push(Math.hypot(a.x - b.x, a.z - b.z) / DT);
  }
  const hip = range(pelvis), hz = cycles / (feet.length * DT);
  return { id, speed, face, armed, hip, pct: hip / body.height, head: range(head), hz, opposite: opposite / feet.length, slide: slide.sort((a, b) => a - b)[slide.length >> 1] };
}

it('跑姿與走跑混合時頭部不甩動，保留骨盆橫移、肩髖反轉與落腳', async () => {
  const walk = await measure('hero', paceOf(1, false)), run = await measure('hero', paceOf(1, true));
  const diagonal = await measure('hero', run.speed, Math.PI / 4), sword = await measure('hero', run.speed, 0, true);
  const blend = await Promise.all([2, 2.4, 2.8, 3.2].map(v => measure('hero', v)));
  const villagers = await Promise.all(['girl', 'fubo', 'wang'].map(id => measure(id, 1.35)));
  const rows = [walk, run, diagonal, sword, ...blend, ...villagers];
  console.table(rows.map(r => ({
    角色: r.id, 秒速: r.speed, 角度: Math.round(r.face * 180 / Math.PI), 持劍: r.armed,
    骨盆cm: +r.hip.toFixed(2), 身高百分比: +r.pct.toFixed(2), 頭部cm: +r.head.toFixed(2),
    週期Hz: +r.hz.toFixed(2), 肩髖反向比例: +r.opposite.toFixed(2), 滑動秒速: +r.slide!.toFixed(3),
  })));
  expect(walk.hip).toBeGreaterThan(4);
  expect(walk.hip).toBeLessThan(5.5);
  expect(run.hip).toBeGreaterThan(2);
  expect(run.hip).toBeLessThan(walk.hip);
  expect(diagonal.hip).toBeCloseTo(run.hip);
  expect(run.opposite).toBeGreaterThan(0.8);
  for (const row of rows) {
    expect(row.head, JSON.stringify(row)).toBeLessThan(9);
    expect(row.slide, JSON.stringify(row)).toBeLessThan(0.07);
  }
});
