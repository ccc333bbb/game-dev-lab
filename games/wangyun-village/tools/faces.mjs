// npm run build && node tools/faces.mjs shots/faces
// 用裝備欄的場景、角色和正式材質拍定機位近照。先以 DIST 指向舊版建置並另存到
// shots/old，再用新版建置執行 node tools/faces.mjs shots/faces shots/old，逐對輸出左舊右新。
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { open, serve, stage } from './browser.mjs';

const out = process.argv[2] ?? 'shots/faces';
mkdirSync(out, { recursive: true });
const ids = ['hero', 'gu', 'scholar', 'peddler', 'lu', 'girl', 'shiliu', 'water',
  'innkeeper', 'smith', 'achui', 'shigan', 'shitou', 'fubo', 'doctor', 'chess',
  'wang', 'zaopo', 'douzi', 'farmer', 'blade', 'archer', 'hero_mianpao', 'hero_xuanyi'];
const size = 480, srv = await serve(), b = await open({ width: size, height: size });
try {
  const h = await stage(b.page, srv.url);
  await h.ev(async ids => {
    const { dir } = window.__wy;
    await dir.ensure(ids);
    dir.doll.render(0);
    dir.doll.human.body.root.visible = false;
  }, ids);
  for (const [angle, name] of [[0, 'front'], [-.68, 'turn']]) {
    const tiles = [];
    for (const [i, id] of ids.entries()) {
      const data = await h.ev(([id, angle]) => {
        const { dir, gfx } = window.__wy;
        const { scene, camera } = dir.doll;
        const h = new dir.hero.constructor(dir.chars, id, dir.chars.have(id));
        scene.add(h.body.root);
        h.body.root.rotation.y = angle;
        h.body.root.updateMatrixWorld(true);
        const eye = side => h.body.by.get('eye_' + side).getWorldPosition(camera.position.clone());
        const p = eye('l').lerp(eye('r'), .5);
        camera.clearViewOffset();
        camera.position.set(p.x * .5, p.y + .02, p.z + .76);
        camera.lookAt(p.x * .5, p.y, p.z);
        camera.updateProjectionMatrix();
        gfx.render({ scene, camera, mood: { lift: [.004, .003, 0], gain: [1.02, 1, .97], exp: 1.02, sat: 1 } });
        const frame = gfx.renderer.domElement.toDataURL('image/png').split(',')[1];
        h.dispose();
        return frame;
      }, [id, angle]);
      const input = Buffer.from(data, 'base64');
      writeFileSync(join(out, id + '-' + name + '.png'), input);
      tiles.push({ input, left: i % 4 * size, top: Math.floor(i / 4) * size });
    }
    await sharp({ create: { width: size * 4, height: size * 6, channels: 3, background: '#e7dfc8' } })
      .composite(tiles).webp({ quality: 94 }).toFile(join(out, name + '.webp'));
  }
  const old = process.argv[3];
  if (old) {
    const pairs = ['hero', 'gu', 'lu', 'shiliu', 'innkeeper', 'zaopo'];
    const tiles = pairs.flatMap((id, i) => [old, out].map((dir, j) => ({
      input: join(dir, id + '-front.png'), left: (i % 2 * 2 + j) * size, top: Math.floor(i / 2) * size,
    })));
    await sharp({ create: { width: size * 4, height: size * 3, channels: 3, background: '#e7dfc8' } })
      .composite(tiles).webp({ quality: 94 }).toFile(join(out, 'compare.webp'));
  }
  if (b.errors.length) process.exitCode = 1;
  console.log(ids);
} finally { await b.browser.close(); srv.stop(); }
