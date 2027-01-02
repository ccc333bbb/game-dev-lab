// Compile only the isolated book. The real public directory supplies model checks, never a deploy tree.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { build, preview } from 'vite';
import { yamlData } from './yaml-data.ts';
import { serve, open } from './browser.mjs';

const root = resolve('tests/fixtures/harbor');
const outDir = mkdtempSync(join(tmpdir(), 'wy-harbor-'));
const config = {
  root, configFile: false, publicDir: false, base: './',
  plugins: [yamlData(root, resolve('public'))],
  build: { outDir, emptyOutDir: false, target: 'es2022' },
};

try {
  await build(config);
  if (process.argv[2] === '--check') {
    delete process.env.URL;
    process.env.DIST = outDir;
    const server = await serve();
    try {
      await check(server.url, process.argv[3]);
    } finally { server.stop(); }
  } else {
    // Stable origin for this book's localStorage.
    const server = await preview({ ...config, preview: { host: '127.0.0.1', port: 4196, strictPort: true } });
    server.printUrls();
    await new Promise(done => {
      process.once('SIGINT', done);
      process.once('SIGTERM', done);
    });
    await server.close();
  }
} finally { rmSync(outDir, { recursive: true, force: true }); }

async function check(url, shots) {
  const { page, browser, errors } = await open({ width: 390, height: 844, touch: true });
  page.setDefaultTimeout(5000);
  const tap = async (...names) => {
    for (const name of names) await page.getByRole('button', { name, exact: true }).tap();
  };
  const see = async text => page.getByText(text, { exact: false }).first().waitFor({ state: 'visible' });
  const capture = async name => {
    assert.equal(await page.evaluate(() => document.body.scrollWidth <= window.innerWidth), true);
    if (!shots) return;
    mkdirSync(shots, { recursive: true });
    await page.screenshot({ path: join(shots, name + '.png'), fullPage: true });
  };
  try {
    await page.goto(url);
    await see('晏回');
    await capture('quay');
    await tap('問鐘婆', '繼續', '先不接', '拾取沖上岸的木牌', '問厲七娘', '買補給', '買梅湯 · 9 文', '收起貨單');
    await tap('問厲七娘', '打聽浮子', '我去找', '往斷纜礁', '迎戰斷鏈獒');
    await capture('fight');
    await tap('逆捲潮', '重斬');
    await see('受傷');
    await tap('逆捲潮');
    await tap('問杜柁', '渡口那張竹筏呢', '我去斷樁', '拾取網上的紅浮子', '往七尺渡');
    await tap('迎戰繫纜樁', '重斬', '問厲七娘', '歸還浮子', '繼續');
    await see('竹筏已入水');
    await see('七娘把浮子');
    await tap('問鐘婆', '繼續', '接令，去查船上有沒有人', '存檔');
    await page.reload();
    await tap('讀檔', '問鐘婆', '繼續');
    await capture('gate');
    await tap('落閘保田');
    await see('五雙筷子');
    await tap('讀檔', '問鐘婆', '繼續', '開閘救船');
    await see('紅漆浮子');
    await see('終卷 · 鹽花');
    await capture('end');
    assert.deepEqual(await page.evaluate(() => Object.keys(localStorage)), ['short-rpg:harbor']);
    assert.deepEqual(errors, []);
    console.log('借潮 390×844 · 3 人、2 圖、2 支線、購物、戰鬥、重載後讀檔、雙結局通過');
  } finally { await browser.close(); }
}
