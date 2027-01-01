# Case: Higgsfield MCP 3.0（聊天內生成工廠，2026-12-31 收藏分析）

> 來源：用戶 2026-12-31 提供 Threads 連結要求研究（帖文內容未在本檔
> 轉述）；本體查證以官方 changelog / MCP 頁 / Help Center / Terms
> 為主，價格與指令細節輔以 2026-12-26～30 二手對照。
> 官方：https://higgsfield.ai/mcp 、
> https://higgsfield.ai/creator-hub/changelog/2026-12 、
> https://higgsfield.ai/terms-of-use-agreement
> 回連 [mcp-workflow-patterns.md](../mcp-workflow-patterns.md)、
> [third-party-tools.md](../third-party-tools.md)（2026-12-27 價格列）、
> [colab-hunyuan3d.md](colab-hunyuan3d.md)、[mengto-skills.md](mengto-skills.md)、
> [last-light.md](last-light.md)。
> 證據等級：官方文件 📄（未註冊、未實跑、未花費）；二手數字標日期，
> 價格促銷波動大，訂閱前以結帳頁為準。

## 一句話

**MCP 本身免費、生成不免費：它是把 Higgsfield 整座生成工廠
（影片/圖/3D/音樂/音效/剪輯）塞進 Claude/ChatGPT 聊天的遙控器，
扣的是你既有訂閱的 credits。** 3.0 的賣點不是新模型，是
「一個聊天做完電影/遊戲/音樂」的工作流整合；對我們是付費生成
工廠的一個聚合候選，按「花錢的先不用」先收藏不開通。

## 基本資訊

- 發布：官方 changelog 記 **2026-12-26**「Higgsfield MCP 3.0」，
  X 宣傳帖 2026-12-27 📄。注意成分是滾動拼裝：SFX（12-21）、
  Anime Studio（12-19）先上，3.0 是打包命名，不是單日新引擎。
- 連接：遠端 MCP server `https://mcp.higgsfield.ai/mcp`，
  Claude/Cowork 加 custom connector、ChatGPT 走 plugin，
  OAuth 登入 Higgsfield 帳號、**無 API key** 📄。2027-01-01 起
  其他 MCP client 須支援 CIMD（Client ID Metadata Documents）
  才能連 📄——自架 agent 接入前先驗這條。
- 官方 changelog 列 3.0 五件：**Editing Room**（聊天內時間軸
  修剪/指著某刻描述改版）、**3D models**（文字或圖片生成，
  Meshy 可綁骨動畫）、**Music**（ElevenLabs Music v2.5，
  3 秒～10 分鐘，含 Video to Music）、**Image layers**
  （一圖拆 2–9 層單獨改）、**Shared memory**（風格/常用設定
  跨 Claude、ChatGPT、Supercomputer 共用）📄。
- 宣傳五指令：`/anime`（劇本→長篇動畫）、`/3d`（照片→3D 模型）、
  `/use-roblox`（在 Roblox Studio 建遊戲，需本機 Studio+bridge）、
  `/music`、`/sfx`（Epidemic Sound 音效對幀貼上）📄。
  指令名與站內名不完全一致（如 /anime vs /anime-studio），
  以連上後工具清單為準 ❓。
- 技能 prompt 的好紀律（官方 MCP 頁公開）：/3d 先問用途
  （遊戲/web/列印/渲染）、要不要骨架動畫，**先報設定與預估
  credits、等批准才生成**；/anime 先出分鏡表＋估價再渲染 📄。
  與我們「花費前報價、先報價後生成」同構，是可直接學的介面。

## 劇情 / 玩法

無劇情。這是生產工具，玩法意義在迴圈：brief → 估價批准 →
生成 → 聊天內修剪/分層改 → 再生成。Editing Room 與 image
layers 把「重抽整張」變「局部修」，是 retry 成本控制的關鍵件；
shared memory 即風格 preset 的雲端版（對照 blender-skills 的
可執行 preset、SpriteKiln 的 style toml）。

## 美術

- 本體是聚合：Kling / Seedance / Veo / Wan / Muse Video 等
  35–40+ 模型一個 credits 餘額 📄（模型數各來源不一）。
  獨特性不來自 Higgsfield 本身，來自選模型＋鏡頭預設＋
  shared memory 鎖風格——與用戶判讀一致：純大模型不夠，
  靠工具鏈約束。
- /3d 走 Meshy 綁骨：與 MengTo 管線同段（付費），免費對照組是
  Colab Hunyuan（見 colab-hunyuan3d.md）。進望雲村同樣要過
  晨霧色板＋一 kit 定風格，不因聚合方便就整村換血。

## 引擎/技術

- 三條入口、兩種扣費（**本檔最重要的一條**，官方 Help Center
  2026-12-26 更新 📄）：
  - **Claude 聊天 / Cowork / ChatGPT 經 MCP**：訂閱含的
    Unlimited 模型與 free generations **可用**，同網站條款；
    但 free generation 要在 prompt 明講才用，否則扣 credits。
  - **Claude Code / @higgsfield/cli / Canvas / Supercomputer**：
    **永遠扣 credits**，Unlimited 不適用。
  - 對我們的含義：coding agent 路線（CLI/Code）正是永遠扣費
    那條；想吃 Unlimited 要改走聊天入口派工，產物再搬回 repo。
    宣傳帖不會講這條，預算表必須分入口算。
- CLI 路線：`npm i -g @higgsfield/cli` → `higgsfield auth login`
  → `npx skills add higgsfield-ai/skills`（skills repo 據二手
  為 MIT 📄，未逐檔核）。另有 bridge MCP 驅動 AE/Premiere/
  Blender plugin，與生成 MCP 是兩個 endpoint，勿混。
- 產物落點：MCP 生成進同一帳號 Assets；下載/匯出格式逐工具
  不同（/3d 給 GLB 📄），批量自動化深度 ❓ 未實測。

## 數值（價格，USD，未稅，2026-12 口徑）

MCP 無獨立費用、無 API key 費；**需 active 付費訂閱**，
生成扣同網站 credits 📄。Free 層 $0、0 credits/月、限選模型、
一次一件、可能有浮水印——等於不能經 MCP 實用生成
（部分帳號有 3 天試用、到期轉 Ultra，二手 📄，勿當常態）。

| 方案 | 月付 | 年付（折合/月） | credits/月 | 備註 |
|---|---|---|---|---|
| Starter | $19 | $19（$228/年） | 270 | 限選模型；Seedance 2.5 不含（二手） |
| Plus | $59（首月 $47） | $30（$360/年，促銷價） | 1,200 | 全模型，實質入門 |
| Ultra 3K | $129（首月 $79） | $45（$540/年，促銷價） | 3,000 | |
| Ultra 6K/9K | $250 / $375 | $80 / $115（促銷價） | 6,000 / 9,000 | |
| Team/Scale/Enterprise | 逐席/客製 | — | 逐席 | Enterprise 才有不訓練＋IP 補償 |

- ⚠️ 年付價是 2026-12-21～25 促銷口徑（二手對照一致），
  不同日期讀數曾出現 Plus 年付 $45、Ultra $90——**價格在動，
  上表只作量級，訂閱前重查結帳頁**。credits 月結清零不滾存
  （個人方案）📄。
- 單位成本：Plus 月付 $59/1,200 ≈ $0.049/credit；
  年付促銷 $30/1,200 = $0.025/credit；Starter $0.070/credit。
- 生成單價例子（官方報價二手轉述，2026-12-19～28 📄）：
  Anime 1080p 2.5 credits/秒（10 秒=25、30 秒=75）；
  Seedance 2.5 5 秒 720p=35；Kling 4.0 5 秒 720p=12.5；
  Wan 3.0 5 秒 720p=7.5；Veo 3.1 8 秒=80。
  換算：30 秒動畫一抽在 Plus 月付 ≈ $3.7，**retry 三抽
  ≈ $11**——批量與重抽才是帳單主體，先估價紀律不是裝飾。
- 與既有清單對照：third-party-tools.md 2026-12-27 列
  Starter $19/270、Plus $59（年付 $30）/1,200，與上表一致 ✅。

## 運營

訂閱制聚合平台，模型與指令高頻上新（12 月 changelog 近乎
日更）。變現即 credits 訂閱＋促銷年付鎖客。風險面：價格/
Unlimited 條款說改就改（12-26 才改 MCP Unlimited 規則，
舊文全過時）；生成物在雲端 Assets，長期資產要下載自存。

## 授權（🟡 有條件：產出商用寬、訓練條款與子授權要記帳）

- **產出權利（Terms §4.4，官方 📄）**：Higgsfield 不主張
  Input/Output 所有權、**不限制 Output 商用**，權利在取消
  訂閱/刪帳號後存續，可轉讓/再授權給客戶；無署名要求。
  Help Center 明說商用權不綁方案、無另購商用授權。
  ⚠️ 但定價比較表把 Free 列「商用 No＋可能浮水印」——
  條款與比較表口徑衝突，實務上只用付費產出進產品，
  不拿 Free 產出賭。
- **訓練條款（§4.4）**：非 Enterprise 下，Input/Output
  **可用於訓練/改進其模型**；刪內容/刪帳號只止未來使用。
  未公開的遊戲素材（設定圖、未發佈角色）丟進去前要想清楚；
  Enterprise 才有不訓練＋保密＋IP 補償。
- **反向限制（§5.1/5.2）**：不得用 Output 訓練/微調/蒸餾
  任何 AI 模型（自有 Input 訓練或書面許可除外）。
- **子模型/子庫授權 ❓**：/3d 的 Meshy、/music 的 ElevenLabs、
  /sfx 的 Epidemic Sound 音效庫各自條款未在本檔核實；
  Epidemic Sound 下載次數有限（官方 changelog 📄），
  商用範圍（遊戲內嵌 vs 影片配樂）用前逐項查，登記 ASSETS
  時分開記，不要用 Higgsfield §4.4 一把罩。
- 輸入端 IP 自負：參考圖/音樂/真人肖像的權利在用戶；
  產出可能與他人相似（§4.4 明說），不保證獨占。

## 可借鑑/對接

1. **生成工廠候選（付費，擱置）**：一個 MCP 聚合影片/圖/3D/
   音樂/SFX，對照 Scenario 聚合與 Tripo/Meshy 二選一。
   若日後開通，Plus 是實質入門（Starter 模型不全），
   且先決定入口：聊天入口吃 Unlimited、CLI 入口全扣費。
2. **宣傳片/預告**：望雲村或金毛小島要做 trailer 時，
   /anime 分鏡估價＋Editing Room 局部修＋/sfx 對幀，
   是現成的一條龍；屆時按鏡頭表預算 credits 再開一個月。
3. **學介面不學帳單**：估價→批准→生成、局部修代替重抽、
   shared memory 鎖風格——三件都可搬進我們自己的生成紀律
   （game-production-spec 已有先報價，補「局部修優先」）。
4. **/3d 不取代免費路線**：Meshy 綁骨段與 Colab Hunyuan
   同位，免費先行原則下先跑福伯 Colab 試產，Higgsfield
   只作付費對照組與盲評候選。

優先級：收藏備查 ＞ trailer 需求出現時評估開通 ＞ 其餘不動。
不註冊、不訂閱，等用戶拍板（花錢先問）。

## 未驗證

- 未註冊未實跑：工具清單、/use-roblox 實際完成度、GLB 拓撲/
  綁骨品質、音樂/SFX 產出品質全 ❓，宣傳片 demo 折扣適用。
- 年付促銷價與 3 天試用為二手口徑且在變動；地區價格
  （新加坡/台灣）未查，結帳頁為準。
- Meshy/ElevenLabs/Epidemic Sound 子授權未核；skills repo
  MIT 未逐檔讀；CIMD 對我們 agent 工具鏈的影響未測。
- Terms 未逐字讀完（§4.4/§5 經官方 Help Center 對照 📄）；
  商用上架前原文複核，Free 商用口徑衝突一併確認。
