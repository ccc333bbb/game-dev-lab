# AGENTS.md — LLM Agent 入口

人與 AI agent 協作的遊戲開發實驗室。主力作品是望雲村
（`games/wangyun-village/`，Vite + TypeScript + Three.js
瀏覽器武俠 RPG）；其餘遊戲與試稿台見 `games/README.md`。

本檔是路由表，不是進度紀錄：只放指令、邊界與「去哪讀」。
版本、完成度、待辦狀態一律寫進對應的 `PROGRESS.md` /
`TASKS.md` / 試玩報告，不要寫進本檔（寫進來就會過時）。

## 指令（望雲村正式版，動它之前先跑得起來）

```bash
cd games/wangyun-village
npm ci --no-audit --no-fund   # Node >= 22.12
npm run dev                   # 本地開發 server
npm run check                 # 型別檢查 + 測試 + 正式建置，交件前必跑
npm run layout                # 版面組合檢查（無 GPU 環境很慢，屬正常）
npm run play -- --sides       # 自動通關：鍵盤 + 支線
npm run play -- --portrait    # 自動通關：直式觸控
```

- 單一測試：`npx vitest run <測試檔路徑>`。
- 只動 `experiments/shushan-village/` 凍結原型時才需要
  `node scripts/fetch-assets.mjs` 抓二進位資產（不進 git，
  fresh clone 開原型是空村）；正式版資產在 repo 內，
  clone 後 `npm ci` 即可跑。原型細節見 `ASSETS.md`。
- fork 落後上游時先 Sync fork 再讀文件，入口文件可能
  只在上游新 commit。

## 去哪讀（按任務，不要全讀）

| 任務 | 先讀 |
|---|---|
| 任何望雲村改動 | `games/wangyun-village/PROGRESS.md`、`PLAYTEST-FIXES.md`（現況與已修清單在這裡，不在本檔） |
| 修試玩問題 | 最新一份 `games/wangyun-village/PLAYTEST-REPORT*.md` |
| 劇情 / 命名 / 配樂 | `framework/wuxia-content-laws.md` |
| 大目標與驗收標準 | `framework/goal-charter.md` |
| 架構地圖 / 接手 | `framework/handover.md`、`framework/repo-layout.md` |
| 領任務 | `TASKS.md`（格式見 `CONTRIBUTING.md`） |
| 結構塊 / 紙娃娃 / 素材製法 | `framework/village-block-decomposition.md`、`framework/paper-doll-knowledge.md`、`framework/asset-production-methods.md` |
| 領域技能 | `skills/`：game-design / game-art-3d / game-art-2d / game-map-architecture / game-production-spec / game-controls-camera |
| 素材授權 | `ASSETS.md` + `framework/assets-manifest.csv` |

## 邊界

**永遠做**
- 交件前跑 `npm run check`；動到操作 / 版面 / 流程時
  加跑 `npm run layout` 與兩種 `npm run play`。
- 回報誠實標記粗糙點與未驗證項；邏輯驗證 ≠ 好看 / 手感，
  手感、幀率、聲音只能真機判讀，不要宣稱已修好。
- 新素材先核授權再下載，登記 `framework/assets-manifest.csv`。
- 進度與狀態更新寫進 `PROGRESS.md` / `TASKS.md` /
  試玩報告，不寫進本檔。

**先問用戶**
- GitHub 推送、開 PR 後的合併（合併由用戶或其他 agent
  執行，不要自行合併；合併大改後提醒用戶打版本 tag）。
- 花錢的生成工具 / 訂閱（目前走免費路線）。
- 執行 clone 下來的第三方程式碼、安裝腳本、notebook。
- 改 `.github/workflows/`（部署流程）。

**永遠不做**
- 把授權受限的原始素材檔放進公開 repo（見下「授權紅線」）。
- 自行放寬驗收標準、刪測試讓檢查變綠、把未驗證寫成已驗證。
- 在本檔累積版本歷史、測試數量、完成度百分比等會過時的狀態。

## 硬標準（違反即返工）

- 外表不能是敷衍大塊形狀；伴隨元素（樹、屋、道具）與
  主體同標準。對照清晨基準圖截圖驗收。
- 一個世界一套素材風格；新素材先調色進既有色板再進場。
- 對話：按鍵推進 / 關閉、無自動消失計時、手機點按
  只關閉對話（不觸發移動）。
- 碰撞與美術同步設計（建築 / 道路不可穿）；消耗品與
  已開寶箱消失，永久物保留。
- 室內標準同室外；UI 視覺要素材庫拼湊，純 CSS 框體不合格。
- 角色身份層先行：不用標籤也能認人，服裝是加分不是替代。
- 數字必須真的生效並經模擬檢查，不只是顯示；經濟防套利。
- 試稿台先行定方向，整合 / 驗收串行；並行按結構塊拆分、
  檔案不重疊。用戶驗收方式是開網頁看再給反饋。

## 部署

- 永久地址是 GitHub Pages 入口頁
  `https://ccc333bbb.github.io/game-dev-lab/`
  （`pages/index.html`，每款遊戲一個子路徑，
  如 `wangyun-village/`）；合併進 main 後由
  `.github/workflows/pages.yml` 自動部署。
- 不要再用臨時預覽連結當交付地址；臨時站只供短暫試看，
  交付時明說到期時間。

## 授權紅線（詳見 ASSETS.md）

- 🟢 CC0 / MIT（Quaternius / KayKit / Kenney / Poly Haven）可商用。
- 🟡 CC BY 等需署名登記；成品可用、原檔不可再分發的
  素材（Mixamo、Megascans、OpenGame GCD 類）只留本地 /
  私有，成品進 repo、原檔不進。
- 🔴 GPL / CC-BY-SA / NC / ND 只學思想，不抄碼不抄素材；
  粉絲 IP 注意商業邊界；無授權標示的專案只學做法。

## 目錄速覽

- `games/` 所有遊戲一款一資料夾（索引 `games/README.md`）
- `framework/` 知識樹、案例（`cases/`）、WBS
- `skills/` 遊戲開發技能；`experiments/` 只留試稿台
  （望雲村單 HTML 原型 v18 凍結參考，舊版在 `archive/`）
- `pages/` Pages 入口頁；`templates/` 共用模板

## 維護本檔

只在指令、邊界、文件位置改變時更新本檔；進度變化不更新。
保持精簡（約 150 行內）：每行不是可執行指令、硬邊界，
就是指向一份文件的路由；細節寫進被指向的文件，不要在兩處
各寫一份。
