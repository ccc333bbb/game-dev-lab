# Three.js 視覺懶人包分析（AURETH DUSK，2026-12-30）
來源 https://aureth-guide.samioo.chatgpt.site/ 沙丘世界專案
拆解：執行時只有 Three.js + postprocessing 兩個套件，
其餘效果自寫；另六套件為延伸選項。每卡附可複製 prompt、
A/B 對照、授權全文——本身是「效果→套件」決策表範本。

## 對照望雲村 v13 現況
已用：Three.js 0.170、GLTFLoader、SkeletonUtils.clone、
AnimationMixer crossFade、MeshStandardMaterial PBR
（roughness/metalness）、onBeforeCompile 去飽和 shader、
PCFSoft 陰影、Fog、InstancedMesh、LOD 三級、
ShaderMaterial（水/天空）、Points 粒子、AABB 碰撞、
ACESFilmic 色調映射、canvas 程序貼圖。
缺：後處理管線（Bloom/GTAO/SSAO 全無）、normalMap
系統化、Meshopt 壓縮、體積光、接觸暗部（深度取樣）、
MeshPhysicalMaterial、backdrop-filter 毛玻璃 UI。

## 值得引入（優先級/成本/授權）
P0 postprocessing（MIT）：Bloom 給燈籠/劍光/晨光光暈，
一條管線同時拿到 SMAA 抗鋸齒+Vignette；成本中
（EffectComposer 接管渲染、手機降級開關）。這是我們
畫面「平」的主因之一：無泛光、無後處理統一。
P0 GTAOPass（Three 內建 MIT）：牆腳/石階/斗栱接縫
接觸暗部，正對 zxolder 清單「接觸陰影」；成本中，
與 SSAO 擇一，手機可關。
P1 normalMap 程序生成（免套件）：灰階高度→法線，
給瓦片/石牆/木紋/衣物褶皺加細紋；成本低，收益大，
衣物紋理任務直接用。
P1 MeshoptDecoder（Three 隨附）：GLB 幾何壓縮，
接 fetch-assets 管線再降下載量；成本低。
P1 Tween.js（MIT）：門/鏡頭/面板動畫正規化，取代
手寫 lerp；成本極低。
P2 three.quarks（MIT）：火星/落葉/螢火蟲粒子系統，
取代手寫 Points；成本中，效果模組化正合。
P2 Troika Text（MIT）：場景招牌 SDF 文字，幌子/匾額
免 canvas 貼圖鏡像問題；需繁中字型子集（Noto OFL）。
P2 camera-controls（MIT）：展示頁/室內鏡頭導覽，
主遊戲第三人稱自寫已夠，不急。
P3 Rapier（Apache-2.0）：真物理（木箱倒塌/布料），
村莊 AABB 已夠；做可破壞/堆疊玩法再引入，WASM
體積成本高。
P3 three-mesh-bvh（MIT）：高模點選加速，我們點選
需求低；編輯器/展示頁才需要。
不引入：MeshPhysicalMaterial transmission（玻璃，
村莊無此需求）、自訂體積光（晨霧已有 fog+光柱
替代，成本高收益窄，夜景版再議）、Blender 披風骨
（程序衣物路線不同，記為 B-tier 選項）。

## 方法論收穫
懶人包每效果給：用什麼、為什麼、A/B 對照、參數
起點、prompt。我們 TASKS/試稿台應同格式：先量測
瓶頸再加套件（如 mesh-bvh 先測點選耗時），加套件
必附開關與手機降級。授權全綠（MIT/Apache/OFL），
與 ASSETS.md 紅線相容。

## v14 落地（2026-12-30）
postprocessing 6.36.4（CDN importmap）+ GTAOPass adapter：
RenderPass(HalfFloat HDR)→GTAO→Bloom→ACES ToneMapping+
Vignette→SMAA。兩套 composer 不可混用，GTAOPass 以
adapter pass 掛入 pmndrs 管線（Sprite 劍光排除 AO）。
品質聯動：高 GTAO16/Bloom.7、中 GTAO8/Bloom.55、
低關閉直渲（renderer ACES 切回）；fps<28 自動降級
沿用。A/B：?post=0|1、?ao=0、?bloom=0、?smaa=0；
狀態列顯示後處理與 fps。燈籠 emissive 提高至 HDR
閾值以上。未實機量測 fps（本機無 GPU 瀏覽器）。
