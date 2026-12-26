# 和網路上自寫渲染範例的差距

日期：2026-12-26

## 結論

我們的實驗證明了管線能跑，但畫面不好看。差距主要不是「C++ 不行」，
而是四件事同時差了一截：素材、光影、美術指導、工程規模。

我們的版本約 1,007 行、7,389 個三角形、單執行緒 CPU 渲染；
程序生成基本幾何體、程序紋理、簡單 Blinn-Phong 式光照，
沒有投射陰影、環境遮蔽、法線貼圖、PBR 材質或抗鋸齒。

## 找到的範例

### Pompeii：CPU 軟體光柵化

- 約 415,241 個三角形、1080p 約 30 FPS。
- 4K 紋理與雙線性過濾、切線空間法線貼圖。
- Lambertian diffuse 加 Cook-Torrance GGX specular。
- 兩層 cascaded shadow maps、5-tap PCF、體積霧。
- 多執行緒 tile-based 架構，在 24 核心 CPU 上運行。

差距：三角形約為我們的 56 倍；它有真紋理、法線、PBR、陰影和多執行緒，
我們只有程序幾何與程序紋理。

來源：https://www.linkedin.com/posts/leonard-saalfrank-282b1b1ba_cpp-computergraphics-rendering-activity-7521156365025742852-zqn-

### FZEngine：從零引擎加專業場景

- 約 15,000 行 C 與 GLSL。
- Deferred PBR、DDGI 反彈光、光線追蹤反射、體積霧、TAA、Bloom、景深、動態模糊。
- 示範使用 Crytek Sponza 與 Khronos glTF 範例模型，素材約 77 MB。
- OpenGL／Vulkan GPU 後端，1080p 約 10–17 ms GPU 時間。

差距：它不只渲染器完整，場景本身是專業製作的 Sponza；
我們的島、房子、樹和金毛都是程式拼出的基本形體。

來源：https://github.com/Corpsecrank/from-zero-engine

### Space3d：Rust PBR 範例

- glTF 飛船帶 baked base color、normal、ORM（occlusion/roughness/metallic）、emissive maps。
- 天空 cubemap 同時作背景與 image-based lighting。
- 2048×2048 方向光陰影、PCF、五種混合模式。

差距：材質有完整的顏色、法線、粗糙度、金屬度和遮蔽資訊；
我們只有單一 albedo 加程序紋理，表面自然像塑膠或紙模型。

來源：https://space3d.dev/blog/pbr-materials-shadows-rust-game-engine/

### M.I.C.R.O：C++／OpenGL 個人引擎

- Cook-Torrance PBR、HDR skybox image-based lighting、PCF shadow mapping。
- HDR framebuffer、Bloom、ACES tone mapping。
- 使用 Assimp 載入模型、stb_image 載入紋理。
- 渲染核心約花兩個月，之後又花數週做工具與產品化。

差距：它把模型、紋理、HDR、陰影和後處理做成完整管線；
我們是一晚的小實驗，不能用同一標準期待成品畫面。

來源：https://www.juanfgutierrezc.com/work/M.I.C.R.O-Graphics-Engine/

### OpenGL 地形引擎範例

- Perlin fBm 地形、侵蝕、chunk 拼接。
- PCF 動態陰影、晝夜循環、風吹草地。
- 水面反射、Fresnel、體積光、Bloom、ACES 調色。

差距：場景有密度與動態細節；我們的地面是一片平坦圓盤，
物件稀疏且均勻散布，缺少前景、中景、背景層次。

來源：https://www.linkedin.com/posts/ayan-waqas-04933220a_graphicsprogramming-opengl-cs-activity-7492429527755841536-nbWl

## 我們畫面具體差在哪裡

1. **沒有投射陰影與接觸陰影**：金毛、樹、房子像浮在地面上，
   這是第一眼最明顯的問題。
2. **沒有環境遮蔽**：牆角、屋簷下、物件底部沒有自然變暗，
   空間關係被壓平。
3. **色彩被洗淡**：hex 顏色沒有完整做 sRGB 到 linear 的色彩管理，
   ambient 又太強，結果對比低、飽和度不足，像蒙了一層霧。
4. **材質太假**：棋盤草地、條紋水面和屋頂一眼就是程序紋理；
   沒有 normal、roughness、metalness 或手繪變化。
5. **幾何是基本形體拼裝**：圓錐樹、圓錐山、球體金毛，
   缺少倒角、次級形體、剪影設計與比例推敲。
6. **場景太空、太均勻**：道具數量少、間距平均，沒有草、花、柵欄、
   石路邊緣、前景遮擋或視覺焦點層次。
7. **沒有抗鋸齒**：邊緣鋸齒明顯；Bloom 與粒子也偏粗。
8. **光源不可讀**：太陽、天空、霧和燈籠光沒有形成統一方向與冷暖關係，
   點光源不投射陰影，亮了但不立體。
9. **構圖普通**：鏡頭只是繞島旋轉，沒有前景框景、引導線或主角特寫。
10. **性能架構原始**：單執行緒逐三角形掃描 bounding box；
    別人用 tile binning、多執行緒、SIMD，或直接用 GPU。

## 如果要把同一場景救回來，優先順序

### 第一階段：不換引擎，先補最有感的

- 方向光 shadow map，加每個物件的接觸陰影。
- 簡單 AO：物件底部、牆角與屋簷下壓暗。
- 修正 sRGB／linear 色彩管線，降低 ambient，提高對比與飽和度。
- 移除棋盤與條紋程序紋理，改用受控色票與頂點色變化。
- 抗鋸齒：先用 2× supersampling 驗證效果，再考慮 FXAA／TAA。
- 增加草、花、柵欄、石頭、路緣與前景物件密度。
- 重做金毛比例與剪影，鏡頭改成有前景和焦點的構圖。

### 第二階段：接真素材

- 支援 OBJ／glTF 載入。
- 使用 Blender 或生成工具製作模型，帶 base color、normal、roughness、AO maps。
- 建立統一色票與材質規格，不再每個物件隨意選色。

### 第三階段：升級渲染

- Cook-Torrance GGX PBR、image-based lighting。
- PCF 軟陰影、體積霧、景深、TAA。
- 多執行緒 tile-based CPU 渲染，或搬到 OpenGL／Vulkan／wgpu GPU 管線。

一句話：別人好看，不只是因為他們會寫渲染器；
是因為他們同時有真素材、陰影與 AO、正確色彩、場景密度和美術指導。
我們目前只完成了第一步「把三角形畫出來」。


## v2 已補上的部分（2026-12-27）

依上面的優先順序，第一階段已實作：

- 768×768 方向光 shadow map 加 3×3 PCF 軟陰影。
- 螢幕空間 AO 加垂直面接觸暗部。
- sRGB→linear 色彩管線、半球環境光、ACES tone mapping、飽和度／對比。
- 移除棋盤草地與條紋水面，改世界座標噪聲、木板、屋瓦與水面紋理。
- FXAA 式邊緣平滑、雙線性 Bloom 上採樣。
- 場景密度：灌木、草叢、花、踏腳石、柵欄；山改成多峰山脊。
- 鏡頭降低拉近，金毛轉向鏡頭。

實測：640×360 從 51.5 ms/frame（19.4 FPS）變成 121.9 ms/frame
（8.2 FPS），三角形從 7,389 增至 14,698。畫面差距縮小，
但性能差距變大——下一步若繼續，應先做多執行緒 tile 渲染或搬到 GPU，
而不是再往 CPU 單執行緒堆效果。素材仍是程序幾何，
glTF 真模型與 PBR 材質是下一個畫面瓶頸。


## v3 已補上的部分（2026-12-27）

第二階段素材管線已實作：

- 自寫 glTF 2.0 binary 載入器（JSON parser、accessor、節點階層、
  切線生成、背面剔除）；紋理解碼用 public domain 的 stb_image，
  與 M.I.C.R.O 等範例的分工相同。
- PBR metallic-roughness 著色：Cook-Torrance GGX、Smith、Schlick、
  法線貼圖、ORM、emissive 貼圖、半球 IBL 近似。
- 程序金毛換成 CC0 真模型（19,448 三角形），加酪梨（682）與
  燈籠柱（5,394）；場景總三角形約 23,925。

實測 640×360：160.4 ms/frame（6.2 FPS）。畫面差距再縮小，
剩下的主要是：其餘場景仍是程序幾何（房子、樹、鳥居）、
沒有骨骼動畫、沒有真正的環境反射貼圖，以及 CPU 單執行緒性能。
