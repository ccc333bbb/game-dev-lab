# Wesnoth 深拆 — 存檔 / 重播 / 事件系統（第二波讀厚）

> 回連：[索引](../open-source-games-index.md) · [第一波掃描 wesnoth.md](wesnoth.md) · [WBS](../progress-wbs.md)
> 來源（2026-12-29 核實）：官方 wiki SavefileWML / ReplayWML / EventWML（2025 年修訂版）+ GitHub wesnoth/wesnoth master 原始碼檔名與標頭（`src/replay*`、`saved_game*`、`synced_context.hpp`、`random_synced.hpp`、`game_events/`）。未 clone 全倉、未抄碼。
> 一句話：**存檔 = 快照 + 命令日誌 + RNG 種子；重播是把日誌重跑一遍；多人是把日誌即時傳給別人重跑。** 三者共用同一條「synced command」管線，事件系統則是掛在這條管線上的劇本觸發層。

---

## 1. 存檔格式：四型存檔、五個區塊

存檔是 WML 文字（可選 gzip 壓縮；關掉壓縮就能直接讀改）。依型別包含不同區塊（SavefileWML 表格核實）：

| 區塊 | start-of-scenario | expanded start | replay | in-game |
|---|---|---|---|---|
| 通用資訊/統計（version、campaign、difficulty、random_mode…） | ✓ | ✓ | ✓ | ✓ |
| `[scenario]` 關卡本體 | – | ✓ | – | – |
| `[snapshot]` 當前狀態全快照 | – | – | – | ✓ |
| `[replay_start]` 第一回合起點全快照 | – | – | ✓ | ✓ |
| `[replay]` 命令日誌 | – | – | ✓ | ✓ |
| `[carryover_sides_start]` 跨關結轉（金/召回名單/變數/種子） | ✓ | ✓ | – | – |
| `[carryover_sides]` 結轉工作副本 | – | – | ✓ | ✓ |

關鍵設計點：

- **in-game 存檔同時帶快照和日誌**：正常載入讀 `[snapshot]`（快）；勾「Show replay」則從 `[replay_start]` 起點重跑 `[replay]` 日誌。同一檔案兩種讀法。
- **expanded start** 內嵌 `[scenario]` 本體，不必回讀內容包——網路多人開局時 host 把這型存檔發給其他 client，各自載入同一關卡定義，保證數據一致。
- **carryover 分 start / 工作副本兩份**：`carryover_sides_start` 全程不動（重玩本關的依據），`carryover_sides` 是消耗品——用掉的結轉從裡面移除，關卡結束時把下一關的結轉加進剩餘部分。內含 `[variables]`（全部劇本變數）、`random_seed` / `random_calls`、`[menu_item]`。
- **random_mode 三檔**：`""` 一般隨機（Mersenne Twister）；`deterministic` 載入種子使同樣攻擊重載後結果不變；`biased` 半確定。確定性是可選模式，不是全域強迫。
- 版本不同載入時警告詢問，不硬擋——相容策略是「盡力載入 + 明示風險」。

## 2. 命令日誌：[replay] 與 [command]

`[replay]` 是自關卡開始的全部動作序列，每動作一個 `[command]`（ReplayWML 核實）：

- **獨立命令**（`dependent=no`）：`[start]`（初始化、存隨機數）、`[move]`（路徑座標串）、`[recruit]`/`[recall]`（單位類型/id + 位置）、`[attack]`（武器索引 + 攻守座標）、`[disband]`、`[end_turn]`、`[init_side]`（觸發回合開始事件）、`[fire_event]`（右鍵選單等手動觸發事件）、`[custom_command]`（Lua 註冊的自訂命令 + 任意 `[data]`）、`[auto_shroud]`/`[update_shroud]`（迷霧開關）。
- **依附命令**（`dependent=true`）：屬於前一個命令的子選擇——`[choose]`（升級分支/對話選項的索引）、`[input]`（Lua `synchronize_choice` 的回傳）、`[random_seed]`（動作消耗隨機時的新種子）、`[global_variable]`、`[map_data]`。這解決了「命令執行中途需要玩家輸入」的同步問題：輸入本身也被記錄成日誌條目。
- **`[checkup]` 校驗**：獨立命令可附 `[checkup][result]`，記錄原局產生的結果數據（如攻擊的 chance/damage/hits/dies）。重播/多人重跑時比對，**不一致即偵測出 OOS（out of sync）**——日誌不只重現，還自帶斷言。
- 命令只記**意圖與參數**（移動路徑、武器索引），不記結果狀態；結果由同一套模擬重算。這是日誌能小、能傳輸、能校驗的前提。
- 已知坑（官方文件明示）：`defender_weapon=-1`（本地選最佳武器）已棄用，因為本地選擇在各 client 可能不同 → OOS。**凡是「本地推導」都必須改成「記錄決定」**。

## 3. 重播與多人：同一條 synced 管線

原始碼層面（master 檔名/標頭核實）：`synced_context`（`run` / `run_and_store`，狀態 UNSYNCED / SYNCED / LOCAL_CHOICE）、`synced_commands`、`synced_checkup`、`synced_user_choice`、`random_synced`（synced_rng，MT 產生器 + 種子產生器注入）、`replay_recorder_base`、`replay_controller`。

機制拆解：

1. **所有改變遊戲狀態的動作都必須經 synced command 執行**：本機玩家操作 → 封裝成 command → `run_and_store`（執行 + 寫入日誌）；重播時讀日誌 → `run`（只執行）；多人時 command 經 wesnothd 轉發 → 其他 client `run`。**同一函數、三種來源**（synced_context 標頭原意：replay 與 real game 呼叫同一函數）。
2. **隨機只准走 synced_rng**：種子由命令流同步（`[start]` 與 `[random_seed]` 依附命令），`random_calls` 計數對齊。非同步上下文（UI、本地動畫）用另一條 RNG，絕不混用——混用即 OOS。
3. **玩家中途選擇走 synced_user_choice**：升級選分支、對話選項這類「執行中需要輸入」被抽象成同步點，結果寫成 `[choose]` 依附命令，其他 client/重播直接讀結果不再詢問。
4. **伺服器極薄**：wesnothd 只轉發 command 與存檔，不跑模擬。代價已知：防作弊弱（改 client 即可）、版本與內容必須完全一致（靠 expanded start 分發關卡定義 + 版本檢查緩解）、OOS 需 checkup 偵測 + 專門的 out-of-sync 存檔供除錯。
5. **確定性要求清單**（由上述反推）：模擬邏輯無浮點平台差異依賴（整數結算為主）、無本地時間/本地隨機混入、迭代順序固定、所有本地推導改記錄決定、內容數據版本一致。回合制使這一切可控；即時遊戲要同等保證需 lockstep + 固定步長，成本高一截。

## 4. 事件系統：[event] 觸發器

EventWML 核實的結構：`[event]` 掛在 `[scenario]` / `[unit_type]` / `[era]` 下，`name=` 必填（可逗號多名、可含變數如 `turn $disaster_turn`，觸發時才代入），`id=` 防巨集重複展開導致事件註冊兩次（官方「Trap for the Unwary」：同巨集展開兩次 = 事件執行兩次，給 id 可去重）。

- **選項**：`first_time_only`（預設只觸發一次）、`remove`（觸發後移除）、`priority`（同名事件執行序）、`delayed_variable_substitution`（巢狀事件延遲代入）。
- **過濾器組**：`[filter]`（主單位）、`[filter_second]`（次單位）、`[filter_attack]` / `[filter_second_attack]`、`[filter_condition]`（變數條件）、`[filter_side]`、`filter_formula`。觸發名 + 過濾器 = 條件，標籤內 DirectActions = 動作清單（生單位、對話、改地形、改變數、`[fire_event]` 串連自訂事件、巢狀 `[event]` 動態註冊新事件）。
- **預定義事件名**（引擎在固定時機派發）：無過濾組——`preload`/`prestart`/`start`、`new turn`/`turn X`/`side turn`/`turn refresh`/`side turn end`/`time over`、`enemies defeated`/`victory`/`defeat`/`scenario_end`；有過濾組——`moveto`/`enter_hex`/`exit_hex`/`sighted`、`pre attack`/`attack`/`attack end`/`attacker hits|misses`/`defender hits|misses`、`last breath`/`die`、`capture`、`prerecruit`/`recruit`、`prerecall`/`recall`、`pre advance`/`advance`/`post advance`、`select`、`menu item X`、`unit placed`。不在清單內的名字 = 自訂事件，只能被 `[fire_event]` 觸發。
- **多人安全分級**（官方明列）：事件分 synced / unsynced 兩類。需要玩家輸入或隨機的 WML 只能寫在 synced 事件裡（moveto、die、attack、turn 系列…），因為數據要等網路同步點才齊；`select`、`preload`、`local_victory/defeat` 是 unsynced，裡面改狀態必 OOS。還有傳染性陷阱：synced 事件被 unsynced 上下文間接觸發（如 `[unstore_unit]` 引發 advance）也會不同步。
- **事件與日誌的關係**：事件本身不入日誌——它是確定性模擬的一部分，重跑命令時自然重觸發；只有「玩家經選單手動觸發」才以 `[fire_event]` 命令入日誌，事件內的玩家選擇以 `[choose]` 入日誌。**劇本邏輯免費獲得重播/多人相容，前提是它只依賴 synced 狀態。**

## 5. 數據結構總圖

```
存檔 (WML)
├─ 通用資訊: version / campaign / difficulty / random_mode
├─ [scenario]            關卡定義 (expanded start 才有)
├─ [snapshot]            當前全狀態 (in-game 才有) ── 快載入
├─ [replay_start]        起點全狀態 ──┐
├─ [replay]              命令日誌      ├─ 重播 = 起點 + 重跑日誌
│   └─ [command] × N     意圖+參數     │  多人 = 日誌即時傳輸重跑
│       ├─ [checkup]     結果斷言 ── OOS 偵測
│       └─ dependent 子命令: choose / input / random_seed
└─ [carryover_sides*]    跨關結轉 + [variables] + 種子/計數

執行期
├─ synced_context.run / run_and_store ── 唯一狀態變更入口
├─ synced_rng (MT + 種子同步) ── 唯一模擬隨機源
├─ synced_user_choice ── 執行中輸入的同步點
└─ [event] 表: name + filters + actions ── 劇本層，隨模擬重觸發
```

## 6. 遷移清單（對我們 RPG 底層）

### P0 — 底層先定，之後所有系統掛上來

1. **命令日誌為唯一狀態變更入口**：玩家/NPC/AI 的一切改變世界狀態的動作封裝成 command（`{type, actor, params, tick}`），經 `dispatch(command)` 執行並入日誌。存檔、重播、除錯重現、（未來）多人共用。對應 WBS B4 存檔 + B2 事件日誌，一次解兩個 ⏳。
2. **存檔雙讀法**：`{meta, snapshot, logStart, log, carryover}` JSON 結構照搬概念——快照快載入、日誌供重播與除錯；跨地圖/跨章結轉分「原始」與「工作副本」兩份。
3. **雙 RNG 分離**：模擬 RNG（種子入存檔、呼叫計數、只准 command 執行期使用）與表現 RNG（粒子、閒置動畫、UI）物理分開，命名上就分開（`simRng` / `fxRng`），杜絕混用。
4. **事件三段式 schema**：劇本事件 = `{name, filters, actions, firstTimeOnly, priority, id}`，引擎在固定時機派發預定義事件（enter_area、talk、defeat、day_start、time_block…），自訂事件只能被 fire。id 去重從第一天就做。

### P1 — 生活層與敘事落地

5. **事件日誌即敘事引擎**（我們既有主張的落地形狀）：command 日誌加一層「敘事投影」——同一條日誌既是存檔增量，也是可查詢的故事素材：`queryLog({actor, type, sinceTick})` 供 NPC 記憶（「你昨天幫我挑了水」）、任務條件（filter 讀日誌而非另設旗標）、回顧 UI（日誌渲染成編年史）。Wesnoth 證明日誌可以是權威數據源；我們多走一步讓它同時是敘事數據源，旗標變數只留給真正的一次性狀態。
6. **synced/unsynced 分級標註**：即使單機，也把事件與動作標 `sim` / `presentation` 兩級——sim 級只讀寫模擬狀態、入日誌；presentation 級（鏡頭、對話演出節奏、音效）不入日誌。我們「對話按壓推進」屬 presentation，但對話中的選擇結果是 `[choose]` 式 sim 條目。這條分界劃好，將來加多人/重播不用重構。
7. **checkup 式斷言**：日誌條目可附結果摘要（傷害值、掉落 id），重播/載入校驗不一致即報錯——這是我們「驗證通過才算完成」在存檔層的對應物，也讓 agent 除錯能定位第一條分歧命令。
8. **NPC 作息走 command**：村民日程的每一步（移動到錨點、開店、對話）都是 command 入日誌，作息表是事件表的一種（`time_block` 事件 + filter）。生活層因此自動獲得存檔/重播/敘事查詢，不另建系統。

### P2 — 有需求再做

9. **多人傳輸**：日誌即時傳輸 + 薄伺服器轉發（wesnothd 模式）；防作弊弱點已知，合作向小規模可接受，競技向不可。
10. **expanded start 式內容分發**：劇本包內嵌定義、版本符號標記——對應我們「換劇本」分發與 SAO 共創樓層包。
11. **deterministic 模式開關**：種子鎖定供速通/除錯/測試劇本（WML `[test]` 的對應：固定種子跑命令序列斷言結果）。

不遷移：WML 語言本身（JSON/TS schema 代替）、巨集前處理器、薄伺服器競技多人、逐幀 sprite 管線。

## 7. 授權注意

- 程式與 WML 內容 **GPL-2.0+**，美術/音樂 GPL 與 CC BY-SA 4.0 混合（見第一波掃描）。**只學機制思想，全部自寫**：命令日誌、雙讀法存檔、事件三段式都是通用架構概念，不抄碼、不抄 WML 標籤定義表、不拿素材。
- 本文件引用的 wiki 內容為事實性機制描述（標籤名、欄位名），屬互操作事實層面；實作時用我們自己的命名與 schema。

## 一句話結論

Wesnoth 深拆的收穫是把第一波的口號變成可施工規格：**command 是唯一入口、種子是唯一隨機源、事件是掛在模擬上的劇本表、存檔是快照與日誌的合訂本**——我們 RPG 底層 B2/B4 兩個缺口照此施工，事件日誌再加一層敘事投影，就同時是存檔、重播、NPC 記憶與編年史。
