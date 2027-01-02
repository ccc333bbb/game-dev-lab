// Build the isolated YAML with production plugins. KeyE must resolve the real target.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { build } from 'vite';
import { worldReview } from '../tests/fixtures/world-review.ts';
import { serve, open, stage } from './browser.mjs';
import { packModels } from './pack-models.ts';
import { yamlData } from './yaml-data.ts';

const tmp = mkdtempSync(join(tmpdir(), 'wy-world-'));
const shots = resolve(process.argv[2] ?? 'shots/world');
mkdirSync(shots, { recursive: true });
delete process.env.URL;
process.env.DIST = join(tmp, 'dist');
let server, view;
try {
  await build({
    configFile: false, base: './', logLevel: 'error',
    build: { outDir: process.env.DIST, target: 'es2022' },
    plugins: [packModels(resolve('public')), yamlData(worldReview(tmp), resolve('public'))],
  });
  server = await serve();
  view = await open({ width: 1060, height: 680 });
  const { page } = view, removed = [];
  page.on('request', req => {
    if (/\/chars\/(smith|innkeeper)\.glb/.test(req.url())) removed.push(req.url());
  });
  const s = await stage(page, server.url);
  await s.ev(() => window.__wy.game.setOption('speech', false)); // new lines have no recordings
  await s.fresh();
  const capture = async name => {
    await s.step(4, 1 / 30, true);
    await sharp(await page.screenshot()).webp({ quality: 86 }).toFile(join(shots, name + '.webp'));
  };
  async function interact(target, next) {
    await s.step(12);
    const chosen = await s.ev(() => window.__wy.game.target?.id);
    assert.equal(chosen, target);
    await page.keyboard.press('KeyE');
    await s.step(5);
    if (next) {
      await page.waitForFunction(z => {
        const g = window.__wy.game;
        return g.core.state.zone === z && g.mode === 'play' && g.dir.view?.id === z;
      }, next, { timeout: 20000 });
      await s.wait(750);
    } else {
      await s.step(42);
      assert.equal(await s.ev(() => window.__wy.game.talkNpc), target);
    }
  }
  // Advance via the command log, even when moving the clock in a test.
  const until = t => s.ev(minutes => {
    const c = window.__wy.game.core;
    c.dispatch({ type: 'time', m: (minutes - c.state.clock % 1440 + 1440) % 1440 });
  }, t);
  await until(9 * 60 + 45);
  await s.put(12.5, 4, 0);
  await interact('d_stitch', 'stitch');
  await s.ev(() => window.__wy.game.dir.ensure(['weaver','junior','mei']));
  await s.step(75);
  const residents = () => s.ev(() => ['weaver','junior','mei'].map(id => {
    const n = window.__wy.game.dir.npcs.get(id);
    return [id, n?.seen, n?.h.id, n?.pose.act, n?.h.lib.bones.length];
  }));
  const rain = await residents();
  console.log('rain', rain);
  assert.deepEqual(rain.map(a => a.slice(0, 4)), [
    ['weaver', true, 'girl', 'loom'], ['junior', true, 'douzi', 'study'], ['mei', true, 'shiliu', 'sort'],
  ]);
  assert.ok(rain.every(a => a[4] > 0));
  assert.ok(await s.ev(() => window.__wy.dir.rain > 0));
  await s.wait(2500); // wait for the opening quest toast to fade
  await capture('stitch');
  assert.ok(await s.ev(() => {
    const c = window.__wy.game.core;
    return c.constructor.replay(c.data, c.save()).ok;
  }));
  assert.ok(await s.ev(() => window.__wy.game.save(1)));
  await s.face('weaver');
  await interact('weaver');
  await capture('weaver');
  await s.endTalk();
  await until(21 * 60);
  await s.step(72);
  const night = await residents();
  console.log('night', night);
  assert.deepEqual(night.map(a => a[3]), ['idle','idle','idle']);
  await s.put(0, 3.4, 0);
  await interact('hem', 'village');
  assert.ok(await s.ev(() => window.__wy.game.load(1)));
  await s.step(5);
  assert.equal(await s.ev(() => window.__wy.dir.view.id), 'stitch');
  assert.deepEqual(await residents(), rain);

  await until(6 * 60);
  await s.goto('inn1', 'door');
  await s.ev(() => window.__wy.game.dir.ensure(['scholar']));
  await s.step(30);
  await s.face('scholar');
  await interact('scholar');
  assert.equal(await s.ev(() => window.__wy.game.runner.nodeId), 'debt');
  await capture('scribe');
  assert.deepEqual(removed, []);
  assert.deepEqual(view.errors, []);
  console.log('OK: doors, rain/night, save/load, weaver, scribe, removed models not requested');
} finally {
  await view?.browser.close();
  server?.stop();
  rmSync(tmp, { recursive: true });
}
