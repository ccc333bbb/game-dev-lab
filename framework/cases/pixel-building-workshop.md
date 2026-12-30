# Case: 參數化像素建築工坊（2026-12-31 收藏）

> 來源：Threads @malilion.dev（碼力獅）2026-12-29 帖；
> 本體 [Zengkailin/parametric-topdown-pixel-architecture](https://github.com/Zengkailin/parametric-topdown-pixel-architecture)
> （MIT，v1.2 2026-10-31）。作者 B 站「幽烏鸦」，
> 把 Jeff中登 的 Godot 插件 `hd2d_scene_tools`
> （原只在百度網盤）移植成免安裝網頁版。
> 本地 clone：`~/workspace/tools/parametric-topdown-pixel-architecture/`

## 一句話
**參數化 3D 建築 → 俯視像素圖的確定性渲染器。**
不是圖像模型生成：同一 recipe 永遠出同一張圖，
配方還內嵌進 PNG 文本塊，拿圖就能重畫。
正補我們 2.5D/HD-2D 路線缺的建築素材生產，
且與望雲村參數化生成器同思路（參數即規格）。

## 內容與格式
- **10 風格 × 46 建築類型**：江南古鎮、歐式、
  日式町屋、中式宮阙、哥特、蒸汽工業等
  （另有 jiangnan_pixel 像素版江南）。
- 參數：寬/深/樓層/屋頂坡度（`--param pitch`，
  與相機俯角 `--pitch` 勿混）/窗列/屋頂形態/
  門廊/陽台/裝飾；正交/透視、俯角 0–90。
- 匯出：1/2/4/8 方向 PNG + 精靈表 + `recipe.json`
  打包 ZIP；尺寸 128–1024 或 `--size auto --ppm`。
- **PNG 內嵌配方**（v1.1）：`topdown:recipe` iTXt
  塊存完整參數，`inspect` 回讀、`rec apply <png>`
  直接重畫；無時間戳，同參數逐字節相同。
- **風格工坊**：上傳自製 4×4 圖集（16 角色：
  roof/wood/wall/stone/trim/glass/cloth/metal/
  shadow/accent/door/window/roof_edge/wall_base/
  sign/shutter）建新風格；部件級染色/換圖/描邊。
- **Godot 預製體**（v1.2）：`--godot-prefab` 出
  `.tscn`，碰撞層=地基投影、遮擋層=外輪廓，
  純內置節點無腳本。我們不用 Godot，但
  「碰撞/遮擋隨素材一起出」的規格值得學。
- 純前端零依賴、離線可用；`js/atlases.js` 約
  7.6MB 內嵌 10 套圖集（勿讀，AGENTS.md 明示）。

## Agent 介面（對我們最值錢的部分）
- CLI：`node cli/tb.js render jiangnan inn -d 8
  --sheet --zip -o out/inn8`，Node 18+ 零安裝。
- `schema` 一次給全部枚舉/範圍；`list styles|types|
  params|roles` 查表，不用讀源碼。
- stdout 只回一行 JSON 摘要（ink 覆蓋率/bbox/
  tris/warnings），Agent 可用 ink≈0 判空白、
  bbox 判構圖，不必看圖。
- `batch jobs.json` 單進程批量（圖集只解析一次），
  明確禁止 for 迴圈逐張呼叫。
- 參數越界不報錯、夾取後寫進 `warnings`——
  先看 warnings 再看圖。
- 這套「CLI + AGENTS.md + 配方寫進產物」正是
  我們工具沉澱的範式，可直接借到自家生成器。

## 對我們的用途
1. **2.5D 望雲村建築層**：江南風格 house/inn/
   店鋪批量出 4/8 向精靈，recipe 入庫可重產；
   與現有 3D 版同數據、不同渲染層的路線吻合。
2. **金毛小島/長安星圖 HD-2D 地圖**：整鎮統一
   風格批量造景，解「一棟好看、整鎮不一致」。
3. **風格工坊做自有圖集**：按晨霧色板畫 4×4
   圖集，產出即進色板，不混搭外來套件
   （AGENTS 硬標準）。
4. 學規格：ink/bbox 驗收摘要、配方內嵌、
   碰撞隨素材出——移植到 paper-doll/slashfx
   等自家管線。

## 授權（重要，黃燈）
- 程式碼 MIT（Copyright Zengkailin）。
- **但** LICENSE 附註與 README 明示：本專案是
  Godot 插件 `hd2d_scene_tools` 的移植，需遵守
  其相應授權；**圖集素材如涉及第三方版權，
  使用/分發前自行確認**。即內置 10 套圖集的
  產出商用權利未被 MIT 覆蓋、未明示。
- 結論：工具本身可自由用；產出進正式遊戲前，
  要嘛確認圖集授權，要嘛用風格工坊換自製
  4×4 圖集（產出權利最乾淨）。登記 ASSETS.md
  時標 🟡，不標 🟢。

## 粗糙點 / 未驗證
- **未實際跑出圖**：2026-12-31 clone 後執行
  風險檢查未通過，未獲批准前不執行其 CLI，
  江南房子試產待用戶批准執行後補
  （預定命令：`node cli/tb.js render jiangnan
  house --param floors=2 -o <out>.png`，
  再看 ink/bbox 與實際像素品質）。
- 種子與 Godot 原版不一致（PCG32 播種差異），
  跨工具復現以 recipe.json 為準。
- 像素邊緣偏軟需 `--no-aa` + 整數放大；
  俯角 35–45° 與我們 2.5D 固定角是否合拍未測。
- repo 活躍期短（2026-10 建、v1.2 後未見更新），
  單人維護，長期靠 fork 自保。
