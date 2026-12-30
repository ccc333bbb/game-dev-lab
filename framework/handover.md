# 交接文件 — 望雲村 / game-dev-lab（2026-12-30）

給接手的 LLM Agent：先讀這份，再動手。大目標與驗收標準
見 [`goal-charter.md`](goal-charter.md)（用戶拍板，不可自行
放寬）；進度紀錄本體是 [`progress-wbs.md`](progress-wbs.md)
與 GitHub repo `ccc333bbb/game-dev-lab`，儀表板只是展示層。

## 大目標（一句話）
村莊地圖有建築有 NPC 可互動，外表不能是敷衍大塊形狀；
室內可進且標準同室外；主角能開人物/物品/裝備/技能欄
並使用技能；拼裝成一個遊戲的形狀。驗收四組（世界/主角/
系統/協作）全過才算結束，細項在 goal-charter.md。

## 正式版（2026-12-29 起）
`games/wangyun-village/` 是把 v13 重寫成的正式版：Vite + TypeScript +
three.js，模擬層不依賴 three.js、資料驅動、命令日誌可重播。接手先讀
該目錄的 `PROGRESS.md`。`experiments/` 保留原樣，只當參考。

- 開發紀錄：fallrising/game-dev-lab 的 [PR #1](https://github.com/fallrising/game-dev-lab/pull/1)（地基）與 [PR #2](https://github.com/fallrising/game-dev-lab/pull/2)（其餘五階段），都已合併。
- 給玩家看的說明在該目錄的 `README.md` 與 `docs/MANUAL.md`；改了按鍵、數值或存檔規則，手冊要一起改。
- 看得到的東西改完一定要截圖看：`npm run build && npm run shoot`；戰鬥與走動用 `npm run clip` 逐格錄。容器只有軟體算圖，幀率不算數。
- 人物、動物、植被的離線產線在 `tools/assets/`；輸出已壓縮入庫，來源檔不入庫。
- 狼與村狗沿骨架放樣、野豬用隱式曲面融成一張皮（`tools/assets/animals.mjs`）；室內逐間格局在 `src/render/rooms.ts`；換了出招動作要用 `tools/strike.mjs` 重量命中格。
- 改到走路、碰撞、任務或對話，跑三種輸入的 `npm run play` 才算完。
- 改人物：`tools/assets/chars/`（臉在 `head.py`、衣袍在 `parts.py`、配方在 `build.py`），重建後用 `pack.mjs chars` 壓縮；改完拍對話特寫看臉。
- 近處人物的衣襬在 `src/render/robe.ts` 求解（遠處用著色器近似）；改體型或動作後，用鏡頭擺拍 `act: '@片段:比例'` 看大跨步、低身、坐三種姿勢。
- 擋鏡頭的東西由 `src/render/see.ts` 淡掉；新加的旗幟、屋簷要登記範圍，否則會擋住戰況。
- 貼身戰的人物間距分兩層：判定位置在 `battle.ts`，畫面上的模型由 `director.ts` 的 `yieldBody` 再往外讓，改招式距離時兩邊都要看。
- 夜裡看得清對手靠三件事：場景的燈（`out.lamps`）、`uRim` 輪廓光、水面燈影（`ground.ts` 的 `waterLamps`）。加燈時優先加真的燈籠，不要只調亮度。
- 結局一頁要什麼臨時道具、誰站哪裡，都寫在 `data/endings.yaml`；機位在 `src/game.ts`。改完用 `npm run shoot -- ending_` 逐頁看。
- 品質標準逐條的證據與未達標項目在 `ACCEPTANCE.md`；踩過的坑在 `PROGRESS.md`「試過但不行的做法」。

## 架構地圖
### 村莊版本演進（experiments/shushan-village/，單 HTML+Three.js；v2–v10 已移 archive/，見 archive/README.md）
- v2 地面 splat+水體 shader+植被合併（清晨色板定調）
- v3 紙娃娃村民作息生活層（避讓、滑步校準）
- v4 MegaKit 24 款分層植被、shader 去飽和調色、LOD 三級
- v5 集大成場景（斗栱建築、竹林、天空邊界、俠客劍光）
- v6 玩家接入（WASD/搖桿、第三人稱相機、碰撞、對話）
- v7 任務系統（命令日誌、存讀檔、編年史、買茶任務鏈）
- v8 大整合（全村中式換裝、金毛跟隨、環境音、揮劍、進室內）
- v9 室內地圖系統（六間室內、fade 進出門）
- v10 UI 四欄接進村莊（人物/物品/裝備/技能，生效）
- v11 商店與第二條任務鏈
- v12 整合（性能資產+UI 視覺+野外敵人+收尾修）
- v13 戰鬥數值接線+fetch-assets 新克隆修復
- v14 後處理 Bloom/GTAO/SMAA（目前最新版）
試稿台（先試後合併）：water-shader/ground-splat/vegetation/
building-detail/bamboo-sky/animals-audio/interior/
p1-compare(2)/chinese-clothing（paper-doll-3d/）。

### RPG core（experiments/rpg-core/）
core.js：命令日誌唯一入口+checkup 哈希、雙 RNG 分離
（sim 入存檔、fx 不入）、事件三段式 schema、condition/
effect DSL、變數四域、存檔雙讀法（snapshot 或日誌重播）。
dialogue.js：節點/選項/條件效果，選擇入日誌、演出不入。
村莊 v7 起內嵌同源邏輯。設計依據 cases/wesnoth-save-
replay.md、cdda-data-pipeline.md、kandria-quest.md（任務
五態 inactive/unresolved/complete/failed/obsolete）。

### 紙娃娃契約（framework/paper-doll-knowledge.md）
Quaternius CC0 部件共享 65 關節骨架；配方=部件清單+
tint+socket 配件（斗笠/髮髻/扁擔/拐杖/包袱/劍，A 檔）。
B 檔中式衣物是程序化蒙皮函數（交領長袍/短打/襦裙/
圍裙/寬腿褲/頭巾，權重按骨段分配），在 chinese-
clothing.html，可直接搬進村莊配方替換西式 parts。
村民資產在 shushan-village/assets/villagers/（已剝失效
貼圖引用；UAL 動畫裁剪版只留 Idle/Talking/Walk/Jog）。

### 效果模組介面（experiments/combat/）
分類學：素材（獨立）/效果模組（素材+邏輯+渲染，經介面
掛載宿主系統）/系統特色（整體設計決策）。戰鬥宿主
CombatSystem 管輸入/連段/命中/傷害，發 onSwing/onHit/
onChainEnd；模組 register() 自演表現（slashfx flipbook
刀光、碎屑、傷害數字、頓幀震屏）。換元素=換模組參數，
宿主不改。slashfx 參數在 experiments/slashfx/*.toml。

### UI（experiments/ui-panels/ + pal1-ui-planning.md）
仙劍一代結構：狀態/裝備六槽/仙術/物品/系統。視覺標準：
素材庫拼湊（紙娃娃 3D 展示、裝備環繞、flipbook 技能
圖示、水墨宣紙底），純 CSS 框體不合格（用戶已否決）。

## 接手指南
### 先讀順序
1. goal-charter.md（目標/驗收）2. 本文件 3. progress-wbs.md
4. 要動的塊對應文件（village-block-decomposition.md、
   paper-doll-knowledge.md、asset-production-methods.md）
5. skills/ 對應技能（game-design/art-3d/map-architecture/
   production-spec/controls-camera）

### 硬標準（違反即返工）
- 外表不能是敷衍大塊形狀；伴隨元素同主體標準；對照
  benchmark-dawn.webp 截圖驗收，邏輯驗證≠好看/手感。
- 對話：按鍵推進/關閉、無自動消失計時、手機點按只關閉。
- 碰撞與美術同步設計；消耗品消失、永久物保留。
- 一個世界一套素材風格；新素材先調色進晨霧色板再進場。
- 試稿台先行定方向，整合/驗收串行；並行按結構塊拆分、
  檔案不重疊。用戶驗收方式是開網頁給反饋。
- 花錢先問（生成工廠擱置中，免費路線）；GitHub 推送
  每次需用戶批准，連接器只能推文字檔。

### 驗證方法
- JS：node --check 抽模組腳本；邏輯用 node 真跑（任務鏈、
  重播哈希、碰撞單元測試、衣物權重和=1）。
- 視覺：部署後開頁截圖（雲端瀏覽器），狀態列文字確認
  載入完成（村民數/植被款數）；載入要平行預載+進度+
  逾時顯示，禁止無聲卡住（v3 教訓：串行 86 請求假死）。
- 部署：獨立打包目錄（含 assets）+ `npx -y wrangler@4
  deploy --temporary --name <站名>`；臨時站子網域每次變，
  單檔上限 5MB；curl 驗證首頁與本地逐字節相同（初查
  404 多為傳播延遲，複查再判）。

### 授權紅線
- 綠：CC0（Quaternius/KayKit/Kenney/Poly Haven）可商用。
- 黃：CC BY 需署名登記（SimReady 釋出時遊戲內署名）。
- 紅：GPL/CC-BY-SA/NC/ND 只學思想不抄碼不抄素材
  （Wesnoth/CDDA/Kandria 素材、OpenCat 無授權、SAO 粉絲
  IP 商業邊界）；Mixamo 原始檔不進公開 repo；每件素材
  下載時核實授權並登記 assets-manifest.csv。

## 未完成清單（對照驗收標準）
- [ ] UI 四面板視覺達標（人物紋理/裝備圖示/技能圖示）
- [ ] 實機手感驗收（用戶親自：移動/相機/戰鬥/對話）
- [ ] 敵人受擊硬直/預警/避讓（AI 已有，硬直未做）
- [ ] 性能手機驗證（約 620k 三角，LOD 已有，未實測）
- [ ] v14 全驗收+截圖對照基準圖逐項勾驗收表；手機直式面板裁切
- [ ] 本批文件對齊 v14 推 GitHub（等用戶批准）
- [ ] BH 試玩回饋處理（v8 已發 BH 的 Muse）
- [ ] 生成工廠拍板（擱置：先不花錢）
