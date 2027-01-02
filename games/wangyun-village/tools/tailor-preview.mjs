// Disposable browser fixture. Never serve an existing URL or write production dist.
import { mkdtempSync, rmSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import assert from 'node:assert/strict';
import { build } from 'vite';
import { open, serve, stage } from './browser.mjs';
import { loadGameData } from './yaml-data.ts';
import { packModels } from './pack-models.ts';
import { tailor } from '../tests/fixtures/tailor.ts';

const out = mkdtempSync(join(tmpdir(), 'wy-test-'));
const shots = resolve(process.argv[2] || join(tmpdir(), 'wy-tailor-shots'));
mkdirSync(shots, { recursive: true });
delete process.env.URL;
process.env.DIST = out;
let server, browser;
try {
  const production = loadGameData('data');
  for (const [name, data, ids] of [
    ['original', production, ['smith','achui']],
    ['tailor', tailor(production), ['tailor','seven','yan']],
  ]) {
    await build({ configFile: false, base: './', logLevel: 'error', build: { outDir: out, emptyOutDir: true, target: 'es2022' },
      plugins: [packModels(resolve('public')), {
        name: 'fixture',
        resolveId: id => id === 'virtual:game-data' ? '\0fixture' : undefined,
        load: id => id === '\0fixture' ? 'export default ' + JSON.stringify(data) : undefined,
      }] });
    server = await serve();
    const view = await open({ width: 1060, height: 680 });
    browser = view.browser;
    const s = await stage(view.page, server.url);
    await s.fresh();
    await s.clock('12:45');
    await s.goto('smithy', 'door');
    await s.ev(ids => window.__wy.game.dir.ensure(ids), ids);
    await s.put(0, 2.8, Math.PI);
    await s.step(70);
    await s.shot(join(shots, name + '.png'));
    const cast = await s.ev(ids => ids.map(id => {
      const n = window.__wy.game.dir.npcs.get(id);
      return [id, n?.seen, n?.h.id, n?.pose.act];
    }), ids);
    console.log(name, cast);
    for (const [id, seen, model] of cast) {
      assert.ok(seen, id);
      assert.equal(model, data.bindings.actors[id].model);
    }
    if (name === 'tailor') {
      for (const id of ids) {
        await s.talk(id);
        assert.equal(await s.ev(() => window.__wy.game.mode), 'talk');
        await s.endTalk();
        await s.step(5);
      }
      await s.clock('21:00');
      await s.step(60);
      await s.shot(join(shots, name + '-night.png'));
    }
    assert.deepEqual(view.errors, []);
    await browser.close(); server.stop();
    browser = server = undefined;
  }
  console.log('OK', shots);
} finally {
  await browser?.close(); server?.stop();
  rmSync(out, { recursive: true, force: true });
}
