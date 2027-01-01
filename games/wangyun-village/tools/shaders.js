// 注入頁面的監看：動作進行中有沒有當場編著色器。每走一格就找出「這一格真的會畫到」的東西，還沒編過的當場編，並記下那時有沒有黑幕蓋著。
// 通關時不必真的畫圖也查得到。有黑幕時編多久玩家都看不見；沒有黑幕時編，就是出劍、開打那一刻頓一下。
(() => {
  const wait = setInterval(() => {
    const w = window.__wy; if (!w) return; clearInterval(wait);
    const R = w.gfx.renderer, gl = R.getContext(), seen = new Set(), out = (window.__shaders = { open: [], shut: 0 }), link = gl.linkProgram.bind(gl); let made = 0, view = null, t = 0; gl.linkProgram = p => { made++; link(p); };
    const planes = cam => { const m = cam.projectionMatrix.clone().multiply(cam.matrixWorldInverse).elements; return [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]].map(([i, s]) => { const p = [3, 7, 11, 15].map((k, j) => m[k] + s * m[i + j * 4]), l = Math.hypot(p[0], p[1], p[2]); return p.map(v => v / l); }); };
    const inside = (o, P) => { if (!o.frustumCulled) return true; let s = o.boundingSphere; if (s === undefined) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); s = o.geometry.boundingSphere; } else if (s === null) { o.computeBoundingSphere(); s = o.boundingSphere; } const { center: c, radius: r } = s.clone().applyMatrix4(o.matrixWorld); return P.every(p => p[0] * c.x + p[1] * c.y + p[2] * c.z + p[3] >= -r); };
    const label = (o, m) => { const v = w.dir.vfx, k = [...v.trails.values()].some(q => q.mesh === o) ? '劍光' : o.parent === v.ghosts.group ? '殘影' : o.parent === v.group ? '特效' : o.name || o.parent?.name || o.type; return `${k}（${(m.fragmentShader ?? m.customProgramCacheKey?.() ?? m.type).replace(/varying [^;]+;|uniform [^;]+;/g, '').trim().slice(0, 46)}）`; };
    const scan = () => {
      const cam = w.gfx.camera, sc = w.gfx.scene; cam.updateMatrixWorld(); const P = planes(cam), id = w.dir.view?.id, first = id !== view; view = id; const shut = first || w.ui.fader.style.opacity === '1' || !!document.querySelector('.boot:not(.hide)');
      sc.traverseVisible(o => {
        if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || !o.material) return; for (const m of [o.material].flat()) {
          const k = m.uuid + (o.isInstancedMesh ? 'i' : '') + (o.isSkinnedMesh ? 's' : ''); if (seen.has(k) || !inside(o, P)) continue; seen.add(k); made = 0; const rt = R.getRenderTarget(); R.setRenderTarget(w.gfx.rt); R.compile(o, cam, sc); R.setRenderTarget(rt); if (!made) continue;
          if (shut) out.shut += made; else out.open.push(`第 ${Math.round(t)} 秒 ${id} ${w.game.mode}：${label(o, m)}`);
        }
      });
    };
    const g = w.game, tick = g.tick.bind(g); g.tick = dt => { tick(dt); t += dt; scan(); };
  }, 20);
})();
