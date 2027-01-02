# Integration Test 加速：六種慢，對照望雲村 layout / play 工具

> 來源：用戶 2027-01-02 提供的 integration test 經驗總結截圖（ZoneHostTests 等
> 案例，同一台 E5 實測）。本文把該經驗對照 `games/wangyun-village/tools/`
> 現況（layout.mjs、playthrough.mjs、browser.mjs、package.json、CI workflow），
> 判斷哪些能用、哪些不能照抄。未推 GitHub 前為本地知識文件。
> 證據分級：✅ 本地實查程式碼／既有報告數字；📄 截圖自報數字，未獨立重跑；
> 🔍 推測，需實測驗證。

## 結論先行

**能用，但不能照抄「開 8 路並行」。** 截圖案例的瓶頸是「等伺服器、CPU 閒著」，
所以並行幾乎免費；望雲村工具的瓶頸相反——無 GPU 環境用 swiftshader 軟體算圖，
CPU 是滿的（✅ V3 報告：layout 約 12 分鐘、play --sides 約 23 分鐘，
而有 GPU 的機器 layout 只要 51–64 秒，見 PLAYTEST-FIXES.md 與
docs/STRESS-TEST-REPORT.md）。在 CPU 已飽和的機器上再開更多瀏覽器，
是截圖六種慢裡的「搶資源」，會更慢、更不穩。

真正能搬過來的是三件事，照價值排序：

1. **用太貴的方法 → 換便宜的方法**：layout 只查 DOM 排版，卻載入完整 3D
   遊戲；play 每一步都跨 Playwright 往返讀狀態。這兩處是我們自己的大頭。
2. **重複準備 → 合併**：`npm run check` 把 tsc 跑兩次；每個工具各自
   serve + 開瀏覽器 + 載入 23 MB 建置；四種操作方式的 play 各載一遍。
3. **空等 → 等條件**：play 與 browser.mjs 裡有一串固定 sleep，逐項可換成
   waitForFunction；但先講清楚，它們合計是幾十秒量級，不是 23 分鐘的主因。

並行只在兩個條件下用：換到有 GPU 的機器，或拆到多台 CI runner；
同一台無 GPU 機器上，先量測再決定 worker 數（見驗證方法）。

## 截圖經驗摘要（📄 自報）

| 改了什麼 | 為什麼快 | 效果（同一台 E5） |
|---|---|---|
| ZoneHostTests 最多 8 題一起跑 | 每題大半時間等伺服器，CPU 閒；八題一起等只等最久的 | 2,085 秒 → 整組含建置 401 秒 |
| OwnershipIntegrationTests 一起跑 | 同上 | 1,327 秒 → 302 秒 |
| 開放登入前等待 10 秒改 1 秒 | 測試裡沒有舊連線要收，等了沒用；唯一讓單題變快的 | 每次少等約 6–8 秒 |
| 道具測試在測試機開同時跑 | 3,121 題各用各的資料庫，開關早就有、測試機沒開 | 10 分 43 秒 → 4 分 54 秒 |
| WorldHostTests 一起跑 | 同第一項 | 只確認全過 |
| 九組併成五組 | 每組重新下載和建置約 2 分鐘 | 推算少 7–9 分鐘機器時間 |
| 連接埠各用各的、計時題可重量 | 不變快，避免亂紅重跑賠掉省下的時間 | 前一版真的紅過這兩種 |

抽象一句：**沒有真的互相影響的事，不該互相等。**「慢」分六種：假排隊、
重複準備、空等、搶資源、看機器臉色、用太貴的方法。修好一個點，要把同類
全部列成表，寫明做了／不做和理由／還沒做——10 秒等待在 ZoneHostTests 修了、
隔壁 WorldHostTests 漏掉，就是漏點的教訓。

## 六種慢 × 望雲村對照

### 1. 假排隊（能並行卻串行）— 部分已做，剩的受 CPU 限制

- ✅ layout 已並行兩路：桌面與觸控 `Promise.all([pass(DESK), pass(TOUCH)])`，
  各自一個瀏覽器；但每一路內部仍串行跑完 視窗 × 字級 × 畫面
  （47 畫面 × 20 視窗 × 2 字級 = 1,880 組）。
- ✅ play 的四種操作方式（鍵盤／觸控／直式／手把）與三種結局彼此獨立，
  現在是人工一趟一趟串行跑。隔離條件其實已具備：`serve()` 用
  `listen(0)` 隨機連接埠（截圖說的「連接埠各用各的」我們天生就有）、
  每趟新 browser context，localStorage 存檔互不干擾、dist 只讀。
- ⚠️ 但並行上限由 CPU 決定，不是想開幾路就幾路。無 GPU 機器上兩路
  layout 已可能互搶；play 四路同開大概率總時不降反升（🔍，需 A/B 實測）。
  正確做法：worker 數做成參數（預設依 CPU 核數封頂），或 CI matrix
  拆到不同 runner——那才是截圖案例的等價物（多台機器各等各的）。

### 2. 重複準備 — 有明確可撿的

- ✅ `npm run check` = typecheck + test + build，而 build 本身又跑
  `tsc --noEmit`：**tsc 跑兩次**。改成 check 只跑一次型別檢查、
  build 跳過重複 tsc，或 typecheck 與 test 並行。
- ✅ 每個瀏覽器工具（layout / play / shoot / camera / walls / perf /
  audio 等 23 支共用 browser.mjs）都各自 serve、開瀏覽器、goto、
  `fresh()` 開新局。單獨跑沒問題；一輪驗收連跑 check + layout +
  兩趟 play 時，建置與載入（首次可玩約 23 MB）重複付很多次。
  解法照截圖「九組併五組」：一輪驗收共用同一份 dist 與同一個
  serve（`URL` / `DIST` 環境變數已支援，browser.mjs 有註明），
  瀏覽器 context 可重用或開 HTTP cache（目前 serve 不送 cache header，
  每趟都重新下載全部資產 🔍）。
- ✅ CI（.github/workflows/wangyun-village.yml）只跑 typecheck + test +
  build，不跑 layout / play，所以 CI 不是瓶頸；瓶頸在本地／Agent
  驗收迴圈。把 layout / play 放進 CI 要先解決無 GPU 耗時，否則只是
  把慢搬家。

### 3. 空等（固定 sleep）— 能清，但不是主因

逐項盤點（✅ 實查），照截圖原則「等了也沒用才刪、真的在等狀態就等條件」：

| 位置 | 固定等待 | 判斷 |
|---|---|---|
| playthrough talk() | 每句 sleep 130ms、選項後 20ms | 對話句數多時累積；改等文字／選項出現的條件 |
| playthrough 開場 | sleep 300ms；輪詢 sleep 200ms | 改 waitForFunction(mode) |
| playthrough 結局後 | sleep 4400ms 再輪詢；每圈 sleep 150ms | 4400 疑似等演出，改等 mode 變 talk |
| playthrough revive / 讀檔 | sleep 1700ms / 900ms | 改等按鈕可見／settle 條件（settle 已有輪詢，sleep 可刪） |
| playthrough travel / npc | sleep 120ms / 80ms | 多半是保險，改等 zone／where 條件 |
| browser.mjs fresh() | 迴圈每圈 250ms + 結尾 700ms | 改等 mode === 'play'；700ms 疑似等資產，查清再動 |
| browser.mjs goto() / talk() | 700ms / 每句 150ms | 同上，改等條件 |
| shoot.mjs 各場景 | wait 500–2600ms 多處 | 截圖工具等淡入／鏡頭到位，部分是真的要等畫面，逐項判 |

估計全清完省幾十秒（🔍）。值得做，因為它同時降低 flaky（固定 sleep
在慢機器上不夠、在快機器上浪費），但不要期待它解決 12–23 分鐘。

### 4. 搶資源 — 我們的主瓶頸，截圖案例沒有這一項

- ✅ 無 GPU 時 browser.mjs 強制 swiftshader；村口約 156 萬三角面
  （V3 報告），軟體算圖吃滿 CPU。此時任何並行都是搶資源。
- ✅ 已有的緩解：layout / play 用 tier=low、manual 固定步長、
  play 步進不 render（`step(dt, k, false)`），截圖才 render。
- 還能做的：layout 檢查期間完全停掉 3D render loop（它只讀 DOM
  幾何，卻要等雙 rAF 讓畫面穩定；rAF 在 swiftshader 下被算圖拖慢
  🔍）。若能證明停 render 不改變 DOM 排版結果，這是 layout 最大一刀。
- worker 數、viewport 大小、tier 都應以實測封頂，不要用「開 8 路」
  的經驗值。

### 5. 看機器臉色（計時敏感、flaky）— 已有前科

- ✅ V4 報告：直式 play 首跑棋翁對話選項 tap 超時、重跑通過——正是
  截圖說的「計時題」。目前 page 預設 timeout 240 秒、tap 8 秒、
  vitest testTimeout 30 秒（註解明說慢機器會超過預設 5 秒）。
- 做法照截圖：計時敏感步驟可重量（retry），但只 retry 已知計時類
  失敗並記錄次數；邏輯失敗（任務狀態、重播不一致、按了沒反應）
  不許 retry 洗掉。retry 次數要進報告，否則 flaky 會被藏起來。

### 6. 用太貴的方法 — layout 與 play 各一處

- **layout**：1,880 組每組一次 `page.evaluate` 往返，頁內 audit
  對文字行與按鈕做 O(n²) 兩兩比對、大量 getComputedStyle /
  getBoundingClientRect（強制 reflow）。便宜化方向：同一視窗下
  把多個畫面排進一次 evaluate 批次跑（減少往返與重複 idle()）、
  audit 先用粗篩（包圍盒不相交跳過細比）、只在失敗時截圖
  （目前 --pics 才截圖，已是如此 ✅）。
- **play**：go / combat / use 迴圈每步多次 evaluate（state、nav、
  fight 各一次），一趟通關數千次往返。便宜化方向：把唯讀判斷
  （state + nav + fight）併成一次 evaluate 回傳；遠距離已用
  step(4) 快轉，安全路段可再加大步長。紅線不變：輸入必須走真實
  鍵盤／觸控事件（這是 play 的驗證價值），只能合併「讀」，不能
  把「按」搬進頁內假造。
- **check**：vitest 本身已並行跑測試檔；慢的若是鏡頭逐機位測試，
  那是 CPU 活，同第 4 項處理。

## 同類全部列成表（做了／不做／還沒做）

| 工具 | 假排隊 | 重複準備 | 空等 | 搶資源 | 計時 flaky | 太貴的方法 |
|---|---|---|---|---|---|---|
| layout | 已做 2 路；再分片還沒做（等 CPU 實測） | 與其他工具共用 dist/serve：還沒做 | 無固定 sleep ✅ | 停 3D render：還沒做，先驗證不影響 DOM | 低 | 批次 evaluate、audit 粗篩：還沒做 |
| play | 四種操作並行：還沒做（同機受 CPU 限；CI matrix 可行） | 同上 | 上表逐項改等條件：還沒做 | 步長自適應：部分已做（遠 step 4） | tap 超時 retry + 記錄：還沒做 | 合併唯讀 evaluate：還沒做 |
| shoot / camera / walls | 場景串行；可分片，還沒做 | 每組 fresh() 重開局：還沒做 | wait 500–2600ms 逐項判：還沒做 | 截圖必須 render，不做停算圖 | 中 | — |
| perf | 不做並行（量測工具，並行污染數字） | — | networkidle 等待是量測本身，不刪 | 不做 | 數字看機器，報告須註明 GPU 有無 | — |
| check / CI | typecheck 與 test 可並行：還沒做 | tsc 跑兩次：還沒做，先修這個 | 無 | vitest 已並行 | testTimeout 30s 已放寬 ✅ | — |

## 驗證方法（改之前先量，改之後同機 A/B）

1. **先剖面**：layout / play 各加階段計時（載入、fresh、每組 audit、
   rAF 等待、evaluate 往返次數與總時、render 時數），在無 GPU
   機器跑一次，確認大頭在哪，不憑感覺下刀。
2. **同機 A/B**：同一 commit、同一台機器，比 worker 1 / 2 / 4、
   停 render 開／關、批次 evaluate 前／後。跨機器數字（如 GPU 機
   64 秒 vs 無 GPU 12 分鐘）只能說明機器差異，不能當加速證據——
   截圖案例特意標「同一台 E5」，就是這個道理。
3. **結果不變**：layout 仍 1,880 組 0 問題（或問題清單逐項相同）、
   play 仍通關且命令重播筆數一致、按了沒反應 0、動作當下現編
   著色器 0。加速改動若改變驗證語意（如停 render 影響排版），
   要先證明等價，證明不了就不做。
4. **flaky 計數**：retry 啟用後，報告寫明重跑次數與原因；連續
   多輪 retry 率上升視為退化，不許用 retry 掩蓋。

## 優先序建議

- P0（便宜、確定）：check 的 tsc 去重；一輪驗收共用 dist + serve；
  有 GPU 的機器跑 layout / play 時用 GPU=1（已有開關 ✅）。
- P1（要先剖面）：layout 停 render + 批次 evaluate；play 合併唯讀
  evaluate + 空等改等條件。
- P2（要基礎設施）：CI matrix 把四種 play 與 layout 分片到多 runner；
  worker 數參數化並以實測封頂。
- 不做：無 GPU 同機盲開 8 路；用 retry 洗邏輯失敗；為了快刪減
  視窗／畫面覆蓋（1,880 組是驗證價值本身）；perf 工具並行。
