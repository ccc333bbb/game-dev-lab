# 村莊 v2 返工拍板清單（2026-12-28）

拍板原則：先修「一眼假」的，再換真素材對比，最後補細節密度。
理由：整合骨架已通，瓶頸是程序化痕跡；真素材替換要等程序化
參數調到上限，才能量出差距值不值得換。

## P0 一眼假（參數/擺放級，先做）
1. 秋色樹插屋頂、屋頂互插——擺放避讓 bug，最便宜最傷。
2. 廣場石板格子太整齊、邊緣生硬——splat 軟邊擴到廣場，石板錯縫加大。
3. 岸線偏硬、泡沫帶太均勻——泡沫寬度噪聲化，岸邊沙色過渡加寬。
4. 幌子不醒目——加大幌子、加豎排字、燈籠放大一號。

## P1 真素材對比（量差距再決定換不換）
5. Quaternius Nature MegaKit 植被替換一區，與程序化樹冠並排對比。
6. CC0 地面貼圖（Poly Haven/ambientCG）替換程序化貼圖一區對比。

### P1 執行記錄（2026-12-28 晚，待瀏覽器截圖驗收）
- 對比頁：`experiments/shushan-village/p1-compare.html`（未改 village-v2.html）。
  西半保留程序化樹/灌木/草地；東半換真素材；同晨光（SUN_DIR/霧/ACES）、
  同相機拉高俯瞰兩半，頁面左下有載入狀態（樹 x/4、草地 ok/fail）。
- 素材與授權：
  - 植被：Quaternius 樹 ×4，CC0，經 Poly Pizza CDN 直連 GLB
    （static.poly.pizza）。**注意：這不是 Stylized Nature MegaKit 本體**——
    MegaKit 免費 Standard 版在 itch.io，搜尋證據顯示 itch 下載需瀏覽器
    session（99.3MB / 453 檔 / 68 glTF），子代理無 live browser，未能下載；
    本頁先用同作者 CC0 樹量「真素材 vs 程序化」差距，換 MegaKit 只換 URL 清單。
  - 地面：Poly Haven `aerial_grass_rock` diffuse 1K JPG，CC0，直連
    dl.polyhaven.org；shader 內以 vec3(.82,1.02,.72) 向村莊色板調色，
    東半草地混入，道路/廣場石板不換（保留 splat 邏輯）。
  - 樹材質向晨霧色板收斂（color × 0xdfe8cf、flatShading），高度正規化
    至 3.6–5.6，與程序化闊葉樹同量級；東半 26 棵、避讓規則同 clearOf。
- 已驗證：JS 語法 `node --check` 通過；頁面 38KB。
- **未驗證（不可宣稱好看）**：真素材是否成功載入（CORS/404）、實際渲染
  剪影/色板是否打架、載入時間與 GLB 總體積——需主對話用瀏覽器開頁截圖。
  部署設定已備：`experiments/shushan-village/wrangler.jsonc`
  （assets directory "."，同 art3d-validation 方式），待 wrangler deploy 取 URL。
- 預判差距（待截圖證偽）：真樹贏在剪影不規則與樹幹/樹冠分件，輸在
  4 款重複 26 次的重複感與低多邊形面數；寫實草地貼圖贏在近景細節，
  輸在與低多邊形建築的風格一致性（照片感 vs 晨霧色板），調色只能收斂色相。
- 建議（截圖後再拍板）：傾向**混用**——植被換真素材（MegaKit 到手後
  以多款樹/灌木/草降低重複），地面保留程序化 splat、只借 CC0 貼圖做
  近景細節層或廣場石板；全換寫實地面大概率與建築打架。全換代價：
  MegaKit Standard 99.3MB 需精選子集（每款樹約數千三角，26 棵可接受），
  貼圖 1K 約數百 KB 級。

## P2 細節密度（工單級）
7. 村民換紙娃娃 3D 契約版（已有組裝器，接入場景）。
8. 建築背面窗、山牆窗、斗拱簡化件。
9. 竹林參數化自製（素材缺口）。
10. 天空邊界獨立工單（遠山/雲海層次）。

## 執行方式
P0 四項並行分工（文件同為 village-v2.html，串行改同一文件避免衝突，
按 1→4 順序一輪改完）；P1 兩項並行下載驗證；P2 按 WBS 排程。
