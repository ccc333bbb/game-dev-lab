# Case: Quixel Megascans / Fab 免費素材庫（2026-12-31 收藏）

> 來源：用戶轉 Threads 帖（@ethansavemoneydairy，
> 2026-12-29）稱 Epic 開放 23,000+ 高寫實素材免費商用、
> 可訓練 AI、付費者退款。以下已查證：帖子大方向屬實，
> 但授權細節比帖子嚴格，進場前必讀本文件「授權」節。
> 查證來源（2026-12-31）：Blended BORIS、twirl.tools、
> 3dart.it、3dxdev 四篇 2026-11/12 對照官方公告與
> Fab 頁面的報導，互相一致；Fab EULA 原文未逐字讀完，
> 正式商用前再讀一次當時版本。

## 一句話
**全庫約 23,000 件攝影測量寫實素材在 Fab 免費，
Fab Standard License，可商用、不限引擎，但原始檔
不可單獨再散布、不可進公開 repo。** 對望雲村
（stylized）不搭；價值在未來寫實向遊戲與
PBR 材質/decal 挑用。登記 ASSETS.md 🟡 有條件。

## 是什麼
- Quixel（Epic 旗下）實景攝影測量素材庫 Megascans：
  約 23,000 件 = 3D 資產 ~9,400、材質/貼圖 ~11,000、
  decals ~2,200、brushes ~519（Fab 賣家頁口徑，
  2026-12-29 查）。另有 Megaplants 植被線（44 件
  植物/樹，同樣免費）。
- 內容：碎石、木箱、森林、岩壁、牆面裂紋等
  高寫實 3D 模型 + 高解析 PBR 材質 + decals 貼花。
- 歷史：Epic 2019 收購 Quixel 後 Megascans 對
  Unreal 用戶免費；2024 年底 Fab 上全庫免費領取
  截止，2025 起只剩 starter set（1,500+ 件）免費；
  **2026-11-05 宣布全庫在 Fab 再次免費、無結束日**，
  11-12 前 listing 全改免費。2025-01-01 後付費購買者
  退款至 Epic Account Balance（保留授權），需登入
  Epic 帳號接受新條款，退款預計 2026 年底前到帳。
  Studio 合約用戶維持原合約條款。

## 授權（查證結論，帖子沒說的部分最重要）
Fab Standard License（Fab EULA，現行版標示
2024-10-01），**不是 CC0**：
- ✅ 可商用、可改作、可包進出售的遊戲/影片/渲染成品。
- ✅ 不限引擎/工具：Blender、Unity、Godot、Three.js
  皆可，不綁 Unreal。
- ✅ 可與同一專案協作者共享（含私人 repo）。
- ✅ **AI 訓練**：2026-11 更新條款，Megascans 與
  Megaplants 可用於訓練 AI 模型，listing 標
  「Allows usage with AI: Yes」。注意：這是 Quixel
  給的權利，不覆蓋你自己的作品；訓練商業模型前
  仍應讀當時 EULA 全文，公告未定義所有邊界。
- ❌ **不可單獨再散布**：不可轉售/免費發放原始檔，
  不可做成素材包、add-on 內含原始檔，
  **不可 commit 原始檔進公開 repo**（我們
  game-dev-lab 是公開 repo——Megascans 原始檔
  永遠不進 git，只能本地/私人存放，成品遊戲包內
  含資產則可以）。
- ⚠ Personal / Professional 兩級：以過去 12 個月
  營收 US$100,000 為界（Epic 文件口徑）；免費件
  目前價格為 0，但條款結構仍在，營收跨線時留意。
- ⚠ 舊 Bridge 下載走舊 Epic Content License
  （限 Unreal）；要用 Standard License 須在 Fab
  重新領取。我們無舊下載，不受影響。
- ⚠ 需免費 Epic 帳號登入領取；領取時接受條款，
  建議留存當時條款副本（授權可再變，2024→2025
  收縮、2026 再開放已有前例）。

## 與我們現有資產的關係
- **風格不搭是主判準**：望雲村是 stylized 低多邊形
  + 晨霧色板，攝影測量寫實件硬塞 = 一套 kit 混
  兩種風格，正是我們「一 kit 定風格」原則的反例。
  不進望雲村本體。
- 可挑用的例外（須經色板/後處理統一、試稿台驗證）：
  PBR 地面/岩壁材質（降解析、去飽和後當質感底）、
  decal 裂紋/污漬（貼花是低風險加細節手段）。
  與 Poly Haven / ambientCG（CC0）重疊，CC0 優先，
  Megascans 只在 CC0 找不到對應件時補位。
- **未來寫實向遊戲**（用戶 2026-12-31 明示保留此
  可能性）：這是現成最大的免費寫實環境庫——
  廢墟/森林/岩壁/城市道具全套，寫實專案立項時
  第一候選，不必從零建模環境。屆時注意：原始檔
  私人存放、成品打包、manifest 逐件登記。
- AI 訓練權利的潛在用法：訓練自家風格化/材質
  生成模型在條款上可行（與 Mixamo「禁止訓練 AI」
  形成對照）；目前無此計劃，僅登記備查。

## 取得與進場紀律（要用時照做）
1. Epic 帳號登入 fab.com → Quixel Megascans 賣家頁
   逐件領取（免費），接受條款並存副本。
2. 下載檔只放本地/私人目錄，**不進公開 repo**；
   進遊戲時逐件登記 `framework/assets-manifest.csv`
   （名稱、Fab listing、領取日期、用途）。
3. 網頁遊戲注意體積：寫實件貼圖大，進場前壓縮
   （流程見 `framework/perf-optimization.md`），
   手機幀率實測。
4. 商用上架前重讀當時 Fab EULA 全文，確認
   Personal/Professional 級別與 AI 條款未變。

## 未驗證
- Fab EULA 原文未逐字讀完（四篇二手對照一致，
  但非原文）；「無結束日」是公告口徑，Epic
  歷史上改過免費範圍。
- 未實際領取/下載任何一件，未驗證格式細節
  （FBX/UASSET 為報導口徑）與 Three.js 導入成本。
- 退款細節與我們無關（未付費購買），僅記錄。
