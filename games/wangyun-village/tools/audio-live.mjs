// 用正式版的音訊入口和瀏覽器預設播放政策，旁聽實際送往喇叭的訊號。
// npm run build && node tools/audio-live.mjs
import assert from 'node:assert/strict';
import { open, serve } from './browser.mjs';

const srv = await serve(), { browser, page, errors } = await open({ width: 480, height: 320, touch: true });
try {
  await page.addInitScript(() => {
    const connect = AudioNode.prototype.connect;
    AudioNode.prototype.connect = function (to, ...args) {
      if (to === this.context.destination) {
        window.meter = this.context.createAnalyser();
        window.meter.fftSize = 4096;
        connect.call(this, window.meter);
      }
      return connect.call(this, to, ...args);
    };
  });
  await page.goto(srv.url + '/?test&tier=low');
  await page.waitForFunction(() => window.__wy?.game.mode === 'title');
  await page.evaluate(() => window.__wy.manual(true));
  assert.equal(await page.evaluate(() => !!window.meter), false);
  await page.touchscreen.tap(430, 50);
  // 軟體算圖時一格可能等很久，音訊狀態獨立於畫面更新。
  const waitForState = state => page.waitForFunction(s => window.meter?.context.state === s, state, { polling: 40, timeout: 5000 });
  await waitForState('running');
  const measure = async (name, master, music, sfx, hit = false) => {
    const peak = await page.evaluate(async ({ master, music, sfx, hit }) => {
      const w = window.__wy, a = w.audio;
      a.volumes({ ...w.game.opt, master, music, sfx });
      let highest = 0;
      const buf = new Float32Array(window.meter.fftSize);
      // 混響長 2.4 秒，關閉分軌時等舊音散盡再打。
      if (!music && !sfx) await new Promise(r => setTimeout(r, 2400));
      for (let i = 0; i < 45; i++) {
        w.step(1 / 30, 1, false);
        if (i === 32 && hit) a.battle([{ type: 'hit', id: 'f', by: 'player', move: 'heavy', heavy: true }], { find: () => ({ kind: 'blade' }) });
        await new Promise(r => setTimeout(r, 33));
        if (i >= 30) {
          window.meter.getFloatTimeDomainData(buf);
          for (const x of buf) highest = Math.max(highest, Math.abs(x));
        }
      }
      return highest;
    }, { master, music, sfx, hit });
    console.log(name, peak.toFixed(5));
    return peak;
  };
  assert.ok(await measure('觸控開聲・標題配樂', 0.8, 0.6, 0) > 0.001);
  await page.evaluate(() => window.__wy.audio.suspend(true));
  await waitForState('suspended');
  await page.keyboard.press('ArrowDown');
  await waitForState('running');
  assert.ok(await measure('鍵盤恢復・風聲', 0.8, 0, 0.8) > 0.001);
  assert.ok(await measure('重劈命中', 0.8, 0, 0.8, true) > 0.1);
  assert.ok(await measure('總音量關閉仍出招', 0, 0.6, 0.8, true) < 0.0001);
  assert.ok(await measure('配樂、音效分別關閉', 0.8, 0, 0, true) < 0.0001);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  srv.stop();
}
