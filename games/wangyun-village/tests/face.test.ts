import { readFileSync } from 'node:fs';
import { Texture, Vector3, type SkinnedMesh } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { expect, it } from 'vitest';
import { Human, type CharLib } from '../src/render/actors.ts';
import { AnimLib } from '../src/render/anim.ts';
import { portrait } from '../src/render/face.ts';
import { DATA, root } from './helpers.ts';

const ids = ['hero', ...Object.keys(DATA.npcs), 'blade', 'archer'];
it('可見的人臉各有一組不同骨相，主角換裝保留原貌', () => {
  const shapes = ids.map(id => portrait(id)?.slice(0, 7));
  expect(shapes).not.toContain(undefined);
  expect(new Set(shapes.map(s => JSON.stringify(s))).size).toBe(ids.length);
  for (const id of ['hero_mianpao', 'hero_xuanyi']) expect(portrait(id)).toBe(portrait('hero'));
});

it('套用到實際網格，兩階細節共用一張臉，重建人物不會越雕越深', async () => {
  const asset = (file: string) => Uint8Array.from(readFileSync(root + 'public/assets/chars/' + file)).buffer;
  const human = new AnimLib(asset('human.anim'), 'pelvis', ['foot_l', 'foot_r']);
  const chars = { human, atlas: new Texture() } as CharLib;
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  for (const id of [...ids, 'hero_mianpao', 'hero_xuanyi']) {
    const g = await loader.parseAsync(asset(id + '.glb'), '');
    const m = g.scene.getObjectByName('body') as SkinnedMesh;
    const { position, normal, color } = m.geometry.attributes;
    const read = () => Array.from({ length: position.count }, (_, i) => new Vector3().fromBufferAttribute(position, i));
    const before = read();
    const h = new Human(chars, id, g);
    expect(h.body.lod1!.geometry.attributes.position, id).toBe(position);
    const dq = h.body.cm.dq.value;
    const after = read();
    let moved = 0, worst = 0;
    for (const [i, p] of after.entries()) {
      if (color.getZ(i) > .06 || p.distanceTo(before[i]) * dq.w < .0005) continue;
      moved++;
      worst = Math.max(worst, Math.abs(1 - new Vector3().fromBufferAttribute(normal, i).length()));
    }
    expect(moved, id).toBeGreaterThan(80);
    expect(worst, id).toBeLessThan(.02);
    const second = new Human(chars, id, g);
    expect(read().every((p, i) => p.equals(after[i])), id).toBe(true);
    h.dispose();
    second.dispose();
  }
});
