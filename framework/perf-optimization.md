# 性能優化量測（2026-12-29，v10 → v10-perf）

## 量測（v10 原版）
- CDN 資產：27 個 Poly Pizza GLB（植被 24 + 動物 3），
  合計 35.3MB，其中貼圖 31.6MB（90%），幾何三角合計 68.8k
- 本地：villagers 6.8MB（42 檔）、四元素 sweep PNG 5.4MB、
  ui 128KB、HTML 198KB
- 載入請求：約 27 CDN + 42 villagers + 8 本地圖 + three CDN
  ≈ 80 個；植被三角高品質 395k / 中 288k / 低 204k，
  植被 37 draw；總三角約 620k 級

## 實施（village-v10-perf.html，v10 原檔未動）
1. GLB 貼圖壓縮+本地打包：嵌入貼圖降至 ≤512px，
   無 alpha 轉 JPEG q82，有 alpha 留 PNG；
   27 GLB 35.3MB → 6.2MB，存 assets/perf/
2. sweep PNG 1536→1024：5.4MB → 2.0MB
3. CDN 引用全改本地 assets/perf/（38 處，零 CDN 殘留）
4. LOD 擴展：陰影圖 2048/1536/1024 隨等級、
   竹林 instanced count 100%/70%/45%、
   建築細節 merged mesh 低品質隱藏（約 -87k 三角）

## 前後對比
- 總下載：約 47.7MB → 約 15.2MB（-68%）
- 請求數：約 80（跨域 CDN）→ 約 79（同源，可快取）
- 低品質三角：植被 204k + 竹林/細節再降，弱 GPU 更穩
- 部署：https://shushan-village-perf.admitted-porcupine-f80.workers.dev
  （79 檔 16MB，首頁與本地逐字節相同，資產抽查 200）

## 本地打包清單（正式版應納入 repo/部署）
assets/perf/*.glb（27）、assets/perf/*_sweep.png（4）、
assets/villagers/（42）、assets/ui/（4）
注意：GLB/PNG 為二進位，GitHub 連接器推不了，需 git 直推
或部署打包；貼圖 512px 近看葉片可能糊，正式版可樹木
1024/小株 256 分級。

> 註（2026-12-29 整理）：village-v10-perf.html 與 v2–v10 已移 `experiments/shushan-village/archive/`。
