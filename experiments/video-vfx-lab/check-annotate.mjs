// Exercise a local demo only. No file is sent to a server.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {resolve, join} from 'node:path';
import {readFile} from 'node:fs/promises';

if (!process.argv[2]) throw Error('Usage: node check-annotate.mjs DEMO_RUN');
const dir = resolve(process.argv[2]);
const browser = await chromium.launch({
  ...(process.env.CHROME_BIN ? {executablePath: process.env.CHROME_BIN} : {channel: 'chrome'}),
  args: ['--disable-background-networking', '--disable-sync', '--disable-extensions']
});
try {
  const page = await browser.newPage({acceptDownloads: true, offline: true});
  page.setDefaultTimeout(8000);
  await page.goto(new URL('./annotate.html', import.meta.url).href);
  await page.setInputFiles('#source', join(dir,'source.mp4'));
  const settled = () => page.waitForFunction(() => {
    const v = document.querySelector('video');
    return v.readyState >= 2 && !v.seeking && !document.querySelector('#play').disabled;
  });
  await settled();
  assert.equal(await page.inputValue('#total'), '72');
  await page.setInputFiles('#json', join(dir,'cues.json'));
  await page.waitForFunction(() => document.querySelector('#keys').children.length > 0);
  await settled();
  const read = async () => {
    const result = page.waitForEvent('download');
    await page.click('#save');
    return JSON.parse(await readFile(await (await result).path(), 'utf8'));
  };
  const original = await read();
  const n = original.tracks[0].length;
  assert.equal(n, 25);
  await page.click('[data-step="1"]');
  await settled();
  const canvas = page.locator('#screen');
  const box = await canvas.boundingBox();
  for (const [x,y] of [[.45,.56],[.75,.34]]) {
    await canvas.click({position: {x:x * box.width, y:y * box.height}});
  }
  const added = await read();
  assert.equal(added.tracks[0].length, n+1);
  assert.equal(added.tracks[0][1].frame, 1);
  await page.click('#undo');
  assert.deepEqual(await read(), original);
  await page.click('#redo');
  assert.deepEqual(await read(), added);
  if (process.argv[3]) await page.screenshot({path:process.argv[3], fullPage:true});
  console.log('Local cue import, seek, clicks, export, undo and redo OK');
} finally {
  await browser.close();
}
