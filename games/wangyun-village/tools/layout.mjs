// 介面排版檢查：每一種畫面 × 各種視窗 × 一般與大字，找出字疊字、字超出按鈕或被切掉、一行只剩一個字、按鈕互壓或被蓋住、東西出框、捲動區擠到看不見。
//   npm run build && npm run layout -- [--only 字串] [--size 390x844] [--pics 目錄]
// 內容用資料裡最長的那一句、選項最多的那一段（貨郎，同時六個；tests/data.test.ts 守著沒有更多的）、全部物品都在身上來撐，平常玩到的只會更短。約一分鐘；有問題時離開碼是 1。
import { mkdirSync } from 'node:fs';
import { open, serve, stage } from './browser.mjs';

// 作業訊息只走 stderr，保留 stdout 的檢查報告。
const start = performance.now(), elapsed = () => ((performance.now() - start) / 1000).toFixed(1) + 's';
const progress = message => console.error(`[layout] ${message}`);
let phase = '建立截圖目錄';
// serve / open 在缺少建置或 Playwright 時會直接 exit(2)。
process.once('exit', code => { if (code && phase) progress(`失敗於${phase}（${elapsed()}，exit ${code}）`); });
progress('開始版面檢查');

const arg = k => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : ''; }, only = arg('only'), pics = arg('pics'), size = arg('size'); if (pics) mkdirSync(pics, { recursive: true });
const DESK = [[1280, 720], [1920, 1080], [2560, 1080], [1440, 900], [1024, 768], [900, 540], [700, 700]], TOUCH = [[390, 844], [390, 664], [360, 640], [360, 560], [320, 568], [430, 932], [768, 1024], [844, 390], [844, 340], [800, 304], [667, 375], [568, 320], [1180, 820]];

/** 在頁面裡備好各種畫面與檢查函式。 */
function prepare() {
  const w = window.__wy, g = w.game, ui = w.ui, D = g.data, long = (l, f) => [...l].sort((a, b) => f(b) - f(a))[0], s = g.core.state; ui.settle();
  Object.assign(s.inventory, Object.fromEntries(Object.keys(D.items).map(k => [k, 88]))); for (const [k, q] of Object.entries(D.skills)) s.skills[k] = q.ranks.length + 1; s.gold = 88888; s.xp = 1; s.chronicle = [...s.chronicle, ...s.chronicle];
  const quests = Object.entries(D.quests); quests.forEach(([k, q], i) => { const st = Object.entries(q.stages).filter(([, v]) => (i % 3 === 2 && k !== 'main' ? v.end : !v.end)); s.quests[k] = long(st.length ? st : Object.entries(q.stages), x => x[1].text.length)[0]; });
  const names = Object.values(D.npcs).map(n => n.name), who = long(names, n => n.length), nodes = Object.values(D.dialogues).flatMap(d => Object.values(d.nodes)), text = long(nodes.flatMap(n => n.lines ?? []).map(l => (typeof l === 'string' ? l : l.text)), t => t.length), withOpts = nodes.filter(n => n.options?.length), most = D.dialogues.peddler.nodes.hub, wide = long(withOpts, n => Math.max(...n.options.map(o => o.label.length)));
  const opts = n => n.options.map((o, i) => ({ label: o.label, index: i, ink: o.ink })), page = long(Object.values(D.endings).flatMap(e => e.pages), p => p.text.length).text, zone = long(Object.values(D.zones), z => (z.name + (z.sub ?? '')).length), msgs = Object.values(D.items).map(i => i.name).sort((a, b) => b.length - a.length);
  const peek = on => { g.peek = i => (on && i < 3 ? { meta: { savedAt: Date.UTC(2026, 11, 28, 10, 38), label: `${long(Object.values(D.zones), z => z.name.length).name}・第十八日 亥時正三刻` }, snapshot: { level: 10, playSeconds: 59999 } } : null); }, real = g.peek;
  const idle = () => { ui.say(null, null); ui.page(null); ui.title(false); ui.closeAll(); ui.teachEl.classList.add('hide'); ui.teachDone = null; ui.toasts.replaceChildren(); ui.qban.classList.add('hide'); ui.bannerEl.classList.add('hide'); ui.qbanT = ui.bannerT = 0; ui.qq = []; ui.boss.classList.add('hide'); ui.fader.style.opacity = '0'; g.peek = real; if (g.mode === 'menu') g.close(); g.mode = 'play'; s.skills = { ...all }; ui.hd.el.classList.remove('fight'); ui.root.classList.remove('teaching'); ui.teachEl.classList.remove('fight', 'high'); ui.hud(true); };
  const tick = () => w.step(1 / 60, 2, false), panel = (tab, a) => { g.open(tab, a); return '.menu'; }, all = { ...s.skills }, fight = high => { ui.hd.el.classList.add('fight'); ui.hd.tbLock.classList.remove('none'); ui.hd.quest.classList.add('hide'); ui.teachEl.classList.add('fight'); ui.teachEl.classList.toggle('high', high); ui.root.classList.add('teaching'); }, scrolled = () => { for (const e of ui.panels.el.querySelectorAll('.scroll')) e.scrollTop = 1e6; return '.menu'; };
  const S = {
    '標題': () => { peek(false); g.mode = 'title'; ui.hud(false); ui.title(true); return '.title'; }, '標題，有存檔': () => { peek(true); g.mode = 'title'; ui.hud(false); ui.title(true); return '.title'; },
    '標題裡的存檔': () => { peek(true); g.mode = 'title'; ui.hud(false); ui.title(true); ui.panels.show('save', g); return '.menu'; }, '標題裡的設定': () => { g.mode = 'title'; ui.hud(false); ui.title(true); ui.panels.show('opt', g); return '.menu'; },
    ...Object.fromEntries([0, 1, 2, 3].map(i => ['手冊 ' + i, () => { ui.panels.chapter = i; return panel('guide'); }])),
    '手冊，捲到底': () => { ui.panels.chapter = 3; panel('guide'); return scrolled(); },
    '走動': tick, '互動提示': () => { tick(); const q = g.dir.heroAt; ui.hd.setPrompt({ kind: 'npc', id: 'x' + innerWidth + innerHeight, x: q.x + 0.4, y: q.y + 1.9, z: q.z + 0.4, label: who, verb: '交談' }); }, '走動，有拾物字': () => { for (const m of msgs.slice(0, 5)) ui.toast(m + ' ×88', '', 'herb'); tick(); }, '地名': () => { tick(); ui.zone(zone.name, zone.sub ?? '霧裡有燈，燈下有人'); tick(); }, '頭目說話': () => { tick(); ui.line(long(Object.values(D.enemies).flatMap(e => (e.phases ?? []).map(p => p.line ?? '')), t => t.length) || page); tick(); },
    '牽掛橫幅': () => { tick(); const q = long(quests, x => Math.max(...Object.values(x[1].stages).map(v => v.text.length)))[1]; ui.qshow('新的牽掛', q.name, long(Object.values(q.stages), v => v.text.length).text); tick(); },
    ...Object.fromEntries(['move', 'talk', 'exit', 'trial', 'lock', 'parry', 'spring'].map(k => ['教學 ' + k, () => { const f = k === 'lock' || k === 'parry'; if (/move|talk|exit|trial/.test(k)) s.skills = { liuguang: 1 }; /* 剛開場只會一式，還沒有「換」 */ ui.teach(k, g); tick(); ui.teachEl.classList.remove('wait'); tick(); if (f) fight(k === 'lock'); }])),
    '頭目血條': () => { tick(); const e = Object.values(D.enemies).find(x => x.boss); ui.boss.classList.remove('hide'); ui.hd.quest.classList.add('hide'); ui.bossNm.textContent = e.name; }, '頭目血條，有教學': () => { ui.teach('parry', g); tick(); const e = Object.values(D.enemies).find(x => x.boss); ui.teachEl.classList.remove('wait'); ui.boss.classList.remove('hide'); ui.bossNm.textContent = e.name; fight(false); },
    '對話，最長的一句': () => { ui.hud(false); ui.say(who, text, [], true); }, '對話，選項最多': () => { ui.hud(false); ui.say(who, text, opts(most)); }, '對話，選項最長': () => { ui.hud(false); ui.say(who, text, opts(wide)); }, '旁白': () => { ui.hud(false); ui.say(null, text, [], true); },
    '裝備': () => panel('gear'), '行囊': () => panel('bag'), '行囊，說明最長': () => { ui.panels.sel.bag = long(Object.entries(D.items), x => (x[1].desc ?? '').length)[0]; return panel('bag'); }, '劍意': () => panel('skill'), '手札': () => panel('journal'), '手札，捲到底': () => { panel('journal'); return scrolled(); }, '地圖': () => panel('map'), '存檔': () => { peek(true); return panel('save'); }, '存檔，捲到底': () => { peek(true); panel('save'); return scrolled(); }, '設定': () => panel('opt'), '設定，捲到底': () => { panel('opt'); return scrolled(); },
    ...Object.fromEntries(Object.keys(D.shops).map(k => [`買賣 ${k}`, () => { ui.panels.shopMode = 'buy'; return panel('shop', k); }])), '賣東西': () => { ui.panels.shopMode = 'sell'; return panel('shop', 'grocery'); }, '淬鍊': () => panel('refine'),
    '敗北': () => { ui.hud(false); peek(true); s.deaths = 2; g.opt.easy = false; ui.death(g); return '.dead'; }, '結局的一頁': () => { ui.hud(false); ui.page(page, true); return '#ui > .page'; },
  };
  const R = r => ({ l: r.left, t: r.top, r: r.right, b: r.bottom }), cut = (a, b) => ({ l: Math.max(a.l, b.l), t: Math.max(a.t, b.t), r: Math.min(a.r, b.r), b: Math.min(a.b, b.b) }), hit = (a, b, m = 2) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > m && Math.min(a.b, b.b) - Math.max(a.t, b.t) > m;
  const seen = e => { for (let q = e; q && q !== document.documentElement; q = q.parentElement) { const c = getComputedStyle(q); if (c.display === 'none' || c.visibility === 'hidden' || Number(c.opacity) < 0.05) return false; } return true; }, name = t => `「${t.length > 12 ? t.slice(0, 12) + '…' : t}」`;
  /** 祖先會捲、會裁的話，只留看得到的部分；side 是左右被切掉多少（會捲的不算）。 */
  const clip = (r, e) => { let v = r, side = 0, down = 0; for (let q = e; q && q !== document.body; q = q.parentElement) { const c = getComputedStyle(q); if (c.overflowX === 'visible' && c.overflowY === 'visible') continue; const o = q.getBoundingClientRect(), b = { l: o.left + q.clientLeft, t: o.top + q.clientTop, r: o.left + q.clientLeft + q.clientWidth, b: o.top + q.clientTop + q.clientHeight }; if (!/auto|scroll/.test(c.overflowX)) side = Math.max(side, b.l - r.l, r.r - b.r); if (!/auto|scroll/.test(c.overflowY)) down = Math.max(down, b.t - r.t, r.b - b.b); v = cut(v, b); } return { v, side, down }; };
  const audit = sel => {
    const W = innerWidth, H = innerHeight, out = [], roots = sel ? [...document.querySelectorAll(sel)] : [document.getElementById('ui')], lines = [], btn = []; if (!roots.length) return ['畫面沒有出來'];
    for (const root of roots) {
      for (let n, tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); (n = tw.nextNode());) {
        const t = n.data.trim(), e = n.parentElement; if (!t || e.closest('.world, .cred, canvas') || !seen(e)) continue; const g0 = document.createRange(); g0.selectNodeContents(n); const box = e.closest('button'); if (t.length > 1 && [...g0.getClientRects()].filter(q => q.width > 2).length >= t.length) out.push(`${name(t)}擠成一直行`);
        for (const q of g0.getClientRects()) { if (q.width < 2) continue; const m = q.height * 0.16, r = { l: q.left, t: q.top + m, r: q.right, b: q.bottom - m }, { v, side, down } = clip(r, e); if (v.r - v.l < 2 || v.b - v.t < 2) continue; if (side > 3 || down > 4) out.push(`${name(t)}被切掉`); if (v.l < -1 || v.t < -1 || v.r > W + 1 || v.b > H + 1) out.push(`${name(t)}出框`); if (box && !e.closest('.tb small')) { const b = R(box.getBoundingClientRect()); if (r.l < b.l - 3 || r.r > b.r + 3 || r.t < b.t - 3 || r.b > b.b + 3) out.push(`${name(t)}超出按鈕`); } lines.push({ n, t, v, box }); }
      }
      const logo = root.querySelector?.('.logo'); if (logo && root.matches('.title')) { const b = R(logo.getBoundingClientRect()), k = b.r - b.l; lines.push({ n: logo, t: '標題字', v: { l: b.l + k * 0.02, t: b.t + k * 0.02, r: b.l + k * 0.93, b: b.t + k * 0.325 } }); }
      for (const e of root.querySelectorAll('button')) { if (!seen(e) || e.disabled) continue; const r = R(e.getBoundingClientRect()), { v } = clip(r, e); if (v.r - v.l < (r.r - r.l) * 0.6 || v.b - v.t < (r.b - r.t) * 0.6) continue; btn.push({ e, r, v, t: (e.textContent || e.getAttribute('aria-label') || '').trim(), o: e.classList.contains('tb') }); }
    }
    for (const q of document.querySelectorAll('#ui .scroll')) if (seen(q) && q.scrollHeight > q.clientHeight + 12 && q.clientHeight < 84) out.push(`捲動區只剩 ${q.clientHeight} 高`);
    const card = document.querySelector('.teach:not(.hide):not(.wait)'); if (!sel && card) { const o = card.getBoundingClientRect(), c = { l: o.left + 4, t: o.top + 4, r: o.right - 4, b: o.bottom - 4 }; for (const b of [...lines, ...btn]) if (!card.contains(b.n ?? b.e) && hit(c, b.v, b.e ? 6 : 2)) out.push(`教學卡蓋住${name(b.t)}`); }
    for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) { const a = lines[i], b = lines[j]; if (a.n !== b.n && hit(a.v, b.v)) out.push(`${name(a.t)}疊到${name(b.t)}`); }
    for (const a of btn) for (const b of lines) if (!b.box && !a.e.contains(b.n) && hit(a.o ? { l: a.v.l + (a.v.r - a.v.l) * 0.15, r: a.v.r - (a.v.r - a.v.l) * 0.15, t: a.v.t + (a.v.b - a.v.t) * 0.15, b: a.v.b - (a.v.b - a.v.t) * 0.15 } : a.v, b.v)) out.push(`按鈕${name(a.t)}疊到${name(b.t)}`);
    for (let i = 0; i < btn.length; i++) { const a = btn[i], x = (a.v.l + a.v.r) / 2, y = (a.v.t + a.v.b) / 2, top = document.elementFromPoint(x, y); if (a.v.l < -1 || a.v.t < -1 || a.v.r > W + 1 || a.v.b > H + 1) out.push(`按鈕${name(a.t)}出框`); if (!top || !(a.e === top || a.e.contains(top))) out.push(`按鈕${name(a.t)}被${top ? '.' + (top.className || top.tagName) : '畫面外'}蓋住`);
      for (let j = i + 1; j < btn.length; j++) { const b = btn[j]; if (a.o && b.o ? Math.hypot((b.v.l + b.v.r) / 2 - x, (b.v.t + b.v.b) / 2 - y) < (a.v.r - a.v.l + b.v.r - b.v.l) / 2 - 4 : hit(a.v, b.v, 3)) out.push(`按鈕${name(a.t)}壓到按鈕${name(b.t)}`); } }
    return [...new Set(out)];
  };
  window.__lay = { names: Object.keys(S), small: () => [...document.querySelectorAll('#ui button')].filter(e => seen(e)).map(e => [e.textContent.trim(), e.getBoundingClientRect()]).filter(([, r]) => r.width && Math.min(r.width, r.height) < 34).map(([t, r]) => `${t} ${Math.round(r.width)}×${Math.round(r.height)}`), run: async (k, big) => { document.documentElement.classList.toggle('big', big); idle(); const sel = S[k](); for (const a of document.getAnimations()) try { a.finish(); } catch { /* 一直轉的動畫沒有終點 */ } await new Promise(f => requestAnimationFrame(() => requestAnimationFrame(f))); return audit(sel); }, idle };
}

phase = '啟動測試站台';
const srv = await serve(), found = new Map(); let count = 0, bad = 0, errs = 0;
const selected = ([w, h]) => !size || size === `${w}x${h}`;
const sizes = [...DESK, ...TOUCH].filter(selected).length;
phase = '啟動瀏覽器';
const pass = async (list, touch) => {
  const views = list.filter(selected);
  if (!views.length) return;
  const device = touch ? '觸控' : '桌面';
  let task = '啟動瀏覽器';
  try {
    progress(`${device}準備遊戲與檢查畫面`);
    const b = await open({ width: 480, height: 320, touch });
    task = '載入遊戲';
    const st = await stage(b.page, srv.url, 'low'); await st.fresh();
    task = '準備檢查畫面';
    await b.page.evaluate(prepare);
    if (touch) await b.page.evaluate(() => { const i = window.__wy.game.input; i.device = 'touch'; i.onDevice?.(); });
    const names = (await b.page.evaluate(() => window.__lay.names)).filter(n => !only || n.includes(only));
    const total = sizes * names.length * 2;
    for (const [W, H] of views) {
      task = `設定視窗 ${W}×${H}`;
      progress(`[${count}/${total}] 檢查${device} ${W}×${H}`);
      await b.page.setViewportSize({ width: W, height: H });
      for (const big of [false, true]) for (const n of names) {
        const item = `${W}×${H} ${big ? '大字' : '一般字'}「${n}」`;
        task = `檢查 ${item}`;
        const r = await b.page.evaluate(([n, big]) => window.__lay.run(n, big), [n, big]);
        if (r.length) bad++;
        for (const p of r) { const k = `${n}：${p}`; found.set(k, [...(found.get(k) ?? []), `${W}×${H}${big ? '大' : ''}${touch ? '觸' : ''}`]); }
        if (pics) {
          task = `截圖 ${item}`;
          await b.page.evaluate(() => window.__wy.step(0, 0, true));
          await b.page.screenshot({ path: `${pics}/${W}x${H}${big ? '-big' : ''}-${n.replace(/[，\s]/g, '_')}.png` });
        }
        count++;
      }
    }
    progress(`[${count}/${total}] ${device}檢查完成${b.errors.length ? `，主控台錯誤 ${b.errors.length}` : ''}`);
    task = '關閉瀏覽器';
    errs += b.errors.length; await b.browser.close();
  } catch (error) {
    phase = device + task;
    throw error;
  }
};
await Promise.all([pass(DESK, false), pass(TOUCH, true)]);
phase = '產生報告';
for (const [k, v] of found) console.log(`✗ ${k}　（${v.length} 種：${v.slice(0, 6).join('、')}${v.length > 6 ? '…' : ''}）`);
const summary = `${count} 種畫面，${bad} 種有問題${found.size ? `（歸成 ${found.size} 類）` : ''}${errs ? `，主控台錯誤 ${errs}` : ''}`;
console.log(summary); srv.stop();
phase = '';
progress(`完成，用時 ${elapsed()}，${summary}`);
process.exit(found.size || errs ? 1 : 0);
