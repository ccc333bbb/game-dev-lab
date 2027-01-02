// Test only a throwaway local origin and browser context. Never read a player's storage.
import assert from 'node:assert/strict';
import { open, serve, stage } from './browser.mjs';

delete process.env.URL;
const server = await serve();
let view;
try {
  view = await open();
  const { page } = view;
  const s = await stage(page, server.url);
  const raw = await s.ev(() => {
    const { game, ui } = window.__wy;
    game.save(1);
    const bad = game.core.save();
    bad.meta.rules = 999;
    bad.meta.savedAt = Date.now() + 1000;
    const raw = JSON.stringify(bad);
    localStorage.setItem('wangyun.save.0', raw);
    ui.title(true);
    return raw;
  });
  const press = name => page.getByRole('button', { name }).click({ timeout: 6000 });
  await press(/續\s*行/);
  await page.locator('.toast.warn').filter({ hasText: '999' }).waitFor({ timeout: 6000 });
  await page.waitForFunction(() => !window.__wy.ui.leaving);
  // CSS may still be interpolating the very last frame after the UI timer fired.
  await page.locator('.fade').evaluate(async el => {
    await Promise.all(el.getAnimations().map(a => a.finished));
  });
  const state = await s.ev(() => ({
    fade: getComputedStyle(document.querySelector('.fade')).opacity,
    titles: document.querySelectorAll('.title nav').length,
  }));
  console.log('rejected latest', state);
  assert.deepEqual(state, { fade: '0', titles: 1 });
  await press('讀取存檔');
  await page.getByRole('button', { name: '翻開' }).nth(1).click({ timeout: 6000 });
  await page.waitForFunction(() => window.__wy.game.mode === 'play' && window.__wy.game.slot === 1);
  await s.wait(650);
  await s.ev(() => window.__wy.game.down()); // enter the normal defeat screen without simulating a fight
  await press('回到上次歇腳');
  assert.equal(await s.ev(() => window.__wy.game.mode), 'dead');
  assert.equal(await s.ev(() => localStorage.getItem('wangyun.save.0')), raw);
  await press('從就近處醒來');
  await page.waitForFunction(() => window.__wy.game.mode === 'play' && window.__wy.game.core.state.deaths === 1);
  assert.deepEqual(view.errors, []);
  console.log('OK: title restored, manual slot loaded, invalid auto slot preserved on failure, revival available');
} finally {
  await view?.browser.close();
  server.stop();
}
