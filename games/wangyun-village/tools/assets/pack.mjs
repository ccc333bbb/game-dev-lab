// 把離線產出的 GLB 壓成遊戲用檔：減面 LOD、量化、meshopt；動作合併成單檔。
// 用法：node tools/assets/pack.mjs <chars|anims|plants|rocks|statues|atlas|face|animals> <來源> …
import fs from 'node:fs/promises'; import path from 'node:path'; import sharp from 'sharp';
import { Document, NodeIO } from '@gltf-transform/core'; import { EXTMeshoptCompression, KHRMeshQuantization } from '@gltf-transform/extensions';
import { dedup, prune, quantize, reorder, resample } from '@gltf-transform/functions'; import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { encodeKtx2 } from './basis.mjs';
const ROOT = path.resolve(import.meta.dirname, '../..'), OUT = path.join(ROOT, 'public/assets');
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const kb = f => fs.stat(f).then(s => (s.size / 1024 | 0) + 'K');
async function write(doc, name, q = {}, skipReorder = false) {
  await doc.transform(prune({ keepExtras: true, keepLeaves: true, keepAttributes: true }), ...(skipReorder ? [] : [reorder({ encoder: MeshoptEncoder })]), quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 14, quantizeColor: 8, quantizeWeight: 8, ...q }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  const f = path.join(OUT, name); await fs.mkdir(path.dirname(f), { recursive: true }); await io.write(f, doc); console.log(name, await kb(f));
}
/** 以位置＋法線＋UV 誤差減面，回傳各級索引。 */
function lods(pos, nrm, uv, idx, targets) {
  const n = pos.length / 3, at = new Float32Array(n * 5); for (let i = 0; i < n; i++) { at.set(nrm.subarray(i * 3, i * 3 + 3), i * 5); at[i * 5 + 3] = uv[i * 2]; at[i * 5 + 4] = uv[i * 2 + 1]; }
  // 零件交界與 UV 接縫的頂點（同位置多份）鎖住，第一級減面才不會裂出細縫
  const seen = new Map(), lock = new Uint8Array(n); for (let i = 0; i < n; i++) { const k = `${pos[i * 3].toFixed(5)},${pos[i * 3 + 1].toFixed(5)},${pos[i * 3 + 2].toFixed(5)}`, j = seen.get(k); if (j === undefined) seen.set(k, i); else lock[i] = lock[j] = 1; }
  let cur = idx; return targets.map(([t, err], lv) => { const [r] = MeshoptSimplifier.simplifyWithAttributes(cur, pos, 3, at, 5, [0.35, 0.35, 0.35, 1.5, 1.5], lv ? null : lock, Math.min(cur.length, t * 3), err, ['Permissive', 'RegularizeLight']); return (cur = r); });
}
function compact(sets, attrs) { // attrs: [array, size][]
  const n = attrs[0][0].length / attrs[0][1], map = new Int32Array(n).fill(-1); let c = 0; for (const s of sets) for (const i of s) if (map[i] < 0) map[i] = c++;
  const out = attrs.map(([a, k]) => { const o = new a.constructor(c * k); for (let i = 0; i < n; i++) if (map[i] >= 0) for (let j = 0; j < k; j++) o[map[i] * k + j] = a[i * k + j]; return o; }); return [sets.map(s => Uint32Array.from(s, i => map[i])), out];
}
const idxOf = p => Uint32Array.from(p.getIndices().getArray());
async function chars(src, only) {
  for (const f of (await fs.readdir(src)).filter(f => f.endsWith('.glb') && (!only || only.includes(f.slice(0, -4))))) {
    const doc = await io.read(path.join(src, f)), root = doc.getRoot(), mesh = root.listMeshes()[0], p = mesh.listPrimitives()[0], g = s => p.getAttribute(s).getArray(), name = f.slice(0, -4), hero = name.startsWith('hero') || name === 'lu' || name === 'gu';
    const uv = Float32Array.from(g('TEXCOORD_0'), v => (v + 1) / 2), sets = lods(g('POSITION'), g('NORMAL'), uv, idxOf(p), hero ? [[24000, 0.004], [5200, 0.03]] : [[14000, 0.006], [3600, 0.04]]);
    const keys = ['POSITION', 'NORMAL', 'TEXCOORD_0', 'COLOR_0', 'JOINTS_0', 'WEIGHTS_0'], sz = [3, 3, 2, 4, 4, 4], arr = keys.map((k, i) => [k === 'TEXCOORD_0' ? uv : g(k), sz[i]]), [ix, out] = compact(sets, arr), buf = root.listBuffers()[0];
    keys.forEach((k, i) => p.getAttribute(k).setArray(out[i])); p.getIndices().setArray(ix[0]); mesh.setName('lod0');
    const m1 = doc.createMesh('lod1'), p1 = doc.createPrimitive().setIndices(doc.createAccessor().setType('SCALAR').setArray(ix[1]).setBuffer(buf)); keys.forEach(k => p1.setAttribute(k, p.getAttribute(k))); m1.addPrimitive(p1);
    const node = root.listNodes().find(n => n.getMesh() === mesh); node.setName('body'); root.getDefaultScene()?.addChild(doc.createNode('body_lo').setMesh(m1).setSkin(node.getSkin())); (root.getDefaultScene() ?? root.listScenes()[0]).setExtras({ ...root.listScenes()[0].getExtras() });
    process.stdout.write(`${name} ${ix[0].length / 3}/${ix[1].length / 3} v${out[0].length / 3} `); await write(doc, `chars/${name}.glb`, { quantizeWeight: 8, quantizePosition: 14 }, true);
  }
}
/** 動作：同骨架的片段併成一檔。只留旋轉與骨盆位移，其餘骨長由各角色自己決定。 */
/** 動作合輯：[u32 JSON 長][JSON][對齊 4][u16 時間（1/1920 秒）][i16 四元數][f32 位移]。只留旋轉與根骨位移。 */
async function anims(src, out, list, rootBones) {
  const base = await io.read(path.join(src, list[0] + '.glb')), skin = base.getRoot().listSkins()[0], js = skin.listJoints(), id = new Map(js.map((j, i) => [j.getName(), i]));
  const bones = js.map(j => { const p = js.findIndex(q => q.listChildren().includes(j)), r = v => +v.toFixed(5); return [j.getName(), p, j.getTranslation().map(r), j.getRotation().map(r)]; }), T = [], Q = [], P = [], clips = [];
  for (const name of list) {
    const d = await io.read(path.join(src, name + '.glb')), a = d.getRoot().listAnimations().sort((x, y) => y.listChannels().length - x.listChannels().length)[0], tr = []; let dur = 0; await d.transform(resample({ tolerance: 4e-4 }));
    for (const ch of a.listChannels()) {
      const n = ch.getTargetNode()?.getName(), tp = ch.getTargetPath(), b = id.get(n); if (b === undefined || tp === 'scale' || (tp === 'translation' && !rootBones.includes(n))) continue; const s = ch.getSampler(), t = s.getInput().getArray(), o = s.getOutput(); let cnt = t.length; dur = Math.max(dur, t[cnt - 1]);
      const get = i => { const e = []; o.getElement(i, e); return e; }; if (tp === 'rotation') { const f = get(0); if ([...t.keys()].every(i => Math.abs(get(i).reduce((s, v, k) => s + v * f[k], 0)) > 0.999999)) cnt = 1; }
      for (let i = 0; i < cnt; i++) { T.push(Math.round(t[i] * 1920)); const e = get(i); if (tp === 'rotation') { const l = Math.hypot(...e); Q.push(...e.map(v => Math.round(v / l * 32767))); } else P.push(...e); } tr.push([b, tp === 'rotation' ? 0 : 1, cnt]);
    } clips.push([name, +dur.toFixed(4), tr.flat()]);
  }
  let h = Buffer.from(JSON.stringify({ bones, clips, nt: T.length, nq: Q.length, np: P.length })); const pad = b => Buffer.concat([b, Buffer.alloc((4 - b.length % 4) % 4, 32)]); h = pad(h); const len = Buffer.alloc(4); len.writeUInt32LE(h.length);
  const f = path.join(OUT, out); await fs.writeFile(f, Buffer.concat([len, h, pad(Buffer.from(Uint16Array.from(T).buffer)), pad(Buffer.from(Int16Array.from(Q).buffer)), Buffer.from(Float32Array.from(P).buffer)])); console.log(out, await kb(f));
}
async function plants(src) {
  const doc = new Document(), buf = doc.createBuffer(), scene = doc.createScene();
  for (const f of (await fs.readdir(src)).filter(f => f.endsWith('.glb')).sort()) { const d = await io.read(path.join(src, f)); for (const m of d.getRoot().listMeshes()) { const p = m.listPrimitives()[0], q = doc.createPrimitive(), n = f.slice(0, -4) + '/' + m.getName(), T = { POSITION: 'VEC3', NORMAL: 'VEC3', TEXCOORD_0: 'VEC2', COLOR_0: 'VEC4' }; for (const k in T) q.setAttribute(k, doc.createAccessor().setType(T[k]).setArray(p.getAttribute(k).getArray().slice()).setNormalized(k === 'COLOR_0').setBuffer(buf)); q.setIndices(doc.createAccessor().setType('SCALAR').setArray(idxOf(p)).setBuffer(buf)); scene.addChild(doc.createNode(n).setMesh(doc.createMesh(n).addPrimitive(q))); } }
  await write(doc, 'env/plants.glb', { quantizePosition: 13 });
}
const png = async f => { const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return [new Uint8Array(data), info.width, info.height]; };
async function tex(f, name, o) { const [d, w, h] = await png(f), out = path.join(OUT, name); await fs.mkdir(path.dirname(out), { recursive: true }); await fs.writeFile(out, await encodeKtx2(d, w, h, o)); console.log(name, w, h, await kb(out)); }
const HUMAN = `idle-a idle-subtle idle-talking idle-listening idle-foldarms idle-lantern walk walk-relaxed walk-formal walk-female walk-carry walk-injured tired-hunched jog run-anime run-female sprint idle-sword
sitting-idle sitting-talking sitting-writing sit-ground-idle farm-harvest farm-plantseed hammering kneel fixing-kneeling sleeping cheer-one-arms greeting head-nod reject confused pick-up interact consume shiver pray laytoidle
strafe-left strafe-right walk-backwards sword-regular-a sword-regular-a-rec sword-regular-b sword-regular-b-rec sword-regular-c sword-attack sword-attack-air-vertical two-handed-overhead-slam two-handed-horizontal-swing one-hand-slash-combo sword-block sword-dash-rm spear-thrust
spell-simple-enter spell-simple-shoot spell-simple-idle spell-simple-exit power-up power-burst attack-ground-pound two-hand-blast roll dodge-back dodge-left dodge-right hit-chest hit-head hit-knockback death-a death-b death-d idle-hurt weapon-draw bow-pull bow-release kick-front jump-attack levitate-idle meditate tired-kneeling zombie-idle zombie-walk-2 zombie-scratch polearm-idle victory`.split(/\s+/);
import { existsSync } from "node:fs";
const [cmd, src, extra] = process.argv.slice(2);
if (cmd === 'chars') await chars(src, extra?.split(','));
if (cmd === 'anims') { await anims(src + '/human/animations', 'chars/human.anim', HUMAN, ['pelvis']); await anims(src + '/fox/animations', 'chars/beast.anim', 'idle idle-alert walk trot run bark bite sneak howl death sleep shake-off jump sit scratch-ear'.split(' '), ['root', 'hips']); await anims(src + '/bird/animations', 'chars/bird.anim', 'flap glide idle hop walk take-off land'.split(' '), ['root', 'hips']); }
if (cmd === 'plants') await plants(src);
if (cmd === 'rocks') { const d = await io.read(src); await write(d, 'env/rocks.glb', { quantizePosition: 13 }); }
if (cmd === 'statues') { const d = await io.read(src); await write(d, 'env/statues.glb', { quantizePosition: 13 }); }
if (cmd === 'face') await tex(src + '/face_atlas.png', 'chars/atlas.ktx2', { srgb: true, q: 200 });
if (cmd === 'foliage') { await tex(src + '/foliage_a.png', 'env/foliage_a.ktx2', { srgb: true, q: 190 }); await tex(src + '/foliage_n.png', 'env/foliage_n.ktx2', { srgb: false, q: 90 }); await fs.copyFile(src + '/foliage.json', path.join(OUT, 'env/foliage.json')); }
