# Minosoft — 沙盒類掃描（讀薄）

> 回連：[開源遊戲索引](../open-source-games-index.md) · [WBS](../progress-wbs.md) · [RPG 底層與知識樹](../rpg-engine-and-knowledge-tree.md)
> 來源：https://github.com/bixilon/minosoft （GitHub 為鏡像，主 repo 在 GitLab）
> 掃描範圍（2026-12-28）：只讀 README、`doc/Architecture.md`、`doc/rendering/ReadMe.md` 與根目錄結構（`doc/ schemas/ src/ util/ release/`、Gradle 建置），未 clone、未深讀碼。

## 結論先行：它不是完整遊戲，是 Minecraft 客戶端

索引把 Minosoft 列為 Sandbox 唯一條目，但它**不含沙盒遊戲本體**：沒有世界生成、生存/製作/戰鬥規則、伺服器模擬或世界存檔——這些都在它連接的 Minecraft 伺服器（或原版規則）那邊。README 自述為「open source minecraft client, written from scratch」，目標是更功能/更穩定地連任何版本伺服器（1.7–1.20.4，含 snapshot；1.21+ 未支援，作者 semi-active、不再追新協議版本），甚至可當 vanilla 替代品 speedrun，但「a lot is still missing」、仍屬 alpha。另有測試用 flat world single player 與 `education` 分支的 minimal education edition，都不是完整沙盒循環。

因此本 case 的價值在**客戶端工程**（協議、chunk 渲染、光照、資產管線），不在沙盒玩法設計；沙盒類覆蓋空白評估見文末。

## 引擎 / 語言 / 授權

- **語言/建置**：Kotlin（+ Java），Java 11+，Gradle（`build.gradle.kts`/`settings.gradle.kts`/`gradlew`）；Windows/Linux/macOS，x86/x64 與 arm64。
- **引擎**：無現成遊戲引擎，自研。渲染 OpenGL 3.3+、全 GLSL shader，渲染層抽象化宣稱可移植 OpenGL ES/Vulkan；網路層架在 Netty 上。
- **授權**：程式 **GPL-3.0**——只學思路、不抄碼。**素材授權與程式分開**：紋理/模型/聲音直接從 Mojang 下載原版 jar 剝取（原版碼不執行），屬 Mojang 專有資產，不可遷移、不可入庫；「free」的前提是使用者本就擁有 Minecraft。
- **狀態**：semi-active，作者明言以效能/重構為主、不再加新協議版本；反作弊封號風險自負（README 警告）。

## 核心循環

無自有核心循環。玩家循環＝原版 Minecraft 的（挖掘→建造→探索→生存），但規則與世界狀態由伺服器權威持有，Minosoft 只負責：登入/選帳號與伺服器（Eros GUI）→ 下載對應版本資產與數據 → 連線收 chunk/entity → 渲染與本地物理預測 → 送出移動/放置/破壞等封包。Headless 模式（`--headless` 只跑 core）與 botting/modding 入口顯示它同時是協議研究/自動化載體。

## 系統清單（客戶端側）

- **連線/帳號**：多帳號、多 profile（伺服器/全域設定）、單 process 多連線、LAN 伺服器、多版本協議（1.7–1.20.4）。
- **世界呈現**：方塊、entity、block entity（告示牌/箱子）、粒子、HUD/GUI（背包/選單）、世界互動（place/break/mining）。
- **光照**：自研 light engine，block light + skylight，預設忽略伺服器光照、本地重算。
- **物理**：宣稱 original physics（與原版一致的移動/碰撞，服務於反作弊相容與手感）。
- **並行**：multithreading + asynchronous loading，啟動速度與效能為主要賣點。
- **擴充**：modding（未完全易用）、botting（待改進）、協議層 debugging。

## 美術管線

- **素材來源**：零自產美術。資產從 Mojang 下載、hash 去重、zstd 壓縮快取；紋理/模型從原版 jar 解出剝離。風格統一法＝直接借原版，無可學的自產風格管線。
- **資產管理**：多個 asset manager 分工，設計上易載入 resource pack——這是可學的抽象：資產來源（原版包/資源包）與渲染解耦。
- **紋理組織**：靜態紋理（方塊/物品）以「5 維」方式存（x/y + 紋理索引 + 解析度如 16×16/32×32 + mipmap），vertex 帶 animation id 經 uniform buffer 驅動動畫紋理；動態紋理處理 skin 等。
- **版本數據**：方塊/物品屬性大量 hardcode，缺漏或新版本時由 PixLyzer 生成數據、按需下載載入——數據與程式分離、多版本共存的作法。

## 音訊

文件僅提及資產函數包含 sound、資產可關閉下載；聲音本體同樣是 Mojang 原版資產，經 asset manager 載入。README/架構文件未描述自研音訊引擎、混音、空間音效或環境音系統——掃描層級視為**無可遷移音訊設計**，深拆前不假設其完整度。

## 架構模式

- **三模組**：`Core`（網路、帳號、entity 邏輯、物理；理想上不依賴其他模組，現況已壓到最小）／`Eros`（launcher/伺服器清單 GUI，MVC）／`Rendering`（只依賴 Core、不依賴 Eros）。Headless 只跑 Core，證明模擬/協議與表現可分離。
- **事件驅動**：Rendering 抽象 + event/watcher driven，與主程式幾乎無直接引用（僅 `PlaySession.kt`）；封包 `handle` 觸發事件，供 mod/其他模組訂閱。Renderer 動態註冊（`WorldRenderer`/`ParticleRenderer`/`GUIRenderer`…），分 render phase（OPAQUE→TRANSLUCENT）處理透明排序；透明以 shader `discard` + `glDepthMask(false)` 權宜處理，face sorting 待補。
- **網路協議**：Netty 之上，每種封包一 class、從 buffer 手動讀取，封包內含版本檢查（如 `if (versionId >= V_1_19)`），根本變更時另立 legacy packet；幾乎全封包已實作。教訓：多版本相容的成本被壓進每個封包的分支，換來單一 codebase 連所有版本。
- **ECS**：無 ECS 宣稱；entity 邏輯在 Core 以物件/事件方式組織。對照我們 WBS 的實體/組件缺口，它不提供範式。
- **存檔**：無世界存檔（伺服器權威）。本地持久化只有 profile/設定、帳號與 hash+zstd 資產快取——對 RPG 存檔缺口（WBS B4 ⏳）無直接貢獻。
- **渲染效能**：chunking + 多重 culling 疊加（face / neighbour / frustum / view-distance / occlusion，CPU+GPU 分工）；greedy meshing 試過並移除（不合用）。光照在方塊變更時增量重算（增光快、減光慢），渲染側以 lightmap uniform buffer 呈現。

## 可遷移模組（學思路，GPL 不抄碼）

1. **Core / 表現分離 + headless**：協議與世界狀態不依賴渲染，可無頭跑——對應我們「底層做深、表現層可換（3D/2.5D/2D）」判準的外部驗證；未來若做多人/伺服器權威，這是分工模板。
2. **Chunk 渲染與 culling 組合**：neighbour/frustum/occlusion 疊加與 render phase 排序，適用於任何 voxel/大場景（蜀山村莊地形/植被密度上升時可借鑑思路）；greedy meshing 被移除的負結果也值得記。
3. **增量光照引擎**：方塊變更觸發、增/減光不對稱成本、lightmap uniform——村莊光影時段/室內光照的參考模型。
4. **資產管理器 + hash 去重 + 壓縮快取 + 資源包覆寫**：對應知識樹「來源/規格/入庫 manifest」——資產以 hash 識別、包可覆寫，是素材庫管線的成熟範式。
5. **數據外置生成（PixLyzer 模式）**：屬性數據 hardcode + 缺漏按需生成下載；對應「抽卡」補缺口——規格數據與程式分離、版本化載入。
6. **封包一 class + 版本分支**：若未來自研協議，多版本相容成本的具體形狀；同時是反面教材（分支遍布每個封包）。

不可遷移：Mojang 資產與原版數據本身、Minecraft 協議相容目標、反作弊對抗面。

## 知識樹覆蓋差

對照 [rpg-engine-and-knowledge-tree.md](../rpg-engine-and-knowledge-tree.md) 與 [progress-wbs.md](../progress-wbs.md)：

- **世界層**（建築/裝飾/道具/生物/環境）：Minosoft 只有「如何渲染別人世界」的方塊/entity/光照知識，不產建築生成、生活層、紙娃娃或環境邊界——蜀山村莊各塊（地面/水體/植被/室內 ⏳）零覆蓋。
- **系統層**：戰鬥/成長/經濟/製作/任務/對話/日程皆在伺服器與原版規則，客戶端不含；WBS 的戰鬥（B3 ⏳）、事件日誌/日程（B2 ⏳）、存檔（B4 ⏳）均無貢獻。僅事件驅動封包→模組訂閱，對事件日誌有一點抽象參考。
- **底層**：實體/組件無 ECS；碰撞/物理是「複刻原版」而非通用模板；鏡頭/操作無文件著墨。真正補的是我們知識樹未列的一枝：**網路協議與多人客戶端**（封包版本化、伺服器權威、本地預測）與**大場景渲染效能**（chunk/culling/增量光照）——屬基礎設施枝，非 RPG 底層當務之急。
- **聲音枝**：僅原版資產載入，不補蟲鳴/市集等環境音節點。

## 沙盒類覆蓋空白評估與第二波建議

索引 173 款中 Sandbox 僅 1 款且是客戶端，代表**沙盒玩法本體在清單內整類空白**：程序世界生成、方塊建造規則、製作/生存循環、伺服器世界模擬與持久化、湧現系統互動，Minosoft 全不覆蓋。第一波以它充數只能算「協議/渲染掃描」，沙盒代表作應第二波補選（兩款都在索引 RPG 類下）：

- **Veloren（首選，voxel 沙盒+RPG）**：Rust 多人 voxel RPG，靈感 Cube World/Minecraft/Dwarf Fortress，GPL-3.0（同樣只學思路）。它有 Minosoft 缺的全部本體：程序生成開放世界、探索/戰鬥/製作、client/server/common/world 分工與 ECS、遠距低解析世界模擬（NPC/派系）——正對用戶 RPG 偏好與「世界先行、模擬先行」範式，也能對照村莊世界層。代價：體量巨大，讀薄只取 crate 分工、數據佈局與模擬分層，不深追。
- **Space Station 14（次選，系統湧現沙盒）**：C# 自研引擎 Robust Toolbox，內容 repo **MIT**（素材多 CC-BY-SA、部分 NC 需剔除），SS13 重製。強在 ECS + 高互動湧現系統（大氣/化學/電力/醫療等系統互相咬合）與多人角色扮演回合制沙盒——補的是「系統層如何湧現」而非 voxel 建造；對 RPG 底層的實體/組件與事件設計參考價值高於 Minosoft，且 MIT 可讀可借鑑程度更高。弱點：非開放世界建造，與村莊/地圖架構距離較遠。

建議：第二波沙盒以 **Veloren 為主代表**（voxel 世界生成+模擬+RPG 系統，一款補齊 Minosoft 的空白），SS14 列為系統/ECS 專題備選；Minosoft 不深拆，僅在未來真做多人協議或 chunk 渲染時回查其文件。
