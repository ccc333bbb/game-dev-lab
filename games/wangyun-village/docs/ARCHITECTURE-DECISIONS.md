# 決議 005 · 保留模擬，重劃內容驗證與存檔邊界

2027-01-02，基準 [792364e](https://github.com/ccc333bbb/game-dev-lab/commit/792364ed5c64609374eab6ff499572998486ee98)。依據[審計](ARCHITECTURE-AUDIT.md)、[引擎實作研究](ENGINE-RESEARCH.md)、[六項試驗](STRESS-TEST-REPORT.md)。

## 選 B

A、C 是相同需求下的工程估算，沒有做另外兩套引擎跑分。小指單一入口加測試，中指跨編譯器、模擬或 UI，大指換存檔契約、重做原版通關與演出。沒有以 Agent 生成速度推算一般團隊工期。

| 維度 | A 保留原結構，逐點修 | B 保留核心，重劃邊界 | C 另寫內容和模擬核心 |
|---|---|---|---|
| 開發 | 小。補缺欄位和關卡腳本 | 中。實際 src 15 檔 +269/−78，另有工具、隔離包和測試 | 大。需重接 Battle、DialogueRunner、Game、UI、渲染與兩套存檔 |
| 維護 | 低起步，每次搬遷都要記得例外 | 共用編譯、時間和復活選點，版本映射仍要維護 | 短期要同時維護舊版與轉換器 |
| 擴充 | 同村支線便宜，異作仍要先造假村落 | 可換資料根、試作兩地短篇。新 3D 世界仍需入口 | 若多款完整 3D 作品確有共通需求才可能回本 |
| 執行效能 | 小改預期接近原版 | 碰撞驗證只在編譯，載入與讀檔成本上升。未新增每幀事件輪詢 | 未知。重寫本身不會減少貼圖或骨架 |
| 除錯 | 缺角到夜間或結局才發現 | 來源欄位、反查、逐命令核對及失敗案例可重跑 | 原錯誤和轉換錯誤交織，先要等價測試 |
| 自動化 | 可沿用 369 項，資料異常仍分散 | 451 項，另有兩個隔離瀏覽器入口和對照探針 | 需跨兩個執行器對照結果、時序與信號 |
| 存檔 | 只能逐案救援，舊索引可能重播錯誤 | 同作品舊快照驗證、逐版改鍵、明確另起鏈 | 需要長期保留舊讀取器或接受斷代 |
| AI 接手 | 得搜完整 src 和歷史假設 | 從 ID、範本、故障試驗和遷移表開始 | 新語言、轉接規則與舊案例都得學 |
| 非程式作者 | 寫 YAML 簡單，跨檔後果難找 | 可複製真實小包、查引用再試玩。複雜場景要工程協作 | 可日後配專用編輯器，但要先建、教、維護 |

**否決 A 的實證**是基準 12 個錯誤設定能通過，及不同遊戲同版本沒有存檔邊界。**暫不選 C** 是既有命令、戰鬥與條件可支撐獨立新主角與雙結局，原版 108 檢查點可以完全對齊。重寫仍必須處理手冊、鏡位、服裝、聲音、文字和存檔取捨。若第二個獨立 3D 世界仍須複製 Game 或每個新劇本都新增 sim 分支，再以兩個實際世界抽取共同入口。

## 修改了哪些舊決定

| 歷史 | 維持與取代 | 實作 |
|---|---|---|
| [001](MODULAR-RPG.md) 模組及順序 | 保留根檔＋排序組裝、同步事件與單一 GameData。關聯檢查加入自動事件來源、顯式和隱式無條件循環、起始裝備、世界鍵及技能。未引入新 DSL 或相依 | [5c9d933](https://github.com/fallrising/game-dev-lab/commit/5c9d933e8180ae1faf225b7bc19ccbc89634d374) |
| [003](MODULAR-RPG.md#phase-two) 人物與地圖 | 仍採整組模型掛接。取代標題兩個固定 NPC、分散的復活選點及只驗 place 存在。以實際地形、路網和距離預載作準；原測試額外保留兩個舊模型的預算 | [5c9d933](https://github.com/fallrising/game-dev-lab/commit/5c9d933e8180ae1faf225b7bc19ccbc89634d374)、[新衣鋪](WORLD-REVIEW.md) |
| 003 存檔及選項 | 取代只在版本不同時驗引用、中間版本也須有地圖、純位置重播。舊存檔格式 1 和原劇情 revision 2 不變。穩定 choice ID 限新寫的選項，純 next 調序仍需升版 | [d7821b7](https://github.com/fallrising/game-dev-lab/commit/d7821b75ef62ea8ac09d9277370d0cec245f340e)、[遷移說明](CONTENT-MIGRATION.md) |
| 存檔後續驗證 | 把敵種擊倒統計與世界出生點分開遷移。原 UI 拒讀後沒有路可走，改為恢復標題或敗北選單 | [5217518](https://github.com/fallrising/game-dev-lab/commit/5217518bd8b04c6ba8bda83787dfe5e62dc83d9b)、[944d5ed](https://github.com/fallrising/game-dev-lab/commit/944d5edc19d68e5f2532bac4f93460dd9855bcd8) |
| 003 快轉 | 等待、睡眠、自然走時都在整點處理。避免損壞日誌造成不受控的迴圈，單命令超過 366 遊戲日會拒絕。此防護值高於現有任一操作 | [d7821b7](https://github.com/fallrising/game-dev-lab/commit/d7821b75ef62ea8ac09d9277370d0cec245f340e) |
| [002](STORY-REBUILD.md)、[004](CASE-REVIEW.md) | 保留原提案和十二次試讀。驗證的範圍收斂到條件與終態。新增 960 次交叉試驗不能證明玩家理解；正式故事維持原作 | [36cbc58](https://github.com/fallrising/game-dev-lab/commit/36cbc5807b0422b05b9d35f863f469b96bf16715)、[審稿](STORY-REVIEW.md) |

[初始探針](https://github.com/fallrising/game-dev-lab/commit/90ecbd56731de207706314bcf4e03177838c399a) → [模擬與存檔](https://github.com/fallrising/game-dev-lab/commit/d7821b75ef62ea8ac09d9277370d0cec245f340e) → [編譯與世界](https://github.com/fallrising/game-dev-lab/commit/5c9d933e8180ae1faf225b7bc19ccbc89634d374) → [改主線](https://github.com/fallrising/game-dev-lab/commit/0f34280e367c3b74a789244ba350f4648294d89e) → [獨立短篇](https://github.com/fallrising/game-dev-lab/commit/2d21ec7d5eac3b337f0b055e94a465a8ca82375d) → [換角改圖](https://github.com/fallrising/game-dev-lab/commit/e3a83204de660e3eaf63e0835961869a8cab2bd3)。最後一組測試也使用短篇的雙圖作通勤試驗，反向撤回時先處理使用者再處理依賴。

## 保留的風險與下一步

1. 先在隔離故事把兩種調查方法變成不同的擔保人與可反駁證據，再做真人盲測。確認戰敗是否可練功，樣本已示範分開獎勵與重試。
2. 下一次改圖前，補條件門可達性與跨戰鬥、選單、時鐘的轉場試驗。讓演出與對話入口消費明示的角色 ID，逐步撤掉台詞比對。涉及存檔先規劃升版。
3. 量真機載入、讀檔、幀尖峰與聲音。若長檔驗鏈阻塞操作，先在淡出階段量實際大檔和最慢裝置，再做分段驗證。勿默默捨棄無法通過驗證的快照。
4. 暫緩圖形編輯器。先記錄編劇每次改角、插節點和查斷鏈的時間。反覆出現座標或時序錯誤時，先做唯讀預覽，避免另一份寫回格式和雙向同步。
