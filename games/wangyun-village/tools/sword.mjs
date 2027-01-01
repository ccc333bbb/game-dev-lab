// npm run build && node tools/sword.mjs [--clip 檔名.mp4]
// 空揮一輪，側面正交投影實際劍光（不含人物、天色與場景），逐格讀取 HDR 亮度。選錄時另拍遊戲內的角色與特效，改以裝備欄影棚為背景。
import { spawn } from 'node:child_process';
import { open, serve, stage } from './browser.mjs';

const clip = process.argv.includes('--clip') && process.argv[process.argv.indexOf('--clip') + 1];
const srv = await serve(), b = await open({ width: 640, height: 360 });
try {
  const h = await stage(b.page, srv.url, 'low');
  await h.fresh();
  // 人物朝 -Z 出招，鏡頭從 +X 側看，畫面向右就是攻擊的正方向。
  await h.clock('09:00'); await h.put(1.5, 12.5, Math.PI, Math.PI / 2);
  await h.step(40);
  const ff = clip && spawn(process.env.FFMPEG ?? 'ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', '15', '-c:v', 'mjpeg', '-i', '-', '-vf', 'crop=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-movflags', '+faststart', clip], { stdio: ['pipe', 'inherit', 'inherit'] });
  await h.ev(clip => {
    const { gfx, game, dir } = window.__wy, r = gfx.renderer, v = dir.vfx;
    // 固定葉片和落塵的隨機序列，讓重跑的光點位置一致。
    let seed = 137;
    Math.random = () => ((seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296);
    // 每公尺 64 像素，連原地收招後身後九公尺的殘光一起量。讀取半精度浮點，避開泛光與色調映射的飽和。
    const cam = gfx.qc.clone(), target = gfx.half.clone(), W = 768, H = 256;
    target.setSize(W, H);
    Object.assign(cam, { left: -9, right: 3, top: 2, bottom: -2, near: .1, far: 20 });
    cam.updateProjectionMatrix();
    const buf = new Uint16Array(W * H * 4), linear = new Float16Array(buf.buffer);
    game.core.state.activeSkill = 'liuguang'; game.core.state.mp = 80;
    game.teach = () => {};
    const studio = dir.doll.scene;
    if (clip) {
      // 只換背景與機位。人物仍由遊戲的戰鬥和動畫控制，保留走位與所有特效。
      studio.environment = gfx.scene.environment; studio.environmentIntensity = .35;
      studio.add(dir.hero.body.root, v.group);
      if (dir.doll.human) dir.doll.human.body.root.visible = false;
      r.shadowMap.enabled = false;
    }
    window.sample = i => {
      const key = [0, 18, 36, 60].includes(i) ? 'light' : i === 108 ? 'heavy' : i === 164 ? 'skill' : '';
      if (key) game.input.press(key);
      window.__wy.step(1 / 60, 1, false);
      const p = game.battle.player, { x, y, z } = dir.heroAt, active = p.t > p.startup && p.t <= p.startup + p.move?.active;
      const row = { id: p.moveId, t: p.t, active, tip: +(z - dir.hero.swordTip.z).toFixed(2) };
      if (v.trails.get('player')?.mesh.visible || v.rush.mesh.visible || active) {
        cam.position.set(x + 5, y + 1, z); cam.lookAt(x, y + 1, z);
        r.setRenderTarget(target); r.clear(); r.render(v.group, cam);
        r.readRenderTargetPixels(target, 0, 0, W, H, buf); r.setRenderTarget(null);
        let peak = 0, pos = 0, sum = 0, first = 0, rear = 0;
        for (let j = 0; j < buf.length; j += 4) {
          const l = .2126 * linear[j] + .7152 * linear[j + 1] + .0722 * linear[j + 2], d = (j / 4 % W + .5) / 64 - 9;
          if (l > peak) { peak = l; pos = d; }
          if (d < 0) rear = Math.max(rear, l);
          sum += l; first += l * d;
        }
        Object.assign(row, { peak: +peak.toFixed(2), pos: +pos.toFixed(2), rear: +rear.toFixed(2), centroid: sum ? +(first / sum).toFixed(2) : 0 });
      }
      if (clip) {
        const camera = gfx.camera;
        camera.position.set(x + 3.3, y + 1.75, z + .55); camera.lookAt(x, y + 1.2, z - .23);
        for (const obj of studio.children) if (obj.geometry?.type === 'CircleGeometry') obj.position.set(x, y, z);
        gfx.render({ scene: studio, camera, mood: gfx.sky.mood });
        row.jpeg = r.domElement.toDataURL('image/jpeg', .95).split(',')[1];
      }
      return row;
    };
  }, !!clip);
  const rows = [];
  for (let i = 0; i < 204; i++) {
    const { jpeg, ...row } = await h.ev(i => window.sample(i), i);
    if (jpeg && !ff.stdin.write(Buffer.from(jpeg, 'base64'))) await new Promise(ok => ff.stdin.once('drain', ok));
    if (row.peak !== undefined) rows.push(row);
    if (row.active && clip) console.log(row.id, row.t, row.pos, row.centroid);
  }
  if (ff) { ff.stdin.end(); if (await new Promise(ok => ff.on('close', ok))) throw new Error('錄影失敗'); }
  console.table(rows);
  const active = rows.filter(r => r.active), front = active.filter(r => r.pos > 0 && r.centroid > 0);
  console.log('判定內', active.length, '格，最亮處在前、亮度重心也在前', front.length, '格');
  // 要能看出劍鋒在身前一臂之外，且背後不能有同樣亮的光點。
  const bad = active.filter(r => !(r.pos > .8 && r.peak > r.rear && r.centroid > 0));
  if (bad.length) console.error('劍光太近、方向不明或重心落在身後', bad);
  if (b.errors.length || active.length !== 28 || new Set(active.map(r => r.id)).size !== 6 || bad.length) process.exitCode = 1;
} finally { await b.browser.close(); srv.stop(); }
