# Case: arjun988/blender-skills（95 個 Blender 專家 skill + MCP 執行管線，2026-12-31 收藏）

> 來源：[arjun988/blender-skills](https://github.com/arjun988/blender-skills)
> （MIT，2026-07-05 建，查證時 10,446 stars / 863 forks / 37 commits，
> v2.2.0；repo 描述寫 94、README 寫 95，數字小不一致）。
> 按 [game-analysis-template.md](../game-analysis-template.md) 欄位寫；
> 回連 [mengto-skills.md](mengto-skills.md)、[vfxsmith.md](vfxsmith.md)、
> [bottom-up-assembly-manual.md](../bottom-up-assembly-manual.md)、
> `skills/game-art-3d`、`skills/game-map-architecture`。
> 證據以 repo README 與 SKILLS_GUIDE 原文為主（📄），未安裝、未實跑；
> 本機 VM 查證時**未裝 Blender**，執行層是採納前置條件，不是現成能力。

### blender-skills（把 coding agent 變成 Blender 技術美術團隊：skill 定規格、MCP 在 Blender 裡真執行）

- **基本資訊**：📄 工具/skill 集，非遊戲。95 個專門 skill + 175+
  reference 檔，給 Cursor / Claude Code / Kiro / Codex / Muse /
  Antigravity 共用同一包；執行靠 BlenderMCP addon（需 uv + 運行中的
  Blender，sidebar 連接）。安裝一條指令（Node 18+），`--pack lite`
  只裝 19 個核心 production skill + 共用 references。分析日期 2026-12-31。

- **一句話**：📄 **畫風獨特性不靠大模型即興，靠工具把風格做成可執行
  的 preset**——每個風格 skill（stylized / hd-2d / hand-painted /
  psx / noir…共 23 個風格類）是一套參數化紀律（色板、shader、
  面數預算、光照、後製），agent 照 preset 在 Blender 裡用
  modifiers / geometry nodes / 材質節點真施工，再用截圖對照迴圈
  和 validation checklist 把結果釘回規格。大模型負責選路與填參，
  獨特性來自 preset 的約束 + 工具的確定性，不是模型的平均品味。

- **劇情**：無劇情，工具類。替代物是「世界/氛圍/類型」三組方向 skill
  （fantasy / historical / biome worlds、cozy / dark-gritty moods、
  genre-rpg / soulslike…13 個類型），等於把世界觀先翻譯成美術
  決策表再施工——與我們「場景先行」同構，但它把翻譯結果做成了
  可載入的 skill 而不是文件。

- **玩法**：無玩法，對應**工作流**（moment/session/long）：
  moment＝截圖對照（reference match 迴圈：分析→相機匹配→幾何
  分層→材質→光照→截圖比對）；session＝一條資產管線
  （director 路由→建模→UV→材質→lookdev→優化→LOD→碰撞代理→
  匯出→qa-review）；long＝95 skill 按「產物×階段×風格」三軸拆分，
  子類型不開新 skill、放各 skill 的 `references/`（覆蓋圖明說：
  「skills + reference subtypes, not 200 tiny skills」）。
  路由靠 `blender-director` 一個編排 skill + SKILLS_GUIDE 的
  三棵決策樹（做什麼/什麼風格/哪個階段）。

- **美術**：📄 這是全包最值得學的一層，分四件：
  1. **風格即 preset**：core styles 8（horror/psx/lowpoly/anime/
     voxel/isometric/stylized/realistic）+ extended 15（cartoon/
     comic/manga/pixel-art/hand-painted/painterly/stop-motion/
     chibi/noir/minimalist/vector/retro-8bit/16bit/hd-2d/
     frutiger-aero）。風格不是形容詞，是進 Blender 前就載入的
     施工規格——這正是「純大模型不夠用」的解法：模型每次生成都
     向平均回歸，preset 把色板/面數/shader/光照寫死，偏差在
     qa-review 被抓回來。
  2. **組合式方向**：風格×世界×氛圍×類型可疊加（如 JRPG Town =
     genre-rpg + fantasy-worlds + stylized + environment-artist +
     set-dressing + lookdev；HD-2D Dungeon = hd-2d + pixel-art +
     environment + camera + lighting + compositing）。獨特性來自
     組合，不來自單一風格名——與我們「一 kit 定風格」不衝突，
     是把 kit 的定義從素材包擴到規格包。
  3. **reference 對照迴圈**：先分析參考圖、填 analysis template，
     才准動 Blender；截圖比對是硬步驟（anti-pattern 明列
     「Reference tasks without screenshot comparison」）。與我們
     benchmark-dawn 截圖驗收同律，它多了相機匹配與幾何分層的
     操作細節。
  4. **生產標準共用層**：`references/` 放 asset-pipeline、
     naming（COL_/SM_/MAT_/T_/AN_/ARM_/GN_/CAM_/LGT_/UCX_）、
     polycount-budgets、validation-checklist、visual-match-
     checklist——所有 skill 共用同一套門檻，風格可以換、門檻不換。

- **引擎/技術**：📄 兩層架構。知識層＝SKILL.md + references
  （純文字，MIT）；執行層＝BlenderMCP（第三方 addon，uv 啟動，
  agent 經 MCP 在運行中的 Blender 執行，含 `execute_blender_code`
  ——repo 有 SECURITY.md 專講其安全邊界，採納前必讀）。
  匯出面向 Unity/Unreal/Godot 各有專門 skill + 通用
  export-pipeline；我們是 Three.js，glTF/GLB 是 Blender 原生
  匯出，管線尾段要自己接（壓縮/LOD 標準可沿用它的
  asset-optimization 與 lod-pipeline 規格）。
  `meshy-3d` skill 是付費生成路線（Meshy API credits），
  按「花錢的先不用」只學介面、不啟用。
  ⚠️ 本機現況：VM 未裝 Blender，MCP 執行層從零建
  （裝 Blender + addon + uv + 連接），且 headless/無 GPU
  渲染品質與速度未驗證——這是採納成本的大頭，不是 skill 本身。

- **數值**：無遊戲經濟。對應**預算紀律**：polycount budgets
  （範例 prompt 直接寫「3k tris」「15k triangle budget」）、
  lite pack 19 vs full 95 的載入成本取捨、命名前綴表。
  數字進 prompt、進 checklist，不靠感覺——與我們
  game-production-spec 的「預算先登記」同律。

- **運營**：📄 2026-07 建、半年 10k+ stars、v2.2.0（2026-12-27
  口徑）、有文件站與 release zip；但只有 37 commits，
  熱度與工程厚度不成比例，skill 品質是否均勻未驗證
  （demo 折扣適用：95 個裡可能有深有淺，先 lite 後 full）。
  安裝器支援 `--agent muse`，與我們環境同名相容（📄 自述，
  未實測）。

- **授權**：🟢 MIT（skill 文字與安裝器）。注意三層分開看：
  Blender 本體 GPL（工具使用不污染產出）、BlenderMCP addon
  授權採納前查、Meshy 生成資產走 Meshy 條款（付費路線擱置）。
  skill 內若含範例資產，逐件登記 manifest 再進場。

- **可借鑑/對接**（按價值排序）：
  1. **風格 preset 化**（最高價值，直接回應「獨特性靠工具優化」）：
     把望雲村晨霧色板 + stylized + historical-worlds + genre-rpg
     做成我們自己的風格 preset skill——色值、面數預算、光照、
     後製參數寫死，新資產進場先過 preset 再過 benchmark 截圖。
     不裝 Blender 也能先做這一件（純文字規格）。
  2. **director 路由 + 決策樹**：我們 7 個 skill 按領域切、靠
     人/agent 自行選；它示範了「一個編排 skill + 三棵決策樹」
     的選路法。我們 skill 數量還小，先把決策樹寫進
     game-art-3d 入口即可，不必建 director。
  3. **共用 references 層**：naming / polycount / validation
     三件套抽成 `framework/` 共用檔，所有美術 skill 引用同一份，
     避免每個 skill 各寫一套門檻（我們目前門檻散在各 skill 與
     AGENTS.md，有漂移風險）。
  4. **Blender 執行層試產**（需用戶批准裝 Blender + MCP）：
     lite pack 先行，挑一件望雲村資產（如燈籠/牌坊/客棧招牌）
     走 environment/prop + stylized + historical 組合，
     匯出 GLB 進 Three.js，與現有 MegaKit 件並排盲評——
     驗的是「工具施工的獨特性」是否贏過「素材庫拼裝」。
  5. **reference-match 操作細節**：相機匹配→幾何分層→截圖
     比對的順序，補進 bottom-up-assembly-manual 的驗收段。

- **與我們 skills 對照**：
  | 面向 | blender-skills | 我們 |
  |---|---|---|
  | 切分軸 | 產物×階段×風格（95 個窄 skill） | 領域（7 個寬 skill） |
  | 執行層 | Blender MCP 真施工 | 無 DCC 執行層，靠程式碼生成/素材庫 |
  | 風格 | 23 個 preset skill 可組合 | 一 kit 定風格，靠 benchmark 圖 |
  | 驗收 | validation/visual-match checklist | benchmark 截圖 + 用戶開頁 |
  | 強項 | 施工規格密度、路由、生產標準 | 目標憲章、辨識層、授權紀律、對話/手感硬規則 |
  | 缺口 | 無遊戲設計/數值/敘事層 | 無風格 preset、無 DCC 施工、門檻散落 |
  結論：互補不重疊。它補「由底向上拼裝」的施工層
  （與 MengTo 補設定圖→綁骨、VfxSmith 補特效零件同列），
  我們補它沒有的設計與驗收憲章。學規格與組織法，
  不必整包搬入；lite 19 個是合理試產規模。

- **未驗證**：未安裝未實跑，skill 內容深度（尤其 stylized /
  historical / genre-rpg 三個對我們最相關的）未逐篇讀；
  Blender 在本機 VM 的安裝體積、headless 渲染、MCP 連接
  穩定性全未知；`execute_blender_code` 安全邊界未讀原文；
  Three.js 尾段（GLB 壓縮/材質對應）需自接自測。
  警戒：stars 熱度 ≠ 每個 skill 都深，先 lite 試產一件再擴。
