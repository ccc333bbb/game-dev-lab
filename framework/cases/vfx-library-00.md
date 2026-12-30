# Case: 00GameDevs VFX Library（2026-12-30 收藏）

> 來源：[00vchannel/00GameDevs-VFX-Library](https://github.com/00vchannel/00GameDevs-VFX-Library)
> （MIT，查證時 267 stars、109 特效、2026-11-03 建 repo）。
> 不是遊戲，是 Three.js 程序化 3D 特效庫。回連
> [handover.md](../handover.md) 效果模組介面、
> [img2threejs.md](img2threejs.md) 武器 VFX。

## 一句話
**109 個特效全是程式碼，零貼圖零 GLB。** 每個特效是
自包含 JS 模組（GLSL shader + 程序幾何/粒子/緞帶，
runtime 合成 data texture），無 runtime 依賴、無外部
fetch。與 slashfx 的差別：slashfx 是離線烘 flipbook
PNG（2D 幀圖），這是 runtime 真 3D——有體積、能繞
武器、能吃地形高度。兩者互補不互斥。

## 格式與分類
- 10 類：projectiles 12、beams 11、area 49（劍雨/
  鎖鏈/裂斬大宗）、explosions 18、vortices 5、smoke 5、
  shields 5、portals 1、environment 1、screen 2。
- 去重核心：109 特效共享 `runtime/` 38 個程序模組
  （解包 ~6MB，非重複打包的 40MB+），vite/rollup/
  webpack/esbuild tree-shake 乾淨。每特效附 `.d.ts`
  型別與 GPU 負載評級（low/medium/high，粗估，
  實際看填充率與裝置，手機 WebGL 尤其要實測）。
- 取得方式三條：`npm i github:00vchannel/...` 全包；
  CLI `npx github:... add <名> --dir ./src/vfx` 拷單檔
  自包含 .js + 型別（最適合我們單 HTML 原型，拷進
  experiments/ 即可，不引入 npm 依賴鏈）；clone 後
  `npm run preview` 離線切換預覽全部 109 個。
- 參數即時可調：`fx.setOptions()` 改 tint 色板、size、
  speed、detail、density、quantity、spread——進場前
  調進晨霧色板（AGENTS 硬標準）的把手現成。

## 引擎支援與相容性（重要）
- **只支援 Three.js**（+ React Three Fiber 範例包裝）。
  無 Unity/Godot 版；要跨引擎只能學 shader 思路重寫。
- **版本門檻**：目標 three 0.187.0，peer `>=0.186.0`，
  WebGL2。望雲村 v14 用 three@0.170.0——直接 import
  可能踩 API 差異，引入前先在試稿台驗證，或等村莊
  升 three 版本時一起進。單檔拷貝路線可逐檔改相容。
- **色彩空間**：以 SRGB + NoToneMapping 著作。v14 管線
  是 ACES + Bloom/GTAO/SMAA（pmndrs postprocessing），
  glow 強度會偏移，接入要重調 threshold 與 emissive
  強度，不能原樣搬數值。
- 五種合約（docs/INTEGRATION.md）：
  1. standard：`scene.add(fx.group)` + `fx.update(dt)`
     + 正常 render（黑洞、劍雨等大宗）。
  2. render hook：`fx.render(renderer, scene, camera)`
     取代 renderer.render（火球、雷暴、火神劍等
     glow/折射類）——與 v14 的 pmndrs composer 衝突，
     這類特效進村莊要先解決管線共存，或只用 standard 類。
  3. weapon trail：`fx.attachWeapon(mesh, {base, tip})`
     綁武器局部座標（weapon-smear、azure-sweep 等）——
     對我們最值錢：真 3D 劍光軌跡，補 flipbook 無體積
     的短板。
  4. ground fog：`fx.prepare(renderer)` +
     `fx.setTerrain(heightAt)` 跟地形走——村莊河霧/
     竹林霧候選，同樣有 render hook 管線問題。
  5. post-process：impact frame 插 EffectComposer
     OutputPass 前——用的是 three/addons composer，
     與 pmndrs 是兩套不相容 composer（v14 已知坑，
     GTAO 是用 adapter 掛的），引入成本最高，先擱置。

## 與 slashfx 效果模組對接
我們的分類學：效果模組 = 素材+邏輯+渲染，經介面掛
宿主；CombatSystem 發 onSwing/onHit/onChainEnd，模組
register() 自演表現，換元素=換參數宿主不改。這個庫
的設計哲學同構：特效只暴露 update(dt)/hit()/stop()/
reset()/seek()/dispose() 與 finished 旗標，不開隱藏
rAF 迴圈、不碰傷害/碰撞/震屏——宿主擁有 gameplay。
對接方式是寫一個薄 adapter 模組 register() 進戰鬥
宿主：
- onSwing → 生成/重置特效實例（weapon trail 類綁劍
  mesh base/tip；area 類定點生成），setOptions 注入
  當前元素 tint（劍光青/火/水/雷與 slashfx 四元素
  同色板，兩套特效同場不打架）。
- 每幀宿主迴圈統一 `fx.update(dt)`；finished 後
  scene.remove + dispose，或 reset() 重用不重分配
  GPU buffer（連段高頻觸發用池化）。
- onHit → `fx.hit(worldPos, worldNormal)`（世界座標；
  setDirection/setEndpoints 是父局部座標，注意區別）。
- onChainEnd → stop() 收尾。
分工建議：slashfx flipbook 繼續管揮砍刀光本體
（已接線、圖示也用它），本庫補 flipbook 做不到的
3D 部分——武器拖尾體積感、劍雨/鎖鏈等大招 area、
護盾、傳送門、環境霧。先在 combat 試稿台驗證
three 版本相容與 ACES 下的 glow，再談進村莊。

## 授權
MIT 全庫（程式與特效），個人/商用、修改、再散布皆可，
署名可選。注意邊界：00gamedevs.com 網站 UI 與品牌
不在 repo 內、不在授權範圍；NOTICE.md 有 three.js
相關聲明。登記見 ASSETS.md 🟢 表。

## 粗糙點 / 未驗證
- 未實際下載跑過：three 0.170 相容性、ACES+Bloom 下
  實際觀感、手機幀率都未測，負載評級是作者粗估。
- repo 還很新（2026-11 建、18 commits），API 可能變；
  單檔拷貝路線把風險鎖在拷入的那一版，優於全包依賴。
- 風格偏西方奇幻（火球/黑洞/鎖鏈），中式武俠要靠
  tint 與參數收斂，劍雨/裂斬/護盾類最接近可用。
