# cpp-3d-styles 分析（2026-12-30）

來源：https://github.com/petergpt/cpp-3d-styles（MIT，petergpt）
本地：`~/workspace/tools/cpp-3d-styles`（clone 僅供閱讀；
其源碼未執行、未複製，見下方驗證限制）

## 是什麼
「程式碼即影片」：coding agent 用 C++ 建模、打光、動畫、
逐幀渲染成片。場景是程式，所以能只改一個動作的時機、
其餘鏡頭不動——這是它對生成式影片的核心賣點。

- **630 個編號風格**：每個風格 = 6 秒短片 + 短配方
  （Form/Surface/Light/Motion/Check frame 五段）+ 製作
  它的 C++。風格與長片分開編號。
- **16 部長片**：Sora in C++（重建 Sora 發布 9 場景）、
  Night Shift（13 部短片共 23 分 44 秒，含配樂）、
  Twelve Steps from the Sea（香港短片 20 鏡頭）、
  Parkour（WWDC24 五鏡頭，彩色→黏土→建築線稿）。
- **skill `code-to-video-cpp`**：找風格（`styles.py find`
  描述搜尋回最多 3 個 / `show N` 讀配方 / `code N` 定位
  入口函數 / `extract N` 抽可編輯副本）→ 改編到新故事
  → 先驗證最難的節拍（in motion）→ 渲染 → 獨立審查。
- 授權 MIT（碼、viewer、skill、配方、範例、原創影片/
  幀/配樂）；第三方素材（OpenAI/Apple 原片）除外。
  分發需附版權與許可聲明。

## 機制要點（讀 AGENTS.md / SKILL.md / references）
1. **配方是生產規格**：每風格配方寫死量測值（幀號、
   密度區間、百分比時機）與 check frame——跟我們
   「prompt = production spec、驗收是量測」同構。
2. **風格 = 形/光/材質/運動/攝影機的可重複選擇**，
   不是換色或加採樣；驗證法是鎖住表演與構圖、只移除
   一個機制做對照（control），再遷移到不同主體。
3. **製作紀律**：先證明最難段落（hero still 不算通過）、
   一個 edit clock 管鏡頭/剪輯/聲音 cue、事件同時驅動
   角色/反射/陰影/聲音、冷讀獨立審查（他們指定
   GPT-6.3-Astra + Video Tool，我們沒有，屬未驗證項）。
4. **明文排除扁平向量角色動畫**：不許鉸鏈 2D 肢體、
   填色輪廓、滑動五官；剪影/遮擋/接觸必須由移動
   表面產生。這條直接命中我們紙娃娃辨識度教訓的
   影片版——程序化形狀拼狗只能算原型，不算達標。
5. 渲染介面極簡：C++ 程式吃 W/H/起始幀/幀數，stdout
   逐幀吐 packed RGB24，ffmpeg 組 MP4。無引擎依賴。

## 與我們的關係
- **C++ renderer**（experiments/cpp-software-renderer，
  v3 GLB/GGX PBR ~6.2 FPS）：他們證明同一條 CPU 軟渲染
  路線能出「影片級」成品，差別不在渲染器在美術規格
  與鏡頭紀律。我們的 renderer 可加「逐幀輸出 + edit
  clock」模式直接變影片管線，不必新造。
- **望雲村**：村莊數據（建築/NPC 作息/任務）+ 晨霧
  色板 + benchmark-dawn 基準，可直接當分鏡與場景
  規格；短片是村莊的展示/敘事層，不取代遊戲。
  選風格實測：#473 Chinese ink wash（霧擦除平面到
  紙白、遠近墨色）、#570 Long-lens aerial perspective
  （遠山對比消退入光）、#300 Chinese paper lantern
  （燈籠肋影與暖光溢出）三者疊加最貼望雲村清晨。
- **anima-cpu**：互補不重疊。anima 出靜態插畫（概念/
  立繪/分鏡參考，512 約 1.5 分/張），cpp-3d-styles
  路線出可控時機的動態影片；anima 圖可作風格參考幀，
  但逐幀生成會型變，影片主體仍應是程式場景。
- **SpriteCast**：2D 精靈烘焙；本專案是 3D/程序化
  場景影片。三者分工：anima 概念圖、SpriteCast
  遊戲精靈、cpp 路線宣傳/敘事短片。

## 影片管線（建議落地形狀）
1. 分鏡表：鏡頭/時長/節拍/聲音 cue，一個 edit clock。
2. 選風格配方（find→show），寫成本片的量測規格
   （check frame + 必須讀得出的東西）。
3. C++ 場景程式（自寫或改編 MIT 源碼並附聲明）逐幀
   RGB24 → ffmpeg libx264 MP4；聲音程序化合成
   （環境音/鐘/鳥）或配樂，同一 clock 對齊。
4. 先渲最難節拍短預覽驗證，再全片；抽幀 contact
   sheet 自檢 + 用戶開片驗收（我們的驗收方式）。
5. 多鏡頭小故事 = 多個 shot 程式/參數段 + ffmpeg
   concat；角色一致性靠同一套程序化參數/紙娃娃配方，
   這正是程式場景勝過逐幀生成之處。

## 試作：望雲村清晨 12 秒
`experiments/film/wangyun-dawn.cpp`（自寫程序化渲染，
未複製其源碼）：清晨霧山、村屋、石橋，金毛犬
1.6–8.2 秒跑過橋、經過處燈籠逐盞亮起並在河面
反射，右岸停下回望，太陽升起。960×540 24fps
288 幀 + 程序化環境音（溪流/鳥鳴/燈籠鈴）。
粗糙點：狗是著色橢球拼裝（違反其扁平角色禁令，
僅原型）、無真 3D 透視形變、未做獨立影音審查。

## 驗證限制（誠實標記）
clone 後系統對該 repo 內容發出執行風險檢查失敗通知，
故未執行其 run.sh/styles.py 抽出碼的編譯渲染（styles.py
的 find/show/code 查詢在通知前已完成）、未看 630 支
預覽片逐支驗證；分析基於 AGENTS.md、README、SKILL.md、
references/filmmaking.md 與 rendering.md 的文本閱讀，
以及三個風格配方的查詢輸出。試作影片為自寫程式，
不證明其源碼在本機可跑；要正式採用其範例碼改編，
需用戶批准執行該 repo 內容。
