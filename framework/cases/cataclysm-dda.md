# Cataclysm: Dark Days Ahead（CDDA）— 掃描（讀薄）

> 回連：[開源遊戲拆解索引](../open-source-games-index.md) · [WBS](../progress-wbs.md) · [RPG 底層與知識樹](../rpg-engine-and-knowledge-tree.md)
> 來源：<https://github.com/CleverRaven/Cataclysm-DDA>（2026-12-28 掃描；只讀 README／官方文件站／目錄結構，未 clone、未深讀碼。以下標「推斷」者為由文件與目錄反推，深拆時須驗證。）
> 定位：roguelike 代表作、回合制末日生存模擬。對我們價值不在末日題材，而在「數據驅動內容 + 程序世界 + 持久存檔」如何撐起千人志願者、十餘年累積的系統深度——正對 WBS 缺口 B2 事件日誌／日程、B3 戰鬥、B4 存檔（皆 ⏳）。

## 引擎 / 語言 / 授權

- **自研引擎，C++17**（官方 COMPILING 文件），Makefile 為主、CMake 為輔；根目錄 `src/`（引擎與遊戲邏輯）、`data/`（內容）、`gfx/`（tileset）、`doc/`、`tests/`、`tools/`、`lang/`（gettext 在地化）、`android/`。
- **雙前端**：curses（純文字終端）與 tiles（SDL，現行預設 SDL3、保留 SDL2 fallback，含 SDL_image/ttf/mixer）。同一模擬核心、兩種表現——是我們「表現層多版本（3D/2.5D/2D 共用底層）」的極端實證：連 ASCII 都能是合法前端，前提是模擬與渲染徹底分離。
- **授權（須分開核）**：主體程式與內容為 **CC BY-SA 3.0**（README 與 LICENSE.txt 明載，逾千名志願者貢獻）——注意這不是 GPL，但 ShareAlike 同樣有傳染性：改作須同授權釋出並署名。捆綁第三方件各有授權（字型 GPL/OFL/Apache、flatbuffers Apache-2.0、simplexnoise GPL-3+、Catch Boost、PLF zlib 等，LICENSE.txt 逐項列）。**結論：只學思路與架構，不抄碼、不搬 JSON 內容、不搬 tileset/soundpack 素材進我們 repo**；若真要用任一素材，先逐檔核其授權與署名義務。第三方 soundpack（如 Otopack）更含版權不明音樂，絕不可用。

## 核心循環

回合制（以「行動點／耗時」而非固定回合：每個動作耗不同時間，世界依時間推進）末日生存：

1. **搜刮**：在程序生成、持久存在的世界中搜食物、裝備、藥品、車輛與燃料。
2. **消耗與身體管理**：飢渴、疲勞、體溫、傷病、士氣持續衰減，逼玩家不斷外出冒險。
3. **戰鬥或逃避**：殭屍、巨蟲、殺人機器人與敵對倖存者；戰鬥是資源交換（彈藥、體力、傷勢）而非刷怪升級。
4. **製作與建設**：配方製作、拆解、改裝車輛、建立據點，把搜刮物轉成長期生存能力。
5. **成長與變異**：技能熟練度、特性／突變、仿生義體（bionics）改變角色能力邊界。
6. **死亡即結算（permadeath 為預設精神）**：世界可保留、角色重開——「世界持久、角色脆弱」。

循環引擎是**需求衰減 + 資源稀缺 + 時間成本**：不做事也會餓死，做事就耗時間並暴露風險。這與我們村莊「生活層」可互補：CDDA 是需求驅動行為的教科書。

## 系統清單（數據驅動為核心特徵）

內容幾乎全在 `data/json/`（核心）與 `data/mods/`（模組，含官方 total conversion 如魔法／恐龍等題材包），每檔為 JSON 物件陣列，以 `type` + `id` 定義；C++ 只提供機制與欄位語意。文件站 JSON_INFO 逐 type 說明欄位。已確認的主要 type 家族：

- **物品**：`ITEM`（含 comestibles 食物藥品、武器、防具、工具、彈藥）、`item_group`（戰利品表）、`material`、`recipe`／`uncraft`（製作／拆解）、`requirement`（工具與材料需求抽象）。
- **生物**：`MONSTER`、`monstergroup`（生成表）、`MONSTER_FACTION`（陣營敵對關係）、NPC 定義與 `talk_topic` 對話、`mission_definition` 任務、`faction`。
- **角色**：`mutation`／特性（含突變類別）、bionics、技能、職業（profession）與開局情境（scenario）、肢體／身體部位與傷病、effect（狀態效果）與 enchantment（附魔式修正）。
- **世界**：`terrain`／`furniture`（地形與家具，含可破壞、可互動旗標）、`overmap_terrain`、`mapgen`（建築藍圖）、`overmap_special`（特殊地點）、`regional_map_settings`（區域生成參數）、`vehicle_part` 與車輛原型、陷阱、天氣、季節。
- **事件與邏輯**：`effect_on_condition`（EOC，見架構節）、`SPELL`（法術，模組向）、`harvest`（採集／屠宰產出）、`dream`、`snippet`（文本片段池）、成就／conduct／score。
- **模組系統**：每 mod 一資料夾 + `modinfo.json`（id、相依、載入序、類別如 content／total_conversion）；後載入者可覆寫先前定義；世界建立時選定 mod 清單並寫入存檔（`mods.json`），移除 mod 會使存檔內容失效——版本與相依管理是硬問題，他們用「世界綁定 mod 集」解。

兩個關鍵機制：

- **JSON 繼承**：多數 type 支援 `copy-from` + `relative`／`proportional`／`extend`／`delete`，新物品只需寫與母型的差異。這是「抽象管理具體」的現成範式：知識樹節點＝母型，實例＝差異覆寫。
- **generic_factory**：C++ 端以模板工廠統一註冊／載入／查詢各 type，新增內容 type 的成本被壓低（推斷：這是 JSON 覆蓋率能如此高的主因）。

## 美術管線（tileset）

- **邏輯與圖像解耦**：遊戲邏輯只認 id 與符號；tileset 以 JSON 把 id 映射到圖集（sprite sheet）座標，含多格（multitile）、變體（variants）、前景／背景、季節與狀態變體、角色紙娃娃式疊層（裝備 overlay 有排序規則，文件有 mutation overlay ordering）。
- **官方圖集 UltiCa**（Ultimate Cataclysm，README 截圖即此）：社群維護的獨立 repo，單張 PNG + PSD/XCF/KRA 分層源檔，用 Python 腳本（`tools/gfx_tools/compose.py`）編譯成圖集。源檔入庫、產物由腳本生成——與我們「素材 manifest + 生成管線」同構。
- **風格統一法**：靠 tileset 單一風格權威 + 社群審核，而非引擎強制；換 tileset 即換皮（另有 ASCII／多套圖集並存）。代價：新內容若無圖，顯示 fallback 符號——內容擴張速度永遠跑在美術前面，系統必須容忍缺圖。
- 對我們的啟示：id→素材映射表應獨立於邏輯數據（我們的 manifest 已有雛形）；紙娃娃 overlay 排序是可直接借鑑的規格問題（裝備／突變／服裝誰蓋誰），對應 WBS C4 紙娃娃 🔄。

## 音訊

- **Soundpack 機制**：`data/sound/<pack>/` 含 `soundpack.txt`（NAME/VIEW）+ JSON 定義 `sound_effect`（id + variant + 季節 + 音量）與 playlist（情境音樂清單，有優先序表）。音效 id 是語意鉤子（如 `open_door` 的 variant 可細到 `<furniture>`／`<terrain>` id；近戰依武器類別分 variant），引擎在事件發生時播對應 variant。
- 本體只附基本包，豐富音效靠社群包（CDDA-Soundpack 已內附、Otopack 等第三方）；授權逐包不同且有侵權前科（見授權節），只學鉤子設計、不取素材。
- 啟示：音訊同樣是「事件 id → 素材映射表」，與 tileset 同一模式；我們知識樹「聲音」節點（蟲鳴／市集／打鐵）可照此建：先定義語意鉤子清單，素材後補、缺音不崩。

## 架構模式

- **存檔（對 B4 最有價值）**：世界為單位的資料夾存檔，內容為 JSON（可文字編輯）：角色 `.sav`、overmap 檔 `o.[x].[y]`（180×180 overmap tile × z=-10..10，RLE 式 id+連續計數編碼）、`.seen` 已見遮罩、`maps/` 下依 32×32 區塊分檔的已探索地圖（地形／物品／載具原樣保留）、`mods.json` 綁定 mod 集。原則：**只存已生成／已探索部分，未探索的靠種子與生成規則重現**；存檔格式即 JSON 序列化各物件的 `serialize/deserialize`（推斷由 savegame_json 等模組承擔），另有 FlexBuffers 二進位快取加速載入（原始 JSON 仍為真相來源）。教訓：存檔體積與版本相容是長期痛點（experimental 版存檔常不相容），格式演進需遷移策略——我們從第一天就該給存檔加 `version` 欄位。
- **事件（對 B2 最有價值）**：EOC（`effect_on_condition`）是宣告式事件系統——`condition`（條件 DSL，與 NPC 對話共用同一套 condition/effect 語彙）+ `effect`／`false_effect`，觸發方式有手動 ACTIVATION、定時 RECURRING（recurrence 秒數）、綁遊戲事件 EVENT（`required_event`）、死亡／移動等專用型（AVATAR_DEATH、NPC_DEATH、OM_MOVE、PREVENT_DEATH…）。對話本身是狀態機：`talk_topic` 節點 + responses（帶 condition 與 effect）跳轉，`dynamic_line` 依條件選句。這等於「對話、任務、事件、法術共用一套條件—效果 DSL」——我們事件日誌／日程若照此設計，劇本層只需寫 JSON 表，不寫碼。
- **ECS？**：不是典型 ECS。推斷為傳統 OOP 實體（Character／Monster／NPC／item／vehicle 類別階層）+ 數據驅動定義 + effect/enchantment 修正器疊加；「組件化」體現在物品 subtype、車輛零件拼裝、身體部位、狀態效果，而非 entity-component 分離。對我們：不必為 ECS 而 ECS，修正器（modifier）疊加 + 定義／實例分離已能覆蓋 RPG 大半需求。
- **程序生成（兩層）**：上層 overmap（180×180 tile 的區域圖：城市、道路、河流、特殊地點以 `regional_map_settings` 與 overmap_special 規則佈局，接近邊緣才生成相鄰 overmap）；下層 mapgen（每個 overmap tile 對應 24×24 格建築／地形，JSON 藍圖以 ASCII `rows` 字元圖 + palette 符號映射 + `place_*` 放置指令 + nested chunk 局部覆寫定義，權重隨機挑變體，extras 追加稀有場景如墜機）。多格建築以 multitile 定義跨 tile／跨 z 層拼接（屋頂為獨立層）。生成是「發現時才展開（lazy）」且生成後即持久化進存檔——程序生成與手工藍圖的混合體，而非純噪聲地形。
- **時間與模擬**：全域時間軸、動作耗時、活動（activity）系統（長時間動作可中斷續作，推斷）、NPC 需求與日程、怪物群遷徙（推斷）、天氣與季節循環。模擬在玩家不在場時以抽象化方式推進（推斷：遠處以 overmap 層粗模擬，近處才逐格模擬）——「分層模擬精度」是開放世界效能的關鍵手法。
- **戰鬥（對 B3）**：近戰依技能／武器／身體部位命中與傷害類型（bash/cut/stab 等）結算，護甲依材質與覆蓋部位減傷；遠程含瞄準耗時、散布、彈道與噪音吸引怪物。數值全在 JSON（武器、材質、怪物），C++ 只做結算公式——換劇本只換表。

## 可遷移模組（學思路、自己實作）

1. **定義／實例分離 + copy-from 繼承**：我們的劇本層／世界層數據格式直接借此：母型在知識樹、實例寫差異。優先度最高，成本最低。
2. **條件—效果 DSL（EOC 式）**：對話／任務／事件／日程共用一套 condition+effect JSON，觸發分手動／定時／事件綁定。直接填 B2。
3. **存檔分層**：世界存檔＝種子+已探索區塊+角色檔+mod/版本清單；未探索不存。直接填 B4，並預留 version 遷移。
4. **兩層程序生成**：區域圖（overmap 式佈局規則）+ 建築藍圖（ASCII 圖 + palette + nested 覆寫 + 權重變體）。對應蜀山村莊參數化建築生成器的下一步：藍圖數據化後，非程式者（或生成管線）也能產建築變體。
5. **id→素材映射表（tileset/soundpack 式）**：邏輯 id 與圖／音素材解耦、容忍缺素材 fallback、overlay 排序規格。對應紙娃娃與知識樹聲音節點。
6. **需求衰減驅動循環**：飢渴／疲勞／士氣等需求條 + 時間成本，作為村莊生活層 NPC 行為與玩家生存玩法的共同底層（輕量版即可，不必 CDDA 的深度）。
7. **修正器疊加（effect/enchantment）**：狀態、裝備、特性以修正器清單疊加結算，替代硬編碼分支。對應 B3 戰鬥與成長。

## 知識樹覆蓋差

對照 [rpg-engine-and-knowledge-tree.md](../rpg-engine-and-knowledge-tree.md) 與 [progress-wbs.md](../progress-wbs.md)：

- **我們已有、CDDA 印證方向正確**：劇本／系統／世界／底層／表現分層（CDDA 以 data/mods＝劇本+世界、C++ 機制＝底層、curses/tiles＝表現實證）；對話按壓推進（CDDA 對話狀態機同理）；素材 manifest 概念（tileset compose 管線同構）。
- **缺口被 CDDA 直接覆蓋（建議深拆順序）**：B4 存檔（世界資料夾+區塊分檔+種子重現+版本綁定）→ B2 事件／日程（EOC DSL 與對話共用語彙）→ B3 戰鬥（JSON 數值表+部位/材質結算+修正器）。三者皆 ⏳，CDDA 是現成規格參考，不必從零設計。
- **知識樹新節點候選**：系統層下新增「需求／身體模擬」「製作／拆解（recipe/requirement 抽象）」「載具拼裝」；世界層新增「區域佈局規則（overmap 層）」「建築藍圖 palette」；聲音節點補「語意音效鉤子清單」。是否入樹待用戶／主 agent 定，本 case 只登錄。
- **CDDA 有、我們不需要**：末日生存的極端深度（疾病、突變、仿生、槍械細節）、permadeath、ASCII 前端本身、千人協作的 mod 生態治理。借的是底層形狀，不是內容規模——CDDA 的深度是十餘年累積，我們只取能讓「換劇本不改底層」成立的最小子集。
- **風險提醒**：CC BY-SA 3.0 傳染性與第三方素材授權混雜（尤其 soundpack）；JSON 內容量龐大易誘使直接搬運——明令禁止，只學 schema 形狀與機制，內容自產。

## 深拆（讀厚）候選

若要讀厚，依序：EOC 文件與 condition/effect 語彙全表 → 存檔格式與 serialize 模式 → mapgen palette/nested 規格 → JSON 繼承與 generic_factory 註冊方式。皆為文件與少量關鍵碼，不需全 repo。
