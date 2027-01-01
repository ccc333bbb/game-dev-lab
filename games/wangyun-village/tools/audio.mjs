// 離線算出各情境的聲音，存成 wav 並量響度與削波，另畫頻譜圖。沒有人耳也能先抓出太吵、太小、破音、斷音。
//   npm run build && node tools/audio.mjs [情境…] [--out 目錄] [--sec 40]
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { open, serve } from './browser.mjs';

const av = process.argv.slice(2), opt = (k, d) => { const i = av.indexOf('--' + k); return i < 0 ? d : av.splice(i, 2)[1]; }; const out = opt('out', 'shots/audio'), sec = Number(opt('sec', '40')); mkdirSync(out, { recursive: true });
const base = { hour: 9, rain: 0, combat: false, boss: false, indoor: false, wind: 1, z: 0, yaw: 0, spots: [] };
const S = {
  title: { m: 'title', a: 'village', k: 'village' }, village: { m: 'village', a: 'village', k: 'village', walk: 'dirt' }, night: { m: 'village', a: 'village', k: 'village', hour: 21 }, rain: { m: 'village', a: 'village', k: 'village', hour: 15, rain: 1, walk: 'stone' }, inn: { m: 'village', a: 'inn', k: 'interior', hour: 19, indoor: true, walk: 'wood' },
  mason: { m: 'mason', a: 'village', k: 'mason', walk: 'stone', spots: [{ k: 'chisel', x: 6, z: 4 }] }, trail: { m: 'trail', a: 'trail', k: 'trail', walk: 'grass' }, fight: { m: 'trail', a: 'trail', k: 'trail', combat: true, hits: true }, arena: { m: 'boss', a: 'arena', k: 'arena', hour: 17.7 }, boss: { m: 'boss', a: 'arena', k: 'arena', hour: 17.7, combat: true, boss: true, hits: true }, ui: { m: 'none', a: 'none', k: 'interior', ui: true, indoor: true },
};
const srv = await serve(), b = await open({ width: 640, height: 360 }); await b.page.goto(`${srv.url}/?test&tier=low`); await b.page.waitForFunction(() => window.__wy?.game.mode === 'title'); await b.page.evaluate(() => window.__wy.manual(true)); const rows = [];
for (const n of av.length ? av : Object.keys(S)) {
  const b64 = await b.page.evaluate(async ({ s, sec }) => {
    const sr = 44100, off = new OfflineAudioContext(2, sr * sec, sr); Object.defineProperty(off, 'state', { get: () => 'running' }); const Real = window.AudioContext; window.AudioContext = function () { return off; };
    const live = window.__wy.game.audio, A = new live.constructor(); A.volumes({ ...window.__wy.game.opt, master: 1 }); A.scene(s.m, s.a, s.k); A.unlock(); window.AudioContext = Real; const dt = 0.05, pos = { x: 0, y: 0, z: s.z }; let step = 0, ev = 0;
    const tick = i => { A.update(dt, { ...s, pos }); if (s.walk && i > 60 && (step -= dt) <= 0) { step = 0.36; A.step(s.walk, true); } if (s.hits && i > 40 && (ev -= dt) <= 0) { ev = 0.5; const data = window.__wy.game.data, mv = Object.entries(data.moves).filter(([, m]) => m.sfx).map(([k]) => k), mock = { core: { data }, inCombat: true, find: id => (id === 'player' ? { team: 'player', kind: 'player' } : { team: 'foe', kind: 'blade', def: { boss: s.boss } }) }; const n = Math.floor(i / 10); const E = [{ type: 'start', id: 'f', move: mv[n % mv.length], startup: 24 }, { type: 'swing', id: 'player', move: mv[(n * 3) % mv.length] }, { type: 'hit', id: 'f', crit: n % 8 === 2 }, { type: 'block', id: 'player' }, { type: 'parry', id: 'player' }, { type: 'dodge', id: 'player' }, { type: 'break', id: 'f' }, { type: 'death', id: 'f', kind: 'blade' }][n % 8]; A.battle([E], mock); } if (s.ui && i % 14 === 0) A.ui(['tick', 'open', 'page', 'close', 'choose', 'coin', 'quest', 'level', 'equip', 'learn'][(i / 14) % 10]); };
    for (let i = 1; i * dt < sec; i++) void off.suspend(i * dt).then(() => { try { tick(i); } catch (e) { window.__ae = e.message; } void off.resume(); }); tick(0);
    const r = await off.startRendering(), L = r.getChannelData(0), R = r.getChannelData(1), o = new Int16Array(L.length * 2); let pk = 0; for (let i = 0; i < L.length; i++) { pk = Math.max(pk, Math.abs(L[i]), Math.abs(R[i])); o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
    const u = new Uint8Array(o.buffer); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return { d: btoa(t), pk, err: window.__ae };
  }, { s: { ...base, ...S[n] }, sec });
  const pcm = Buffer.from(b64.d, 'base64'), hd = Buffer.alloc(44); hd.write('RIFF', 0); hd.writeUInt32LE(36 + pcm.length, 4); hd.write('WAVEfmt ', 8); hd.writeUInt32LE(16, 16); hd.writeUInt16LE(1, 20); hd.writeUInt16LE(2, 22); hd.writeUInt32LE(44100, 24); hd.writeUInt32LE(176400, 28); hd.writeUInt16LE(4, 32); hd.writeUInt16LE(16, 34); hd.write('data', 36); hd.writeUInt32LE(pcm.length, 40); const f = `${out}/${n}.wav`; writeFileSync(f, Buffer.concat([hd, pcm]));
  const ff = process.env.FFMPEG ?? 'ffmpeg', log = execFileSync('sh', ['-c', `"${ff}" -hide_banner -nostats -i "${f}" -af ebur128=framelog=quiet -f null - 2>&1`]).toString(); const g = k => Number(new RegExp(k + ':\\s+(-?[\\d.]+)').exec(log.slice(log.lastIndexOf('Summary')))?.[1]); execFileSync(ff, ['-y', '-loglevel', 'error', '-i', f, '-lavfi', 'showspectrumpic=s=900x260:legend=0:scale=log:fscale=log', `${out}/${n}.png`]);
  rows.push({ n, LUFS: g('I'), range: g('LRA'), peak: +b64.pk.toFixed(2), err: b64.err }); console.log(JSON.stringify(rows.at(-1)));
}
await b.browser.close(); srv.stop(); process.exit(rows.some(r => r.err || r.peak > 1.0) ? 1 : 0);
