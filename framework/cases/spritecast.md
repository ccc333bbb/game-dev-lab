# Case: SpriteCast（2026-12-29 收藏，用戶 Threads 看到）

> 來源：[Sunghwan0112/spritecast](https://github.com/Sunghwan0112/spritecast)
> （2026-11-03 建 repo，查證時 699 stars / 80 forks / 174 commits）。
> 不是遊戲，是 Claude Code plugin/skill + Python 腳本的 2D 精靈
> 生成管線。回連 [open-source-games-index.md](../open-source-games-index.md)
> 「工具」節、[paper-doll-knowledge.md](../paper-doll-knowledge.md)。

## 一句話

**3D 負責動，圖像模型只負責畫。** 一張正面站立角色插畫 →
3D 骨架決定姿勢/鏡頭角度/比例/逐幀陰影 → 本機渲染每幀 →
AI 按原插畫風格逐幀重繪 → 8 方向 sprite strips + 陰影 +
anchor JSON，可匯出 Godot 4 / Unity / Phaser 3 / Aseprite。
這正是 paper-doll 知識裡「每幀獨立生成、一致性被要求而非
被強制」型變病的治法實作：一致性由幾何強制，模型只上色。

## 機制（已核實，README + characters guide）

輸入三路：
1. **自有 3D 模型路（charpipe.py）**：正面站立插畫 → AI 畫
   turnaround → Tripo 建模+綁骨+walk/idle（75 credits）→
   以遊戲鏡頭（預設俯角 30°，可調）本機渲染每幀（含 3D
   身體逐幀投影陰影）→ 圖像模型 4 幀一次重繪（先畫正面，
   其餘方向跟隨正面）→ 每幀貼回 render 做輪廓 fit 檢查，
   姿勢錯的幀標記重畫、不硬擠 → 8 方向×8 幀 walk +
   8 站立圖 + 逐幀陰影 + anchor。`mirror:true`（左右對稱
   設計）或 `facings:4/cardinal` 可省約一半繪圖費。
   自備 rigged GLB（`rig_glb`）可跳過 Tripo 直接渲染。
2. **假人路（creature.py）**：20 種體型 3D mannequin（四肢
   分色標左右），一句描述 + 一張遊戲畫面定風格，畫在假人
   姿勢上，免建模。側面/俯視皆可；NPC/怪物/村民用。
   代價：俯視時每方向較獨立，裙子/體型會漂、幀間 jitter，
   頭部大小靠 `headedit.py` 手調。**像素風不能用假人路**
   （縮到 sprite 像素後引導線只剩 1px，武器/腿會畫錯），
   必須走自有 3D 模型路 + `pixelart.py`（約 96px 高，
   64px 小體型可，32px 由 64 縮、臉較粗）。
3. **道具路（isoprop.py/proppixel.py）**：文字描述 → 真實
   尺寸 3D 方塊/模型定角度與比例 → 重繪；不同時間做的
   道具能站在同一地板、同一光源。另有 ground（地面）、
   seat（坐上自製椅子、前後遮擋算好）、四足動物（自
   mesh 推骨架，不買 Tripo rig）、風吹樹葉、拖燈改陰影。

動作與特效：
- **86 個內建免費動作**：Quaternius Universal Animation
  Library 1+2（Standard）+ RobotExpressive，CC0。
  `addclip.py` 把 clip 搬到角色 rig（免費），自有
  FBX/GLB/BVH clip 同法；`compose.py` 拼接動作
  （stance→cut→stance 無跳變）。Tripo 也能給動作
  （約 10 credits/個），但作者自評內建動作更自然、
  攻擊起訖同姿勢好接 combo，重要結果用內建。
- **8 種手持武器**（劍槍等，3D 簡形放進手裡跟幀動，
  揮擊軌跡算出劍光/彈道，射擊幀觸發子彈）。
- **253 個像素特效**：PVFX Foundry（CC0）隨附，
  `fxpack.py` 貼合 sprite；smooth 特效圖來自 Kenney
  Particle Pack（CC0）。
- 免費本機編輯器：bodyedit（幀序/剪接/特效逐幀開關）、
  headedit、pixeledit、lightedit、touchup——修圖不重畫。
- 輸出：PNG strips + shadow + anchor/fps JSON（任何吃
  PNG 的引擎可用）；`export.py` 直出 Godot 4/Unity/
  Phaser 3/Aseprite（像素集引擎匯出還在 roadmap）。

## 授權（逐項核）

- 程式碼與範例（圖、strips、範例角色 rigged model）：**MIT**。
- 內建動作（Quaternius UAL1/2、RobotExpressive）：**CC0 1.0**。
- 特效（PVFX Foundry、Kenney Particle Pack）、中世紀武器
  （Quaternius）：**CC0 1.0**；bundled three.js：MIT。
- README 明言「The output is yours」，但紅線在輸入端：
  不放真品牌/logo/既有遊戲角色、不用在世藝術家作品當
  風格圖（除非授權）、真人 likeness 照片需本人同意。
- 未核：OpenAI 圖像與 Tripo 生成物的商用條款以兩家
  當下條款為準，正式商用前要再核（MIT 只涵蓋工具本身）。

## 依賴、安裝、成本

- 形態：Claude Code plugin（`claude plugin marketplace add
  Sunghwan0112/spritecast` → `claude plugin install
  spritecast@spritecast`）；腳本也可 clone 後手跑，不綁死
  Claude Code，但設計上由 Claude 代跑。
- 本機需求：Python 3.9+ + Chrome/Edge（playwright headless
  渲染 three.js 3D guide，免費）；`doctor.py --fix` 自建
  venv（~/.cache/spritecast/），不動系統 Python。
- 外部付費（自備 key，錢不經作者，每步先報價等確認）：
  - `OPENAI_API_KEY` 繪圖（預設 gpt-image-2.6-sunburst；
    可換 Nano Banana 3，作者實測較差；pixelart 只用
    OpenAI）。OpenAI 可能要求組織驗證才能用圖像模型。
    無 key 可 `manualdraw.py` 轉 ChatGPT app 手貼（免費）。
  - `TRIPO_API_KEY` 建模綁骨（角色 75 credits、動物 30；
    1 credit = $0.01；Meshy 可選替代）。假人路/道具方塊
    路不需要。
- 成本量級（README 表，腳本執行前印出）：假人 8 方向
  walk 約 $0.54–0.75；自有模型 walk 約 $2.9（繪圖 $2.1 +
  Tripo $0.75）；多一個動作 $0.8–1.5；像素 walk 約
  $1.35；道具約 $0.08；側捲主角約 $1.1、NPC 約 $0.18；
  換裝一look 約 $0.12。3D guide/動作/陰影/編輯器/匯出免費。
- 免費試用：無 key 跟 Claude 說 "try SpriteCast"，用範例
  的 guide + 現成繪圖跑完整流程，先看再付。

## 與我們路線的關係

- **2D/HD-2D 路線：直接對口，是現成的「生成幀序列」治法。**
  paper-doll 知識路線 B（生成幀序列、成功率低、只適合
  ≤4 幀）被它用 3D guide 救活：8 方向×8 幀、鏡頭角度
  與真實尺寸先定，道具/角色/地面同一相機同一光——正是
  我們 HD-2D 縫合（精靈受光、真投影、色溫一致）缺的
  精靈生產端。望雲村若走 2.5D/HD-2D 表現層，村民/主角
  精靈可由此產，陰影逐幀現成，不必 normal map 湊。
- **紙娃娃契約（65 關節、配方 JSON）：同源、互補、不取代。**
  它的 86 動作就是 Quaternius UAL——與我們正典 65 關節
  骨架同一家族；`addclip.py` 的 retarget 思路與我們
  「新資產要嘛原生符合、要嘛建置期離線重定向」同構。
  但它產出的是**壓平的幀圖**，不是可換裝的分層部件：
  換裝＝重畫一整套（$0.12/look，靠同一假人/模型保
  動作不變），沒有 slot/overlay/recipe 的組合免費。
  定位：配方 JSON 仍是角色定義正典（體型+部件+顏色），
  SpriteCast 是把配方「烘焙」成 2D 精靈集的渲染後端之一；
  3D 表現層繼續用 Quaternius 組裝器，2D 表現層可用它
  烘焙。兩邊共用同一動作庫，動作語言一致。
- **中式缺口的新解法候選**：斗笠/長袍/髮髻等 B-tier
  skinned 中式服裝一直缺；插畫→Tripo→重繪可繞過找
  現成中式 3D 部件，先產 2D 精靈驗證風格。但長袍/斗笠
  這類垂墜/寬簷正是重繪易漂的部位，需實測。
- 可借鑑的設計（不裝也能學）：① 一致性分工——確定性
  幾何管姿勢/角度/陰影，模型只管畫風；② fit 檢查
  （繪圖貼回 render 量輪廓、錯幀重畫不硬擠）＝我們
  「驗證機械化」的現成範式；③ 每付費步先報價等確認
  （對照 Scenario 教訓：先登記 rubric、便宜階段批准）；
  ④ 假人四肢分色引導左右；⑤ 道具真實尺寸方塊定比例，
  跨時間資產同地板；⑥ 免費本機編輯器修尾，不重抽卡。

## 試用條件與風險

試用門檻（用戶已定「花錢的先不用」，故只登記不執行）：
1. 免費段先行：無 key 試範例流程、讀 characters/engines
   guide、確認輸出 JSON 形狀能否接我們的 three.js 載體
   （Phaser 匯出格式最接近；或直接吃 strips+anchor JSON）。
2. 付費試用需用戶批准且先備 key：OpenAI key（可能要
   組織驗證）+ Tripo credits。最小有意義試驗：一名望雲村
   村民假人路 8 方向 walk（約 $0.75）驗風格/中式服裝
   漂移；主角級再走 Tripo 路（約 $2.9）。先登記驗收
   rubric（幀間 jitter、方向一致、遊戲縮放剪影、陰影）
   再花錢，沿用 Scenario 紀律。
3. 我們沒有 Claude Code 環境紀錄：plugin 形態需確認
   可用性，或 clone 手跑腳本（README 有手跑路徑）。

風險：
- **成本乘法**：單角色便宜，乘上村民數×動作數×換裝數
  後是持續支出（每動作 $0.8–1.5/角色）；與免費 CC0
  組裝路線相比，量產前要算總帳，且重抽/改版再付一次。
- **一致性上限**：作者自承假人路俯視會漂（裙/體型/
  jitter）、輪廓檢查抓不到「頭轉錯邊」、薄武器揮擊
  易畫錯位需重畫；Tripo 路較穩但仍是逐幀重繪，
  不是同一批像素。驗收靠人眼開頁看，不能只信 fit 分數。
- **輸入限制**：走路角色須正面站立無姿勢插畫起步；
  像素風綁 Tripo 路、96px 為主，32px 臉粗。
- **授權紅線**：工具 MIT、素材 CC0 乾淨；風險在輸入
  風格圖版權與 OpenAI/Tripo 生成條款，商用前逐項核。
- **單人維護**：2026-11 新 repo、作者一人、版本迭代
  極快（兩週十餘版）；API 模型名/價格隨 OpenAI、Tripo
  變動，釘版本、留輸出不留依賴（產出 PNG/JSON 入庫
  即可脫鉤）。

## 結論

收藏為 **2D/HD-2D 精靈生產後端候選 + 一致性治法範式**，
狀態 🔍 已掃描。與紙娃娃契約同源（Quaternius UAL）互補
不衝突：配方 JSON 管定義，它管烘焙。當前不花錢、不安裝；
觸發試用的條件是用戶批准小額試驗（假人路一名村民）或
2.5D 表現層正式開工。
