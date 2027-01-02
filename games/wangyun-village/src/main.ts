// 進入點：載入、主迴圈、畫質。網址帶 ?view 時改開場景檢視器（tools/shoot.mjs 用）；帶 ?test 時把物件掛到 window 供自動通關使用。
import { DATA } from './data/index.ts';
import { GameAudio } from './audio.ts';
import { Game } from './game.ts';
import { Assets } from './render/assets.ts';
import { Director } from './render/director.ts';
import { Doll } from './render/doll.ts';
import { Gfx } from './render/gfx.ts';
import { titleCast } from './render/shots.ts';
import { Sky } from './render/sky.ts';
import { npcPose } from './sim/schedule.ts';
import { Ui } from './ui/ui.ts';

const q = new URLSearchParams(location.search);
async function start() {
  const ui = new Ui(DATA), cv = document.getElementById('view') as HTMLCanvasElement; let gfx: Gfx; try { gfx = new Gfx(cv); } catch { ui.fail('這個瀏覽器開不了 WebGL 2。請更新瀏覽器，或開啟硬體加速。'); return; }
  gfx.sky = new Sky(gfx.renderer, gfx.scene); const assets = new Assets(gfx.renderer), dir = new Director(gfx, assets, DATA), audio = new GameAudio(), game = new Game(DATA, dir, ui, audio, cv); ui.attach(game); audio.volumes(game.opt); const coarse = matchMedia('(pointer: coarse)').matches; game.guess = coarse ? 'mid' : 'high'; const tier = q.get('tier') as 'low' | 'mid' | 'high' | null; if (tier) { game.opt.tier = tier; game.freezeTier(); } gfx.setTier(game.opt.tier === 'auto' ? game.guess : game.opt.tier);
  // 以畫布真正占到的大小為準：內嵌預覽、手機收合網址列時，視窗尺寸會跟畫布對不上，畫面就只填滿一部分。這種變動在一格的最後才通知，那一格已經畫完，要當場補畫一次，不然會閃一下黑
  let redraw = () => {}; const fit = () => gfx.resize(cv.clientWidth || innerWidth, cv.clientHeight || innerHeight); fit(); addEventListener('resize', fit); new ResizeObserver(() => { if (fit()) redraw(); }).observe(cv);
  audio.onBlocked = () => ui.toast('聲音未啟動，請點一下畫面或按鍵', 'warn');
  for (const e of ['pointerdown', 'pointerup', 'keydown', 'touchend', 'click']) {
    addEventListener(e, () => audio.unlock(), { capture: true, passive: true });
  }
  addEventListener('contextmenu', e => e.preventDefault());
  // 先等牌匾與地圖用字。離線缺字型時仍能以系統字型遊玩。
  const font = document.fonts.load('16px "Wangyun Song"', '望雲村').catch(() => []);
  await dir.load(titleCast(DATA, game.core.state), k => ui.progress(0.08 + k * 0.82)); await Promise.race([font, new Promise(resolve => setTimeout(resolve, 1500))]); await dir.dress(game.core); dir.doll = new Doll(gfx); const up = game.title(); game.tick(0.001); await dir.warm(game.core, up); ui.progress(1); gfx.render(); let last = performance.now(); const step = (now: number) => { const dt = Math.min(0.1, Math.max(0.001, (now - last) / 1000)); last = now; game.frame(now); draw(dt); }; const draw = (dt: number) => { if (dir.dollOn) { dir.doll!.sync(game.core, dir.chars); dir.doll!.render(dt); } else gfx.render(); }; redraw = () => { if (!manual) draw(0); };
  let manual = q.has('test') && q.has('manual'); const loop = (now: number) => { if (!manual) step(now); requestAnimationFrame(loop); }; requestAnimationFrame(loop); document.addEventListener('visibilitychange', () => { if (document.hidden) { audio.suspend(true); if (game.mode === 'play') game.open('gear'); } else audio.suspend(false); });
  if (q.has('test')) { game.freezeTier(); (window as never as Record<string, unknown>).__wy = { game, dir, gfx, ui, audio, pose: (id: string) => npcPose(DATA, id, game.core.state), manual(on: boolean) { manual = on; last = performance.now(); }, step(dt: number, n = 1, render = true) { for (let i = 0; i < n; i++) game.tick(dt); if (render) draw(dt); } }; }
}
if (q.has('view')) { document.getElementById('ui')!.remove(); document.getElementById('view')!.remove(); void import('./viewer.ts'); } else void start().catch(e => { console.error(e); const t = document.querySelector('.boot .tip'); if (t) t.textContent = '載入失敗，請重新整理。' + String((e as Error).message ?? e); });
