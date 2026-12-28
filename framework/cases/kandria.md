# Kandria（RPG 代表作）— Trial 引擎案例

[索引](../open-source-games-index.md) · [WBS](../progress-wbs.md)（開源拆解分支）

> 掃描範圍（2026-12-28，讀薄）：只讀 Kandria／Trial 兩 repo 的 README、LICENSE、`.asd` 系統定義、根與子目錄結構、Kandria `docs/*.mess` 設計文件（design／pillars／combat／quest／art／level design／editor／modules 等）與官網 kandria.com，未 clone、未深讀原始碼。標「未核」者不可當規格引用。
> 來源：[shirakumo/kandria](https://codeberg.org/shirakumo/kandria) · [shirakumo/trial](https://codeberg.org/shirakumo/trial) · [kandria.com](https://kandria.com)

## 引擎／語言／授權（程式與素材分開核）

**授權前提修正：不是 GPL。** 兩邊 LICENSE 原文與 `.asd` 的 `:license "zlib"` 一致，都是 zlib 式寬鬆授權（可商用、可改、可再散布，保留版權聲明、改版須標明）。任務原則「只學思路不抄碼」仍照走，但法律上它比 GPL 寬鬆得多；真正的邊界在素材不在程式。

| 部分 | 內容 | 授權（原文核對） |
|---|---|---|
| 遊戲程式 | Kandria repo 全部 `.lisp`（含 `ui/`、`editor/`、`quest/` 子系統） | **zlib**（Copyright 2020 Yukari Hafner, Tim Alan White） |
| 引擎程式 | Trial repo（Common Lisp 95.4% + GLSL 4.6%） | **zlib**（Copyright 2015 Yukari Hafner, Janne Pakarinen；LICENSE 另有一條玩笑式第 4 條，法律效力未核，引用前留意） |
| 遊戲素材／世界數據 | sprite、tile、音樂、region／world 數據 | **不在此 repo 授權範圍內**：README 的手動安裝流程要求 `.install` 檔指向「完整的 Kandria 購買版安裝目錄」（如 Steam 路徑）；`kandria.asd` 的 `world/quests/` 模組只在 `:nx`/`:trial-release` 特性下編入。換言之**程式開源、成品素材與世界數據是付費商品**，不可假設可複用 |
| 文件與圖片 | `docs/*.mess` 及其中概念圖／mood board 外連圖 | LICENSE 只寫 "this software"，文件／圖片授權未明示，**未核**；mood board 多為第三方作品，絕不可搬 |

- **引擎**：Trial，Shirakumo 自製 Common Lisp 引擎，自我定位是「鬆散耦合的組件集合，依每款遊戲需要拼裝」，而非全家桶框架；README 明言仍在變動、**不保證 API 穩定**。同引擎已出貨 Kandria 與 Eternia: Pet Whisperer（皆 Steam 商業作），另有數款小品——「小而完整、且真的賣過錢」正是它當 RPG 代表作的價值。
- **語言分層**：幾乎全 Common Lisp（SBCL 生態、Quicklisp／Shirakumo dist 發行相依、ASDF 系統定義、deploy 打包跨平台執行檔），shader 用 GLSL（OpenGL）。沒有腳本語言分層——遊戲邏輯、任務、對話格式、mod 都是 Lisp 本身，靠語言的巨集／CLOS 物件系統做 DSL。這與我們 Three.js／JS 路線完全不同，可遷移的是**分層與數據格式思路**，不是技術棧。
- **貢獻政策注意**：README 明文拒絕任何 LLM／生成模型參與的貢獻。我們只能讀、不能往上游送 patch；這也提醒：引用其設計時註明出處即可，不要試圖回饋上游。
- **規模感**：Kandria 根目錄約 50 個 `.lisp` 檔（`player.lisp` 72KB 最大，`npc`／`enemy`／`inventory`／`chunk`／`trigger`／`module` 各 15–35KB），加上 `ui/`（36 檔）、`editor/`（19 檔）、`quest/` 子系統與 `lang/`（deu／eng／jpn 三語）。一個小團隊用單一語言把「引擎＋編輯器＋完整 RPG」做完並商業發行，是本案最值得對照的生產力證據。

## 核心循環

後末日科幻 2D 橫向動作 RPG：玩家是舊世界僅存的 android「the stranger」，在地表營地與地下隧道／洞窟聚落之間活動，捲入派系衝突。設計文件自述混合 Celeste 的爬牆垂直平台與 NieR:Automata 的砍殺劍術，套在史詩 RPG 劇情上。

1. **零能力門檻探索**（官網招牌 "Zero Ability Gating"）：開局就能去任何地方，不靠解鎖能力開路；進度靠玩家對地圖的認識與任務選擇，不靠鑰匙。這是刻意反 Metroidvania 的設計立場。
2. **接任務—出門—回報**：巡邏、修理、拾荒等任務可自選，任務與對話有分支；派系信任與倫理抉擇（android 身分）是敘事主軸，而非打怪升級。
3. **平台＋砍殺**：爬牆、精準跳躍的解謎平台段與即時劍術戰鬥交替；平台失敗只重置位置、不扣血（設計文件明言：重做挑戰本身就是懲罰，不逼玩家頻繁存檔）。
4. **收集—交易—升級**：釣魚（劍當釣竿）、採蘑菇、競速計時等生活／小遊戲產出收集品，找對商人賣高價，換升級與服裝（wardrobe）。
5. **快速旅行**：各區域有地鐵站房間，解鎖後互通——開放世界靠「多連通點＋地鐵」而非傳送選單硬解回程。

一句話：**世界先行、能力不設門檻，循環靠「探索—任務抉擇—收集交易」而非數值成長驅動**——正對照我們「世界先於系統」的定調。

## 系統清單

依根目錄檔名與設計文件歸納（讀薄層級，細節未深讀碼）：

- **移動／平台**：`moving`／`move-to`（路徑移動）、`moving-platform`、`rope`、`surface`；爬牆垂直移動是招牌手感，`camera` 專檔處理鏡頭。
- **戰鬥**：即時砍殺，`enemy`＋`ai`＋`stats`；戰鬥數據綁在動畫幀上（見美術管線），含 hurtbox、擊退、傷害、暈眩、無敵／可取消／可打斷旗標、輸入緩衝（buffered animation）。
- **任務／敘事**：獨立 `quest/` 子系統（quest／task／trigger／storyline／scope）；`npc`、`interactable`、`trigger`；對話有專屬格式文件（見架構模式）；`ui/walkntalk`（邊走邊聊）、`ui/dialog`、`ui/textbox`。
- **經濟／成長**：`inventory`（30KB，份量不輕）、`ui/shop`、`ui/upgrade`、`ui/wardrobe`（換裝）、`achievements`；成長偏「升級＋服裝收集」，無傳統等級面板（據設計文件與 UI 清單推斷，未核）。
- **世界／環境**：`world`、`region`、`chunk`（分塊載入）、`background`（視差）、`environment`、`lighting`＋`shadow-map`（動態光影）、`water`、`grass`、`particle`、`effect`、`critter`（小生物）、`spawn`、`fishing` 小遊戲、`ui/map`、`ui/fast-travel`、`ui/races`（競速）。
- **存檔／設定**：`save-state`＋`serialization`＋`ui/save-menu`／`save-icon`；`versions/` 目錄放舊版格式（world／save／module 的 v0）做相容遷移。
- **工具**：**遊戲內建編輯器**（`editor/` 19 檔：paint／auto-tile／entity／chunk／lighting／animation／history／toolbar…），文件稱可在遊戲中開編輯器建世界、放觸發器與玩法元素；另有 `cheats`、`ui/diagnostics`、`ui/speedrun`（計時競速模式）。
- **Mod／擴充**：`module` 系統＋`mods/` 範例＋mod.io 遠端（`remote/`）；mod 可提供新世界，存檔寫回最近的存檔檔。官方明言「做新世界以外」的 mod 尚未正式支援。
- **在地化**：`lang/` 三語目錄＋`language` 檔；對話格式支援嵌入語言字串標籤（如物品名、角色名牌），文本與數據分離。
- **平台／發行**：Steam／GOG／itch.io／官網直售，`.asd` 有 Linux／macOS／Windows／BSD 打包目標與 `:nx`（主機）特性分支；Trial 另有 steam／gog 整合模組。

## 美術管線

- **風格規格先行**（`docs/art.mess`）：極限色盤、大量平坦色塊、「像向量圖壓成像素圖」；低解析 sprite 每個形狀只准一個主色＋至多一個陰影色，禁止噪點與細節堆砌，可讀性優先。高解析角色立繪（profiles）則要求線稿在上色後仍清晰、陰影色盡量借用其他形狀的顏色而非新增色階。
- **動畫補償細節**：靜態圖越簡化，動畫越要流暢高幀、動作誇張、重量感明確——「省下的細節預算花在動態上」，是可直接搬進我們美術規格的一條原則。
- **區域識別靠色相**：tile 依區域給獨特 hue 與圖案，鼓勵不自然的怪色相區分地區，但仍受限色盤約束。對照我們村莊「一色盤統一」的做法，Kandria 是「全域限色＋區域換色相」，兩者可並存成分層規格。
- **Aseprite 四件套管線**（`docs/combat system.mess` 核對）：每個角色動畫 = `x.ase`（源檔）＋`x.png`（打包圖集）＋`x.json`（Aseprite 匯出幀數據）＋`x.lisp`（遊戲內動畫編輯器產生的戰鬥數據：每幀 velocity／multiplier／hurtbox／knockback／damage／stun-time／flags／effect，及動畫的 loop-to／next 銜接）。匯出參數在文件裡寫死成規格（Packed、spacing 1、trim cels 等），且有自動化匯出指令——**美術工具的匯出設定就是生產規格**，不是口頭約定。
- **場景組裝**：靜態 tileset＋大量裝飾元素＋動態光影／陰影／視差背景補氛圍；`auto-fill`、`tile-data`、`sprite-data`、`palette`、`gradient` 等檔顯示 tile／sprite 數據有專屬格式與自動填充工具，配合內建編輯器的 paint／auto-tile 在遊戲裡直接鋪。
- **素材來源**：全部自製手作（hand-crafted 為其行銷詞），repo 內無素材可借；可學的是**規格文件＋編輯器＋格式**這條管線，不是圖本身。

## 音訊

- **引擎層**：Trial 有 `harmony` 子系統（Shirakumo 的 Harmony 音訊庫整合，含 asset／deploy 模組），`assets/audio.lisp` 處理音訊資產；細節（混音、串流、空間化）本次未深讀，未核。
- **音樂定位**：地點主題曲、可循環（可有 lead-in）、偏氛圍但獨立聆聽也成立（`docs/music demo.mess` 是徵曲規格：一分鐘地點主題＋參考歌單＋溝通流程——連外包作曲都先寫規格文件，與我們「製作規範先行」同構）。
- **音效觸發**：戰鬥動畫每幀的 `effect` 欄位可觸發音效或粒子——聲音綁在動畫數據上、由編輯器編排，不散落在戰鬥碼裡。環境音／蟲鳴類節點在設計文件未見專章，未核；對照知識樹「聲音」節點，這是它沒給我們答案的一格。

## 架構模式（存檔／事件／ECS）

- **不是 ECS，是 CLOS 物件＋容器場景圖**：Trial 的骨架是 `scene`／`container`（含 layered／array／hash-table 等容器變體）／`prefab`／`transforms`／`bounds`，實體是帶類別與槽位的物件，靠 Lisp 的多重分派與混入（mixin）組合行為；`event-loop`＋`actions`／`mapping`（輸入動作映射、gamepad）處理事件與輸入。對照我們底層「實體／組件」規劃：Kandria 證明**物件＋混入**在小團隊規模完全夠用，ECS 不是必選——選型判準是團隊與語言，不是流行度。
- **任務＝狀態機＋觸發器（事件日誌的現成範式）**：故事切成 quest（章節級、可多個並行、內含分支）→ task（`inactive／unresolved／completed／failed` 四態）→ trigger（任務啟用時往世界生成觸發器：互動、動作等）。任務狀態即進度真相，世界物件只是觸發器的載體；文件另有 variable bindings、live 更新狀態、sequence quests、default interactions 等章節。這正是我們 WBS ⏳ 的「事件日誌／日程」缺口最可直接對照的設計：**先定義狀態機與觸發器生成規則，再寫劇本內容**。
- **對話是數據格式，不是碼**：專屬 dialogue format（有 VS Code／Emacs 編輯器整合），支援 `!` 指令（執行命令）、`{#@strings-tag}` 嵌入在地化字串、角色立繪／音效等演出指令。對照我們已定的「按壓推進、不自動消失」規則，Kandria 補的是**格式層**：對話檔可被工具檢查、可在地化、可觸發系統。
- **存檔與格式版本化**：`save-state`＋`serialization`（Trial 亦有 `serialize`／`save-data`）；region 與 mod 封包是版本化容器（ADL 格式：header 含 identifier＋version 符號，version 對應一個 `version` 子類別，payload 依版本解讀）；`versions/` 目錄保留 v0 的 world／save／module 讀取碼。**第一天就給存檔／地圖／mod 格式上版本號並保留舊版讀取器**，是它對我們「存檔 ⏳」缺口最便宜的一課。
- **世界分塊與空間索引**：`chunk`（31KB）＋`region`＋`bvh2`（BVH 空間結構，28KB）顯示大世界靠分塊串流＋空間索引，而非一張大圖；`auto-fill` 輔助鋪設。編輯器與遊戲共用同一套 chunk／entity 數據，改完即玩。
- **Mod 即模組**：module-v0 的 mod 就是一個 `setup.lisp`，載入時求值、註冊一個 `module` 子類別實例；新世界 mod 的存檔併入主存檔。因為遊戲本身就是 Lisp，「換劇本」在這裡是字面意義的載入另一包碼與數據——我們做不到字面複製，但「劇本層＝可載入的數據包＋註冊介面」正是 RPG 底層分層的目標形狀。

## 可遷移模組（學思路，落到我們的棧）

1. **Quest／Task／Trigger 三層狀態機** → 直接對應 WBS「事件日誌 ⏳」與劇本層：任務四態、觸發器由任務生成進世界、分支收在 task 內。先寫規格與最小實作，再填村莊劇情。
2. **版本化容器格式**（header：identifier＋version；舊版讀取器保留）→ 對應「存檔 ⏳」：存檔、地圖、劇本包從第一版就帶版本欄位，避免日後遷移地獄。
3. **幀數據驅動戰鬥**（hurtbox／damage／stun／cancelable 旗標／輸入緩衝綁在動畫幀上，編輯器編排）→ 對應「戰鬥 ⏳」：即使我們做回合制，「招式＝數據表＋演出時間軸」仍成立；做即時制則整套概念可平移。
4. **對話數據格式**（指令行＋字串標籤嵌入＋編輯器整合）→ 補強已有對話規則的格式層，讓劇本可檢查、可在地化。
5. **限色盤美術規格＋區域換色相＋動畫補償** → 寫進 game-art 規格：靜態簡化、動態加碼；村莊各區（市集／水邊／山門）以色相區分而非堆細節。
6. **Aseprite 式匯出規格文件化**（工具設定寫死成文件＋自動化匯出）→ 對應紙娃娃／2D 部件管線：部件圖集的匯出參數與命名即契約。
7. **遊戲內建編輯器與遊戲共用數據**（paint／auto-tile／trigger 放置／history）→ 對應世界層：我們的地圖編輯若與遊戲共用同一份 chunk／entity 數據，迭代迴路最短；這也是「世界先於系統」能被驗收的前提。
8. **零能力門檻＋多連通點＋快速旅行站** → 村莊／世界設計原則：不靠鎖門逼進度，靠連通性與地標引導；室內地圖同理（多入口、非單一鑰匙門）。

## 知識樹覆蓋差（對照 RPG 知識樹與 WBS 缺口）

- **RPG 存檔／戰鬥／事件日誌未動工（WBS B2／B3／B4 ⏳）**：本案一次給齊三個範式——存檔版本化容器＋舊版讀取器、幀數據戰鬥、quest/task/trigger 事件狀態機。知識樹「系統」分支下這三格從「只有名詞」變成「有可對照的成熟形狀」；深拆（讀厚）時優先讀 `quest system.mess` 全文與 `versions/` 的遷移方式（只學思路）。
- **世界先於系統**：Kandria 是這條定調的正面證據——開放世界、零能力門檻、編輯器先行、任務往世界裡生成觸發器；系統（戰鬥／經濟／釣魚）都是掛在世界上的模組。與我們村莊「地圖架構＋生活層先行、系統後掛」的順序一致，可當內部論證引用。
- **紙娃娃契約（WBS C4 🔄）**：`ui/wardrobe`＋`sprite-data`＋`animatable` 顯示換裝是正式系統，但其部件分層方式本次未核（素材不在 repo）。可借的是「換裝＝UI＋數據表＋動畫共用骨架」的產品形狀；部件契約細節仍要靠我們自己的 paper-doll 知識文件，Kandria 補不了中式部件缺口。
- **知識樹新節點候選**：①任務觸發器生成（事件系統的「生成」面，不只是記錄面）；②格式版本化（存檔／地圖／劇本包的共同底層節點）；③區域色相識別（環境節點下的風格子節點）；④幀數據表（戰鬥與動畫的交界節點）。聲音節點它沒給答案，維持缺口。
- **不遷移的部分**：Common Lisp 全棧、像素橫向平台手感、後末日題材與派系劇本、其素材與音樂——只學分層、格式與規格方法。另注意其貢獻政策拒絕 LLM 參與，不往上游送任何東西。

## 深拆（讀厚）候選

1. `docs/quest system.mess` 全文：trigger 種類、variable bindings、live 更新——事件日誌規格的直接藍本。
2. `versions/` 與 region／module 格式文件：版本遷移的實際形狀——存檔規格藍本。
3. `docs/editor.mess` 全文：內建編輯器的工具清單與操作流——我們地圖編輯器的功能對照表。
4. Trial `docs/`（start／internals）：容器／場景／prefab 的組件拼裝方式——底層選型（物件混入 vs ECS）的證據。
