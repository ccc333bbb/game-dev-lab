// 開瀏覽器跑建置後的遊戲。Playwright 不列為相依：本機有就用，沒有會印出安裝指令。
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url)), require = createRequire(import.meta.url);
function playwright() { for (const n of ['playwright', 'playwright-core', '@playwright/test']) try { return require(n); } catch { /* 試下一個 */ } console.error('需要 Playwright：npm i --no-save playwright && npx playwright install chromium'); process.exit(2); }
/** 有 URL 環境變數就用它，否則以 vite preview 開 dist/（先 npm run build）。 */
export async function serve() {
  if (process.env.URL) return { url: process.env.URL.replace(/\/$/, ''), stop() {} }; if (!existsSync(root + 'dist/index.html')) { console.error('先執行 npm run build'); process.exit(2); }
  const port = 4300 + Math.floor(Math.random() * 600), p = spawn(process.execPath, [root + 'node_modules/vite/bin/vite.js', 'preview', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { cwd: root, stdio: ['ignore', 'ignore', 'inherit'] }), url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 60 && p.exitCode === null; i++) { try { if ((await fetch(url)).ok) return { url, stop: () => p.kill() }; } catch { /* 還沒起來 */ } await new Promise(r => setTimeout(r, 250)); } p.kill(); throw new Error('預覽伺服器沒有啟動（若已有一個在跑，關掉它，或用 URL=http://… 指過去）');
}
export async function open({ width = 1280, height = 720, touch = false, scale = 1, video } = {}) {
  const { chromium } = playwright(), exe = process.env.CHROMIUM ?? (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined); const gpu = process.env.GPU === '1' ? [] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
  const browser = await chromium.launch({ args: [...gpu, '--autoplay-policy=no-user-gesture-required'], ...(exe && !existsSync(exe + '/chrome-linux') ? { executablePath: exe } : {}) }), context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch, deviceScaleFactor: scale, ...(video ? { recordVideo: { dir: video, size: { width, height } } } : {}) }), page = await context.newPage(); page.setDefaultTimeout(240000);
  const errors = [], seen = new Set(); const add = t => { const k = t.slice(0, 160); if (!seen.has(k)) { seen.add(k); errors.push(t.slice(0, 900)); console.log('  ✗', t.slice(0, 400)); } }; page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && /THREE|WebGL: INVALID/.test(m.text()))) add(m.text()); }); page.on('pageerror', e => add('頁面錯誤：' + e.message + '\n' + (e.stack ?? '').slice(0, 500))); return { browser, context, page, errors };
}
/** 進到遊戲並提供擺位、步進、截圖等工具（截圖工具與開發時檢查共用；通關驗證不使用擺位）。 */
export async function stage(page, url, tier = 'high') {
  await page.goto(`${url}/?test&tier=${tier}`); await page.waitForFunction(() => window.__wy?.game.mode === 'title'); const ev = (f, a) => page.evaluate(f, a);
  const step = (n = 1, dt = 1 / 30, render = false) => ev(([n, dt, r]) => { window.__wy.manual(true); window.__wy.step(dt, n, r); }, [n, dt, render]);
  return { ev, step, wait: ms => page.waitForTimeout(ms), shot: async (path, n = 3) => { await step(n, 1 / 30, true); await page.screenshot({ path }); return ev(() => ({ ...window.__wy.gfx.stats })); },
    fresh: async () => { await ev(async () => { const w = window.__wy, g = w.game; w.manual(true); w.ui.title(false); await g.newGame(); for (let i = 0; i < 60 && g.mode !== 'play'; i++) { g.nextPage?.(); w.step(1 / 30, 1, false); await new Promise(r => setTimeout(r, 250)); } }); await page.waitForTimeout(700); },
    goto: async (z, s) => { await ev(([z, s]) => window.__wy.game.go(z, s), [z, s]); await page.waitForTimeout(700); },
    clock: hhmm => ev(c => { window.__wy.game.core.state.clock = c; }, Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3))),
    put: (x, z, face, yaw = null) => ev(([x, z, face, yaw]) => { const g = window.__wy.game, p = g.battle.player; p.x = x; p.z = z; p.face = face; g.battle.sync(); g.dir.rig.yaw = yaw ?? face + Math.PI; g.dir.rig.cut(); }, [x, z, face, yaw]),
    /** 站到村民面前；正面被道具擋住就繞到旁邊能站的位置。 */
    face: async (id, d = 1.5) => { const ok = await ev(([w, d]) => { const g = window.__wy.game, n = g.dir.npcs.get(w), S = g.battle.space, p = g.battle.player; if (!n?.seen) return false; for (const a of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1, 3.1]) { const x = n.x + Math.sin(n.face + a) * d, z = n.z + Math.cos(n.face + a) * d, r = S.move(x, z, 0, 0, 0.36); if (!S.walkable(x, z) || Math.hypot(r.x - x, r.z - z) > 0.02 || S.raycast(n.x, n.z, x, z) < 1) continue; p.x = x; p.z = z; p.face = Math.atan2(n.x - x, n.z - z); g.battle.sync(); g.dir.rig.yaw = p.face + Math.PI; g.dir.rig.cut(); return true; } return false; }, [id, d]); if (!ok) throw new Error('不在場或站不進去：' + id); },
    talk: async (id, skip = 0) => { await ev(w => { const g = window.__wy.game; g.talk(g.data.npcs[w].dialogue ?? w, w); }, id); for (let i = 0; i < skip; i++) { await step(3); await page.waitForTimeout(150); await ev(() => window.__wy.ui.confirm()); } await step(45); }, endTalk: () => ev(() => { const g = window.__wy.game; if (g.mode === 'talk') g.endTalk(); if (g.mode === 'menu') g.close(); }) };
}
