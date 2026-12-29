#!/usr/bin/env node
// fetch-assets.mjs — clone 後第一步：把不進 git 的二進位資產抓回正確路徑。
//
// 為什麼需要它：二進位資產（GLB/gltf/bin/png）不進 git（見 .gitignore、
// ASSETS.md），所以 fresh clone 直接開 village-v*.html 會是「空村」：
// 植被 0/24、主角與村民載入失敗。本腳本從原始來源重新取得 CC0 資產。
//
// 用法（Node >= 18，無 npm 依賴；解 zip 需要 python3 或 unzip 其一）：
//   node scripts/fetch-assets.mjs            # 抓缺少的資產並校驗
//   node scripts/fetch-assets.mjs --check    # 只校驗清單，不下載
//   node scripts/fetch-assets.mjs --force    # 全部重抓
//   node scripts/fetch-assets.mjs --only poly|itch|slashfx
//
// 來源與授權（逐件登記見 framework/assets-manifest.csv、ASSETS.md）：
//   1. Poly Pizza 逐件 GLB（Quaternius Stylized Nature MegaKit 24 款 +
//      狗/貓/雞，CC0）：static.poly.pizza 直鏈，落點 assets/perf/<uuid>.glb。
//      注意：repo 本地 perf 版是貼圖壓縮過的（<=512px JPEG，見
//      framework/perf-optimization.md）；本腳本抓的是原版（較大、較清晰），
//      功能等價。要壓縮版請照 perf 文件重跑壓縮流程。
//   2. Quaternius itch.io 免費 Standard 包（CC0）：Universal Base
//      Characters、Universal Animation Library、Modular Character Outfits
//      Fantasy。itch 下載是 JS 流程（CSRF -> download 頁 -> 簽名 CDN），
//      本腳本用 fetch 重演該流程（免登入，自由定價填 0），zip 快取在
//      .cache/assets/，只抽需要的 gltf/bin/貼圖到 assets/villagers/。
//      本地版貼圖曾降到 512px；抓回的是原尺寸，功能等價。
//   3. slashfx 劍光 flipbook（MIT 工具自產）：無下載點，參數在
//      experiments/slashfx/*.toml。若 experiments/slashfx/*_sweep.png
//      存在則複製到村莊 assets/ 與 assets/perf/，技能圖示缺時以
//      sweep 圖代替（較大但可用）；重建方法見 ASSETS.md。
//
// 校驗：檔案存在 + 非空 + magic bytes（GLB 'glTF' / PNG / gltf JSON
// 可解析且其 uri 引用的 bin/貼圖都在同目錄）。任一缺失 exit code != 0。

import { existsSync, mkdirSync, readFileSync, writeFileSync, copyFileSync, statSync, createWriteStream } from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const VILLAGE = join(ROOT, 'experiments/shushan-village');
const CACHE = join(ROOT, '.cache/assets');
const args = new Set(process.argv.slice(2));
const onlyIdx = process.argv.indexOf('--only');
const ONLY = onlyIdx >= 0 ? process.argv[onlyIdx + 1] : null;
const CHECK = args.has('--check');
const FORCE = args.has('--force');

// ---- 資產清單 ------------------------------------------------------------
// Poly Pizza 24 款植被（與 assets/megakit-manifest.json 同步；腳本內嵌一份，
// manifest 不在 clone 裡也能跑）+ 3 隻動物（poly.pizza/m/2kUk0QqpCg 狗、
// /m/2f54vbV0In 貓、/m/Z3RCoCYss4 雞，見 village-v12.html animals SRC）。
const POLY = {
  Bush1: '5d3066f4-58ac-46d4-899c-39d9e566e9df', Clover1: 'b03d60f5-bcfa-487b-9064-65f3b0f8ad6b',
  BushwithFlowers1: 'af83abca-9b41-4229-9652-e336a5f5eaba', Tree1: '2c5938cb-4005-4958-829b-e191be39b3b9',
  Tree2: '856b5db4-21c1-406b-a800-d96843d1ec69', Tree3: '7bf2aa94-cc44-40d9-a93c-9489eb09e008',
  Tree4: '24cf9df9-435f-408e-971b-640d670ce973', Tree5: '7f84a768-ac30-48d4-9c5d-f760492e7867',
  Grass1: '0a84d74b-eb09-4794-ad58-dd10eed6b11e', TallGrass1: '83f8e6d6-fa7e-4cd8-a0ef-8c51d0ff4e88',
  Fern1: 'f94d836f-4eb4-4db0-aa53-3ecdddffa527', PebbleRound1: '15475cf5-3def-4aa4-bebe-d7afc7851f41',
  Mushroom1: 'abade6e4-375f-457a-898e-66644673f54e', FlowerGroup1: '89f163b2-af28-4dd7-bd09-ed7b80fde2b7',
  Pine1: '3fc02c15-0e5e-4757-a553-2d065e3d0f44', PlantBig1: 'ddf51174-fd7b-4225-9696-1dce54f945c2',
  Plant1: '35b5f5ed-871c-4b5b-8c92-80c06138d5b1', RockMedium1: 'aaf0aaa7-c244-430a-908b-2ac57567d81c',
  RockMedium2: 'be5fef3a-4fa1-4d08-b2d4-82e02284588d', Pine2: '712aaefa-ae7f-4cb3-8834-a1b8860df3b2',
  Pine3: '082c2026-56af-4e3f-bea7-9ae5de71101f', Pine4: 'c55b8641-4679-4a85-8bd8-2a20e79abecd',
  TwistedTree1: 'c6b8d04d-8ca3-4898-a180-e2ca2b936863', TwistedTree2: '0e8292f8-f8ac-4483-987f-93386f07ea58',
  Dog: 'de55d76a-f578-4979-97ff-2a62edac32f3', Cat: '7ccb71fe-dabb-4a6f-a98a-8992bb5e6bc7',
  Chicken: '9ba093a4-6525-4f3b-927d-98dca72e1e40',
};

// 村莊實際載入的村民資產（village-v12/v13 preloadVillagerAssets：
// UAL + 男女基底 + 4 髮型；服裝部件在 RECIPES 裡但已被程序化中式衣物取代，
// 不載入——仍一併抽出，紙娃娃試稿台要用）。貼圖由 gltf uri 引用，一併抽。
const VILLAGER_FILES = [
  'UAL1_Standard.glb',
  'Superhero_Male_FullBody.gltf', 'Superhero_Male_FullBody.bin',
  'Superhero_Female_FullBody.gltf', 'Superhero_Female_FullBody.bin',
  'Hair_Beard.gltf', 'Hair_Beard.bin', 'Hair_Buns.gltf', 'Hair_Buns.bin',
  'Hair_Buzzed.gltf', 'Hair_Buzzed.bin', 'Hair_Long.gltf', 'Hair_Long.bin',
  'Male_Peasant_Body.gltf', 'Male_Peasant_Body.bin', 'Male_Peasant_Arms.gltf', 'Male_Peasant_Arms.bin',
  'Male_Peasant_Legs.gltf', 'Male_Peasant_Legs.bin', 'Male_Peasant_Feet.gltf', 'Male_Peasant_Feet.bin',
  'Female_Peasant_Body.gltf', 'Female_Peasant_Body.bin', 'Female_Peasant_Arms.gltf', 'Female_Peasant_Arms.bin',
  'Female_Peasant_Legs.gltf', 'Female_Peasant_Legs.bin', 'Female_Peasant_Feet.gltf', 'Female_Peasant_Feet.bin',
  'Male_Ranger_Legs.gltf', 'Male_Ranger_Legs.bin', 'Male_Ranger_Feet_Boots.gltf', 'Male_Ranger_Feet_Boots.bin',
  'Male_Ranger_Head_Hood.gltf', 'Male_Ranger_Head_Hood.bin',
  'T_Eye_Brown.png', 'T_Hair_1_BaseColor.png', 'T_Hair_2_BaseColor.png',
  'T_Peasant_BaseColor.png', 'T_Ranger_BaseColor.png',
  'T_Superhero_Male_Dark.png', 'T_Superhero_Female_Dark_BaseColor.png',
  // 原版 gltf 還引用法線/ORM/粗糙度貼圖（本地版曾剝掉並改 uri）；
  // 抓原版就必須一併抽，否則 GLTFLoader 會 404。另有 Quaternius 已知
  // bug：部分 uri 多了 _png 後綴（T_Hair_1_Normal_png.png），見下方別名處理。
  'T_Hair_1_Normal.png', 'T_Hair_2_Normal.png', 'T_Eye_Normal.png',
  'T_Peasant_Normal.png', 'T_Peasant_ORM.png',
  'T_Ranger_Normal.png', 'T_Ranger_ORM.png',
  'T_Superhero_Male_Normal.png', 'T_Superhero_Male_Roughness.png',
  'T_Superhero_Female_Normal.png', 'T_Superhero_Female_Roughness.png',
];
// 村莊跑起來「必需」的子集（校驗以此為準；服裝部件缺了只影響試稿台）
// 法線/ORM/粗糙度不列必需：本地版 gltf 已剝掉這些引用；抓原版時會一併
// 抽出，且 checkFile 會驗 gltf uri 引用，引用了卻缺檔仍會被抓出來。
const VILLAGER_REQUIRED = VILLAGER_FILES.filter(f =>
  !/Peasant|Ranger|Normal|Roughness|ORM/.test(f));

const ITCH_PACKS = [
  { slug: 'universal-animation-library', zip: 'Universal Animation Library[Standard].zip' },
  { slug: 'universal-base-characters', zip: 'Universal Base Characters[Standard].zip' },
  { slug: 'modular-character-outfits-fantasy', zip: null }, // 檔名以頁面為準，取免費 Standard
];

const SWEEPS = ['swordcyan', 'fire', 'water', 'lightning'];

// ---- 工具 ----------------------------------------------------------------
const rel = p => p.replace(ROOT + '/', '');
function ensureDir(p) { mkdirSync(p, { recursive: true }); }
function sha256(p) { return createHash('sha256').update(readFileSync(p)).digest('hex').slice(0, 12); }

async function download(url, dest, headers = {}) {
  ensureDir(dirname(dest));
  const res = await fetch(url, { headers, redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
  await pipeline(Readable.fromWeb(res.body), createWriteStream(dest));
  return statSync(dest).size;
}

// itch.io 免費下載流程：GET 遊戲頁（cookie+csrf）-> POST download_url
// -> GET download 頁（upload_id）-> POST file/<id> -> 簽名 CDN URL -> 下載。
async function itchDownload(slug, wantZip, dest) {
  const base = `https://quaternius.itch.io/${slug}`;
  let cookie = '';
  const grab = async (url, opts = {}) => {
    const res = await fetch(url, { ...opts, headers: { cookie, ...(opts.headers || {}) } });
    const set = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    if (set.length) cookie = set.map(c => c.split(';')[0]).join('; ');
    return res;
  };
  const page = await (await grab(base)).text();
  const csrf = (page.match(/name="csrf_token" value="([^"]+)"/) || [])[1];
  if (!csrf) throw new Error(`${slug}: 找不到 csrf_token（itch 頁面結構可能變了，請手動下載：${base}）`);
  const post = async (url, extra = {}) => {
    const body = new URLSearchParams({ csrf_token: csrf, ...extra });
    const res = await grab(url, { method: 'POST', body,
      headers: { 'content-type': 'application/x-www-form-urlencoded' } });
    return res.json();
  };
  const dl = await post(`${base}/download_url`);
  if (!dl.url) throw new Error(`${slug}: download_url 無回應 ${JSON.stringify(dl)}`);
  const dlPage = await (await grab(dl.url)).text();
  // download 頁只列免費檔；逐個 upload 配對檔名與 id
  const uploads = [...dlPage.matchAll(/data-upload_id="(\d+)"[\s\S]*?class="name" title="([^"]+)"/g)]
    .map(m => ({ id: m[1], name: m[2] }));
  const pick = uploads.find(u => wantZip ? u.name === wantZip : /\[Standard\]\.zip$/i.test(u.name))
    || uploads[0];
  if (!pick) throw new Error(`${slug}: download 頁沒有免費檔案（${base}）`);
  console.log(`  itch ${slug}: ${pick.name} (upload ${pick.id})`);
  const file = await post(`${base}/file/${pick.id}?source=download`);
  if (!file.url) throw new Error(`${slug}: file/${pick.id} 無 CDN URL`);
  return download(file.url, dest);
}

// 從 zip 抽指定 basename 檔案到 destDir（優先 Godot/glTF 目錄的版本）。
// 用 python3 zipfile（跨平台、免安裝）；沒有 python3 時退回 unzip -j。
function extractFromZip(zip, names, destDir) {
  ensureDir(destDir);
  const py = `
import zipfile, os, sys, json
zip_path, dest, names = sys.argv[1], sys.argv[2], json.loads(sys.argv[3])
want = set(names); got = {}
with zipfile.ZipFile(zip_path) as z:
    entries = [e for e in z.namelist() if os.path.basename(e) in want]
    # 同名多份（FBX/OBJ/glTF 資料夾）時優先 glTF/Godot 版
    entries.sort(key=lambda e: (0 if ('godot' in e.lower() or 'gltf' in e.lower()) else 1, len(e)))
    for e in entries:
        b = os.path.basename(e)
        if b in got: continue
        with z.open(e) as src, open(os.path.join(dest, b), 'wb') as out:
            out.write(src.read())
        got[b] = e
print(json.dumps(got))`;
  const r = spawnSync('python3', ['-c', py, zip, destDir, JSON.stringify(names)],
    { encoding: 'utf8', maxBuffer: 1 << 24 });
  if (r.status === 0) return JSON.parse(r.stdout.trim() || '{}');
  // fallback: unzip -j（同名會互相覆蓋，順序不可控，僅作備援）
  const got = {};
  for (const n of names) {
    const u = spawnSync('unzip', ['-o', '-j', zip, `*${n}`, '-d', destDir], { encoding: 'utf8' });
    if (u.status === 0 && existsSync(join(destDir, n))) got[n] = '(unzip)';
  }
  if (!Object.keys(got).length)
    throw new Error(`無法解 zip（需要 python3 或 unzip）：${zip}\n${r.stderr || ''}`);
  return got;
}

// ---- 校驗 ----------------------------------------------------------------
function checkFile(p) {
  if (!existsSync(p)) return '缺失';
  const buf = readFileSync(p);
  if (!buf.length) return '空檔';
  if (p.endsWith('.glb') && buf.subarray(0, 4).toString() !== 'glTF') return '非 GLB';
  if (p.endsWith('.png') && buf[0] !== 0x89) return '非 PNG';
  if (p.endsWith('.gltf')) {
    try {
      const g = JSON.parse(buf.toString());
      for (const sec of ['buffers', 'images'])
        for (const it of g[sec] || [])
          if (it.uri && !it.uri.startsWith('data:') &&
              !existsSync(join(dirname(p), decodeURIComponent(it.uri))))
            return `gltf 引用缺失 ${it.uri}`;
    } catch (e) { return 'gltf 解析失敗'; }
  }
  return null;
}
function requiredList() {
  const list = [];
  for (const [name, uuid] of Object.entries(POLY))
    list.push({ label: `植被/動物 ${name}`, path: join(VILLAGE, 'assets/perf', `${uuid}.glb`) });
  for (const f of VILLAGER_REQUIRED)
    list.push({ label: `村民 ${f}`, path: join(VILLAGE, 'assets/villagers', f) });
  for (const s of SWEEPS) {
    list.push({ label: `劍光 ${s}`, path: join(VILLAGE, 'assets/perf', `${s}_sweep.png`) });
    list.push({ label: `技能圖示 ${s}`, path: join(VILLAGE, 'assets/ui', `skill_${s}.png`) });
  }
  return list;
}
function report() {
  const list = requiredList();
  let bad = 0;
  for (const { label, path } of list) {
    const err = checkFile(path);
    if (err) { bad++; console.log(`  ✗ ${label} — ${rel(path)}（${err}）`); }
  }
  console.log(bad
    ? `\n校驗：${list.length - bad}/${list.length} 就緒，缺 ${bad} 件。跑 node scripts/fetch-assets.mjs 補齊。`
    : `\n校驗：${list.length}/${list.length} 全部就緒。`);
  return bad;
}

// ---- 主流程 --------------------------------------------------------------
async function fetchPoly() {
  console.log('[1/3] Poly Pizza GLB（CC0，24 款植被 + 狗/貓/雞）');
  let n = 0;
  for (const [name, uuid] of Object.entries(POLY)) {
    const dest = join(VILLAGE, 'assets/perf', `${uuid}.glb`);
    if (!FORCE && !checkFile(dest)) continue;
    const url = `https://static.poly.pizza/${uuid}.glb`;
    const size = await download(url, dest);
    console.log(`  ↓ ${name} ${(size / 1e6).toFixed(1)}MB sha256:${sha256(dest)}`);
    n++;
  }
  console.log(n ? `  下載 ${n} 件` : '  已齊全，跳過');
}

async function fetchItch() {
  console.log('[2/3] Quaternius itch.io Standard 包（CC0，村民/動畫）');
  const destDir = join(VILLAGE, 'assets/villagers');
  const missing = () => VILLAGER_FILES.filter(f => FORCE || checkFile(join(destDir, f)));
  if (!missing().length) { console.log('  已齊全，跳過'); return; }
  ensureDir(CACHE);
  for (const pack of ITCH_PACKS) {
    if (!missing().length) break;
    const zipPath = join(CACHE, `${pack.slug}.zip`);
    if (FORCE || !existsSync(zipPath)) {
      console.log(`  下載 ${pack.slug}（Base Characters 約 122MB，請耐心）…`);
      const size = await itchDownload(pack.slug, pack.zip, zipPath);
      console.log(`  ↓ ${(size / 1e6).toFixed(1)}MB -> ${rel(zipPath)}`);
    } else console.log(`  用快取 ${rel(zipPath)}`);
    const got = extractFromZip(zipPath, missing(), destDir);
    for (const [f, from] of Object.entries(got)) console.log(`  ✓ ${f} ← ${from}`);
  }
  // 補 gltf uri 引用但清單沒列的檔，並處理 _png 後綴 bug：
  // uri 是 T_X_Normal_png.png、zip 裡只有 T_X_Normal.png 時，複製成 uri 名。
  const { readdirSync } = await import('node:fs');
  for (const f of readdirSync(destDir).filter(f => f.endsWith('.gltf'))) {
    let g; try { g = JSON.parse(readFileSync(join(destDir, f), 'utf8')); } catch { continue; }
    for (const sec of ['buffers', 'images']) for (const it of g[sec] || []) {
      if (!it.uri || it.uri.startsWith('data:')) continue;
      const name = decodeURIComponent(it.uri);
      if (existsSync(join(destDir, name))) continue;
      const alt = name.replace(/_png\.png$/, '.png');
      for (const pack of ITCH_PACKS) {
        const zipPath = join(CACHE, `${pack.slug}.zip`);
        if (!existsSync(zipPath)) continue;
        extractFromZip(zipPath, [name, alt], destDir);
        if (!existsSync(join(destDir, name)) && existsSync(join(destDir, alt))) {
          copyFileSync(join(destDir, alt), join(destDir, name));
          console.log(`  ✓ ${name} ← ${alt}（_png 後綴別名）`);
        }
        if (existsSync(join(destDir, name))) break;
      }
    }
  }
  const left = VILLAGER_REQUIRED.filter(f => checkFile(join(destDir, f)));
  if (left.length)
    console.log(`  ⚠ 仍缺必需檔：${left.join(', ')}\n` +
      '    請手動到 https://quaternius.itch.io 下載 Standard 包，' +
      '把 gltf/bin/貼圖放進 experiments/shushan-village/assets/villagers/');
}

function fetchSlashfx() {
  console.log('[3/3] slashfx 劍光 flipbook（自產，無下載點）');
  for (const s of SWEEPS) {
    const src = join(ROOT, 'experiments/slashfx', `${s}_sweep.png`);
    const targets = [join(VILLAGE, 'assets', `${s}_sweep.png`),
                     join(VILLAGE, 'assets/perf', `${s}_sweep.png`)];
    for (const t of targets)
      if ((FORCE || checkFile(t)) && existsSync(src)) {
        ensureDir(dirname(t)); copyFileSync(src, t); console.log(`  ✓ ${rel(t)} ← experiments/slashfx/`);
      }
    const icon = join(VILLAGE, 'assets/ui', `skill_${s}.png`);
    if ((FORCE || checkFile(icon)) && existsSync(src)) {
      ensureDir(dirname(icon)); copyFileSync(src, icon);
      console.log(`  ✓ ${rel(icon)}（以 sweep 圖代替裁切圖示）`);
    }
  }
  const missing = SWEEPS.filter(s => checkFile(join(VILLAGE, 'assets/perf', `${s}_sweep.png`)));
  if (missing.length)
    console.log(`  ⚠ 缺劍光 ${missing.join(', ')}：重建見 ASSETS.md「slashfx 重建」` +
      '（clone KanghyuckMoon/slashfx，cargo run -- experiments/slashfx/*.toml）');
}

if (CHECK) process.exit(report() ? 1 : 0);
try {
  if (!ONLY || ONLY === 'poly') await fetchPoly();
  if (!ONLY || ONLY === 'itch') await fetchItch();
  if (!ONLY || ONLY === 'slashfx') fetchSlashfx();
} catch (e) {
  console.error(`\n失敗：${e.message}`);
  console.error('網路受限的環境（例如只放行特定網域）請先放行 static.poly.pizza、quaternius.itch.io，' +
    '或照 ASSETS.md 手動下載後重跑本腳本校驗。');
  process.exit(2);
}
process.exit(report() ? 1 : 0);
