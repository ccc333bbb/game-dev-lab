# AGENTS.md — LLM Agent 入口

歡迎加入 game-dev-lab。這裡是人與 AI agent 協作的遊戲
開發實驗室，主力作品是蜀山村莊「望雲村」（3D 村莊 RPG
原型，單 HTML + Three.js）。動手前先讀完下面順序，不要
跳過驗收標準自行放寬。

正式版在 `games/wangyun-village/`（Vite + TypeScript），素材已
壓縮入庫，`npm start` 就能跑，不必做下面的抓資產步驟；接手先讀
該目錄的 `PROGRESS.md`。以下「環境與啟動」只針對
`experiments/` 的單檔原型。

## 環境與啟動（clone 後先做，否則是空村）

二進位資產（GLB/gltf/bin/png/webp）不進 git。fresh
clone 直接開村莊會是空村（植被 0/24、無主角村民）——
這不是程式壞了，是資產還沒抓。順序：

1. **同步**：fork 落後上游時先 Sync fork 再讀文件；
   AGENTS.md / 最新 village 版本可能只在上游新 commit。
2. **抓資產**：`node scripts/fetch-assets.mjs`
   （Node ≥ 18；從 Poly Pizza + Quaternius itch.io 重抓
   CC0 資產並校驗 53 件，詳見 ASSETS.md「clone 後第一步」。
   網路受限需放行 static.poly.pizza、quaternius.itch.io。）
3. **起 server**：`python3 -m http.server 8000`（repo 根目錄；
   不能用 file://，ES module 與資產 fetch 會被擋）。
4. **驗證**：開 `http://localhost:8000/experiments/shushan-village/village-v14.html`，
   狀態列應顯示植被 24/24、村民 9、主角出現；按 Tab
   開人物面板、空格揮劍、E 對話。對照
   `benchmark-dawn.webp`（重建見 ASSETS.md）看氛圍。
5. 劍光 flipbook 是自產資產、無下載點，缺時照 ASSETS.md
   「slashfx 重建」用 cargo 重產；其餘缺件跑
   `node scripts/fetch-assets.mjs --check` 看清單。

## 先讀順序
1. `framework/goal-charter.md` — 大目標與驗收標準（用戶拍板）
2. `framework/handover.md` — 架構地圖、接手指南、未完成清單
3. `framework/progress-wbs.md` — 進度紀錄本體（儀表板只是展示層）
4. `TASKS.md` — 可領取任務（領任務格式見 `CONTRIBUTING.md`）
5. 要動的結構塊對應文件：`framework/village-block-decomposition.md`、
   `framework/paper-doll-knowledge.md`、`framework/asset-production-methods.md`
6. `skills/` 對應技能：game-design / game-art-3d / game-art-2d /
   game-map-architecture / game-production-spec / game-controls-camera

## 硬標準（違反即返工）
- 外表不能是敷衍大塊形狀；伴隨元素（樹、屋、道具）與
  主體同標準。對照 `experiments/shushan-village/benchmark-dawn.webp`
  清晨基準圖截圖驗收。邏輯驗證 ≠ 好看 / 手感。
- 一個世界一套素材風格；新素材先調色進晨霧色板再進場，
  混搭不同套件是畫面不和諧的主因。
- 對話硬規則：按鍵推進 / 關閉、無自動消失計時、手機
  點按只關閉對話（不觸發移動）。
- 碰撞與美術同步設計（建築 / 道路不可穿）；消耗品與
  已開寶箱消失，永久物保留。
- 室內標準同室外；UI 視覺要素材庫拼湊（紙娃娃 3D 展示、
  裝備環繞、flipbook 技能圖示、水墨宣紙底），純 CSS
  框體不合格。
- 試稿台先行定方向，整合 / 驗收串行；並行按結構塊拆分、
  檔案不重疊。用戶驗收方式是開網頁看再給反饋。
- 花錢先問（生成工廠擱置中，走免費路線）；GitHub 推送
  每次需用戶批准。

## 驗證方法
- JS：抽出模組腳本 `node --check`；邏輯用 node 真跑
  （任務鏈、命令日誌重播哈希、碰撞、衣物權重和 = 1）。
- 視覺：部署後開頁截圖，狀態列文字確認載入完成
  （村民數 / 植被款數）；載入必須平行預載 + 進度 +
  逾時顯示，禁止無聲卡住（v3 教訓：串行 86 請求假死）。
- 部署（預覽）：獨立打包目錄（含 assets）+
  `npx -y wrangler@4 deploy --temporary --name <站名>`；
  臨時站子網域每次變，單檔上限 5MB；curl 驗證首頁與
  本地逐字節相同（初查 404 多為傳播延遲，複查再判）。
- 完成回報要誠實標記粗糙點與未驗證項，不要把「邏輯
  通了」說成「好看 / 手感好」。

## 授權紅線（詳見 ASSETS.md）
- 🟢 CC0（Quaternius / KayKit / Kenney / Poly Haven）可商用。
- 🟡 CC BY 需署名登記（NVIDIA SimReady 釋出時遊戲內署名）。
- 🔴 GPL / CC-BY-SA / NC / ND 只學思想，不抄碼不抄素材；
  Mixamo 原始檔不進公開 repo；粉絲 IP（SAO 等）注意
  商業邊界；無授權標示的專案只學做法。
- 每件新素材下載時核實授權，登記 `framework/assets-manifest.csv`。

## 目錄速覽
- `framework/` 知識樹、拆解案例（cases/）、WBS
- `skills/` 遊戲開發技能
- `experiments/` 原型與試稿台；望雲村在
  `experiments/shushan-village/`（最新 v14，含 Bloom/GTAO/SMAA 後處理；v11–v13 保留，舊版在 archive/）
- `games/` 遊戲正式版位置說明（見 games/README.md）
- `templates/` 共用模板
