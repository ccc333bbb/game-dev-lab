# CDDA 數據管線 — 深拆（讀厚）

> 回連：[開源遊戲拆解索引](../open-source-games-index.md) · [第一波掃描](cataclysm-dda.md) · [Wesnoth 存檔深拆](wesnoth-save-replay.md)
> 來源：CleverRaven/Cataclysm-DDA 官方文件（2026-12-29 查 master）：`doc/JSON/JSON_INHERITANCE.md`、`EFFECT_ON_CONDITION.md`（6,179 行）、`JSON_TOOLS.md`、`JSON_STYLE.md`、`OBSOLETION_AND_MIGRATION.md`、`data/json/LOADING_ORDER.md`、`doc/MODDING.md`。只學思想，內容自寫；授權 CC BY-SA 3.0（ShareAlike 傳染，不抄碼、不搬 JSON、不搬素材）。

## 一、JSON 數據驅動全貌

- 內容全在 `data/json/`（核心）與 `data/mods/`，每檔是物件陣列，以 `type` + `id` 定義；C++ 只提供機制與欄位語意。文件站 `doc/JSON/` 逐 type 一份規格（ITEM、MONSTER、MAPGEN、EFFECT_ON_CONDITION…），**規格文件即 schema 的人類版**，與數據同 repo 同步演進。
- **generic_factory** 是覆蓋率的根：C++ 端模板工廠統一註冊/載入/查詢各 type，凡走 generic_factory 的 type 自動獲得 copy-from 繼承與統一的 finalize/一致性檢查；沒走的（如 vitamin）就沒有繼承。教訓：**新內容 type 的邊際成本決定數據驅動的覆蓋率**——工廠化註冊是前提，不是事後優化。
- 單位寫成人類可讀字串（`"12 g"`、`"194 ml"`、`"2 USD 80 cent"`、`"60 minutes"`），載入時解析。數據是給人（與 agent）寫的，不是給機器寫的——可讀性優先，解析成本在載入期付一次。
- 註解用 `"//"` 欄位（JSON 無註解的 workaround），數據內嵌維護者筆記。

## 二、copy-from 繼承

四種差異運算子，語意分明：

| 運算子 | 語意 | 例 |
|---|---|---|
| 直接欄位 | 覆寫母型同名字段 | name/description/price 換新 |
| `relative` | 數值加減（母型改了關係保持） | damage -3、穿甲 +10 |
| `proportional` | 數值乘比例 | 復裝彈 damage ×0.9、散布 ×1.1 |
| `extend` / `delete` | 容器欄位增刪元素（flags/effects） | 加 INCENDIARY、刪 IRREPLACEABLE |

- **`abstract`**：只供繼承、不可入遊戲的母型，載入完成後丟棄，缺必填欄位不報錯。一至兩層淺而窄的抽象階層是官方建議。
- 可鏈式繼承（reloaded_556 → 556 → 223），但**官方明文警告不要濫用**：鏈太深可讀性崩壞，等於重造想消除的冗餘。適用場景只有二：近乎相同的變體、或一組實體「永遠」共享一組屬性。
- **不統一是已知債**：各 type 對四運算子的支援程度不同（monstergroup 預設 extend、要 `"override": true` 才整表替換；SPELL 部分繼承、flags 不保證）。文件誠實標註「查 C++ 或找現成範例」。教訓：繼承語意必須在我們自己的管線裡**一次定義、全 type 一致**，否則就是複製他們的債。
- 近乎相同但只有裝飾差異的，用 variants（snippet 變體）而非 copy-from——差異分級：裝飾差異→variant、機械差異→copy-from、全新→獨立定義。

## 三、EOC（effect_on_condition）事件系統

把 NPC 對話的 condition/effect 語彙抽出來，變成全域宣告式事件系統。文件 6,179 行，是整個數據管線的「邏輯層」。

- **觸發六型**：`ACTIVATION`（手動）、`RECURRING`（recurrence 秒數定時，可為區間隨機）、`EVENT`（required_event 綁遊戲事件）、`AVATAR_DEATH` / `NPC_DEATH` / `PREVENT_DEATH`（死亡攔截，可復活改判）。
- **結構**：`condition` + `effect` + `false_effect`，布林邏輯巢狀。`deactivate_condition` 是效能設計：條件長期不成立的定時 EOC 自動停跑，特質/仿生變化時才重評——**宣告式系統必須內建「不跑」的機制**，否則定時事件數量爆炸。
- **Alpha/Beta talker**：效果的施受雙方（`u_` / `npc_` 前綴），源自對話系統的歷史包袱，文件明說不修。掛載點極廣：法術、陷阱、怪物攻擊、物品 use/tick/countdown、食用、活動完成、成癮、仿生/突變啟停、配方產出、弱點命中、死亡函數、彈藥效果——**任何系統都能掛 EOC，EOC 是全域的效果模組插槽**。這正是我們「效果模組需要宿主介面」分類學的工業級實證：宿主介面 = talker + context vars。
- **變數四域**：`u_val`（角色存檔域）、`npc_val`（對方域）、`global_val`（世界域）、`context_val`（事件傳入的上下文，如施法事件帶 spell 名/難度/傷害）。另有 `math` 表達式與 `var_val` 間接解析。**變數域 = 存檔域**，域的劃分直接決定什麼跟著角色死、什麼跟著世界留。
- **組合性**：`run_eocs` 可呼叫具名或 inline EOC，支援 iterations、condition 迴圈（上限 100 防無限）、`time_in_future` 延遲排程、talker 交換。EOC 之間是函數呼叫關係，數據即程式——但有上限與排程語意，不是圖靈完備的自由。
- **global / run_for_npcs**：全域佇列 vs 每角色一份副本，決定模擬成本的乘數。

## 四、mod 載入順序與覆寫

- **檔案序**：`data/json/` 廣度優先遍歷——淺層檔先於深層檔，同深度字典序。**目錄深度即依賴序**（skills 在根、professions 一層、scenarios 兩層），用檔案系統結構表達拓撲排序，簡單粗暴但有效；代價是順序錯誤直接 segfault，文件明文警告。
- **mod 序**：每 mod 一資料夾 + `modinfo.json`（id、dependencies、category、core、obsolete）。dependencies 強制先載；core mod 最先（官方專用）；後載入的同 id 定義覆寫先前者——**覆寫即 mod 的全部機制**，沒有 patch 語法，靠 copy-from 寫差異。
- **世界綁定 mod 集**：建世界時選定清單寫入存檔，移除 mod 使存檔內容失效。obsolete mod 只能給舊存檔載入、不能開新世界——**退役有正式狀態**，不是刪掉就算。
- category 分類（total_conversion 等）只是選單資訊，但 total_conversion 的語意是社會契約：「不應與另一個 TC 同開、不保證相容測試」。

## 五、數據驗證與演進工具

- **keys.py / values.py**（tools/json_tools）：統計全數據的欄位出現率與值分布——數據考古工具，讓維護者（與 agent）先量測再改。25,050 個 blob 的量級下，沒有這種工具就沒有全局視野。
- **自製 JSON formatter**（tools/format）：市面工具不合用就自己寫，格式規範（120 字元行寬等）由工具強制，不靠自律。**格式即 diff 品質**，千人協作的前提。
- **OBSOLETION_AND_MIGRATION**：刪內容的正式流程——`MIGRATION` type 把舊 id 映射到替代品（物品/載具/仿生/特質/怪物/地形/陷阱/法術/mod 皆有），按穩定版分資料夾。**存檔裡存在過的 id 永遠不能直接消失**，只能遷移。這是數據驅動 + 持久存檔的必然稅，他們把它制度化了。
- 一致性檢查在載入期（generic_factory finalize 驗引用完整性），錯誤在啟動時爆而不是遊戲中途——**fail fast at load**。

## 六、遷移清單（對我們 RPG 內容管線）

### P0（底層形狀，現在就定）
1. **type+id 數據格式 + 工廠化註冊**：所有內容（物品/怪物/村民/建築/任務）同一註冊表，新 type 邊際成本壓到最低；載入期引用完整性檢查，錯誤啟動時爆。
2. **copy-from 四運算子一次定義、全 type 一致**（覆寫/relative/proportional/extend-delete）+ abstract 母型；明文限制鏈深 ≤2，裝飾差異用 variant。
3. **condition/effect DSL 共用語彙**：對話/任務/事件/日程/法術同一套，觸發分手動/定時/事件綁定；內建 deactivate（不跑機制）與迴圈上限。
4. **變數四域**（角色/對方/世界/上下文），域=存檔域，從第一天劃分。
5. **id 遷移制度**：存檔出現過的 id 只遷移不刪除，MIGRATION 表隨版本走；存檔帶 version + mod/內容集清單。

### P1（內容量產期）
6. 人類可讀單位字串（重量/時間/價格）+ 載入期解析；`//` 註解欄位。
7. 數據考古工具（keys/values 統計）+ 自製 formatter 強制格式——agent 產數據更需要這兩樣。
8. mod/劇本包 = 資料夾 + modinfo（id/dependencies/category/obsolete），覆寫靠同 id + copy-from 差異；目錄深度表依賴序或顯式拓撲，擇一寫死。
9. EOC 掛載點清單化：每個系統（戰鬥/製作/食用/死亡/活動）預留 effect 插槽 + context vars 規格——效果模組分類學的落地形式。

### P2（生態期）
10. total_conversion 式社會契約與相容性分級；obsolete 內容包退役狀態。
11. talker 抽象推廣到非角色實體（家具/陷阱/地點作 beta）——互動對象統一介面。
12. 數據規格文件與數據同 repo、逐 type 一份，agent 產內容前先讀規格（我們的 skill 形式已是雛形）。

## 風險與不取之處

- CC BY-SA 3.0：只學 schema 形狀與機制，內容全自產；soundpack/tileset 素材絕不取。
- 不取：EOC 語彙的歷史包袱（u_/npc_ 命名混亂）、各 type 繼承支援不一致、載入序靠目錄深度的脆弱性（我們用顯式依賴宣告）、6,179 行文件級的語彙膨脹——我們的 DSL 從最小子集長起，每加一個 condition/effect 都要有真實內容需求。
