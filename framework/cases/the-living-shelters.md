# The Living Shelters（不存在物種的 40 秒自然紀錄片）

> 來源：https://github.com/pradeepxkapoor/the-living-shelters ，分析日期 2027-01-01。證據等級依 `framework/game-analysis-template.md`：✅實證 / 📄文件 / 🔍推測 / ❓未知。本篇未下載 763MB 場景包、未執行其程式碼，判讀以 repo 文件為據，標 📄。

## 基本資訊 📄
- 作者 Pradeep Kapoor；repo 建於 2026-12-30，2 commits、6 stars（查證時）。
- 成品：40 秒、24fps、1920×1080、960 幀，Blender 5.3.1 + Cycles 渲染；12 個鏡頭、12 個可編輯 .blend 場景（763MB zip，調色與混音前版本，配樂另計）。
- 交付物四件套：原始 prompt（`Original-prompt.txt`）、圖解指南（`GUIDE.md` 八張卡）、Python generators（26 個 .py + profile.json，MIT）、可編輯場景包。另有 `Shot list.md` 逐鏡頭幀號/秒數/動作表、`PROMPT.md` 可複用填空模板。

## 一句話
用一條寫得像製作規格的 prompt，讓 Codex 先以圖像生成做四個物種的設計研究，再以 Python 在 Blender 建真 3D 幾何與動畫，拍成「不存在物種」的自然紀錄片；repo 賣的不是影片，是 prompt 本身與可重跑的生成管線。

## 劇情 📄
無對白、無主線，敘事是生態關係本身：四個物種——Cathedral Crab（背透光拱頂殼的寄居蟹，調節殼片控光）、Terraced Tortoise（背苔蘚梯田與水道的龜）、Pavilion Beetle（殼展開成遮蔽小生物的傘蓋）、Nautilus Architect（透光螺旋艙室控浮力）。結構四段：0–5s hook（靜止雕塑伸出觸角站起來走）、5–25s 逐一介紹、25–35s 共生互動（贈材、修水道、遮雨）、35–40s tracking shot 揭示遷徙生態系。替代劇情的是「建築有生物功能」一條鐵律：每座結構都要有保護/環境/生理用途，不許裝飾性貼建築。

## 玩法 📄
非遊戲，無操作。對應到我們的 moment/session/long：moment 是單鏡頭的物理互動（爪子舉起珍珠母片、水滴壓彎翅面滾落）；session 是 12 鏡頭的節奏表（每鏡 42–126 幀，hook 與 crossing 最長 120 幀）；long 是可複用模板——換題材（咖啡廣告 12 秒範例）只換創意方向，保留 3D/預覽/交付指令。

## 美術 📄
- 微距寫實攝影：透光礦物、風化陶瓷、有機石灰岩、玻璃膜、活苔蘚；每物種獨立克制色板；自然景深。
- 資產來源：圖像生成只做 reference studies 定形狀/顏色/材質，渲染器不用生成圖當貼片（Shot list 明說 "No generated reference plates are used by the renderer"）；幾何全是 Python 程序化建模。
- 反套路清單寫進 prompt：avoid generic fantasy creatures、robotic animals、randomly attached buildings、excessive glowing、AI visual clichés。
- 關鍵詞紀律（GUIDE「Words worth borrowing」）：關鍵詞旁邊要放看得見的東西——"material imperfections" 要寫成「鑰匙沒對準鎖孔的刮痕」；"physically accurate lighting" 要寫光從哪來；"weight distribution" 要寫誰先承重、誰反應。

## 引擎/技術 📄
- 管線：Codex（一次給完整 prompt，自行規劃鏡頭、寫碼、檢查）→ 圖像生成設計研究 → Python + Blender 建模/動畫（零件、燈光、相機全程式驅動）→ Cycles 渲染 960 幀（先小測再全渲染）→ AI 音樂音效 + FFmpeg 合成，聲音對齊可見動作。
- 成本自報：約 12 小時（含渲染、不含隔夜暫停），111.04M tokens（其中 109.47M cached input，新 input+output 1.57M）。🔍 單一樣本、作者自報，無第三方複核；cached 佔比極高，換題材/換工具成本不可直接外推。
- Generators 命名即分工：物種（cathedral/testudo/scarab/argonaut/pagurus）、系統（daylight/hydraulics/rain/tidepool）、製作（scenes/cuts/edit/rebuild/stage/track）。`rebuild.py` 暗示場景可由程式重建，不依賴手工 .blend 狀態。❓ 未讀原始碼，模組介面與參數化程度未知。
- 效能：離線渲染，無即時幀率問題；763MB 場景包說明資產未做即時化壓縮，不能直接搬進瀏覽器遊戲。

## 數值 📄
無經濟系統。可量化的是製作預算：40 秒/12 鏡/960 幀/12 小時/1.57M 非快取 token——「先做 5 秒測試再承諾全片」是其成本控制手段，對應我們「便宜階段先批准」。

## 運營 📄
GitHub 公開 repo + release 場景包，X 帳號引流；無變現。分享機制是模板本身：填空 prompt + 咖啡廣告範例，降低他人複製門檻。

## 授權
- Generators：MIT 🟢（`Generators/LICENSE` 已核實）。
- 其餘（prompt 文本、指南、圖片、.blend 場景、影片）：repo 無整體 LICENSE，預設保留權利 🔴 只學思想與結構，不直接複製文本/素材進公開 repo。
- AI 生成音樂音效來源未註明授權 ❓，不可沿用。

## 可借鑑/對接（我們能學什麼）
1. **Prompt 即製作規格的完整範本**（對接：game-production-spec）：一條 prompt 含題材鐵律（建築必有功能）、四段時間軸、美術方向、反套路清單、執行路線（先 reference、真 3D、不許動畫化靜圖）、範圍紀律（多數精力放藝術精修而非複雜度）。與我們「prompt = production spec」同構，可當檢查清單對照補漏。
2. **關鍵詞落地法**（對接：美術規格/設定圖）：抽象詞必須配可見證據——刮痕位置、光源方向、承重順序。直接治我們「規格寫了但組裝出最便宜結果」：規格要寫到可量測/可截圖判讀。
3. **先預覽最難動作**（對接：試稿台/benchmark loop）：模板明寫 Preview the hardest action first，查 weight/contact/timing，修好才渲染其餘。對應望雲村移動晃、劍氣方向這類手感問題——先做單動作對照影片再全量改。
4. **精準單點修正指令**（對接：與其他 Agent 協作）：範例「杯子太早洩底，第八秒前留在畫面外；燈光與節奏不動」——改一處、明說不動什麼。我們的修復 prompt 可加「不動清單」。
5. **真幾何不動畫化靜圖**（對接：底向上拼裝）：reference 只定方向，成品是可編輯 3D + 可重跑程式。與 anima→img2threejs、福伯設定圖路線一致；差別是它用 Blender Python 全程序化，我們可借 generators 分工命名（物種/系統/製作三層）組織自己的生成器。
6. **生態敘事**（對接：望雲村/金毛小島）：無對白靠物種間贈材、修繕、遮蔽講關係。望雲村 NPC 互動可借「行為即關係」：村民修橋、讓簷、贈材的環境敘事，補武俠含量的人情層，不必加對白量。
7. **交付四件套**（對接：知識沉澱）：prompt 原文 + 指南 + 生成器 + 可編輯場景，一次交付可複製。我們的案例/試稿交付可比照：規格、做法、程式、成品缺一不可。

## 未驗證
- 未看成片（repo 無影片直鏈證據於本次抓取）、未下載場景包、未讀 generators 原始碼、未執行任何程式；「真 3D、960 幀、12 小時」皆作者自報 📄。
- 圖像生成工具與模型未註明；AI 音樂來源與授權未知。
- 程序化建模的細節密度上限未知：微距寫實靠 Cycles 離線渲染撐，即時 WebGL 降級後還剩多少，❓ 需小試驗（一個物種減面進 Three.js 截圖對照）才知道。
- 警戒：展示保真度高但範圍極窄（40 秒、4 物種、無互動），demo 折扣適用——證明的是管線與 prompt 紀律，不是可擴展成遊戲世界。
