# Case: MengTo/Skills 遊戲美術（角色設定圖→3D→綁骨→動作＋四元素特效，2026-12-31 收藏）

> 來源：[MengTo/Skills](https://github.com/MengTo/Skills)
> （MIT，查證時 14,755 stars / 1,501 forks / 270 commits）。
> 不是單一遊戲，是 DesignCode 作者 Meng To 從自己遊戲、落地頁與
> 影片沉澱的 agent skill 庫；本篇只看遊戲美術相關部分：
> `character-turnaround-sheet`、`image-to-3d-character`、
> `image-to-rigged-character`、`rig-modular-characters`、
> `character-rig`，以及 game-combat 的四元素特效
> （`fire-smoke-`、`water-crystal-`、`ice-frost-`、
> `lightning-energy-skill-vfx`）與 `build-elemental-spells`。
> 按 [game-analysis-template.md](../game-analysis-template.md) 欄位寫；
> 回連 [paper-doll-knowledge.md](../paper-doll-knowledge.md)、
> [img2threejs.md](img2threejs.md)、[vfx-library-00.md](vfx-library-00.md)、
> [vfxsmith.md](vfxsmith.md)、slashfx（`experiments/slashfx/`）。
> 證據以 repo README 與各 SKILL.md 原文為主（📄），未安裝、未實跑、
> 未付費生成；價格與模型名為文件自述（2026-11 口徑）。

### MengTo/Skills 遊戲美術（把「一張角色圖」做成可動的 three.js 角色，並給技能一套元素視覺語言）

- **基本資訊**：📄 工具/skill 集，非遊戲。給 Codex / Claude Code /
  Cursor 等 coding agent 的操作程序（operating procedures），
  自述哲學：prompts are assets、specs beat vibes、
  references beat paragraphs。遊戲開發類 52 個、game-combat 7 個。
  分析日期 2026-12-31。

- **一句話**：📄 它補的正是我們管線最薄的一段——**從美術基礎設計
  （brief／設定圖）到動起來的角色**：設定圖是最便宜的修正點，
  之後選路線生成 mesh、拓撲、綁骨、套動作、檢查、進 three.js，
  每一步有價格、陷阱清單與驗收方法；特效則是四元素各一套
  「視覺語言」而非四個孤立效果。

- **劇情**：無劇情，工具類。替代物是範例角色的設計敘事：
  Wren（turnaround→Tripo 兩路線對照）、Tideworks 的 Vela
  （紅鏡片＋白髮＋銀色雨衣外套，縮圖仍可讀的兩個設計決策）、
  Ivory Knight（模組化盔甲騎士，25 個動作的完整製作筆記）。
  這本身就是一課：**角色先有身份錨點（role＋兩個縮圖可讀的
  設計決策），再談生成**——與我們辨識層教訓同構，但它把
  「怎麼寫進 brief」也給了。

- **玩法**：無玩法，對應**作者工作流**（moment/session/long）：
  moment＝看圖檢查（設定圖逐項 checklist、模型 360° 目視）；
  session＝一條角色管線跑完（brief→mood board→概念→turnaround→
  正背單圖→選路線→生成→拓撲→綁骨→動作→匯出→檢查→three.js）；
  long＝skill 庫按系統邊界拆分、窄 skill 優先、跨界才組合，
  專案專屬細節放 skill 旁的 `references/<project>.md`。
  這種「窄 skill＋邊界表＋專案 references」的組織法，
  與我們 skill 按領域切、知識放 framework 的做法可對照
  （VfxSmith 篇已提雙軸，這裡是第二個證據）。

- **美術**：📄 分三段，每段都有明確紀律：

  1. **設定圖段（`character-turnaround-sheet`）**——我們最缺的一段。
     路徑：brief → 用文字做的 mood board → 概念圖（數張）→
     turnaround sheet（正／四分之三／側／背，同一 A-pose）→
     正、背單圖（2:3，各自全幅）→ 檢查。
     每一步把上一步當 reference image 餵入，臉與服裝才不漂。
     規格細節全是實戰陷阱的反面：
     - A-pose 要寫死：手臂離身約 30°、腋下到腰有完整背景間隙、
       空手五指分開、雙腳微分；手臂貼身會與軀幹融合、綁不了骨。
     - 平光、淺灰底、無投影、啞面材質、無 rim light——
       **圖裡的光會被烤進模型**，所以設定圖必須「無聊」。
     - 無文字／標籤／色票／特寫／第二個人物——會被融合進 mesh。
     - 每個視角點名方向（側面朝右等），同比例、同姿勢、
       共用基線、視角間留空；不對稱細節（拉鍊在哪側、背帶
       從哪肩到哪胯）逐視角追蹤，換邊就在設定圖階段修，
       因為 3D 一跑是圖片的數倍價且複製每個瑕疵。
     - sheet 本身 2K 足夠（任務是自洽），正背單圖才載細節；
       4K 在某些模型價格翻倍（文件例：23 vs 41 credits）。
     - 付費前 checklist 逐項打勾（單主體、A-pose 間隙、五指、
       灰底無漸層、臉清晰、設計與 sheet 一致、無漂浮物：
       鬆帶子／飛起的圍巾端／離肩斗篷／手持道具都是 mesh
       與 rig 的麻煩，生成時先拿掉、之後掛 socket）。

  2. **生成與綁骨段（`image-to-rigged-character`／
     `image-to-3d-character`／`rig-modular-characters`）**——
     路線選擇先於工具崇拜，四條路各有適用條件：
     - H3.5 Preview（Tripo Studio）：最像圖、臉與褶皺細節最好，
       但三角面高達 500 萬、一整塊 mesh；綁骨上限 10 萬面，
       所以要綁的是它的 retopology（四邊面至 5 萬），不是原模。
     - Smart Mesh（P2.0）：乾淨四邊面＋臉部 loop，
       500–25,000 quads、一次給 4 個面數版本；適合要動得好、
       要輕、要美術師再編輯的；但回來是灰模、貼圖另算，
       且面數實測超標約 15%，貼圖只有顏色（無 normal map）。
     - API／MCP 路線（Tripo 3.1、Meshy 7.1、Fil）：agent 能
       無瀏覽器全程自跑，代價是三角面與較輕的綁骨副本。
     - 模組化路線（Ivory Knight）：臉與頭髮分開、盔甲逐件
       （軀幹／領／肩甲／臂甲／手套／腿甲／靴／斗篷／裙甲）
       各自生成再按解剖地標貼合；先用全身 proxy 的正交相機
       給每個部件精確剪影引導圖，部件圖一檔一張、八個 yaw
       角度；臉要明確要求完整光頭頭骨＋耳朵＋脖子，頭髮
       單獨在中性支撐上生成；檢查每個頭的背面，出現第二張臉
       就退件，哪怕正面再好。
     順序陷阱寫得很具體：**貼圖必須在綁骨之前**（綁骨後任何
     貼圖步驟會丟掉已套的動作 clip）；匯出前數 clip 數
     （preset 點擊可能靜默失敗）；「原地動作」可能把某 clip 的
     髖部凍在偏移位置、切換時角色跳一下，要逐 clip 對 idle
     檢查髖部；Texture Upscale 會重畫眼睛嘴唇，**不要跑在臉上**；
     PBR 會把唇膏眼線眉毛讀成浮雕與反光、把深色頭髮標成金屬，
     臉部要近看、必要時把臉區貼圖壓平。
     檢查段（`inspect-glb.mjs`＋viewer）：面數／頂點／材質與
     貼圖尺寸／骨名／每 clip 長度先量測，再目視臉、手
     （手指分開跟骨、不蹼化）、腋下手肘在跑步 clip 不塌陷
     不撕裂、背帶包包圍巾跟對骨不拉伸、腳貼地、走跑不滑步、
     線框看拓撲。兩路線對照要同圖、同骨架、同 clip 並排，
     記錄面數／貼圖／檔案大小／時間／credits，再**盲評**
     （新評審、模型只標字母）評相似度、臉、動態變形、拓撲、
     網頁重量。
     運行時副本（`image-to-3d-character`）：核准圖、貼圖母版、
     rig 匯出、優化遊戲檔是**四個分開的 revision** 不互相覆蓋；
     減面時偏重頭與手部權重區、貼圖保持原解析度，轉換後
     重開檢查層級、inverse bind、動畫取樣與貼圖內容；
     模型縮放到真實身高、用 skinned pose 量測貼地。

  3. **動作段**：preset idle/walk/run 只是起點；進階是
     `rig-modular-characters` 的「給動作重量」——每個玩法動作
     從具名動作庫表演出發，記錄 donor rig、clip、版本、作者、
     使用條款與修改；25 個 clip 逐一對照來源（Rokoko＋Flare
     與 0 A.D.、Quaternius 步態與受擊、CMU 六段動捕）。
     量測紀律：雙手武器量哪隻手掌離劍尖近、刃向、雙手中點
     相對肩、每腳行程與旋轉；握把 socket 貼合閉合手掌只掛
     一次，副手用 IK 對第二接觸點，量距離與角度誤差；
     手腕彎曲／側彎／軸向扭轉相對 bind pose 量測；
     跑步在接觸／抬起／擺動／蹬地取樣髖膝踝，膝蓋投影
     判反彎；布料頭髮根部釘在物理附著點、自由段阻尼響應、
     循環 clip 先跑 warm-up 再烘焙；裙甲穿甲用高度帶取樣、
     bind space 殘差壓成 morph target 修正。
     控制 rig 與變形骨架分離（Rigify metarig＋IK/FK 切換＋
     逐指捲曲），遊戲只吃烘焙後的變形骨運動。

  4. **四元素特效段（game-combat）**：火／水／冰／雷各一 skill，
     定位是「技能的特效那一半」：手上聚集什麼、扔出什麼、
     落地長出什麼、什麼碎掉——與我們效果模組分類學同構。
     每元素有物理機制句而非顏色句：水是「它折射與映照的東西」
     （清水無自有色，折射身後畫面、Fresnel 反射、顏色只來自
     Beer–Lambert 路徑長；絕不是青色填充球）；冰是 CPU 生長的
     樹枝狀霜（競爭樹、按到達時間揭示）＋對自身平面 ray-trace
     的冰刺（折射／全反射／藍色吸收／裂紋網）沿霜線爆出、
     沿可見平面開裂、碎塊落地靜止；火是 ray-marched 火焰
     （湍流隨浮力上升、白熱核心到深紅尖端）＋火牆拆成不等高
     火舌＋炭煙只被火照亮＋餘燼冷卻成灰＋熱浪＋燒焦地面；
     雷是 stepped leader 探出、閃爍、保持、消退、一次一放電、
     分叉的分叉，地面雷擊沿石縫爬行，impact frame 用墨色
     負片。四件共用時鐘、composite、impact frame 與閃光限制器
     （≤3 次/秒），各附可複用模組、五拍 demo（five-beat，
     CC0 掃描地面）與 target-image scorecard；
     `build-elemental-spells` 再補玩法半邊：火球／連鎖閃電／
     霜箭從施放、目標選擇、碰撞、傷害到**表面反應**
     （雷在水中傳導、只打到接觸水面的生物）。
     每條規則都來自一張出錯的截圖被評審或用戶指出——
     失敗模式開關（failure-mode switches）可切換對照。

- **引擎/技術**：📄 three.js 為交付目標（GLTFLoader、
  AnimationMixer、clip cross-fade 帶 warp 防滑步、每角色一個
  mixer、SkeletonUtils.clone 各自骨架、skinned mesh 關
  frustumCulled）；特效件驗證棧 three r170、WebGL2、GLSL
  ShaderMaterial、HalfFloat render target、烘焙噪聲貼圖、
  手寫 bloom/glint/composite——注意與我們 v14 的 pmndrs
  composer 是兩套管線，同 vfx-library-00 的相容性問題。
  檢查工具鏈：inspect 腳本、Playwright 無頭截圖
  （canvas toDataURL 比截圖可靠）、viewer 暴露
  `__play/__wireframe/__view/__stats/__weights` 給 agent 自檢。
  交接紀律：模型連同來源圖、每條 prompt 與設定、每步
  credits、inspect 輸出與靜幀一起保存——可教、可重現。

- **數值**：工具無經濟數值；成本數值是重點且寫得很誠實：
  每步先報價、付費服務要用戶本人點頭、付費帳號登入是用戶的
  事 agent 不代登。文件口徑（2026-11，credits 非美元，
  不換算）：H3.5 基礎 30、Ultra＋4K PBR＋Remove Lighting 60；
  Smart Mesh 100 給 4 版本（未貼圖）＋貼圖 20；
  H3.5 retopology ＋10；綁骨 20；preset 動作免費；
  API 路線 Fil 全程至 122、Meshy 60＋綁 10＋動 28。
  對我們「花錢的先不用」而言，這整段是**付費路線**：
  知識可學（設定圖規格、檢查清單、陷阱、對照法），
  執行要等用戶批准預算；免費替代是 anima 本地出概念圖
  ＋img2threejs 程序化重建，或 Quaternius CC0 現成契約。

- **運營**：📄 repo 2026-02-03 建、270 commits、14.7k stars，
  是作者課程（DesignCode）與自製遊戲的開源沉澱，
  skill 隨專案長出來（Rain Hollow、Alderford、Tideworks、
  Ivory Knight 都有具名生產筆記與量測數字）。
  demo 折扣適用：範例圖與分數是精選展示，模型名與價格
  變動快（H3.5 Preview、Smart Mesh P2.0 都是當下口徑），
  未實跑前不採信「game-ready」宣稱；但它的陷阱清單與
  檢查法是可直接搬的程序知識，不依賴宣稱真偽。

- **授權**：🟢 repo 程式碼與 skill 文件 MIT。
  🟡 邊界三條：① 生成資產的權利看服務條款
  （Tripo／Meshy／生圖模型的商用與再分發條款各自不同，
  MIT 只覆蓋 skill 本身）；② 範例裡的 CC0 地面
  （Poly Haven）是該資產的授權、不是全庫；③ 動作庫來源
  （Mixamo 式骨架、CMU、0 A.D.、Flare）逐 clip 條款不同，
  它要求記錄 donor 與 use terms 正是為此——我們 manifest
  已有 Mixamo「不可再分發原始檔」登記，沿用。
  參考圖紀律：mood board 用文字做、找參考不抄任何人，
  與我們「學規律不搬資產」一致。

## 對照我們已有知識：有什麼、缺什麼

| 段 | 我們已有 | MengTo 有而我們缺 | 判斷 |
|---|---|---|---|
| 身份/辨識層 | paper-doll 辨識層四件（頭髮/臉/身形/膚色）＋遮標籤驗收；唐明六人物教訓 | brief 寫法：role＋兩個縮圖可讀設計決策；不對稱細節逐視角追蹤 | 互補：我們有驗收標準，缺「生成前怎麼寫進 brief」 |
| 設定圖生產 | anima-cpu 本地概念圖（512、約 1.5 分/張、袖色不對稱等瑕疵）；character bible 概念（paper-doll 文件提及） | turnaround 全規格：A-pose 30° 間隙、平光灰底、無文字、視角點名、正背單圖 2:3、付費前 checklist、reference 鏈餵圖 | **最大缺口**：我們有生圖工具，沒有「為 3D 而生的圖」的規格與檢查表 |
| 圖→3D | img2threejs：圖→JSON spec→程序化程式碼模型，八階段比對 gate，免費、可版控、風格化 | 圖→真 mesh（Tripo/Meshy）：貼圖母版、PBR、500 萬面細節，付費、不可 diff | 路線不同不互斥：硬表面/道具走 img2threejs；要臉與褶皺的角色母版才值得付費 mesh |
| 拓撲/減面 | perf-optimization（貼圖壓縮、LOD）；village 15MB 經驗 | Smart Mesh vs retopology 決策表、面數超標實測、運行時副本偏重頭手、inverse bind 檢查 | 缺決策表與量測口徑，可直接搬表 |
| 綁骨契約 | Quaternius 65 關節正典骨架、recipe JSON、socket/蒙皮區分、換裝組合免費 | Mixamo 65 骨（含手指）自動綁、貼圖先於綁骨、clip 數檢查、髖部偏移檢查；模組化逐件貼合＋underlayer | 契約思想同構（65 骨巧合一致）；我們缺自動綁的陷阱清單與逐件貼合程序 |
| 動作 | UAL 262 clip 零重定向；slashfx 刀光；敵人硬直/預警；VfxSmith 軌跡反推（2D） | donor 記錄紀律、接觸量測（腳/手/握把/刃向）、控制 rig 與變形骨分離、布料頭髮烘焙、morph 修正穿模 | **第二缺口**：我們有 clip 庫，沒有「動作對不對」的量測法 |
| 四元素特效 | slashfx 四元素 flipbook（劍光青/火/水/雷，已接線）；00 庫 109 個 runtime 3D 特效；效果模組 register 介面 | 每元素物理機制句＋五拍 demo＋scorecard＋失敗開關；表面反應（雷走水面）；共用閃光限制器 | 我們有特效「件」，缺特效「語言」與評分法；元素對照：我們劍光青↔它雷/能量、水↔水、火↔火，我們無冰、它無劍光 |
| 檢查/驗收 | production-spec（先註冊 rubric）；img2threejs comparison sheet；PLAYTEST-REPORT 分級 | inspect-glb 量測、盲評對照、viewer 自檢 hooks、交接包（圖＋prompt＋credits＋inspect＋靜幀） | 同源紀律；盲評與交接包格式可直接搬 |
| 成本紀律 | 「花錢的先不用」、先報價再跑（既有共識） | 每步 credits 明細、付費帳號不代登、隱私模式選最私密 | 完全一致，可引為外部範式 |

一句話總結對照：**基礎知識我們有骨架**（契約、辨識層、規格先行、
效果模組、檢查 gate 都是同一套思想），**缺的是把骨架落到
「生成角色」這條產線的操作細節**——設定圖規格、路線決策表、
綁骨陷阱、接觸量測、四元素視覺語言。這正是用戶問的
「生成美術基礎設計再變成動圖」那一段：MengTo 的答案是
設定圖先行、便宜處修正、貴處只跑一次且全程量測。

- **可借鑑/對接**（按價值排序，全免費可先做）：
  1. **設定圖規格進 anima 管線**：用 anima 出概念後，按
     turnaround 規格（A-pose 間隙、平光灰底、無文字、
     不對稱追蹤、正背單圖）產出「為 3D 而生的圖」，
     先餵 img2threejs 程序化重建驗證規格有效；
     日後若批准付費 mesh，同一批圖直接可用、不重做。
     落點：`skills/game-art-3d` 補一節 character sheet spec。
  2. **檢查清單與陷阱表搬進 paper-doll 知識**：貼圖先於綁骨、
     clip 數檢查、髖部偏移、臉部 upscale 禁令、PBR 誤讀
     （唇妝浮雕、黑髮金屬）、第二張臉退件——這些是
     「如果不寫上，以後還會犯」型知識。
  3. **接觸量測法進戰鬥試稿台**：腳滑、握把、刃向的量測
     口徑用在 v18 敵人與主角三連段，補我們「手感靠開頁」
     之外的數字證據；與 VfxSmith 軌跡先行合流
     （軌跡是真相、接觸是驗收）。
  4. **四元素視覺語言對齊**：slashfx 四元素各寫一句物理
     機制句＋五拍節奏（聚集/釋放/飛行/命中/殘留），
     補冰元素或把劍光青定義為我們的第五語言；
     表面反應（雷走河面、水滅火）進望雲村河邊戰鬥，
     host 介面沿用 register/onSwing/onHit。
  5. **盲評對照法**：下次兩路線選型（如程序化 vs 生成
     角色）用字母盲評＋量測表，取代看截圖拍板。
  6. 付費路線擱置：Tripo/Meshy 全程要 credits，
     按「花錢的先不用」只學程序；若日後試，先單角色
     走 Smart Mesh 路線（可動、輕、可編輯）並先報價。

- **未驗證**：未安裝 skill、未實跑任何一條管線、未付費生成；
  價格／模型版本／面數上限為文件自述（2026-11），
  執行前須重查；範例角色品質（Wren/Vela/Ivory Knight）
  未開 demo 目視，demo 折扣適用；生成資產商用條款
  （Tripo/Meshy/生圖模型）未逐家查證，採用前查；
  四元素特效在我們 three 0.170＋pmndrs 管線下的相容性
  未測（其驗證棧 r170 與村莊同版是好消息，composer
  共存仍是已知坑）。
