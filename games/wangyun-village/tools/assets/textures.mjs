// 從 Poly Haven（CC0）抓來源貼圖 → 調色 → 打包 → KTX2，輸出 public/assets/tex/<層>_{a,n}.ktx2。
//   a = 反照率（RGB，已乘部分 AO）＋粗糙度（A）；n = 法線 X（RGB）＋ Y（A）。
// 用法：node tools/assets/textures.mjs [層名…]
import fs from 'node:fs/promises'; import path from 'node:path'; import { execFile } from 'node:child_process'; import sharp from 'sharp';
import { LAYERS } from './layers.mjs'; import { encodeKtx2 } from './basis.mjs';
const ROOT = path.resolve(import.meta.dirname, '../..'), SRC = path.join(ROOT, '.assets-src/ph'), OUT = path.join(ROOT, 'public/assets/tex');
const UA = { headers: { 'user-agent': 'cc0-asset-fetch/1.0' } };
const exists = p => fs.access(p).then(() => true, () => false);
async function source(id, map, ext) {
  const f = path.join(SRC, id, `${map}_1k.${ext}`); if (await exists(f)) return f;
  const j = await (await fetch(`https://api.polyhaven.com/files/${id}`, UA)).json(), k = Object.keys(j).find(k => k.toLowerCase() === map.toLowerCase()); if (!k) return null;
  const r = await fetch(j[k]['1k'][ext].url, UA); if (!r.ok) throw new Error(`${id}/${map}: ${r.status}`);
  await fs.mkdir(path.dirname(f), { recursive: true }); await fs.writeFile(f, Buffer.from(await r.arrayBuffer())); return f;
}
const raw = async (f, ch) => (await sharp(f).resize(1024, 1024).toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true })).data;
async function layer([name, id, , adj]) {
  const [c, r, n, ao] = await Promise.all([source(id, 'Diffuse', 'jpg'), source(id, 'Rough', 'jpg'), source(id, 'nor_gl', 'png'), source(id, 'AO', 'jpg')]);
  const C = await raw(c), R = await raw(r), N = await raw(n), A = ao ? await raw(ao) : null, px = 1024 * 1024;
  const a = new Uint8Array(px * 4), m = new Uint8Array(px * 4), { sat = 1, gain = 1, tint = [1, 1, 1], flat = 0 } = adj ?? {};
  const mean = [0, 0, 0]; for (let i = 0; i < px; i++) for (let k = 0; k < 3; k++) mean[k] += C[i * 3 + k] / px;
  const lm = mean[0] * 0.299 + mean[1] * 0.587 + mean[2] * 0.114;
  for (let i = 0; i < px; i++) {
    const o = i * 3, l0 = C[o] * 0.299 + C[o + 1] * 0.587 + C[o + 2] * 0.114, k = A ? 0.45 + 0.55 * A[o] / 255 : 1;
    for (let j = 0; j < 3; j++) { let v = l0 + (C[o + j] - l0) * sat; v += (lm - l0) * flat; a[i * 4 + j] = Math.max(0, Math.min(255, v * gain * tint[j] * k)); }
    a[i * 4 + 3] = R[o]; m[i * 4] = m[i * 4 + 1] = m[i * 4 + 2] = N[o]; m[i * 4 + 3] = N[o + 1];
  }
  await fs.mkdir(OUT, { recursive: true });
  const fa = await encodeKtx2(a, 1024, 1024, { srgb: true, q: 110, level: 3 }), fn = await encodeKtx2(m, 1024, 1024, { srgb: false, q: 100, level: 3 });
  await fs.writeFile(path.join(OUT, name + '_a.ktx2'), fa); await fs.writeFile(path.join(OUT, name + '_n.ktx2'), fn);
  console.log(name.padEnd(14), (fa.length / 1024 | 0) + 'K', (fn.length / 1024 | 0) + 'K');
}
const want = process.argv.slice(2).filter(a => !a.startsWith('--')), list = want.length ? LAYERS.filter(l => want.includes(l[0])) : LAYERS;
if (process.argv.includes('--worker') || list.length < 3) for (const l of list) await layer(l);
else { // 編碼是單執行緒 wasm，分四個行程跑
  const parts = [[], [], [], []]; list.forEach((l, i) => parts[i % 4].push(l[0]));
  await Promise.all(parts.map(p => new Promise((ok, no) => { const c = execFile(process.execPath, [import.meta.filename, '--worker', ...p], e => e ? no(e) : ok()); c.stdout.pipe(process.stdout); c.stderr.pipe(process.stderr); })));
}
