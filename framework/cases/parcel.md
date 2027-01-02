# Parcel（PostgreSQL-backed job queue，AI 製造但非垃圾的參考實作）

來源：https://github.com/ayushpatil0810/parcel ；分析日期 2027-01-02。
證據等級：repo 本體與 README 已讀 📄／✅（讀文件）；未執行其程式碼，
測試與 benchmark 數字為 repo 自報 📄，未獨立重跑 ❓。

## 基本資訊
- 類型：分散式 job queue／durable job execution service，非遊戲、非遊戲工具；
  收錄理由是系統設計與 Agent 產物品質判讀，不是玩法借鑑。
- 技術棧 📄：Go（README 寫 Go 1.27.4）、PostgreSQL 17.12、pgx v5.14.0、
  Goose v3.30.2 migration、Docker Compose、HTTP API、Prometheus metrics。
- 作者／狀態 📄：ayushpatil0810；repo 建立 2026-12-25，分析時 32 commits、
  0 star、0 fork、0 release、0 tag。原名 TaskForge，後改名 Parcel，
  README 附舊部署升級說明。
- 規模 📄（前一輪讀 repo 統計）：非測試 Go 約 3,700 行、測試約 2,400 行；
  文件 docs/01–09 規格＋ADR（decision records）＋progress.md 逐 slice 紀錄。

## 一句話
把教科書級「資料庫即佇列」逐項實作並驗證的學習型參考實作，偽裝成產品；
學系統設計很好，上生產沒理由——成熟替代品 River、pg-boss、Oban 都久經考驗。

## 判定：是 AI「垃圾」嗎？
結論：幾乎肯定是 AI Agent 製造，但不是垃圾。判準拆開看：

### AI 製造的證據（硬）
- 2026-12-25 一天內 31 個 commit，從規格匯入一路做到 benchmark 與改名 📄。
- `AGENTS.md` 明寫給 coding agent 的強制流程，並有一句
  「Never describe the product as a tutorial, toy, or practice exercise」——
  學習專案想裝產品的自白。
- learning walkthrough 被刻意留在本地不公開，讀者無法驗證作者本人學會了沒有。
- 0 star、0 release、無使用者證據，產品定位與證據不相稱。

### 不是垃圾的證據（同樣硬）
垃圾的定義是生成量大、無驗證、似是而非；它相反：
- 真 PostgreSQL 整合測試，不用 mock 冒充鎖定正確性；測試量約為本體的 2/3。
- `progress.md` 逐 slice 記錄驗證指令與結果，benchmark 有原始紀錄
  （自報 100k noop job 49 秒、約 2,000/s，量級合理 📄 未重跑）。
- README 主動寫 operating limits：at-least-once、PostgreSQL 是單一故障域、
  嚴格優先級會餓死低優先級、retention 靠人工、取消依賴 handler 合作。
- 明確不承諾 exactly-once，並寫明 handler 對外部系統要自己做 idempotency。
  這句話是分水嶺——垃圾專案通常宣稱 exactly-once。

### 定位問題（品質之外的真問題）
- handler 只能是編譯進去的受信任 Go 程式碼（trusted handler），
  不是通用佇列產品，是單一部署範圍內的參考實作。
- 單一 bearer token、無多租戶；retention 完全靠 operator 人工政策。
- 輪詢＋嚴格優先級在 backlog 大時的 DB 競爭與餓死、多 worker 擴展時
  PostgreSQL 何時成為瓶頸，未被證明 ❓。

## 劇情 / 玩法 / 美術
無劇情、無玩法、無美術，是後端基礎設施。替代目標句：
「提交 job → 原子 claim → lease 執行 → 完成／重試／死信 → 可查 attempt 歷史」。
介面是 HTTP API（提交、查 job/attempt/queue/worker）＋私有 ops listener
（/healthz、/readyz、/metrics）。

## 引擎 / 技術：設計理論
正統「資料庫即佇列」學派，每個決策有 ADR：

1. **PostgreSQL 同時當儲存與協調者（ADR-001）**：不引入 Redis/Kafka；
   短交易＋`FOR UPDATE SKIP LOCKED` 做原子 claim。
2. **at-least-once ＋ fencing（ADR-002）**：每次 attempt 發新 lease token；
   續租、完成、失敗、取消確認都必須在 DB 端同時比對 job id、running 狀態、
   worker id、token、DB 時間未過期。過期舊主人寫不進狀態——
   分散式鎖的經典教訓：鎖會過期，要用 fencing token 擋 stale writer。
3. **提交 idempotency**：idempotency key ＋ SHA-256 request fingerprint；
   同 key 同內容回原 job，同 key 不同內容回衝突。
4. **bounded concurrency / backpressure**：固定 worker slots，一個空位領一個、
   不預抓（no prefetch）。
5. **重試與死信**：指數退避＋equal jitter、有限預算；dead-letter 是終端狀態，
   replay 建新 row 保留血統、不改原紀錄。
6. **合作式取消**：持久化取消請求、handler context 取消、
   終局由先 commit 者決定。
7. **可觀測性邊界**：metrics 固定 label 控制 cardinality；
   log 遮蔽 payload 與 token；liveness（/healthz）與 readiness
   （/readyz，查 migration 相容與 DB 可用）分離，drain 期間 readiness 先掉。

## 數值
- 自報 benchmark 📄：100k noop job 49 秒、約 2,000/s，未獨立重跑 ❓。
- 無遊戲經濟；對應的「數值」是重試預算、退避參數、lease 時長、
  worker slots——皆為有界設計（finite budget），無無限重試／無限累積。
- 餓死風險明寫：strict priorities 可餓死低優先級，是已知取捨非隱藏 bug。

## 運營
- 發布渠道：GitHub 公開 repo，Docker Compose 一鍵起
  （PostgreSQL＋migration＋API＋worker，API 在 127.0.0.1:8080）。
- 無 release、無使用者數據、無變現資訊 ❓；CI 跑 build/test/vet/race、
  gofmt、fresh PostgreSQL 上首跑與重跑 migration 📄。

## 授權 🔴
- repo 根目錄無 LICENSE 檔（2027-01-02 讀根目錄清單確認 ✅）：
  無授權標示＝🔴 只學思想，不抄碼、不 vendor、不進我們的 repo。
- 概念層（SKIP LOCKED、fencing、idempotency fingerprint 等）
  皆為公開系統設計常識，可自由借鑑做法並自行實作。

## 可驗證的系統設計概念（對照表）
每項它都有對應測試，可讀測試或自行重跑驗證；下列為 repo 自報證據 📄，
本輪未執行 ❓：

| # | 概念 | 驗證方式（它的做法） | 我們對應處 |
|---|---|---|---|
| 1 | 並發 claim 原子性 | 8 claimant 領 48 job 無重複；attempt row 同交易寫入；注入失敗整筆回滾 | 放置版派工佇列領取、伺服器權威結算 |
| 2 | Fencing 擋 stale writer | 錯 worker／錯 token／過期租約的完成請求被拒 | 離線結算與線上操作競態、存檔版本守衛 |
| 3 | Lease 過期回收 | kill worker 後另一 worker 等租約到期、關舊 attempt 為 `lease_expired`、第二次 attempt 成功；多 sweeper 競爭只回收一次 | 放置 MMO worker 崩潰復原、派工段回收 |
| 4 | 取消競態 | 36 次 completion-vs-cancellation 賽跑，先 commit 者定終局；取消 commit 後不許成功 | 任務五態（Kandria）終局判定、戰鬥中斷 |
| 5 | Idempotency 並發 | 24 個同 key 同時提交只建一個 job；同 key 異內容回衝突 | 命令日誌重播去重、商店購買防重複扣款 |
| 6 | 優雅關閉 | drain 期間不領新 job、進行中 attempt 完成、readiness 先掉 | 伺服器維護／版本更新時的結算完整性 |
| 7 | Liveness／readiness 分離 | DB 掛時 healthz 仍 200、readyz 與提交回 503、資料不丟 | 部署健康檢查、Pages／後端上線判定 |
| 8 | 可觀測性邊界 | metrics 固定 label、log 遮蔽 payload/token | 試玩報告與 log 不洩漏、指標不爆炸 |

未被它證明、值得質疑 ❓：backlog 大時輪詢＋嚴格優先級的 DB 競爭與餓死；
多 worker 擴展的 PostgreSQL 瓶頸點；retention 人工政策的實際運維成本。

## 可借鑑 / 對接（按價值排序）
1. **故障合約寫法**：crash 在 claim 前／claim 後／外部副作用後／
   完成 commit 後四種結局逐一寫明。對接點：望雲放置伺服器權威結算與
   離線結算的規格文件——先寫故障結局表，再寫結算邏輯；host 是
   `games/wangyun-idle/` 未來的 server 層與命令日誌重播。
2. **Fencing 測試清單**：上表 1–5 直接改寫成我們的驗收測試清單
   （派工領取、結算競態、購買去重），不抄碼、只借測試情境。
3. **文件分工**：規格（docs/01–09）、決策（ADR）、進度（progress.md）、
   入口（AGENTS.md）四份各司其職——但它的 AGENTS.md 是反面教材：
   把 agent 流程、學習筆記、progress 維護全塞進口、要求每 slice 更新
   progress，正是「AGENTS.md 被當 progress 用」的極端版；
   我們已於 2027-01-02 把根 AGENTS.md 改為路由表，勿重蹈。
4. **誠實 limits 段**：README operating limits 的寫法可搬到我們的
   遊戲／工具 README——先寫不承諾什麼，再寫功能。

## 未驗證
- 未執行其程式碼：測試全綠、benchmark 2,000/s、CI 狀態皆自報 📄。
- 作者本人理解程度無法驗證（walkthrough 不公開）。
- 生產可用性未驗證且不建議驗證：要用佇列選 River／pg-boss／Oban。
- 若要複核：clone 後跑整合測試（需專用 PostgreSQL＋CREATEDB role），
  重跑上表 1、2、5 三項即可定性，不必全跑。
