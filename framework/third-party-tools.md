# 第三方工具清單：遊戲與影片製作

查證日期：2026-12-27，金額 USD，常規價（促銷不計）。
AI 生成類價格變動頻繁，訂閱前以官方定價頁為準。

## 遊戲資產生成（生成工廠）

| 名稱 | 用途 | 費用 |
|---|---|---|
| Tripo3D | 文字/圖片生成帶貼圖 3D 模型，可綁骨匯出（Meng To 使用） | 免費 200 credits/月（約 13 模型，公開非商用）；Pro $20/月 3,000 credits，商用私有 |
| Meshy | 文字/圖片生成 3D，含綁骨動畫與 API/MCP | 免費 100 credits/月（CC BY 需署名）；Pro $20/月 1,000 credits |
| Rodin (Hyper3D) | 高品質有機造型 3D 生成，按結果付費 | 免費預覽、確認才扣點（$1.50/credit）；Creator $30/月（年付 $24）約 60 模型 |
| Hunyuan3D（騰訊） | 文字/圖片生成 3D，API 與開放權重 | 網頁免費 20 次/日；API 約 $0.38–0.50/個；2.1 權重免費自架 |
| Spline | 瀏覽器互動 3D 設計，含 AI 生成與 MCP | 免費版匯出有浮水印；Hobby $15/席/月（年付 $12） |

## 影片生成 / VFX

| 名稱 | 用途 | 費用 |
|---|---|---|
| Higgsfield | AI 影片聚合（Kling/Seedance/Veo）＋電影鏡頭預設 | 免費 0 credits；Starter $19/月 270 credits；Plus $59/月（年付 $30）1,200 credits |
| Runway | AI 影片生成與編輯（Gen-4.5 等） | 免費一次性 125 credits；Standard $15/月（年付 $12）625 credits |
| Kling | 快手 AI 影片生成 | 免費有限額度；Standard $8.80/月 660 credits；Pro $32.56/月 3,000 credits |
| Muse Video 2（Meta） | 影片生成，最長 30 秒帶同步音效（Meng To 做 VFX） | 付費 $20 或 $100/月；API $0.08/秒 |
| fal.ai | 多模型 API 聚合（圖/影/音/3D），按用量 | 無免費版；圖片 $0.003–0.15/張，影片約 $0.04–0.47/秒 |
| Luma Dream Machine | AI 影片（Ray3），電影感運鏡 | 免費有浮水印非商用；Lite $9.99/月（仍非商用）；Plus $29.99/月才可商用 |
| Pika | AI 影片與特效 | 免費 80 credits/月 480p；Standard $10/月；Pro $35/月商用無浮水印 |

## 音訊

| 名稱 | 用途 | 費用 |
|---|---|---|
| ElevenLabs | AI 配音、聲音克隆、音效、音樂 | 免費 10,000 credits/月（非商用）；Starter $6/月起可商用 |
| Suno | AI 作曲作詞完整歌曲 | 免費 50 credits/日（非商用）；Pro $10/月（年付 $8） |

## 編輯器 / 引擎

| 名稱 | 用途 | 費用 |
|---|---|---|
| Three.js | 瀏覽器 3D 渲染（我們的載體） | 免費開源（MIT） |
| Blender | 建模、雕刻、綁骨、動畫、渲染 | 免費開源（GPL） |
| Godot | 2D/3D 遊戲引擎 | 免費開源（MIT），無抽成 |
| Unity | 跨平台引擎 | Personal 免費（年營收＋募資 < $200,000）；Pro $2,310/席/年 |
| Unreal Engine | 高端 3D 引擎 | 免費；單款營收逾 $1,000,000 後抽 5% |
| DaVinci Resolve | 剪輯、調色、特效 | 免費版完整；Studio $295 買斷 |
| Remotion | React 程式生成影片 | 個人/3 人以下免費；Creators $25/席/月 |

## 免費素材庫（詳見 asset-libraries.md）

| 名稱 | 用途 | 費用 |
|---|---|---|
| Kenney | 統一風格 2D/3D/UI/音效套件 | 免費，全部 CC0 |
| Quaternius | 風格化模型包與動畫角色 | 免費；多數 CC0，最新 2 包 QAL，逐包確認 |
| KayKit | 地牢/中世紀/城市模組套件與角色 | 免費層 CC0；擴充層約 $5–12/包 |
| Poly Pizza | 單件低面數模型搜尋 | 免費；逐件 CC0/CC-BY |
| Poly Haven | HDRI、PBR 貼圖、寫實模型 | 免費，全部 CC0 |
| ambientCG | PBR 材質、HDRI | 免費，全部 CC0 |
| Mixamo | 自動綁骨與動作庫 | 免費（Adobe 帳號）；不可再散布原始檔 |
| itch.io 素材區 | 獨立創作者素材包 | 大量免費/自訂價；授權逐包確認 |

## 託管 / 發佈

| 名稱 | 用途 | 費用 |
|---|---|---|
| Cloudflare Pages/Workers | 靜態託管與邊緣運算（我們的預覽） | 免費版不限流量、單檔 25 MiB、Workers 10 萬請求/日 |
| GitHub Pages | 靜態託管 | 免費（公開 repo）；站點 1 GB 上限 |
| itch.io | 獨立遊戲發佈，瀏覽器直接玩 | 免費上架；抽成自訂（預設 10%）＋金流費 |
| Steam | PC 最大商店 | Steam Direct $100/款（營收 $1,000 後退還）；抽成 30% 起 |

## 我們的現況

已具備：Three.js、免費素材庫全套、GitHub、Cloudflare 預覽。
缺口：生成工廠帳號（Tripo/Meshy 二選一，$20/月級）、影片生成
（做宣傳片時才需要）、itch.io 發佈（不急）。

### hd2d-world-builder（2026-12-27 用戶提供，MIT，免費）

- Return7-T/hd2d-world-builder：AI skill，從一句話到能走的
  HD-2D 地圖。流程：比較多種路線布局 → 米制規劃圖 plan.svg
  → 瀏覽器可走 3D 白模（WASD）→ 精模/像素貼圖指南 →
  GLB + Godot 工程輸出。附視線遮擋檢查、通行淨空檢查、
  八種光照預設、六階段提示詞、場地設計指南。
- 與我們 game-map-architecture 高度重疊（世界先於系統、
  無角色走查），差異在它把「路線方案比較」和「白模試走」
  做成可執行工具與檢查腳本，我們是文件規範。
- 可借用：路線比較階段、plan.svg 規劃圖、遮擋/淨空檢查腳本、
  八光照同機位對照。蜀山村莊下一步操作模板可參考其白模試走。

### Sprite Studio / sprite-maker（2026-12-28 用戶提供，MIT，免費）
- JohnKinyanjui/sprite-maker，503 stars，Tauri+Svelte+Rust 桌面 app
  （macOS/Windows/Linux，v0.3.3 有 AppImage/deb/exe）。本地優先，
  AI 生成走已安裝的 Codex/Cursor/Antigravity CLI，無自有雲端。
- 核心價值與我們紙娃娃知識同構：角色 master→anchor 身份契約、
  strip-first 動畫、size contract 驗收、Rust 原生 rig（關節點+
  膠囊骨、雙骨 IK 釘腳、確定性渲染零生成成本）。
- 安全評估：MIT、開源可審、本地優先、生成經用戶自己的 CLI 帳號；
  風險在桌面 app 需 GUI 環境與 CLI 憑證，VM 無頭跑不了完整版，
  適合用戶本機安裝試用；rig 引擎思路可借用到 2D 紙娃娃。
