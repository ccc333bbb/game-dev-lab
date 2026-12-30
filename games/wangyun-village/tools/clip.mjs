// 逐格錄影：固定步長推進、每格截圖，再用 ffmpeg 合成，畫面與速度不受錄製機器快慢影響。
//   npm run build && node tools/clip.mjs [片段名稱…] [--out 檔名.mp4] [--fps 24]
import { spawn } from 'node:child_process';
import { open, serve, stage } from './browser.mjs';

const av = process.argv.slice(2), opt = (k, d) => { const i = av.indexOf('--' + k); return i < 0 ? d : av.splice(i, 2)[1]; }; const out = opt('out', 'clip.mp4'), fps = Number(opt('fps', '24')), W = 1280, H = 720, tier = opt('tier', 'high');
const srv = await serve(), b = await open({ width: W, height: H }), h = await stage(b.page, srv.url, tier), page = b.page, key = page.keyboard;
const ff = spawn(process.env.FFMPEG ?? 'ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '21', '-preset', 'medium', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const yaw = d => h.ev(d => { window.__wy.game.dir.rig.yaw += d; }, d);
const roll = async (sec, each) => { const n = Math.round(sec * fps); for (let i = 0; i < n; i++) { await each?.(i, n); await h.step(1, 1 / fps, true); const j = await page.screenshot({ type: 'jpeg', quality: 92 }); if (!ff.stdin.write(j)) await new Promise(r => ff.stdin.once('drain', r)); } };
const press = k => h.ev(k => window.__wy.game.input.press(k), k), at = (i, t) => i === Math.round(t * fps);
const SCENES = {
  plaza: async () => { await h.clock('06:20'); await h.goto('village', 'plaza'); await h.put(1.5, 12.5, Math.PI); await h.step(40); await key.down('KeyW'); await roll(5.5, () => yaw(0.004)); await key.up('KeyW'); },
  talk: async () => { await h.clock('09:30'); await h.goto('village', 'plaza'); await h.step(40); await h.face('girl'); await h.step(20); await h.talk('girl'); await roll(3); await h.endTalk(); await h.step(6); },
  inn: async () => { await h.clock('20:20'); await h.goto('inn1', 'door'); await h.step(50); await key.down('ShiftLeft'); await key.down('KeyW'); await roll(4, () => yaw(-0.006)); await key.up('KeyW'); await key.up('ShiftLeft'); },
  gear: async () => { await h.ev(() => window.__wy.game.open('gear')); await h.wait(700); await h.step(20); await roll(2.5); await h.ev(() => window.__wy.game.close()); },
  fight: async () => { await h.ev(() => { const s = window.__wy.game.core.state; Object.assign(s.skills, { tingxi: 1, liaoyuan: 1, jingzhe: 1 }); s.level = 3; s.mp = 74; }); await h.clock('09:00'); await h.goto('trail', 'village'); await h.put(8, 7.6, 0, Math.PI); await h.step(34); await press('lock'); const plan = [[0.3, 'light'], [0.7, 'light'], [1.1, 'light'], [1.5, 'light'], [2.6, 'dodge'], [3.3, 'heavy'], [4.4, 'tingxi'], [6.0, 'liuguang'], [7.0, 'liaoyuan'], [8.8, 'jingzhe']]; await h.ev(() => { for (const f of window.__wy.game.battle.foes) if (f.kind === 'blade') f.hp = f.maxHp = f.maxHp * 2; }); await roll(10.5, async i => { for (const [t, a] of plan) if (at(i, t)) { if (['tingxi', 'liuguang', 'liaoyuan', 'jingzhe'].includes(a)) await h.ev(a => { const g = window.__wy.game; g.core.state.activeSkill = a; g.core.state.mp = 80; g.battle.cooldowns = {}; g.input.press('skill'); }, a); else await press(a); } }); },
  night: async () => { await h.clock('20:40'); await h.goto('village', 'plaza'); await h.step(60); await key.down('ShiftLeft'); await key.down('KeyW'); await roll(4, () => yaw(0.005)); await key.up('KeyW'); await key.up('ShiftLeft'); },
  rain: async () => { await h.clock('14:30'); await h.goto('village', 'plaza'); await h.put(1.5, 12.5, Math.PI); await h.step(60); await key.down('KeyW'); await roll(4, () => yaw(0.004)); await key.up('KeyW'); },
  boss: async () => { await h.ev(() => { const s = window.__wy.game.core.state; s.quests.main = 'tomb'; s.level = 5; s.vars.global.boss_ready = true; s.vars.global.boss_active = true; }); await h.clock('17:40'); await h.goto('arena', 'gate'); await h.put(0, 3, Math.PI); await h.step(20); await press('lock'); await roll(9, async i => { if (i % Math.round(fps * 1.3) === 4) await press('dodge'); if (i % Math.round(fps * 1.3) === 16) await press('light'); await h.ev(() => { const g = window.__wy.game; g.core.state.hp = g.core.stats.hp; }); }); },
};
const want = av.length ? av : ['plaza', 'talk', 'inn', 'gear', 'fight', 'night']; await h.fresh(); await h.ev(() => { const g = window.__wy.game; for (const k of ['move', 'look', 'talk', 'fight', 'skill', 'lock', 'guard', 'gear']) g.tut.add(k); g.teach = () => {}; }); await h.step(30); /* 錄影不要教學紙條 */
for (const n of want) { console.log(n); try { await SCENES[n](); } catch (e) { console.log('✗', n, e.message.slice(0, 300)); process.exitCode = 1; } }
ff.stdin.end(); await new Promise(r => ff.on('close', r)); await b.browser.close(); srv.stop(); process.exit();
