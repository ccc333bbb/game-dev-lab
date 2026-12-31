# Case: VfxSmith Skill（像素特效＋動作配對＋場景，2026-12-31 收藏）

> 來源：Threads @bing_sunzhi（極端工程師-Sun）2026-12-30 帖
> https://www.threads.com/@bing_sunzhi/post/DhmOIA5B1jy 轉介；
> 本體 [seraseraqqq/vfxsmith-skill](https://github.com/seraseraqqq/vfxsmith-skill)
> （MIT，2026-12-11 建 repo，查證時 31 stars / 1 fork / 14 commits / 2 releases）。
> 不是遊戲，是給 coding agent 的三件套 skill + 零依賴 runtime。
> 按 [game-analysis-template.md](../game-analysis-template.md) 欄位寫；
> 回連 [vfx-library-00.md](vfx-library-00.md)、slashfx（`experiments/slashfx/`）、
> [pixel-building-workshop.md](pixel-building-workshop.md)。

### VfxSmith Skill（像素招式特效與角色動作一起產生，場景靜動分離）https://github.com/seraseraqqq/vfxsmith-skill

- **基本資訊**：📄 工具/skill 集，非遊戲。作者 seraseraqqq；給 Claude Code / Codex /
  Cursor / Antigravity 的三個 skill：`pixel-vfx-author`（招式特效）、
  `pixel-scene-craft`（2.5D 等距/3/4 俯視場景）、`pixel-sidescroller-craft`
  （橫版視差關卡）。另有 hosted 站 vfxsmith.com（特效庫 + MCP + 場景包，付費 Vault），
  與開源 repo 是兩條線。分析日期 2026-12-31，證據以 README/搜尋摘要為主，未實跑。

- **一句話**：📄 特效拆成可開關的零件（Parts）程序化生成，再由特效路徑反推角色攻擊動作
  （IK 骨架綁定），匯出 PNG 序列圖＋每格時間＋骨架 socket 資料——
  Threads 轉介者點名的核心賣點正是「刀光跟手的位置對得起來」。

- **劇情**：無劇情，工具類。替代物是範例招式本身的敘事感：旗艦範例
  `Dragon Dash Triple Cut`（三段 Z 字突進、apex 凍結、地面裂紋）與衍生招
  `Dragon Counter Plunge`，示範一整套 moveset 的視覺語言一致性。

- **玩法**：無玩法，對應的是**作者工作流**（moment/session/long 三層）：
  moment＝瀏覽器預覽逐零件開關、換色板；session＝`tools/new.mjs` 建特效 →
  `tools/check.mjs` 質量門 → `tools/render.mjs --act --sheet --separate --contact --rig-json`
  匯出；long＝linked skill derivation，後續招式 import 前一招的繪圖函數
  （`drawPixelDragonCut` 等）共用同一像素語法，約 100 行組出新招。
  場景兩件的工作流：靜態地形留 PNG、會動的（水車/水/樹/燈籠）逐個匯出透明 GIF，
  附 BFS walkmask 與瀏覽器 viewer 可走動驗證。

- **美術**：📄 三個明確的敵人（README 自述，也是它與一般 AI 生圖的差別）：
  1. **Bayer 棋盤格淡出**——降 alpha 留下 4×4 抖動洞；它要求物理消散
     （火花剝落、刀尾追頭、裂紋冷卻收縮），zero-dither 有自動檢查。
  2. **單體一次性檔案**——特效不可拆層、不可複用；它用 `defineParts` +
     頂層純函數零件 + flat hex 色板，每零件可獨立開關/換色/搬去組別招。
  3. **貼紙感**——無預備動作、武器角度、空中轉向、hit-stop、socket 座標，
     特效像貼在角色上；它用軌跡綁骨架解決（見下）。
  色板紀律：4 色短色板檢查、旗艦範例四元素色板（fire/ice/jade/void，
  Threads 影片四象限即此）。場景：`1344×756` 2.5D、`2304×756` 橫版全景、
  6 層視差、24 幀循環 GIF、靜動分離有 hole_ratio==0 驗證。
  ⚠️ 場景兩件的原畫需外部生圖模型（如 Nano Banana）先畫，再由 Python 工具切層——
  不是純程序化，這點與特效件（全程式碼）不同。

- **引擎/技術**：📄 特效件零依賴 Node 18+（`runtime/` + `tools/`，preview/check/render
  三指令）；場景件 Python 3.10+（pillow/numpy）+ 零依賴 Canvas2D viewer 引擎
  （BFS 尋路、X-ray 遮擋、多樓層樓梯、拖放道具）。
  核心技術 **3D-to-pixel 2-bone IK**：`bindTrajectoryToRig(waypoints, options)`
  吃空間路徑點，解出 root 位移、空中反轉（face:-1）、切線對齊的劍角、
  殘影、hit-stop 凍結幀、IK 夾限（reach shortfall ≤2px 為質量門）。
  匯出：透明 PNG sprite sheet + Aseprite JSON + contact sheet +
  `rig-binding.json`（schema `vfxsmith.rig-binding.v1`，每幀 feet/chest/head/
  handN/weaponGrip/weaponTip 3D 座標 + hit-stop/震屏時機），目標 Godot 4 /
  Unity 2D / Spine / 自製 2D 引擎。hosted MCP（`https://vfxsmith.com/mcp`，
  OAuth 2.1）可搜特效庫、換色、匯出 Godot/Unity 包，生成跑扣 credits。

- **數值**：工具無經濟數值；對應的是**成本數值**：特效件免費本地跑（Node 零依賴），
  但文件自承多段特效通常要 3–5 輪 agent 修改，agent 用量隨輪數漲。
  hosted 線：245 個免費 MIT preset + 618+ Vault 付費（README 數字；其官網比較頁
  寫 1054+ 總量，兩處不一致，行銷數字未驗證）；MCP 生成 5–16 credits/次、
  失敗不扣；場景包 one-time Vault pass（價格未查證）。場景件還要生圖模型成本。

- **運營**：📄 repo 2026-12-11 建立、兩週內 14 commits / 2 releases / 31 stars，
  迭代快但仍是新專案；hosted 站做漏斗（免費工具/preset → Vault 付費 + MCP credits），
  itch.io 也有付費包（如 HUD 包 $12.90）。Threads/GameSlash 等轉介在擴散，
  無玩家數據（非遊戲）。demo 折扣適用：README 截圖與四色板影片是精選展示，
  未實跑前不採信「production-crisp」宣稱。

- **授權**：🟢 repo 程式碼 MIT（GitHub 標示），本地 skill/runtime/範例可自由用。
  🟡 邊界：hosted Vault 特效/場景包是付費授權，不在 MIT 範圍；245 個免費 preset
  宣稱 MIT 但未逐一核對；repo 有 `NOTICE.md` 未讀，引用前先看。
  場景原畫若由生圖模型產出，其商用條款另計。

- **可借鑑/對接**：
  1. **與 slashfx 的關係（最重要）**：slashfx 是離線烘 flipbook PNG（Rust CLI，
     四元素劍光 toml 參數），只有刀光、沒有角色動作，刀光與手的位置靠我們在
     3D 村莊裡手調。VfxSmith 補的正是缺的那半：**軌跡→IK 動作配對 + socket 資料**。
     對接點：2.5D 望雲村/金毛小島的像素戰鬥——招式用 `pixel-vfx-author` 產
     sprite sheet + `rig-binding.json`，host 讀 weaponTip/hit-stop 時機觸發
     傷害判定與頓幀，介面同我們效果模組分類學（模組自演表現、host 擁有 gameplay）。
     四元素色板（fire/ice/jade/void）與 slashfx 四元素（劍光青/火/水/雷）可對齊色值，
     2D/3D 兩套特效同場不打架。
  2. **與 00GameDevs VFX 庫的關係**：那是 runtime 真 3D（Three.js shader/粒子，
     給 3D 村莊）；這是離線烘 2D 像素序列圖（給 2.5D/像素線）。三者分工：
     slashfx＝3D 村莊刀光 flipbook、00 庫＝3D 體積特效、VfxSmith＝2D 像素招式+動作。
     共同哲學一致：零件化、參數換色、host 不改——adapter 寫法可共用。
  3. **質量門即規格**：zero-dither / 4 色短色板 / all-off 零像素 / IK reach ≤2px
     全自動檢查——與我們「驗收是量測」、像素工坊 ink/bbox 同族，可直接借進
     game-art-2d skill 的驗收清單。
  4. **場景靜動分離**：靜態 PNG + 動態透明 GIF + walkmask，與像素建築工坊
     （建築層）互補——工坊產建築、它產會動的伴隨元素（水車/燈籠/水面），
     正對我們「伴隨元素敷衍」的老問題。但場景件需生圖模型原畫，
     屬付費生成路線，用戶已定「花錢的先不用」，先只學分離紀律與驗證法。
  5. **linked derivation**：後續招式 import 前招繪圖函數共用像素語法——
     望雲村四招劍意/連段的 2D 版可用同一招，避免每招風格漂移。
  優先級：先驗證特效件（免費、零依賴、Node 即可跑一招看 IK 配對品質），
  場景件擱置（生圖成本）；hosted MCP/Vault 不碰（付費 + credits）。

- **未驗證**：未 clone 實跑（執行克隆程式碼需用戶批准）；IK 動作實際流暢度、
  zero-dither 檢查嚴格度、sprite sheet 進我們 2.5D 渲染層的對齊成本均未測；
  `NOTICE.md` 未讀；hosted 數字（863+ vs 1054+）不一致未核；
  場景件生圖原畫的風格一致性與切層品質未驗。警戒：新 repo（兩週）+ hosted 付費漏斗，
  README 宣稱強度 > 已驗證範圍，維持 demo 折扣。

---

## 知識沉澱（2026-12-31，用戶指示：學規律、美術、知識架構）

> 上面是「這個庫是什麼」；本節是「能搬走什麼」——不依賴 VfxSmith 本體、
> 不花錢、能進我們任何一條線（2.5D 望雲村 / 金毛小島 / 3D 村莊特效）的部分。
> 判準沿用既有方法：具體例子保留、借鑑落到對接點、驗收是量測。

### 一、規律（可遷移的生產規律）

1. **先拆零件，再組效果（parts-first）**
   - 規律：一個招式/場景不是一張圖，是一組有名字的零件（刀光弧、火花、裂紋、
     殘影、衝擊環），每零件是純函數：吃（時間、色板、參數）吐像素，可獨立
     開關、換色、搬去組別招。`defineParts` 是它的實作名，規律本身與工具無關。
   - 為什麼有效：零件可開關 = 問題可定位（關掉火花還醜，就是弧的問題）；
     零件可複用 = 第二招的成本是組裝不是重畫；零件有名字 = 規格可寫進 prompt，
     agent 之間可交接。這正是我們「結構塊分解」的特效版：村莊拆建築/NPC/植被，
     招式拆弧/火花/裂紋，同一條規律兩個尺度。
   - 反例（我們犯過）：單體一次性檔案——一張烘好的 flipbook 改不了層次，
     slashfx 刀光太亮只能整張重烘；UI 第一版純 CSS 盒子也是單體，不可拆。
   - 落地：我們任何新特效（2D 或 3D）先寫零件清單再寫繪製；零件清單進
     manifest，驗收逐零件開關截圖。all-off 必須零像素（見質量門）。

2. **軌跡是真相，動作由軌跡反推（trajectory-first）**
   - 規律：先定義武器尖端/特效頭的空間路徑（waypoints），角色位移、朝向、
     劍角、hit-stop 時機全部由路徑解出（2-bone IK），而不是先做角色動畫
     再把刀光貼上去對位置。
   - 為什麼有效：玩家眼睛盯的是刀光軌跡，身體是配角；軌跡先行保證
     「刀光跟手對得起來」是構造出來的，不是調出來的。分開做必然漂移，
     因為兩邊各自有自己的時間軸。
   - 泛化：這是「單一真相源」規律的動畫版——同命令日誌是玩法真相、
     數據是模擬真相。凡兩個表現層要對齊（刀光/手、配音/口型、影子/腳），
     先定一個驅動源，另一邊反推，不要兩邊手調。
   - 落地：2.5D 戰鬥招式先畫軌跡點再產動作；3D 村莊連段同理，
     slashfx 弧的參數應驅動手臂 IK 目標，而不是反過來。
     匯出必須帶 socket 資料（hand/weaponGrip/weaponTip 每幀座標），
     host 才能在正確幀觸發判定——表現與判定共用同一時間軸。

3. **靜動分離（static/dynamic split）**
   - 規律：場景拆成靜態底圖（地形、建築、地面）+ 逐個動態件
     （水車、水面、燈籠、樹），動態件各自透明循環、各自可開關；
     可行走性另出一張 walkmask，不從畫面猜。
   - 為什麼有效：靜態件烘一次、動態件小而可複用；伴隨元素（會動的）
     有自己的生產線和驗收，不再是「主體做好了隨便加點東西」。
     這直接對我們的老病：伴隨元素敷衍（GTA1 判決、街景地面粗糙）——
     病因就是伴隨元素沒有獨立零件地位。
   - 落地：2.5D 街景下一步不該重畫整圖，該把地面/石板路/樹/燈籠
     拆成動態/靜態零件逐個升級到建築同標準；walkmask 與畫面同批產出，
     對應 game-art-2d 的 whitelist 共設計。hole_ratio==0（切層不留洞）
     是這條的質量門。

4. **衍生不重畫（linked derivation）**
   - 規律：後續招式 import 前一招的繪圖函數，只改軌跡/色板/節奏參數，
     共用同一像素語法；旗艦招是語法定義，衍生招是參數變體。
   - 為什麼有效：風格一致性不是靠自律，是靠共用程式碼；每招重畫必然漂移
     （我們唐明服裝、UI 面板都漂過）。約 100 行組新招的成本結構也來自這裡。
   - 落地：望雲村四招劍意/三連段在任何表現層（2D sprite、3D slashfx）
     都應是一套繪圖函數 + 四組參數；新 NPC 服裝、新建築同理——
     先問「能不能是既有零件的參數變體」，不能才新建。

5. **三層工作流節奏（moment / session / long）**
   - moment：瀏覽器預覽逐零件開關、換色板——秒級回饋，先看再說。
   - session：建檔 → 質量門檢查 → 匯出，一條指令鏈，不手動搬檔案。
   - long：衍生共用語法，資產庫隨招式數增值而非貶值。
   - 規律本體：**預覽、檢查、匯出是三個分開的步驟且都有工具**，
     不是「寫完直接看成品」。對應我們 preview-first + 驗收量測，
     它把中間的「檢查」做成了可執行質量門（下節）。

### 二、美術紀律（可直接抄的禁令與標準）

1. **禁 Bayer 棋盤格淡出（zero-dither）**
   - 像素特效消散不准降 alpha 留抖動洞；必須物理消散：火花剝落、
     刀尾追頭收縮、裂紋冷卻變暗收窄。理由：抖動洞是「貼紙在消失」，
     物理消散是「東西在消失」，玩家分得出來。
   - 泛化：任何淡出都要有物質理由——3D 村莊敵人死亡、UI 面板關閉同理，
     先想「它變成什麼」再想透明度。

2. **禁貼紙感（anti-sticker）**
   - 貼紙感的成因清單（可當檢查表）：無預備動作（anticipation）、
     武器角度與軌跡切線不一致、空中不轉向、無 hit-stop 頓幀、
     無 socket 座標導致判定幀對不上。五項缺一，特效就像貼上去的。
   - 對應我們戰鬥手感：v18 紅圈預警+打斷頓幀補的正是 anticipation
     與 hit-stop；2D 版招式要同等配齊，不因像素就免。

3. **短色板紀律（4 色）**
   - 一招一個 4 色短色板（主色/亮部/暗部/點綴），flat hex、不用漸層糊；
     四元素（fire/ice/jade/void）各一色板、結構相同只換色值。
   - 與既有紀律合流：Tempo 色彩紀律（紅只給現在/逾期）、zxolder 色板紀律、
     村莊晨霧色板——同一條：**顏色有語義、數量有上限、換色是換參數不是重畫**。
   - 落地：slashfx 四元素與 VfxSmith 四元素色值對齊登記進 manifest，
     2D/3D 同場不打架。

4. **apex 凍結與節奏**
   - 旗艦範例 Dragon Dash Triple Cut：三段 Z 字突進、最高點凍結、
     落地裂紋——招式節奏是「蓄勢→爆發→凍結→收尾」而非等速播放。
   - 規律：每招至少一個可截圖的 apex 幀和一個 hit-stop 幀，
     驗收時單獨看這兩幀；等速勻播的特效沒有記憶點。

### 三、知識架構（它怎麼組織知識，值得學的形狀）

1. **Skill 三件套按產物切，不按技術切**
   - pixel-vfx-author（招式）/ pixel-scene-craft（場景）/
     pixel-sidescroller-craft（關卡）：每個 skill 對應一種交付物，
     內含工作流+質量門+匯出格式。對照我們 skills 按領域切
     （art-2d/art-3d/controls）——產物切法對 agent 更可執行：
     「產一招」比「懂 2D 美術」更接近任務形狀。我們的 skill 下一輪
     重構可考慮雙軸：領域知識留 framework，產物流程拆 skill。

2. **質量門即規格（checks as spec）**
   - 它的規格不是文件段落，是 `check.mjs` 的自動檢查：
     zero-dither、4 色短色板、all-off 零像素、IK reach shortfall ≤2px、
     hole_ratio==0。每條美術紀律都有一條可執行檢查對應。
   - 這是「驗收是量測」的最完整範例：紀律寫進文件會被忘，
     寫進 check 會被執行。我們的對應物：像素工坊 ink/bbox、
     game-loop-forge check、fetch-assets 53 項驗證——同族，
     但特效/美術這塊我們還沒有 check 工具，是缺口。
   - 落地清單（免費、先做）：給 2D 特效產線寫最小 check——
     色板色數、all-off 零像素、socket 幀完整性、apex/hit-stop 幀存在。

3. **匯出格式帶語義（rig-binding.json）**
   - 產出不只是圖：sprite sheet + 每格時間 + 骨架 socket + hit-stop/震屏時機，
     schema 有版本號（vfxsmith.rig-binding.v1）。host 拿到的是
     「可判定的招式」不是「一串圖」。
   - 規律：資產匯出必須帶 host 需要的語義（判定幀、錨點、時機），
     否則 host 只能猜，猜就漂移。對應像素工坊配方內嵌 PNG、
     我們的 manifest 登記——同方向，它走得更遠：語義進產物本體。

4. **免費核 + 付費殼的分層**
   - 開源 MIT 的是工具與方法（skill/runtime/範例），付費的是內容庫
     （Vault preset/場景包/MCP credits）。知識架構上這是
     「方法免費、內容收費」——對我們是提醒：學方法零成本，
     內容庫不碰（花錢的先不用）；也提醒我們自己的資產登記
     要分清方法（可分享）與內容（授權邊界）。

### 四、對我們的行動（按價值排序，全部免費）

1. game-art-2d skill 已補「像素特效與場景紀律」節（本節一、二的執行版）。
2. 2.5D/金毛小島第一招試產：軌跡先行 + 零件拆解 + socket 匯出，
   驗 IK 配對品質（需用戶批准執行克隆程式碼，未批前只用規律手寫）。
3. 2D 特效最小 check 工具：色板色數 / all-off / socket 完整 / apex 幀。
4. 街景靜動分離：地面/樹/燈籠拆零件逐個升級，walkmask 同批。
5. 四元素色值對齊登記（slashfx ↔ VfxSmith ↔ 村莊劍光）。

### 五、未驗證（維持 demo 折扣）

- 以上規律來自 README/文件層證據（📄），未實跑；IK 流暢度、
  check 嚴格度、3–5 輪 agent 修改的實際成本未測。
- 場景件需生圖模型原畫，靜動分離紀律可學、產線本身屬付費路線擱置。
- NOTICE.md 未讀，引用其程式碼/preset 前先看；hosted 數字不一致未核。
