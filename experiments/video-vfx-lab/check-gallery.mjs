// Serve a frozen copy of the seven preview assets on a temporary loopback port.
import assert from 'node:assert/strict';
import {readFile, mkdir} from 'node:fs/promises';
import {resolve, join} from 'node:path';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {lstat} from 'node:fs/promises';
import worker from '../../scripts/cf-temporary/worker.mjs';
import {chromium} from 'playwright-core';

const [folder, snapshots] = process.argv.slice(2);
if (!folder) throw Error('Usage: node check-gallery.mjs RUN/site [NEW_SCREENSHOT_DIR]');
const dir = resolve(folder);
if (snapshots) await mkdir(snapshots, {mode: 0o700});
const assets = new Map();
for (const name of ['index.html', ...['room','triptych','eclipse'].flatMap(id => [id + '.mp4', id + '.jpg'])]) {
  const path = join(dir,name);
  const stat = await lstat(path);
  assert(stat.isFile() && stat.size <= 5*1024*1024);
  assets.set('/'+name, await readFile(path));
}
const env = {ASSETS:{async fetch(req) {
  const path = new URL(req.url).pathname;
  if (!assets.has(path)) return new Response(null,{status:404});
  const mime = path.endsWith('.jpg') ? 'image/jpeg' : path.endsWith('.html') ? 'text/html' : 'video/mp4';
  return new Response(assets.get(path),{headers:{'Content-Type':mime}});
}}};
const server = createServer(async (req,res) => {
  const reply = await worker.fetch(new Request(new URL(req.url,target),
    {method:req.method,headers:req.headers}),env);
  res.writeHead(reply.status,Object.fromEntries(reply.headers));
  res.end(Buffer.from(await reply.arrayBuffer()));
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
server.unref();
const target = 'http://127.0.0.1:'+server.address().port+'/';
const browser = await chromium.launch({
  ...(process.env.CHROME_BIN ? {executablePath: process.env.CHROME_BIN} : {channel: 'chrome'}),
  args: ['--disable-background-networking', '--disable-sync', '--disable-extensions']
});
try {
  for (const [width, height] of [[390,844], [1440,900]]) {
    const page = await browser.newPage({
      viewport: {width, height}, isMobile: width < 500, hasTouch: width < 500,
      acceptDownloads: true, serviceWorkers: 'block'
    });
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => route.request().url().startsWith(target) ? route.continue() : route.abort());
    await page.goto(target);
    for (const id of ['eclipse', 'room', 'triptych']) {
      if (id !== 'eclipse') await page.locator('[data-item="' + id + '"]').click();
      await page.waitForFunction(name => {
        const p = document.querySelector('video');
        return p?.readyState >= 1 && p.currentSrc.endsWith('/' + name + '.mp4');
      }, id);
      if (snapshots) {
        await page.screenshot({fullPage: true, path: join(snapshots, width + '-' + id + '.jpg')});
      }
      if (id === 'eclipse') await page.locator('#start').click();
      await page.waitForFunction(() => !document.querySelector('video').paused);
      const seconds = await page.evaluate(() => {
        const p = document.querySelector('video');
        p.currentTime = p.duration * .42;
        return p.duration;
      });
      await page.waitForFunction(s => {
        const p = document.querySelector('video');
        return !p.seeking && !p.error && p.currentTime > s * .45;
      }, seconds);
      const actual = await page.evaluate(() => {
        const p = document.querySelector('video');
        p.pause();
        return [p.videoWidth, p.videoHeight, document.documentElement.scrollWidth];
      });
      assert(actual[0] > 0 && actual[1] > 0 && actual[2] <= width);
      const downloadEvent = page.waitForEvent('download');
      await page.locator('#save').click();
      const download = await downloadEvent;
      const equal = (await readFile(await download.path())).equals(await readFile(join(dir, id + '.mp4')));
      assert(equal, 'Download does not match the selected video');
      console.log(width, id, actual[0], actual[1], 'play / seek / download OK');
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  server.close();
  await browser.close();
}
