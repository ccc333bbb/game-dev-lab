// 看每項量測：npm test -- tests/gait.test.ts --silent=false
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { Quaternion, Texture, Vector3, Vector4 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { Human, type CharLib } from '../src/render/actors.ts';
import { nearestLog } from '../src/render/drape.ts';
import { AnimLib } from '../src/render/anim.ts';
import { CHISEL_TIP, heldMaterial } from '../src/render/held.ts';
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
  let cycles = 0, opposite = 0, steps = 0;
  for (let i = 0; i < 120; i++) {
    const d = { x: vx * i * DT, y: 0, z: vz * i * DT, vx, vz, face };
    const last = h.gait.ph;
    if (id === 'hero') h.fight(player, d, DT, () => 0, armed);
    else h.live(d, 'idle', DT, () => 0);
    if (h.gait.landed) steps++;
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
  return { id, speed, face, armed, hip, steps, pct: hip / body.height, head: range(head), hz, opposite: opposite / feet.length, slide: slide.sort((a, b) => a - b)[slide.length >> 1] };
}

it('跑姿與走跑混合時頭部不甩動，保留骨盆橫移、肩髖反轉與落腳', async () => {
  const walk = await measure('hero', paceOf(1, false)), run = await measure('hero', paceOf(1, true));
  const diagonal = await measure('hero', run.speed, Math.PI / 4), sword = await measure('hero', run.speed, 0, true);
  const blend = await Promise.all([2, 2.4, 2.8, 3.2].map(v => measure('hero', v)));
  const villagers = await Promise.all(['girl', 'fubo', 'wang'].map(id => measure(id, 1.35)));
  const rows = [walk, run, diagonal, sword, ...blend, ...villagers, await measure('shiliu', 1.6)];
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
  for (const row of [...blend, run, diagonal, sword]) {
    expect(row.hz).toBeGreaterThan(1.28);
    expect(row.hz).toBeLessThan(1.7);
    expect(Math.abs(row.steps - 4 * row.hz)).toBeLessThan(1);
  }
  for (const row of rows) {
    expect(row.hip).toBeLessThan(5.5);
    expect(row.head, JSON.stringify(row)).toBeLessThan(9);
    expect(row.slide, JSON.stringify(row)).toBeLessThan(0.07);
  }
});

const still = { x: 0, y: 0, z: 0, vx: 0, vz: 0, face: 0 };

it('大角度轉向先頭後肩再轉髖，髮尾落後髮根。重置與出招不殘留轉向', async () => {
  const h = new Human(chars, 'hero', await gltf.parseAsync(asset('hero.glb'), ''));
  const b = h.body;
  b.turn = true;
  b.breath = 0;
  const bones = ['head', 'spine_03', 'pelvis', 'tail_0', 'tail_3'];
  const sample = () => bones.map(n => b.by.get(n)!.getWorldQuaternion(new Quaternion()));
  b.apply(DT, null);
  const before = sample();
  b.root.rotation.y = Math.PI / 2;
  b.apply(DT, null);
  const [head, shoulders, hips, tie, tip] = sample().map((q, i) => q.angleTo(before[i]!));
  expect(head).toBeGreaterThan(shoulders! + 0.3);
  expect(shoulders).toBeGreaterThan(hips! + 0.3);
  expect(tie).toBeGreaterThan(tip! + 0.15);
  for (const reset of ['attack', 'teleport']) {
    b.turn = reset !== 'attack';
    if (b.turn) b.teleport();
    b.root.rotation.y = 0;
    b.apply(DT, null);
    expect(sample()[2]!.angleTo(before[2]!)).toBeLessThan(0.005);
  }
});

it.each([['hero', 'carve'], ['shitou', 'carve'], ['shigan', 'hammer'], ['achui', 'hammer']])('%s 做 %s 一整個循環中四指環握木柄，工具隨動作落下', async (id, act) => {
  const h = new Human(chars, id, await gltf.parseAsync(asset(id + '.glb'), ''));
  h.time = 0;
  h.body.cloth = false;
  const pos = (bone: string) => new Vector3().setFromMatrixPosition(h.body.by.get(bone)!.matrixWorld);
  const heights: number[] = [], distances: number[] = [], ends: number[] = [];
  for (let i = 0; i < 68; i++) {
    h.live(still, act, DT, null);
    const tool = h.held.get('tool')!;
    // 在木柄座標量每節指骨和木柄軸的最短距離，含指尖。
    for (const finger of ['index', 'middle', 'ring', 'pinky']) {
      const joints = ['01', '02', '03', '04_leaf'].map(n => tool.worldToLocal(pos(finger + '_' + n + '_r')));
      for (const p of joints) { ends.push(p.y); p.y = 0; }
      for (let j = 0; j < joints.length - 1; j++) {
        const a = joints[j]!, d = joints[j + 1]!.clone().sub(a);
        distances.push(a.clone().addScaledVector(d, Math.max(0, Math.min(1, -a.dot(d) / d.lengthSq()))).length());
      }
    }
    heights.push(tool.localToWorld(new Vector3(0, act === 'carve' ? -CHISEL_TIP : 0.285, 0)).y);
  }
  console.log('木柄軸至指骨的最短距離（毫米）', Math.round(Math.min(...distances) * 1000), '至', Math.round(Math.max(...distances) * 1000));
  expect(Math.min(...distances)).toBeGreaterThan(0.016);
  expect(Math.max(...distances)).toBeLessThan(0.024);
  expect(Math.min(...ends)).toBeGreaterThan(-0.07);
  expect(Math.max(...ends)).toBeLessThan(0.070);
  if (act === 'carve') expect(range(heights)).toBeCloseTo(0.07, 2);
  else expect(range(heights)).toBeGreaterThan(0.5);
});

it('石敢守營持刀、交談收刀、回村打石時只握錘', async () => {
  const h = new Human(chars, 'shigan', await gltf.parseAsync(asset('shigan.glb'), ''));
  const dao = h.hand('bigdao')!;
  for (const act of ['guard', 'talk', 'hammer', 'guard']) {
    h.live(still, act, DT, null);
    expect(dao.visible).toBe(act === 'guard');
    expect(h.held.has('tool')).toBe(act === 'hammer');
  }
});

it('衣襬退讓按倒木旋轉、長度與所在高度，離開後解除', () => {
  const props = [{ k: 'log', x: 3, z: 1, rot: Math.PI / 2, l: 3, s: 1.2, y: 0.4 }];
  const v = new Vector4();
  nearestLog(props, () => 1, 3.5, -1, v);
  expect(v.x).toBeCloseTo(3);
  expect(v.z).toBeCloseTo(-0.8);
  expect(v.y).toBeCloseTo(1.64);
  expect(v.w).toBeGreaterThan(0.24);
  nearestLog(props, () => 1, 1.6, 1, v);
  expect(v.w).toBe(0);
});
