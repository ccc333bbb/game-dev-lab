# OpenTTD — 模擬代表作（掃描／讀薄）

> 回連：[索引](../open-source-games-index.md) · [WBS](../progress-wbs.md)（L2「開源拆解」分支 → 第一波掃描 → OpenTTD 模擬）
> 來源：[OpenTTD/OpenTTD](https://github.com/OpenTTD/OpenTTD)（2026-12-28 以 GitHub API／raw 掃描 README、`docs/` 與目錄結構；未 clone、未深讀碼）
> 授權紅線：**GPL 只學思路，不抄碼、不搬素材。**

## 一句話

《Transport Tycoon Deluxe》的開源重製＋擴充：玩家經營運輸公司，在等距格子地圖上建鐵路／公路／航運／航空網，把城鎮與產業的貨物與乘客送到目的地賺錢，世界（城鎮成長、產業產量、車輛運行、經濟）自行演化數十年遊戲年。它是我們「模擬是本體、渲染是投影」範式最成熟的實證之一——只是它用**固定 tick 的確定性模擬**，而非離散事件。

## 引擎／語言／授權（程式與素材分開）

| 層 | 內容 |
|---|---|
| 引擎 | 自研引擎（無第三方遊戲引擎）；CMake 建置；平台層分開：Linux SDL（OpenGL／非 OpenGL）、macOS Cocoa、Windows Win32 GDI／OpenGL（README 1.3） |
| 語言 | 以 C++ 為絕對主力（GitHub 語言統計約 13.4 MB），少量 C；AI／GameScript 用 **Squirrel** 腳本（`src/script/`、`bin/ai|game/*.nut`，含歷代 API 相容層 compat_*.nut）；Objective-C++ 供 macOS |
| 程式授權 | **GNU GPL v2.0**（README 3.0、`COPYING.md`）；內含第三方模組各有授權（Squirrel／md5 為 Zlib、fmt／nlohmann json／OpenGL 為 MIT、catch2 為 Boost、monocypher 為 BSD-2/CC0 等） |
| 素材授權（與程式分離的關鍵設計） | 主程式**不含**完整圖像／音效，執行時需外掛 baseset：自由版 OpenGFX（圖像，GPL-2.0）、OpenSFX（音效，整體 CC BY-SA 3.0、其餘檔案 GPLv2+/CDDL 雙授權）、OpenMSX（音樂，GPL-2.0），皆為獨立 repo；也可合法載入原版 TTD 的版權素材（`trg*.grf`、`sample.cat` 等放 `baseset/`）。repo 內 `media/baseset/` 只有字型、空音效／音樂描述檔（.obg/.obs/.obm）與少量自有 .grf |
| 模組內容授權 | NewGRF／AI／GameScript／場景等 add-on 由社群各自授權，經遊戲內「Check Online Content」下載（README 1.5、`docs/directory_structure.md` 分目錄：`baseset/`、`newgrf/`、`ai/`、`game/`、`save/`…） |

對我們的啟示：**程式、素材、模組三層授權切開**，是它能避開原作版權、又讓社群內容爆炸的制度基礎；我們 manifest 登記授權時應同樣分三欄。

## 核心循環

```
觀察供需（城鎮人口/產業產量/貨物等待量）
  → 投資建設（軌道/道路/車站/機場/港口/車輛，扣公司資金）
  → 設定訂單 Orders（路線、裝卸、時刻 Timetable）
  → 模擬自行運轉（車輛尋路、信號、裝卸、貨物計價：距離×時間×貨種）
  → 收入與評等（公司價值、貨物運輸評等、城鎮好感）
  → 擴張/升級（新車型隨年代解鎖、城鎮因服務而成長→更多需求）
  → 回到觀察（瓶頸、擁堵、虧損路線）
```

- 勝負弱、沙盒強：沒有劇情終點，目標可由 GameScript 注入（`goal_*`、`story_*`、`subsidy_*` 補貼任務）；單人、多人合作／競爭皆可。
- 時間是核心資源：年代推進解鎖科技、車輛老化、通膨與貸款利息（`economy_*`、`currency_*`）讓「早建晚建」有經濟意義。
- 玩家不直接操控單位，只下**命令**（建設、訂單、購買）——這正是它能做確定性同步的玩法前提（見架構）。

## 系統清單（由 `src/` 目錄結構歸納）

| 域 | 系統（對應檔案群） |
|---|---|
| 世界 | 等距 tile 地圖與高度（`map_*`、`tile_*`、`landscape_*`、`heightmap`）、氣候／地形生成、樹木生長、災害（`disaster_vehicle`）、動畫 tile |
| 城鎮 | 城鎮成長與建築、人口、好感度、鎮名生成（`town_*`、`townname`、kd-tree 索引 `town_kdtree.h`） |
| 產業／貨物 | 產業產銷鏈（`industry_*`）、貨物類型與貨包（`cargo*`、`cargopacket`）、貨物分配 link graph／cargodist（`linkgraph/`、`docs/linkgraph.md`：多商品流 MCF 演算法） |
| 運輸 | 火車（`train_*`、信號 `signal_*`、鉸接車輛）、道路車輛、船舶、飛機／機場；車站／月台／倉庫（`station_*`、kd-tree）、車庫 depot、橋樑、碼頭 |
| 路線 | 訂單系統（`order_*`）、時刻／間隔（`timetable_*`）、自動更換車輛（`autoreplace_*`）、車輛分組 group |
| 尋路 | YAPF（`pathfinder/yapf/`，火車／道路／船舶）、水域分區（`water_regions`，存檔亦有專門 chunk） |
| 經濟 | 公司財務、貸款、股價、貨運計價、補貼、貨幣匯率、評等／排行榜 league（`company_*`、`economy_*`、`subsidy_*`、`goal_*`） |
| 擴充 | **NewGRF** 資料驅動模組（`newgrf_*` 一整族：車輛、產業、城鎮、車站、貨物、道路類型、音效、動畫、sprite group…）、Squirrel AI 對手（`src/ai/`）、GameScript 劇本／目標（`src/game/`）、統一腳本 API（`src/script/api/`） |
| 呈現／UI | viewport 與 sprite 排序（`viewport_*`、SSE4 排序器）、視窗系統（`window_*`）、字型快取、多語言字串（`strings_*`＋Eints 翻譯平台，`docs/eints.md`）、小地圖、圖表、新聞 |
| 網路 | 多人伺服器／客戶端、內容下載、Game Coordinator／STUN／TURN 穿透、Admin Port（`src/network/`、`docs/multiplayer.md`、`admin_network.md`） |
| 工具 | 場景編輯器、高度圖匯入、控制台 console、作弊 cheat、效能指標（`docs/logging_and_performance_metrics.md`）、回歸測試（`regression/`） |

## 美術管線

- **等距 2D sprite、調色盤為核心**：傳統 8bpp 調色盤圖（`docs/palettes/`、公司色索引 `company_colour_indexes.html`——同一 sprite 以換色盤呈現不同公司色），另支援 32bpp 套件（放 `newgrf/`）。風格統一法不是靠美術指導文件，而是靠**規格**：tile 尺寸、等距角度、調色盤、sprite 偏移與排序規則寫死在格式裡，任何人畫的 NewGRF 都自動「合群」。
- **素材即資料包**：baseset（.grf 圖像包＋.obg 描述）與 NewGRF 是同一條管線的不同層級；引擎只認 sprite ID 與屬性表，畫面完全由資料決定——換 baseset 等於換皮，模擬零改動。這是「渲染是投影」在美術層的落實。
- 渲染管線：sprite 快取（`spritecache_*`、`spriteloader/`）＋ blitter（`blitter/`，軟體／OpenGL）＋ viewport sprite 排序；動畫 tile、NewGRF 動畫與 sprite group 讓建築／產業有狀態變化（施工、產量、季節雪景）。
- 對照我們：我們靠「一主素材包＋調色盤」求和諧，OpenTTD 證明更強的一招是**把和諧寫進格式規格**（尺寸／角度／色盤／錨點），素材來源再雜也不出戲；知識樹節點的「規格」欄應學它寫到可機器驗證。

## 音訊

- 三層分離，同樣是 baseset 模式：音效包（OpenSFX，.obs 描述）、音樂包（OpenMSX，.obm 描述）、原版 TTD 音樂（.gm／GM.CAT）皆可替換；無素材時有 `no_sound.obs`／`no_music.obm` 空包保證可運行。
- 引擎側：`sound_*`、`soundloader_*`（含 Opus 載入）、`music_*`；NewGRF 可自帶音效（`newgrf_sound`），車輛／產業事件觸發音效，屬「狀態→聲音」的投影而非配樂主導。
- 對照我們：知識樹已把環境音列為素材節點；OpenTTD 補的是**音訊包的規格與替換機制**（描述檔＋ID 對照），我們目前只有節點、沒有包格式。

## 架構模式（存檔／事件／ECS／確定性模擬／多人同步）

### 確定性模擬＋命令同步（本案最值得學的一課）

據 `docs/desync.md`：

- **模擬本體是確定性的**：無玩家介入時，車輛走法、樹木生長每 tick 完全可重演；隨機只來自遊戲邏輯 RNG，其狀態就是同步校驗碼。
- **多人不同步狀態、只同步命令**（lockstep）：加入時傳一份完整存檔取得初始狀態，之後伺服器只廣播「不可預測的輸入」——玩家／AI／GameScript 動作、Admin／rcon 命令——並賦予 network frame 時間戳；所有客戶端在同一 frame 以同一順序執行同一命令，各自跑完整模擬。頻寬成本與世界大小脫鉤。
- **命令有 test-run 階段**：本地先試跑驗證前置條件（給即時回饋、不改狀態），通過才送伺服器排程。這是命令模式（`command.cpp`、`DoCommandP`）的紀律：所有狀態變更必經命令，無旁門。
- **Desync 是頭號敵人且有專門文件與工具**：成因清單（存檔未涵蓋全部狀態、快取未失效、未定義行為、NewGRF 快取不一致）、RNG 校驗定期比對、desync 錄製與重演比對存檔（`docs/debugging_desyncs.md`、`cachecheck.cpp`）。教訓直白：**凡影響未來演化的狀態，必須進存檔、必須確定性**；快取只能是純函數式的加速，不能偷偷成為狀態。

### 存檔

- 存檔＝**完整遊戲狀態快照**（也是多人加入的同步媒介），chunk 化二進位格式（`docs/savegame_format.md`）：外層壓縮容器（zlib／LZMA／無壓縮）＋版本號，內層依域分 chunk（公司、車輛、地圖 tile…），chunk 型別含自描述的 Table／SparseTable（欄位自帶型別，利於演進）。
- `src/saveload/` 一域一檔（`vehicle_sl.cpp`、`town_sl.cpp`、`linkgraph_sl.cpp`、`randomizer_sl.cpp` 連 RNG 狀態都存…），另有 `afterload.cpp` 載入後修復、`compat/` 與 `oldloader` 處理舊版。
- **相容性是明文承諾**：README 保證每個版本能讀所有舊版本存檔（損壞除外）——二十年專案的存檔演進紀律，靠的是自描述 chunk＋afterload 遷移，而非凍結格式。

### 事件／腳本／模組

- 沒有通用事件匯流排的跡象；「事件」主要以三種形態存在：命令（輸入事件）、新聞／目標／故事（`news`、`goal_*`、`story_*`，GameScript 驅動的敘事層）、貨物／產業的狀態變化通知。敘事是模擬狀態的過濾呈現，與我們世界模擬設計文「事件日誌是廉價敘事引擎」同向，但它更克制：只報導經濟事件，不生成人物生平。
- **雙腳本沙盒**：AI（扮演公司）與 GameScript（扮演上帝／裁判：目標、補貼、故事）共用 Squirrel VM 與 API 層（`src/script/`），API 版本化＋compat 層保舊腳本可跑；腳本動作同樣走命令佇列，所以不破壞確定性——**擴充性被關進命令的籠子裡**。

### ECS 與否

- 目錄結構未見 ECS 框架；是經典物件導向＋tile 陣列：地圖是緊密的 tile 資料（`tile_map`、各域 `*_map.h` 把狀態編進 tile），實體（車輛、城鎮、車站、產業）為專門類別＋全域池式管理（`*_base.h` 遍布），空間查詢用 kd-tree。效能來自**資料佈局**（tile 位元打包、快取、排序器向量化），不是通用 ECS。
- 唯一明顯的非同步例外：cargodist 的 link graph MCF 計算跑獨立執行緒、限時 join（`docs/linkgraph.md`）——昂貴的聚合計算與 tick 解耦，結果以統計形式回注。這與我們「分級模擬／聚合層」想法同構：全精度跑車輛，聚合跑貨流分配。

## 可遷移模組（只學思路，自行實作）

1. **命令佇列＋test-run**：所有玩家／AI／腳本輸入統一為可序列化命令，先驗證後執行、帶時間戳——同時解決存檔重演、多人同步、教學回放、AI 介面四件事。直接對應 WBS「事件日誌／日程 ⏳」。
2. **確定性紀律清單**：種子化 RNG 且狀態入存檔、禁止浮點／時間／迭代順序偷渡進模擬、快取純函數化、定期校驗碼。做任何模擬類或多人功能前先立這張表。
3. **Chunk 化自描述存檔＋afterload 遷移**：一域一 chunk、欄位自描述、版本號、載入後修復層；對應 WBS「存檔 ⏳」，且是 RPG 底層與模擬共用的地基。
4. **素材包規格（baseset/NewGRF 模式）**：圖像／音效／音樂／模組皆為帶描述檔的資料包，規格（尺寸、色盤、錨點、ID）寫死求風格統一；對應知識樹「規格＋來源＋授權」與 manifest，可升級為我們的素材包格式。
5. **雙腳本沙盒（AI 扮演者／GS 裁判）**：劇本層不寫死在引擎，而是受限 API 的腳本，且只能經命令影響世界——正是我們「換劇本、切系統」分層的現成範式，API 版本化＋compat 層保命。
6. **聚合層與全精度層分離**（link graph 執行緒）：昂貴的全域分配／經濟計算限時非同步、統計回注，tick 只跑局部規則。
7. **城鎮／產業的供需成長模型**：服務品質→成長→新需求的正回饋，是村莊生活層（貨郎、牛車、市集）背後可借的經濟骨架——讓望雲村不只是擺設，而有貨流與生計。

## 知識樹覆蓋差（對照 rpg-engine-and-knowledge-tree.md 與 progress-wbs.md）

**它補上我們知識樹的空白格：**

- **模擬軸整條**：知識樹目前以「世界（建築／裝飾／道具／生物／環境）＋系統（戰鬥／成長／經濟／任務／對話／日程）」為主，經濟與日程只是節點名；OpenTTD 給出可運作的經濟模擬全貌（供需、計價、公司財務、城鎮成長、貨流分配）與時間系統（年代、科技解鎖、老化、通膨）——這是 WBS 中「日程模擬 ⏳」「成長/經濟 ⏳」的參考答案形態。
- **底層三件套**：存檔（⏳）、事件／命令（事件日誌 ⏳）、確定性與多人同步（知識樹未列）——OpenTTD 三者皆為二十年驗證過的成熟解，且互相咬合（存檔＝同步媒介、命令＝事件、RNG＝校驗）。
- **交通節點的系統化**：知識樹「交通：牛車／馬車／渡船／挑擔」目前是美術節點；OpenTTD 把交通升格為**網路系統**（節點、邊、信號、訂單、尋路、時刻）——我們若做商隊／鏢局／渡口經濟，這是現成的系統分解。
- **素材包與授權分層**：知識樹的「來源／授權」欄可升級為 baseset 式包規格；程式／素材／模組三層授權切分是新知識點。

**它不覆蓋、我們仍須自建的：**

- 角色層全缺：紙娃娃、NPC 個體、對話、任務文本、戰鬥——OpenTTD 的「人」只是貨物數字，沒有個體；RPG 底層的劇本／對話／戰鬥（WBS ⏳）幫不上忙。
- 表現層上限：等距 sprite＋調色盤的規格統一法可學，但 HD-2D／3D 的光影、邊界、氛圍（我們村莊的痛點）它沒有答案；UI 是密集的桌面視窗系統，與我們行動裝置／網頁試玩的操控模板無交集。
- 敘事生成弱：新聞／目標只是經濟事件報導，沒有生平事件日誌；《塵世》式敘事歸因仍要靠我們自己的事件日誌設計。

**範式對照（模擬是本體、渲染是投影）：**

- 完全吻合，且是「玩家俯瞰」一側的極端：世界狀態（tile、車輛、貨包、公司帳）是唯一真相，畫面、音效、新聞、小地圖全是投影；換 baseset 換皮不動模擬，是投影論最乾淨的證明。
- 與我們世界模擬設計文的差異在**時間模型**：我們推導的是 SimPy 式離散事件（跳到下一個事件、可十萬倍速）；OpenTTD 是固定 tick 全世界同步推進（車輛移動是連續過程，快轉＝多跑 tick）。判準：實體以「移動與空間佔據」為主→tick；以「生平與等待」為主→離散事件。兩者可混：村莊 NPC 日程用事件、牛車貨流用 tick。
- 另一個差異：OpenTTD 的玩家是**強干預者**（建設即改寫世界拓撲），命令系統就是為干預而生；《塵世》玩家近乎旁觀。我們做模擬類時，干預強度決定要不要先建命令層——這是立項時該先答的問題。

## 深拆（讀厚）候選

若第二波要深拆，優先序：① `docs/desync.md` 全文＋命令執行路徑（確定性紀律的完整清單）；② 存檔 chunk 表格格式與 afterload 遷移實例；③ NewGRF 規格（sprite group／屬性表如何做到資料驅動）；④ link graph 聚合層的介面。本次掃描未讀任何實作碼，以上皆待深拆驗證。
