# Kandria 任務機深拆（讀厚）

[索引](../open-source-games-index.md) · [第一波掃描](kandria.md) · [WBS](../progress-wbs.md)

> 深拆範圍（2026-12-29）：官方文件 `docs/quest system.mess`、`docs/dialogue format.mess` 全文 + `quest/` 子系統源碼（storyline/quest/task/trigger/scope，合計約 770 行）+ `save-state.lisp`／`serialization.lisp` 版本機制，逐行核對。授權：程式 zlib（可商用、保留聲明）；素材與世界數據不在 repo 授權內（付費商品）；上游拒絕 LLM 貢獻，只讀不送。以下只學思路、全部自寫，不抄碼。

## 一、四層結構：storyline → quest → task → trigger

不是三層是四層，頂層還有 storyline（整條劇本線，可多條並存，`known-quests` 只追蹤玩家已知的 quest——任務日誌只顯示已知，未接的不存在於 UI）。

| 層 | 角色 | 關鍵欄位 |
|---|---|---|
| storyline | 劇本包容器 | quests 表、known-quests、on-activate、variables |
| quest | 章節級，可多個並行、內含分支 | status、tasks 表、active-tasks、on-activate、author |
| task | 敘事主力 | status、causes、triggers 表、on-activate、on-complete、condition、invariant、marker |
| trigger | 「任務狀態變化時發生的事」 | name、task、title、status（inactive/active/complete） |

trigger 只有兩種子類：**action**（啟用時跑一段碼，跑完自動 complete；停用時跑 on-deactivate——生成/回收成對）與 **interaction**（掛在某個 interactable NPC/物品上的一段對話，啟用只是「變得可選」，完成靠對話播完）。quest 與 task 本身也能當 trigger 被啟用——**圖的節點和邊是同一種東西**，`on-complete` 就是一串「啟用這些名字」。

## 二、Task 五狀態機（文件說五態，源碼核實）

第一波記「四態」是錯的：文件與源碼都是**五態**——`inactive / unresolved / complete / failed / obsolete`（源碼用 `:complete`，文件寫 completed）。

- **obsolete 是關鍵發明**：多條 task 通往同一結果（替代解法），完成其一，其餘自動 obsolete。分支收斂不需要作者手寫清理邏輯。源碼實作：task 啟用時檢查 `causes`（前置 task）中是否有已啟用且為必需者，有則自廢——注意 `required-for-completion` 在源碼裡是 TODO 恆真，這是已知未完工處，我們實作時要把「必需/替代」顯式標在邊上，不要學這個坑。
- **非法轉移直接報錯**：complete inactive、fail 已 complete 的 task 都 error，不靜默忽略。狀態機的守衛寫在 setter 與方法分派裡，作者寫錯劇本立刻爆，而不是玩家玩到一半卡死。
- **condition / invariant 雙述詞**：condition 成立→complete（對話外完成：撿夠物品、到達地點）；invariant 不成立→fail（任務已不可能合理完成就自動失敗，不留殭屍任務）。兩者都是編譯過的閉包，`try` 每 tick 對 active task 求值。預設 condition 恆假、invariant 恆真——**不寫條件的 task 只能靠對話/trigger 完成，永不自動失敗**，安全預設。
- **quest 完成是衍生的**：active-tasks 空了就 complete quest（fail 同理）。quest 自己沒有 condition，章節結束完全由 task 圖決定——少一層要維護的真相。
- deactivate 回到 inactive（可重啟），reset 連變數一起歸零；`reset*` 保留變數——競速/重試類任務的現成機制。

## 三、任務定義數據格式：DSL 即數據

定義方式是巢狀巨集：`define-storyline → define-quest → define-task → define-action/define-interaction`，名字用路徑三元組 `(storyline quest task trigger)` 全域唯一，`find-named` 沿父鏈向上解析名字（trigger 裡寫 task 名、quest 名都找得到）。

- **condition/invariant/action 寫的是任意 Lisp 碼**，定義時 `compile-form` 編譯成閉包，閉包環境預綁 `task/quest/triggers/all-complete`。這是「劇本即程式」路線的極致：表達力無上限，代價是劇本不可靜態檢查、不可序列化、非程式員不可寫。我們是 JS 棧，對應物不是 eval 字串，而是**述詞註冊表**：condition 寫成數據（`{have:["mushroom",10]}`、`{near:"cave"}`），引擎查表求值——CDDA 的 condition/effect DSL 與 Kandria 的閉包是同一格子的兩種填法，我們選數據版（可檢查、可存檔、可給工具驗證）。
- **sequence quest 糖**：線性任務用子句表寫——`:have / :go-to（可帶 lead/follow NPC）/ :interact（now=立即觸發）/ :complete / :eval / :nearby / :wait`，每子句自動生一個 task+trigger，對話 body 直接內嵌。**80% 任務是線性的，給線性寫法一等公民的糖，分支才下沉到完整圖**——這條直接搬。
- marker 是 `(實體名 半徑tiles)`：標記中心加模糊半徑，故意不精確——地圖引導的「模糊度」是參數，不是精度問題。

## 四、變數作用域（scope）

storyline/quest/task/interaction 每層可宣告 `:variables`，讀寫沿父鏈向上找最近綁定（詞法作用域的劇本版）。讀不存在的變數回 NIL；寫未宣告變數會建綁定但 log warning——**宣告即文件，未宣告寫入是壞味道但不擋路**。對照 CDDA 變數四域（域=存檔域）：Kandria 的域是敘事層級，天然回答「這個旗標屬於哪個任務、任務 reset 時它跟著歸零嗎」。我們的旗標系統照抄這條：旗標掛在 task/quest/storyline 三級，reset 語義免費得到。

## 五、NPC／對話系統

- **可用對話由任務狀態決定**：NPC 身上掛的 interaction 集合 = 當前 active task 生成的那些；多個可選時出選單（interaction 的 title 就是選單文字）。NPC 本人沒有對話樹，對話樹是任務圖的投影——**先有任務狀態，後有對話**，與我們「事件日誌先行」同構。
- **default interactions 填死空氣**：無任務對話時，按「已完成 quest」由新到舊匹配一段閒聊（順序要反著寫，最新的在前）。NPC 永遠有話說，且話隨進度變——便宜的生活感，村莊村民直接適用。
- 對話格式（Speechless 基礎 + Kandria 擴充）：`!` 指令行執行命令（camera/move/setf/eval…），`{#@tag}` 嵌入在地化字串；eval 裡有一組**劇本專用詞彙表**：activate/complete/fail/active-p/have/store/retrieve/spawn/lead/follow/walk-n-talk/var/reset。這就是效果模組的宿主介面清單——對話能做的事被這張表圈定，表外做不到。我們定義對話指令時照這張表的形狀寫自己的（村莊版：give/take/flag/lead/follow/劍光演出…）。
- walk-n-talk：邊走邊聊，對話在玩家保有操控時播放（不可有選項）；interrupt 可插播。對照我們「按壓推進」規則：walk-n-talk 是例外形態，要單獨定規則（自動推進但可跳過），不要混進主對話。
- 熱更新：遊戲運行中可重定義 quest/task/trigger，`quest:update` 改狀態並印出 active 清單。劇本迭代迴路是秒級的——我們對應物是 dev 模式下劇本 JSON 熱載入+狀態面板。

## 六、存檔版本化

- 存檔檔頭是數據：`(:identifier save-state :version <版本符號>)`，版本是**類別**不是數字——每個版本一個 `version` 子類別，encode/decode 用多重分派按版本選方法；`versions/` 目錄保留 v0 的 world/save/module/binary 讀取碼；讀到舊版發 `save-file-outdated` 警告並走 migrate 遷移到當前版；不支援的版本在解碼前就擋下。
- 遷移是顯式函數 `migrate (save-state 舊版 當前版)`，不是「盡量讀」。
- 對我們：存檔 JSON 帶 `{identifier, version}` 檔頭，版本用字串枚舉，`migrations/` 目錄一版一檔，讀檔先驗版本再解碼。第一天就做，成本近零。

## 七、世界事件觸發

- 觸發的生成方向是**任務→世界**：task 啟用時把 interaction 掛上 NPC、action 生成敵人/物品；task 結束時 deactivate 全部 trigger（action 的 on-deactivate 負責回收）。世界物件不主動查任務，任務把「現在能發生什麼」推給世界。
- `try` 是心跳：storyline 對 known 且 active 的 quest 逐 task 求值 invariant/condition，trigger 也可被 try。事件不是中斷式回呼，而是每 tick 的述詞求值——確定性好、存檔只需存狀態不需要存待處理事件佇列（對照 Wesnoth 命令日誌：Kandria 存的是狀態快照，不是命令流；單機 RPG 快照夠用，多人才需要日誌）。
- spawner 完成也是一種 condition（`:complete (spawner)` 清完一波敵人）——戰鬥遭遇被收編進任務圖，不另開系統。

## 遷移清單（落到我們的 RPG 底層）

**P0（底層第一刀就含）**
1. 四層圖模型：storyline/quest/task/trigger，名字路徑唯一，find 沿父鏈解析。
2. Task 五狀態機含 obsolete，非法轉移報錯；邊顯式標「必需/替代」。
3. condition/invariant 雙述詞，數據版 DSL（註冊表求值，不 eval）。
4. 旗標三級作用域（task/quest/storyline），未宣告寫入警告，reset 連帶歸零。
5. 存檔 `{identifier, version}` 檔頭 + migrations 目錄 + 先驗版本再解碼。

**P1（村莊劇情開寫前）**
6. sequence 糖：`:have/:go-to/:interact/:complete/:wait` 子句表生線性任務。
7. interaction 掛 NPC、active 集合決定可用對話、default interactions 填閒聊。
8. 對話指令詞彙表（宿主介面圈定），`{#@tag}` 式字串嵌入。
9. marker 模糊半徑參數。
10. dev 熱載入劇本 + active 狀態面板。

**P2（之後）**
11. walk-n-talk 形態與其推進規則。
12. lead/follow NPC 引導（村民作息已有路徑系統，可接）。
13. spawner 收編進任務圖（戰鬥系統落地時）。

## 授權與邊界

程式 zlib 寬鬆，但我們仍只學思路自寫；素材/世界數據是付費商品不可碰；上游明文拒絕 LLM 貢獻，不回饋、不送 patch。已知未完工處（required-for-completion TODO）已標明，不學。
