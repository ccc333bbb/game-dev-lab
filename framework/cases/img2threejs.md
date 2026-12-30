# Case: img2threejs（2026-12-30 收藏）

> 來源：[img2threejs/img2threejs](https://github.com/img2threejs/img2threejs)
> （Apache-2.0，查證時約 24k stars，v2.6.1 2026-12-29）。
> 不是遊戲，是 agent skill：看一張參考圖，用程式碼重建
> 可編輯的程序化 Three.js 模型。回連
> [paper-doll-knowledge.md](../paper-doll-knowledge.md)、
> [spritecast.md](spritecast.md)。

## 一句話
**圖是規格，程式碼是模型。** 一張照片 → 可編輯 JSON
spec（ObjectSculptSpec）→ TypeScript factory 回傳
THREE.Group（primitives + 程序 shader + 生成幾何），
帶 pivots/sockets/colliders 階層，動畫就緒而非惰性塊。
與 Tripo/Hyper3D 的差別：產出是 diffable 文字而非
多 MB mesh，逐部件可改、可版控。

## 機制：分階段比對（核心價值）
- 八階段 sculpt pipeline：blockout → structural → form →
  material → surface → lighting → interaction →
  optimization。每階段只生成該 pass 程式碼，渲染後與
  參考圖並排比對（comparison sheet，一次一張），
  vision 判斷 pass/fail 自我修正，直到身份特徵過閾值。
- Detail-first：生成前先列 detailInventory（光澤、倒角、
  螺絲鉚釘、雕刻線條、污漬磨損），每項必須對應到真實
  部件或材質，strict-quality gate 擋住規格不足的生成
  ——先註冊 rubric 才花 token，與我們 production-spec
  紀律同源。
- Token 經濟學：確定性 Python 腳本做驗證/gating/spec/
  PBR 提取/比對打包/狀態，模型 token 只花在視覺判斷
  與寫碼。「Scripts enforce, the model judges。」
- 主體分類 object/character/hybrid：角色走 anatomy track
  （頭身比、臉部地標、姿勢），v1.5 起骨架由部件樹
  衍生綁 SkinnedMesh、頭髮五階段子系統+頭皮暴露 gate。
  生物四體型（四足/鳥/翼龍/蛇形）。
- 材質管線：每區裁切分析、對版控材質 registry 解析、
  受控鏡頭渲染、逐區比對 gate 才接受。顏色用 CIEDE2000。
- 誠實邊界：單圖看不到背面/內部，標 inferred/unknown，
  對稱只在可見形狀支持時用；硬表面物件效果最好，
  角色是風格化。GLB 參考路：GLB 只當量測儀器不 ship，
  量到的尺寸/比例/色/粗糙度強制落地並附檢查證明。

## 武器特效大絕招（v2.6 重點）
- 武器 VFX library：13 種特效、7 個現成 ultimates
  （雷錘分支閃電+碎地+飛屑+體積塵、摺扇 Gale Dance
  三斬+龍捲+陣風等），程序化 warhammer demo。
- Weapon VFX director：離線把 sculpt spec + runtime
  模組目錄編成五拍計畫（five-beat plan）帶 tier 預算，
  檢查本地截圖、要求獨立視覺證據；不渲染、不認證
  光敏安全、不量 FPS——邊界寫得很清楚。
- CS2 武器域插件：刀/Glock 家族部件契約、塗裝投影
  覆蓋率、去貼圖 blockout gate（防漂亮貼圖冒充結構）。
- Action runtime（opt-in）：三角形預算、投影尺寸切
  輕量幾何、socket 跟隨光環、同一 action cue 驅動音效。

## 與我們管線的關係
- 程序化建模：我們望雲村建築/衣物/道具全是手寫程序化，
  缺的正是它這套「參考圖→spec→分階段比對 gate」。
  唐明服飾六人物、斗栱、幌子都可走 detailInventory+
  comparison sheet 驗收，治「機械驗證通過但醜」。
- 紙娃娃：它的 character rig（部件樹衍生骨架、頭髮
  gate）與我們 65 關節契約同方向；但我們契約是換裝
  組合免費，它是單角色重建，互補不取代。辨識層教訓
  （頭髮/臉/身形/膚色）它的 hair 子系統+anatomy track
  正好補強。
- anima 概念圖：形成完整鏈——anima 生成明代服飾概念圖
  （1.5 分鐘/張，本地免費）→ img2threejs 重建程序化
  模型 → 進村莊。概念圖的袖色不對稱等瑕疵在 spec
  階段可人工修正，不必重抽圖。
- SpriteCast 對照：SpriteCast 是 3D 骨架→2D 精靈；
  img2threejs 是 2D 圖→3D 程式碼。兩者夾住中間：
  概念圖→3D 模型→精靈烘焙，2D/2.5D/3D 三版共用定義。
- 武器道具：青鋒劍/繡春刀/橫刀/玉佩/茶盞等小道具
  最適合它（硬表面、單物件、socket 掛手），ultimates
  可對接我們 slashfx 四元素劍光與效果模組介面
  （register/onSwing/onHit），五拍計畫即大招節奏規格。

## 授權與成本
- Apache-2.0（綠區，可用可改，保留通知）。範例圖
  EOS M6 鏡頭 CC BY-SA 只涵蓋該圖。
- 原生程序化路免費（只花 agent token）；Hyper3D/Tripo
  GLB 路可選、需 credit，先確認成本——依「花錢先問」
  只用免費路。贊助商（Tripo/Hyper3D/MiniMax 等）與
  gate 權重無關，文件明示。
- 安裝需 Node≥18、Python≥3.10、agent host；插件
  （character/cs2/interior/pixi2d）經 img2 harness，
  environment 插件私有。缺域 fail loud 不降級 generic，
  這點值得學。

## 試用建議（未執行）
最小試驗：anima 明代女子圖或青鋒劍參考圖一張，
procedural-generic profile 跑完整八階段，看 comparison
sheet 與產出 factory 能否直接進 v14 村莊。先免費路，
不裝插件 harness 也可 standalone。
