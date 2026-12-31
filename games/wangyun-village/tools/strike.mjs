// 出招量測：各招的刀尖（或拳腳）在片段的哪一格到達最前方，用來標定 actors.ts 裡每招的接觸點 h。
//   npm run build && node tools/strike.mjs
import { open, serve, stage } from './browser.mjs';

const srv = await serve(), b = await open({ width: 480, height: 270 }), h = await stage(b.page, srv.url, 'low'); await h.fresh(); await h.goto('trail', 'village'); await h.step(6);
const CLIPS = { 'sword-regular-a': 'tip', 'sword-regular-b': 'tip', 'sword-regular-c': 'tip', 'sword-attack': 'tip', 'two-handed-overhead-slam': 'tip', 'spear-thrust': 'tip', 'sword-dash-rm': 'tip', 'attack-ground-pound': 'tip', 'two-handed-horizontal-swing': 'tip', 'jump-attack': 'tip', 'zombie-scratch': 'hand_r', 'kick-front': 'foot_l' };
const rows = []; for (const [c, bone] of Object.entries(CLIPS)) rows.push(await h.ev(([c, bone]) => {
  const H = window.__wy.dir.hero, L = H.lib, V = H.body.root.position.constructor, D = L.dur(c), v = new V(), P = []; H.armed = 1; H.showSword(); H.body.root.position.set(0, 0, 0); H.body.root.rotation.set(0, 0, 0);
  for (let i = 0; i <= 200; i++) { L.sample(c, i / 200 * D, H.body.pose, 1, false); H.inPlace(0.14); H.body.footIK = false; H.body.cut(0); H.body.apply(0.0001, null); H.track(); H.body.root.updateMatrixWorld(true); if (bone === 'tip') v.copy(H.swordTip); else v.setFromMatrixPosition(H.body.by.get(bone).matrixWorld); P.push([i / 200, v.x, v.y, v.z]); }
  let at = 0, fast = 0; for (let i = 3; i < 198; i++) { const s = Math.hypot(P[i][1] - P[i - 3][1], P[i][2] - P[i - 3][2], P[i][3] - P[i - 3][3]); if (P[i][3] > 0.5 && s * P[i][3] > fast) { fast = s * P[i][3]; at = i; } } const lo = Math.max(0, at - 16), hi = Math.min(200, at + 16); let m = lo; for (let i = lo; i <= hi; i++) if (P[i][3] > P[m][3]) m = i; return { 片段: c, 長度秒: +D.toFixed(2), 最前方在: P[m][0], 前伸公尺: +P[m][3].toFixed(2), 高度: +P[m][2].toFixed(2) };
}, [c, bone])); console.table(rows); await b.browser.close(); srv.stop();
