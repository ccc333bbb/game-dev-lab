# Case: Colab × Hunyuan3D-2.1 正背圖→3D 角色綁骨（2026-12-31 收藏分析）

> 來源：Threads @kinmensun（Kinmen Sun）2026-12-31 帖
> https://www.threads.com/@kinmensun/post/DhmyCS-Eenk ——「丟正面＋背面兩張
> 透明底圖，Google Colab 全自動產出 3D 網格（Hunyuan3D-2.1）＋防雙腿
> 黏連/護裙襬＋原生 2K 臉部無縫回貼＋22 骨 Mixamo 相容骨架＋內建
> 11 組動作＋gltfpack 瘦身 LOD0/1/2，匯出 .glb」。
> 回連 [mengto-skills.md](mengto-skills.md)、
> [bottom-up-assembly-manual.md](../bottom-up-assembly-manual.md)、
> [paper-doll-knowledge.md](../paper-doll-knowledge.md)、
> `experiments/assembly-test/`（福伯驗證）、[quixel-megascans.md](quixel-megascans.md)。
> 證據等級：帖文/留言 📄 ＋ 官方 LICENSE/README 口徑 📄（二手對照），
> **未實跑、未取得作者 notebook**（留言區無連結，存帖者多、問 access 者
> 未獲回覆——notebook 是否公開 ❓）。執行任何克隆程式碼/Colab notebook
> 前需用戶批准。

## 一句話

**這是我們缺的那一格的免費版：設定圖 → 真 mesh → 綁骨 → 動作 → GLB，
全程在雲端 GPU 跑，本機零顯卡。** MengTo 管線的 mesh 生成段要
Tripo/Meshy credits（付費擱置）；這條用開源權重 Hunyuan3D-2.1 +
Colab 免費/訂閱額度把同一段變成「花時間不花錢」。代價是授權有地域
排除（見下），且作者那本 notebook 拿不拿得到還未知——方法可自組，
不依賴他那一本。

## 基本資訊

- 類型：角色生產管線（非遊戲）。輸入正/背兩張透明底圖，輸出
  rigged .glb（Three.js / Unity / Godot 直吃）📄。
- 模型本體：Tencent Hunyuan3D-2.1（2025-06-13 發布，開源權重）：
  shape 3.3B（圖→網格）＋ paint 2B（PBR 貼圖：albedo/metallic/
  roughness），官方 VRAM 口徑 shape 10GB / texture 21GB /
  兩段同跑 29GB 📄。
- ⚠️ **版本對不上，先標明**：2.1 的 shape 模型是**單圖**輸入；
  吃正/左/背/右多視角的是 2.0 家族的 **Hunyuan3D-2mv**
  （front 必填、其餘可選，幾何 only）。作者說「正背兩圖 +
  Hunyuan3D-2.1」，可能是 2mv 出形、2.1 paint 上色，或背面圖只用於
  貼圖/臉部回貼的自製步驟——❓ 未知，實跑前要問清/驗清。
  對我們的好消息：福伯 turnaround 本來就規劃正/背單圖，
  兩種接法都吃得下。
- 綁骨段不是 Hunyuan 官方功能：開源版只出靜態 mesh，22 骨
  Mixamo 相容骨架＋11 組動作是作者自己串的（工具未公開 ❓；
  同類現成件有 Mixamo 網頁 auto-rig、UniRig 等，選型待驗）。
  作者留言自承：骨架產出不是問題，問題在**運動時表面貼圖拉扯**；
  臉糊主要發生在戴大粗框眼鏡的角色，一般臉「應付八成」📄。
- 附 15 秒快速重烤模式調貼圖/綁骨（作者宣稱 📄，未驗證）；
  護裙襬對長衣坐/蹲動作是否保形，作者留言說還沒試過長裙角色 📄
  ——福伯是短褂圍裙，不踩這條；王大娘/藥堂姑娘長裙要另驗。

## 劇情 / 玩法

無。這是「由底向上拼裝」知識的施工層補件：我們有設定圖規格
（拼裝手冊 §1）、有紙娃娃契約與辨識層，缺「圖→真 mesh→能動」
這一段的免費實作。它的玩法意義在產物語義：骨架 Mixamo 相容
＝現成動作庫（BVH）可掛；LOD0/1/2＋gltfpack ＝進村莊不用再瘦身。

## 美術

- **臉部回貼是這帖最值錢的招**：AI 3D 經典翻車是糊臉/偏色/
  臉頰鋸齒，作者把原圖臉部以原生 2K 無縫貼回 mesh。規律可遷移：
  **身份層不靠生成、靠回貼**——生成負責形體，辨識靠原圖像素。
  正對福伯 v1/v2 的教訓（身份漂移全在上游圖）：上游圖修對，
  下游回貼保真，兩頭夾住。
- 防雙腿黏連、護裙襬：針對 AI mesh 拓撲病灶的後處理，
  與 MengTo 綁骨陷阱表（貼圖先於綁骨、髖部偏移等）同類，
  屬「生成後必修」清單，不是生成品質本身。
- 風格一致性風險不變：一 kit 定風格。Hunyuan 出的是寫實偏
  PBR 的 mesh，進望雲村前要過晨霧色板調色＋後製統一
  （desaturation/Bloom），否則與 MegaKit stylized 件不和諧。
  先做一件盲評再決定量產，別整村 NPC 一次換血。

## 引擎/技術

- 執行面：Colab notebook 串 shape → paint → 回貼 → 綁骨 →
  gltfpack/LOD → .glb。免 Blender、免本機顯卡 📄。
- **VRAM 是免費額度的分水嶺**（官方口徑 📄）：
  - Colab 免費 = T4 16GB（有空位才給、單 session 上限約 12 小時、
    額度不公開、重度使用會被暫停一天以上）：shape 10GB ✅ 跑得動；
    texture 21GB ❌ 超出——要靠 `--low_vram_mode`（官方只說
    empty_cache、offload 行被註解，實際省多少 ❓）或分段/量化
    社群版（如 Hunyuan3D-2GP 宣稱 8GB，📄 未驗證）。
    **免費 T4 大概率只能穩跑 shape 段，paint 段是問號。**
  - 付費/訂閱額度：2026-09 起 Google AI 訂閱含 Colab compute
    units（AI Pro 約 200 CU/月，二手口徑 📄，執行前重查）；
    L4 24GB 分段跑可過 paint 21GB，A100 40GB 全段同跑無壓力。
    作者帖的「訂閱 Gemini Pro 有免費雲端主機及顯卡」即指此。
    用戶是否有此訂閱 ❓ 未知，不假設。
  - 權重體積：tencent/Hunyuan3D-2.1 全倉約 14.9GB 📄，
    每次 Colab session 要重下載（或掛 Drive 快取），
    這是免費路線的固定時間稅，排程時算進去。
- 產出進 Three.js 無新介面：.glb + Mixamo 骨名，
  與村莊現有 GLB 載入/平行預載紀律直接接。

## 數值（成本口徑）

- 現金成本：免費 T4 = 0 元但 paint 段存疑；AI Pro 訂閱已付者
  邊際成本 ≈ 0（200 CU 約等於 L4 數十小時量級，二手 📄）；
  單買 Colab Pro 約 US$9.99/100 CU 📄。對照 Tripo/Meshy
  每角色 credits——這條的經濟性在「批量 NPC」：14 位村民
  一次排程跑完，邊際成本趨近時間。
- 時間成本 ❓：作者未給單角色全程分鐘數（只給重烤 15 秒）。
  實跑第一件要計時：下載權重＋shape＋paint＋綁骨＋匯出，
  寫回本檔再談量產。

## 運營

作者個人分享、無產品化跡象；notebook 連結不在帖文/留言，
可能私下發放或未公開 ❓。方法本身可自組（官方 repo +
現成綁骨件），不依賴作者持續維護——這是它比付費 SaaS
穩的地方，也是要自己承擔串接工時的地方。

## 授權（🟡 有條件，地域排除是紅線級細節）

- **Hunyuan3D-2.1：Tencent Hunyuan 3D 2.1 Community License**
  （2025-06-13，非 OSI 開源）📄：
  - 商用免費，前提是授權方產品 MAU ≤ 100 萬（我們遠低於）✅；
  - **授權不適用於歐盟、英國、南韓**，且 §5(c) 明文禁止在該
    地域外（即 EU/UK/KR 內）使用/散布 Works **及其 Output**——
    含 Hunyuan 生成 mesh 的遊戲若上架全球商店，EU/UK/KR
    玩家下載即踩線。這是與 Quixel（不可進公開 repo）同級的
    「能用但要記帳」條款，登記 ASSETS 時標 🟡 並註明地域。
  - 禁止用其 Output 訓練其他 AI 模型（§5(b)）；分發 Works
    須附授權副本；Tencent 不主張 Output 權利（§6(d) 口徑 📄，
    但地域條款仍管 Output 散布，兩條要一起讀）。
  - 執行/商用前逐字讀 LICENSE 原文：
    https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1/blob/main/LICENSE
- Colab 條款：免費層禁背景執行/SSH/分散式 worker，notebook
  須人在場跑；產出歸用戶。Google AI 訂閱 CU 口徑 2026-09
  後才有，數字執行前以官方頁為準 📄。
- 綁骨/動作段授權 ❓：若用 Mixamo 動作，原始檔不進公開 repo
  （既有紅線）；11 組內建動作來源未知，量產前查清。
- 輸入圖授權：福伯設定圖是 anima 生成（模型非商用、產出可商用，
  既有登記），回貼臉部即回貼自有產出，無第三方 IP 問題 ✅。

## 可借鑑/對接（福伯管線，具體接法）

現況：福伯 v1 身份漂移（瓜皮帽→棒球帽）、v2 身份對但規格退步
（複製人影、非 A-pose），卡在「一張圖同時滿足身份＋規格」。
這條管線改變打法：

1. **設定圖門檻降低**：下游是真 mesh 生成＋臉部回貼，
   不再需要圖本身是完美 3D 設定圖；需要的是身份錨正確
   （山羊鬍、瓜皮帽、圍裙、鑰匙串）＋正背一致＋透明底。
   v2 的身份層已達標，規格病（複製人影/A-pose）可用
   摳圖＋修圖在進 Colab 前清掉，比重跑 anima 便宜。
2. **補背面圖**：turnaround 背面本來就欠著（每張約 200 秒），
   正背兩張正是這條管線的入場券；背面身份錨：圍裙繫帶、
   瓜皮帽後沿、短褂下擺。
3. **盲評對照組升級**：原盲評是 img2threejs 程序化重建 vs
   紙娃娃；加第三路 Hunyuan mesh，同一福伯三路並排——
   相似度/重量/動態/風格和諧四項打分，決定 NPC 量產路線。
4. **紙娃娃不退場**：Hunyuan 出的是整體 mesh，換裝/換色
   要重跑生成；紙娃娃勝在 slot 換裝與配方。合流形態：
   主角/重要 NPC 用 Hunyuan 母版，群眾村民用紙娃娃，
   或 Hunyuan mesh 只當身份母版、骨架對齊紙娃娃 65 關節
   （22 骨是子集，手指/臉部缺失，近景對話要評估）。
5. **量產排程**：14 NPC 若走這條，一次 Colab session 批量
   跑（權重只下載一次），產出 .glb 本地存放、不進公開 repo
   二進位（既有紀律），manifest 逐件登記授權與地域註記。

優先級：福伯單件試產（驗 paint 段在免費 T4 或訂閱額度下
是否跑通＋計時＋盲評）＞ 補背面圖 ＞ 批量。其餘 NPC 等
試產結論，不先量產。

## 未驗證

- 作者 notebook 未取得：串接細節（2mv 還是 2.1 吃正背圖、
  綁骨工具、回貼實作、15 秒重烤）全 ❓，帖文為唯一證據 📄。
- 免費 T4 跑 paint 21GB 的可行性（low_vram/量化版）未實測；
  「免費」在這條管線可能只免費一半，試產第一件就是驗這個。
- 單角色全程時間、mesh 面數/拓撲品質、貼圖拉扯程度、
  長裙/圍裙下擺綁骨變形——未實跑全未知，demo 折扣適用。
- Colab CU 數字與 AI Pro 含額度為 2026-11/12 二手口徑，
  執行前重查官方；用戶訂閱狀態未知。
- LICENSE 未逐字讀完（二手對照一致）；EU/UK/KR 地域排除
  對未來上架的實際影響，商用前須原文複核。
