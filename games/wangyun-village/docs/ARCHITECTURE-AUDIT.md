# 望雲村架構審計

**判定：模擬層可重用，望雲村仍有自己的 3D 入口與製作管線。** 改一場對話不必動戰鬥。撤掉一個關鍵人物要重查導航、時辰、退場、結局和舊檔。立刻把 3D 入口換成另一份 YAML 會在標題鏡位或開場失敗。[借潮](HARBOR.md)證明的是較小的可重用範圍。

行號指 [上游 792364e](https://github.com/ccc333bbb/game-dev-lab/tree/792364ed5c64609374eab6ff499572998486ee98/games/wangyun-village)。同步上游後 792364e..upstream/main 為空。歷史 [#11](https://github.com/ccc333bbb/game-dev-lab/pull/11) 已在基準。比對各合併提交的第一親本，避免把同期修復歸給其他人。

| 實際差異 | 有效投資 | 不能據此推論的事 |
|---|---|---|
| [#12](https://github.com/ccc333bbb/game-dev-lab/pull/12/files) · `git diff ec4fff1 150a9ca`，59 檔，+1769/−399 | `tools/modules.ts` 拒絕跨目錄撞名，`sim/story.ts` 依 on 索引，`bindings` 讓整套外觀、教學、決鬥和戰後對話可替換 | 四類資料拆到三個資料夾。刪 10_forge 仍留下對話、物品、地圖、教學。從 actors 移出動作常數方便共用，沒有消除動作到道具、音效與地點的約定 |
| [#13](https://github.com/ccc333bbb/game-dev-lab/pull/13/files) · `git diff 150a9ca 792364e`，8 檔，+202/−2 | 不進正式入口的文字樣本，能驗重問、存讀與結局旗標 | `fixtures/coffin.ts` 繼承裁縫與全村，以文字代表移動和勝負。12 組沒有涵蓋全部順序，見[獨立審稿](STORY-REVIEW.md) |

## 原有資料流與控制權

下圖的實線表示讀取、呼叫或產生，虛線是回呼和執行中的反向操作。紅色區塊最常在更換故事時一起改。

```mermaid
flowchart TD
  A["data 根檔、modules、dialogues、zones、bindings"] --> B["tools/yaml-data + modules + Zod"]
  B --> C["verify-bindings + story-links"]
  M["public / 動作表 / 房型表"] --> C
  C --> D["Vite virtual:game-data"]
  D --> G["main → Game"]
  D --> R["GameCore / GameState"]
  K["鍵盤 / 觸控 / 手把"] --> G
  G --> N["DialogueRunner / Battle / 排程"]
  N --> R
  R --> S["Story → DSL → state"]
  S -. 同步觸發 .-> S
  S -. signals .-> G
  R --> L["快照 + 命令 + 雜湊 → localStorage"]
  L --> R
  G --> V["Director / Three / Audio"]
  M --> V
  G --> U["Ui / Panels / HUD"]
  U -. 讀狀態與派送操作 .-> G
  V -. 可見角色和位置決定互動候選 .-> G
  T["tests/fixtures + tools/variant"] --> X["隔離測試及預覽"]
  D --> X
  classDef story fill:#f9dbce,color:#362118,stroke:#8f4930
  class G,V,U story
```

- 基準 85 個 `src/**/*.ts`（含宣告檔）。[逐檔抽取](evidence/review/imports.txt)單行、相對路徑的靜態 import/export-from，按檔案對去重，215 條一般依賴，102 條明示 type 依賴。一般邊 DFS 未見環。加上 type 才看見 Battle ↔ brains、layout ↔ house/mason、Game ↔ Ui、Ui ↔ Panels、Director ↔ Doll 等。統計不含動態 import、JSON、虛擬模組或執行時訊號。
- **真正可分開跑**。sim 的一般靜態引用沒有進入 render 或 ui。命令回滾、獨立 RNG、商店庫存、數值、空間、讀檔可在 Node 驗。可變狀態按局分開。定義仍可被 JS 改寫，測試必須複製。排程以 Zone / GameData 物件作快取鍵，重用後原位改資料可能沿用舊路。
- **實際雙向耦合**。Ui 取得整個 Game、直接開關選單與派命令。Game 又呼叫 Ui，讀 Director 的可見角色進行交談。這是功能邊界問題。拆 TypeScript 介面消除 type 邊不能修復離場時找不到任務交接人。先驗可見性、交接和實際按鍵。
- **隱式順序**。模組檔名排序 → 同一 on 宣告順序 → 每個條件看到前一個效果。交換 `30_mason/events.yaml` 末兩個 shigan_home 監聽器，先把 npc.shigan 寫成 home，就拿不到半玉。priority 在基準無排序用途。對話只選第一個成立的 entry，next 與 onEnter 各有不同記錄時點。物品和地圖鍵的生命週期長於腳本。
- **容易過度抽象的地方**。look 不負責執行期換裝，keeper 不開店，signal:duel 的實際交戰仍靠 flags 及出生條件，enemy.model 也不等於 Director 載入的路徑。再加職業繼承樹或任務 next 圖無法統一這些行為。讓真實消費端、驗證器和試玩案例先共用既有定義。

## 故障帳

高＝可能卡關、重發獎勵或使存檔失效。中＝錯誤內容、製作成本或載入回歸。低＝容易誤讀。成本為相對範圍，小限一個模組，中跨兩個以上並需回歸，大含場景或重新製作。以下列的是本輪處置及剩餘工作。[探針原始結果](evidence/review/before-probes.json)可與[修後](evidence/review/after-probes.json)比對。

| 嚴重／成本 | 基準程式位置、重現及影響 | 本輪與後續 |
|---|---|---|
| 高／中 | `src/sim/core.ts:117,245–262` 將 tea_offer 索引 0 存下再反轉。舊快照進度 active，續存 replay=false。純 next 選項還可能改義卻不改雜湊 | 支援節點內 ID，重放核對失敗從快照另記。無 ID 舊選項調序必做版本遷移 |
| 高／中 | `src/sim/migrate.ts:20–40` 2→3→4 搬去已刪中繼圖會中止，逐名寫入會讓人物對調撞名。同版刪圖原先仍能 load | 延後到最後解析出生點、同步改鍵、同版驗欄位與引用，跨作品拒讀。舊劇情自由旗標仍要逐項設計 |
| 高／小 | `src/ui/ui.ts:127–128` 收選單再讀檔。自動槽 rules=999，續行後黑幕不退，不能改選手動槽。敗北也有相同風險 | [回復測試](../tools/review-recovery.mjs)量到黑幕 opacity=1、標題數 0。拒讀後還原選單，驗改選手動槽及就近復甦 |
| 高／中 | `src/sim/migrate.ts` 未涵蓋擊倒統計。獨立作品先殺獒、後把敵種改名，即使已轉換事件和出生點，舊擊倒數仍無法讓證人出現 | 增加 enemyKinds 與敵種存在檢查。[先打再接](../tests/harbor.test.ts)實跑到新結局，未映射明確拒讀 |
| 高／中 | `src/sim/core.ts:99` 與 `dsl.ts:114–116` 從 05:40 休息 60 分，06:00 事件消失。一般跨時判斷也只看到終點 | 共用逐整點處理，實驗含睡到翌日、限定時窗及循環。正式版沒有 hour 監聽器 |
| 高／中 | `src/sim/story.ts:13–30` 無條件互相 fire 或寫回自身階段，遊玩才爆深度。錯寫 quest_missing_done 會永遠等不到 | 直接與隱式觸發建索引、拒絕無條件環。once 先登記，條件環仍靠深度 8 和命令回滾。互斥條件與無解任務需路線證人 |
| 高／中 | `tools/story-links.ts:22–49,100–128` 原本漏 skill、looted、slain、敵種、變數域。兩地同名拾取共用 `state.looted[id]` | 新增反查、全圖拾取與敵人出生 ID 唯一性。區域性 portal 可同名，作導航目標須唯一 |
| 高／中 | `src/sim/schedule.ts:66–89`、`game.ts:140`。刪 smithy.links 或 trail.camp，入口引用正確仍會斷勤或無法復活 | 編譯查雨天、跨夜、路網、建築門、出生碰撞和復甦點，支援對向門點直通。仍有限定村莊樓梯與特殊地形 |
| 高／中 | `src/sim/goals.ts:16–24`、`game.ts:117–119`。讓唯一任務 NPC 的 when=false，關聯完全合法但標記為零。比試後預設敵種同名人物接話 | [刪角／代管](WORLD-REVIEW.md)及決鬥關聯檢查。死亡、轉職與離開都要另寫替代接案人和舊狀態入口。導航找圖時未全面判斷條件門 |
| 高／小 | `data/modules/20_valley/events.yaml` 的 ev_gu_win 每敗給 25 XP，`data/dialogues/gu.yaml:57–60` 免費滿血再試。五敗可升到 3 重餘 5 點 | [真 Battle 對照](../tests/crossroads.test.ts)隔離版只付一次，仍可重試。正式數值保留，需決定它是否算陪練，再調整經濟與既有進度 |
| 中／中 | `src/main.ts:26` 綁死兩名首載人物，`tests/render-data.test.ts:35,51–53` 假設 ID.glb。`render/director.ts:33,39,64,125,167` 仍有敵種表、石匠村名單及特製衣裝 | 首載按鏡位，實測訂正模型掛接。actor.model 可換整套，NPC 身份、服務、關係分別設定。敵種與人形、專用武器尚未完全分離 |
| 中／大 | `game.ts:31,49,58,62,106`、`ui/guide.ts:10–14`、`ui/panels.ts:44,131`、`sim/core.ts:140,174`。改主角與地圖要動說話者字面判斷、手冊、鏡位、服裝與配方 | 短篇起點與存檔分區已解。正式版仍保留沈雲歸、灶婆婆演出、herb 和 iron_ore。新 3D 世界須另做開場、演員與 HUD 驗收 |
| 中／中 | `game.ts:126–146` 延遲對話只核區域，讀同圖另一局仍可能回來。非對話發 teleport 或 shop 等未必即時重建、開店 | 延遲回呼再驗 Battle 實例。新整點事件先限狀態與手札。要在戰鬥中轉場須先做 Game 流程測試 |
| 中／中 | `src/data/actions.ts` 的 work 按地點尾碼，`workSounds.ts:15` 分石敢，`audio.ts:240,318` 分場景，`spoken.ts` 檔名沒聲線。換聲線不換字會沿用舊聲 | 發版前查媒體缺件、動作庫、字型與語音。新台詞仍須錄製、聽審；GLB 存在不保證骨架與服裝適用 |
| 中／小 | `tools/yaml-data.ts:37–47` 監看任何 YAML，更動測試內容可讓正式開發頁重整。舊預覽走資料副本，可能漏掉來源組裝錯誤 | 限定監看根目錄，兩個新預覽獨立編譯、存檔與資料。正式版不引入測試，建置後另掃代表字串 |
| 低／小 | `src/data/schema.ts` 的 priority、look、自由 layout 和字串旗標可讓作者誤信設定即生效 | 保留舊格式，明列[操作合約](CONTENT-AUTHORING.md)。不再用未消費欄位控制新功能 |

## 放大十倍最先壞在哪裡

最先失去把握的是**可達性與製作覆核**。`tests/data.test.ts:together` 對選項條件的各種值做笛卡兒積，獨立布林旗標每加一個最壞情形翻倍。劇情還要與時段、物品、舊檔、退場交叉。每幀 `Director` 要查村民位置，材質與骨架負擔也不會因 on 索引降低。先保留風險路線、故障注入與分區畫面抽測，量到角色更新或模型成瓶頸再做可見區域索引。合成資料只量了 Node 載入、引用和事件，見[壓測](STRESS-TEST-REPORT.md)。
