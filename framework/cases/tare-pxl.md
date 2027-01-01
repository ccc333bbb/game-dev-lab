# Case: Tare Tools PXL（2026-12-31 收藏分析）

> 本體 [augusto-scarvalho/tare.tools.pxl](https://github.com/augusto-scarvalho/tare.tools.pxl)
> （2026-10-16 建，查證時 277 stars / 23 forks / 651 commits，
> MIT；`crsolver/claude-pxl` 的 fork）。
> 回連 [spritekiln.md](spritekiln.md)、[vfxsmith.md](vfxsmith.md)、
> [pixel-building-workshop.md](pixel-building-workshop.md)、
> [gpt63-game-collection.md](gpt63-game-collection.md) #12 ply2d。
> 證據等級：📄 README 文件為主，**未實跑**（執行克隆程式碼需批准）。

## 一句話

**像素美術即 JS 程式碼**：agent 寫一份短 `.px.js`，工具確定性渲染、
以純文字回報場景與動作、跑確定性檢查，再匯出 1× PNG/GIF/sprite sheet。
簡單原語拼裝出巨大效果，關鍵不在畫得多細，而在 agent 不再盲畫。

## 基本資訊

- 類型：像素美術生產管線（非遊戲）；Node 22.18+、零 runtime 依賴、
  無 build step、不用 `npm install` 📄。
- 介面：Claude Code / Codex CLI / Antigravity / Cursor skill，
  或 `pxl mcp` 五個 MCP 工具（約 820 schema tokens）📄。
- 匯出：1× PNG、GIF、TexturePacker/Aseprite JSON sprite sheet
  （含 `_n.png` normal、`_e.png` emission）、Tiled `.tmj`、
  `.aseprite`、Godot 4 SpriteFrames `.tres` 📄。
- 展示：README 圖片全由 `examples/` 的 `.px.js` 確定性渲染，
  含 HD-2D diorama、32px 村莊、格鬥、賽車、透視場景 📄（demo 折扣）。

## 劇情 / 玩法

無劇情、無玩法——是工具。但產物帶遊戲語義：逐幀時長、tags、
normal/emission、Tiled 地圖、Godot SpriteFrames。
與 SpriteKiln/VfxSmith 同規律：**語義進產物本體，不留在工具裡**。

## 美術

- **原語拼裝**：色板 `pal` + hue-shifted ramps、字元 grid
  （一字一色鍵、`.` 透明）、鏡像 `mx`、自動描邊、palette-swap
  變體（`base` + `swap`，不重畫第二張）、可重用 parts、primitives
  （線/漸層/dither/像素字體）、brushes、tilemaps 📄。
  習慣即紀律：對稱物只畫一半讓 `mx` 鏡像；變體一律 base+swap。
- **場景**：layers of stamps and shapes；stamp 一個動畫即動畫場景；
  動態 2D 燈、normal map、CPU shader 式效果（風擺/溶解/光環/法術）、
  時段光照、環境生物、地面持久痕跡 📄。
- **3D 轉像素**：SDF、voxel、volumetric mist、Gaussian splat `.ply`、
  靜態/骨骼動畫 `.glb/.obj/.stl` + `.bvh` 動捕，八方向角色到
  HD-2D diorama（景深 + bloom）📄。與 SpriteKiln 的 SDF 路重疊，
  但 PXL 多了吃現成 GLB/動捕的入口。
- **65 檔素材庫 `lib/`**：道具、建築、樹、genre profiles、模組化
  奇幻角色（徒手格鬥招式）、8 種坐騎——agent remix 現成件，
  不從零開始（`pxl lib`）📄。即「一 kit 定風格」的現成庫形態，
  但風格是否合望雲村晨霧色板未驗 ❓。
- **關係與規則**：給要移動的物件 `id`，附屬物用 relation 定位
  （主物動、附屬跟）；`expect` 規則每幀由 `pxl check` 守，
  違反時 `--fix` 改掉使規則成立的那一個數字、寫回原處 📄。

## 引擎/技術

```
.px.js ─► 確定性渲染 ─► 文字回報 describe/ascii/steps ─► check 質量門
  色板/grid/parts/3D     位置/遮擋/對比/光向/逐幀動作     光/腳接地/輪廓
  relation/expect        像素→源碼行追溯                  循環接縫/滑腳/碰撞
        └────────────── edit by name（只改一值、拒絕擾動無關像素）
```

- **文字回報是核心創新**：`pxl describe` 回報每個物件的包圍盒、
  遮擋關係、對比、光向；`pxl ascii` 精確像素鍵 + 3D part ID；
  `pxl steps --at x,y` 把單一像素追溯到畫它的源碼行；
  `pxl shot` 多角度 contact sheet、頭/腳 2× 特寫、before/after diff 📄。
  agent 由「猜座標→看截圖→重寫半檔」變成讀數字、改一值。
- **質量門**：`pxl check` 查光照、腳接地、輪廓邊（`--edges`）、
  動畫循環接縫、pixel-boil 閃爍、滑腳、八方向頭部一致（`--motion`）、
  3D part 碰撞 📄。紀律寫進 check 才被執行——與 VfxSmith 同規律，
  且覆蓋面更廣（滑腳/頭部一致正對身份層與 anti-slide）。
- **按名編輯**：`pxl inspect` 按 id 找、`pxl edit` 只 patch 一值，
  拒絕擾動無關像素的編輯 📄。衍生不重畫的編輯層實作。
- **live viewer**：`pxl serve` 逐筆重播繪製、`/3d` 旋轉匯出模型、
  按 `a` 標註編號像素 pin，存 `_feedback/<asset>.json`
  （精確像素 + 3D part + 源碼行），agent 一次處理全部意見 📄。
  正對用戶驗收方式「開網頁看再給反饋」——反饋結構化回源碼。
- **study 參考**：餵 PNG/GIF/影片/3D 檔，`pxl study` 抽真 1× 像素格、
  色板、光照、透視、timing beats、3D 比例 📄。
- **效能**：純 CPU，小 sprite/tiles 毫秒級；複雜動畫場景多輪迭代、
  高度依賴模型（作者跑 17 次跨模型試驗公布時間/token/結果）📄。
  可選 Rust wgpu GPU 加速 4–17×（需獨顯 + Rust）📄，我們免費路線
  先走 CPU。測試 674+ 📄。

## 數值 / 運營

- 無經濟數值。成本：工具免費本地，代價是 agent token 與迭代輪數；
  作者公布 model study 真實成本 📄，不裝「一鍵出圖」。
- 運營：GitHub 開源、fork 演進（651 commits 對 277 stars，
  厚度大於熱度 🔍）；無 release/tag，靠 `git pull` 更新 📄——
  釘 commit 自保。

## 授權

- 程式碼：**MIT** 🟢（repo 標示；LICENSE 原文未逐字讀 ❓）。
- `lib/` 65 檔素材與 `examples/` 產物權利未逐項查 ❓；
  已知一例：tropical 範例樹木為 CC-BY 4.0 LPC 匯入、
  附 CREDITS 🟡——證明庫內混有第三方授權，逐件登記不可省。
- 自己 `.px.js` 產出權利未明文 ❓，商用前讀原文。

## 可借鑑/對接

| 我們的缺口 | PXL 對應 | 搬法 |
|---|---|---|
| agent 盲畫、改一處壞一片 | describe/ascii/steps + edit by name | 2.5D 試產先驗文字回報品質；規律可移植到自家生成器 |
| 身份層/滑腳驗收無口徑 | check --motion（頭一致/滑腳/接縫） | 驗收清單直接借，福伯八向試產量測 |
| 像素建築有、角色缺 | 3D/GLB→八向 + lib 角色 | 與 SpriteKiln 二選一試產，俯角對齊像素街景 32° |
| 用戶開頁反饋散落 | serve 標註 pin→feedback JSON | 預覽頁反饋結構化，agent 一次修完 |
| 金毛小島/2.5D 精靈 | base+swap 變體、normal/emission | 換色村民、燈籠光打精靈（HD-2D 縫合） |

- **與 SpriteKiln 分工**：Kiln 是 YAML 骨架+SDF 角色專精
  （kits/IK/review.keep）；PXL 是 JS 通用像素 DSL
  （grid/場景/地圖/3D 入口/文字回報）。角色深度 Kiln 勝，
  場景與 agent 回報 PXL 勝——可並行試產同一福伯盲評。
- **規律（不裝也學）**：①文字回報讓 agent 不盲；②像素可追溯
  源碼行；③按名編輯拒絕副作用；④規則 expect 每幀守、--fix
  改一數字；⑤反饋 pin 結構化回源碼。

## 未驗證 / 風險

- **未實跑**：執行克隆程式碼需批准；全為 📄 文件證據。
  免費驗證法：福伯 `.px.js` → 八向 + idle/walk →
  `check --motion` 報告 → 與 SpriteKiln/像素街景並排盲評。
- showcase 為作者精選（demo 折扣）；普通 brief 下限、
  中式服飾（長袍/髮髻/斗笠）grid 表達力 ❓。
- fork 與上游 crsolver/claude-pxl 的差異文件未讀 ❓；
  無 release，升級可能改渲染結果，釘 commit、spec 入庫。
- lib/examples 逐件授權未查 ❓，採用前登記 ASSETS。

## 深研：素材結構與場景/建築搭建（2026-12-31 擴寫）

> 來源：repo `lib/README.md`、`scenes.md`（2271 行）、
> `environment.md` 📄 文件證據，未實跑、未克隆執行。

### 素材三層架構（最值得學的組織法）

```
engine (src/)    ops/builders/相機/光/匯出——能力
library (lib/)   entries/styles/profiles——可 include 的件
examples/        profile × entries × style 的成品——證明組合成立
```

- **entry 契約**：一檔一類物，檔頭寫取用方式。`include(path,{as})`
  命名空間隔離；色板不外溢，除非 `{palette:true}` 明示
  （nature kit、HD-2D profile）。**ROLES 語義色**：件帶原場景色，
  但以 line/wood/light 等角色命名色鍵，`roleSwap()` 換成你的色——
  這是「一 kit 定風格」的可執行版：風格統一靠角色映射，不靠重畫。
  對望雲村：晨霧色板應定義角色表（瓦/牆/木/竹/水/燈），
  任何外來件先 roleSwap 進場，禁止原色直入。
- **card() 素材卡**：每件旁一張卡——來源、尺寸、pivot、sockets、
  frames、roles、可變項、cells（相機×密度，如 `topdown/16`、
  `hd2d/24ppm`）與狀態（✓核准/◐3D 草稿待看/✎手修過 3D 稿）。
  改名即載入失敗；check 核對狀態與畫法一致。
  即我們的 assets-manifest 升級版：manifest 不只記授權，
  還記**在哪個相機/密度下核准過**——未核准的 cell 不許進場。
- **builder vs sprite 雙形態**：3D 件是 builder 函數
  （`make3d.oak()`，任意相機/尺寸渲染），2D 件是定格 sprite。
  缺的 genre cell 用 `pxl lib draft` 從 builder 在該 genre 相機下
  生成草稿再手修；2D 換密度**重畫簡化、永不縮放**。
- **profiles 即 genre 數據**：`lib/profiles/` 一 genre 一檔
  （topdown16/32、platformer16、hd2d、fighting、racing×2），
  數字附出處。profile 定義相機 pitch、tile grid、每類別尺寸盒、
  方向、狀態時序、引擎契約、checks。**先選 profile 再畫**；
  檔案讀回數字不重寫。對接：我們的 2.5D 街景 32°/44ppm
  應沉澱成一份 wangyun-2.5d profile 數據，建築/角色/樹
  尺寸盒全從它出，不再逐件目測。

### 場景搭建規律（scenes.md 精華）

1. **尺寸由角色反推**：門比最高可入角色高一點（26–34px 角色→34px 門）；
   scale 曲線以角色為錨（1.5×1 tile），樹 2.5、屋 4.5×5、燈 2×0.5。
   HD-2D 以米計：24ppm、角色 1.4m。給物真實高度（米）+
   場景 world（horizon/eye 或 scale），describe 直接報
   「應 41px、畫 46px、超 12%」。
2. **地面先行、tiles 分工**：路/岸/地塊用 corner autotile
   （每地形一套、疊在 base 上，不做兩兩配對 tile）；
   側視牆/崖用 cardinal sides 16 組合。彎曲鋪面不用 tile，
   用 `lane()` 沿路座標（s 沿程、u 橫距）鋪石板，
   彎道扇形展開無縫。細節（卵石/花/草簇）**不烤進 tile**
   （會成圖案），平 tile + `scatter(even)` 撒；但要進編輯器的
   tileset 例外，細節做成 variants。
3. **質感有因果、禁 filler**：牆面不撒 noise。每一筆要有原因
   且在原因該在的位置：板線/錯縫磚縫（結構）、簷下雨痕/
   地面濺污/支架鏽流/台階苔（風化）、海報管線裂縫（敘事）。
   材質施工順序固定（木板：平→板線→錯縫→上緣亮 bevel+
   下緣暗→木紋→縫與釘最暗）。磚石只在角/簷/開口成組，
   其餘牆面乾淨、不逐磚描邊。dither 只在兩色交界、
   永不多於實色。**這正治我們的「伴隨元素敷衍」**：
   不是加噪點，是加因果筆觸。
4. **有機形狀**：樹冠=暗團塊堆疊（上團先畫、團下暗腹中
   頂向陽亮、團間深影、輪廓凹凸）；俯視樹冠=一團 stamp
   8–12 次、球面打光、暗團低而背光、亮團高而向光。
   物種即 spec（分叉/垂枝/葉簇/樹皮 marks/季節），
   新物種抄最近 spec 改。地面草：3–5 色、base 佔 40–70%、
   3–5 葉扇形簇不相觸、密度分區留靜區、遠景去細節
   且向天空色靠。量測口徑：16-bit 樹 8–20 色、單像素
   40–60%、深影 5–15%、色相由影到光轉暖數十度——
   `pxl study` 量參考圖、量自己、對照。
5. **層與排序**：站地物進 `sort:"y"` 層、pivot bottom、
   stamp 在地面 y；高/L 形物切件各自排序；附屬物用 relation
   （beside/on/along/apart）跟隨主物，不寫死座標；
   人物間留數 px 氣口（1px 間隔讀成一團）。
   碰撞體=腳下 footprint 橢圓，不是屋簷投影。
6. **光與影**：全場一個太陽一個 cast 向量；影層 union
   會吃掉人物自身影→另加 contact shadow 層（腳下壓扁剪影），
   否則人浮空。地面 ramp 預留比最暗再暗一階給影。
   夜景冷 ambient+燈，describe 報人物與背景亮度差，
   太暗就給 rim/emit。光向、地面線、朝向都寫進 world，
   check 自動抓浮空/沉地/翻面光向錯誤/招牌字反。
7. **密度紀律**：細節以螢幕 px 計（簇≥10px、grain 2px、
   marks 間距 4px、邊 2px）；換密度簡化不縮小
   （簇數與色階減少）；<15px 手畫；混密度必須是
   profile 明示的風格（HD-2D），意外混搭 check 警告。
   描邊按類別：角色近黑全描，建築/樹/道具用自身最暗色
   （selout），地面特效不描——全黑描邊讓世界和人物一樣吵。

### 建築件實例（lib/architecture）

- cottage：俯視 16 多為屋頂、32 在 3D 草稿上手修、煙囪凍結草稿。
- old_house：3D builder（石基+半木構層+瓦頂+煙囪）+
  手修門窗燈光百葉；另有純 2D 模組拼裝三棟作對照組——
  **同一建築雙路線並存盲評**，正是我們該學的驗證法。
- castle/keep：builder 任意朝向/相機（塔/幕牆真雉堞/門樓吊閘），
  側視手修、內庭另畫。japan.px.js：參道鋪面 builder
  （長石板錯縫+縫苔+路緣石+卵石帶），照片考據。
- 規律：建築=參數 builder（體量/結構）+手修層（門窗/燈/招牌
  身份件）+凍結核准 cell。與像素建築工坊同構，
  但 PXL 多了 card 核准與 roleSwap 進場紀律。

### 搬到望雲村的清單（免費、不裝也學）

1. 晨霧色板角色表 + roleSwap 進場規則，寫進 game-art-2d/3d。
2. wangyun profile 數據檔：相機/密度/類別尺寸盒/checks，
   2.5D 與 3D 各一份，數字附出處。
3. 素材卡升級 manifest：加 cell 核准狀態、pivot、sockets。
4. 質感因果清單進場景驗收：每面牆能指出結構/風化/敘事筆觸，
   noise 填充判不合格。
5. contact shadow + 單一太陽 cast，進 feel-and-camera 驗收。
6. 試產：客棧一棟走 builder+手修雙路線盲評（需批准執行克隆碼）。
