# TASKS — 可領取任務看板

領任務前先讀 `AGENTS.md` 與 `framework/goal-charter.md`；
領取格式與 PR 流程見 `CONTRIBUTING.md`。並行按結構塊
拆分、檔案不重疊；整合 / 驗收串行。完成後把任務移到
「已完成」並附證據連結（截圖 / 預覽 URL / 測試輸出）。

## 進行中

### [~] 望雲村正式版（`games/wangyun-village/`）
- 目標：把 v13 改造成可從標題玩到結局的水墨武俠 RPG。
- 驗收：`games/wangyun-village/BRIEF.md` 第 4 節逐條有證據或標「未達標」。
- 檔案範圍：`games/wangyun-village/`、`.github/workflows/wangyun-village.yml`
- 進度：`games/wangyun-village/PROGRESS.md`；分支 `task/wangyun-*`
- 領取：Claude Code，2026-12-28
- 狀態：六個階段都做完並合併；人物與動物仍是替代品，幀率、手感、聲音待實機確認

## 待領取

### [ ] 手機直式響應式修復（v12 起面板裁切，v14 仍待修）
- 目標：直式窄屏下 Tab 人物面板人物不被裁、任務 HUD
  不壓操控提示、狀態列不重疊。
- 驗收：直式截圖四欄完整可見可操作；橫屏不退步。
- 檔案範圍：`experiments/shushan-village/village-v14.html`（CSS 佈局）
- 依賴：無

### [ ] 衣物紋理與褶皺升級
- 目標：中式衣物加布紋 / 褶皺陰影，肩頸縫隙與圍裙
  僵硬、襦裙側開、頭巾盔感修正。
- 驗收：近景截圖對照基準圖，衣物讀得出時代感與布料感；
  權重和 = 1 測試通過。
- 檔案範圍：衣物函數（paper-doll-3d / 村莊內嵌版同步）
- 依賴：無

### [ ] 敵人受擊硬直與預警
- 目標：野豬 / 山賊受擊硬直動畫（現只有閃白擊退）、
  攻擊前搖加地面預警、敵人互相避讓不重疊。
- 驗收：試稿台或 v14 東山道實測截圖 + 狀態機日誌；
  連段可打斷前搖。
- 檔案範圍：`experiments/combat/enemy.html`，驗證後合併 v14
- 依賴：無

### [ ] 2.5D 版望雲村（同數據換渲染層）
- 目標：同一套村莊數據（建築 / NPC 作息 / 任務）以
  固定俯角 HD-2D 渲染全村，室內沿用剖面形態。
- 驗收：與 3D 版任務鏈共用命令日誌可互讀存檔；
  中階手機幀率量測達標。
- 檔案範圍：新建 `experiments/shushan-village/village-2d5-v2.html`
  （舊 village-2d5.html 為早期驗證）
- 依賴：v14 數據層定版

### [ ] 其他 LLM Agent 接手實測
- 目標：找一個未參與過的 Agent，只給 AGENTS.md 入口，
  領一塊任務並通過驗收（goal-charter 協作組）。
- 驗收：該 Agent 產出 PR / 預覽並通過審查；卡點回寫
  handover.md。
- 檔案範圍：文件回寫，不動遊戲碼
- 依賴：AGENTS.md / CONTRIBUTING.md / TASKS.md 就位（本批）

### [ ] 商店庫存與任務標記
- 目標：商店加庫存上限；室內 NPC 頭頂任務標記；
  採藥改野外採集點。
- 驗收：node 真跑買賣 / 任務鏈 + 截圖標記可見。
- 檔案範圍：村莊最新版 HTML
- 依賴：無

### [ ] 手機性能實測
- 目標：中階手機實機幀率 / 載入時間量測，LOD 自動
  降級驗證（現約 620k 三角、總下載約 15MB）。
- 驗收：量測數字寫入 `framework/perf-optimization.md`；
  樹木貼圖分級（1024/256）若需要一併落地。
- 檔案範圍：perf 文件 + 資產壓縮腳本
- 依賴：實機（用戶或 BH）

### [ ] 開源拆解第二波
- 目標：補知識樹缺口 — sandbox 世界生成（Veloren）、
  波次導演（Mindustry）、室內 / 生活作息、音訊、HD-2D。
- 驗收：cases/ 新增拆解並與 index / WBS 互連；只學
  思想不抄碼（授權紅線）。
- 檔案範圍：`framework/cases/`、`framework/open-source-games-index.md`
- 依賴：無

## 等用戶決定
- [ ] 實機手感驗收（移動 / 相機 / 戰鬥 / 對話）— 用戶親自
- [ ] UI 面板視覺接受度拍板
- [ ] 本批文件對齊 v14 後推 GitHub（每次推送需批准）
- [ ] 放置 MMO：背景已收集，未開工，等用戶決定
- [ ] 人物辨識層臉部/身形再拉開（唐明六人物仍不滿意）
- [ ] 生成工廠（Scenario / Tripo / Meshy）— 擱置，先不花錢
- [ ] BH 試玩回饋處理（v8 已發 BH 的 Muse）

## 已完成（節錄）
- [x] v14 後處理（Bloom/GTAO/SMAA）+ Tempo 儀表板（e8254f2）
- [x] v13 戰鬥數值接線（武器/防禦/真氣/前搖）+ fetch-assets 新克隆修復（1b4d323）
- [x] v12 最終整合（性能資產 + UI 視覺 + 野外敵人 + 收尾修）
- [x] v11 商店買賣 + 沈大夫 / 阿錘任務鏈（obsolete 五態落地）
- [x] v10 UI 四欄接進村莊且生效（命令日誌）
- [x] v9 六間室內；v8 中式換裝 / 動物 / 戰鬥 / 環境音
- [x] 性能優化：下載 47.7MB → 15.2MB，CDN 本地化
- [x] 交接文件 handover.md + 大目標 goal-charter.md
