# 換角、改線、改圖及獨立短篇的驗收

2027-01-02。原版測試全綠的情況下仍找到讀檔黑幕、漏發整點、可反覆領經驗、斷勤與刪圖後的舊引用。**建議保留共用模擬。第二款遊戲可以先做可玩的獨立短篇，完整 3D 換世界仍有工程成本。** 依據見[審計](ARCHITECTURE-AUDIT.md)和[三案比較](ARCHITECTURE-DECISIONS.md)。

## 同機基準及結果

[未修改上游 792364e](evidence/review/before.txt) 與 [最終程式 944d5ed](evidence/review/after.txt) 是兩次分開的建置。後者由 `git archive` 匯出遊戲及 framework/assets-manifest.csv，再 `npm ci --offline --no-audit --no-fund`。之後只改文件與證據。環境為 macOS arm64、Node 24.22.3、Playwright 1.66.1、Chrome 159.0.8154.113 headless，`GPU=1` 不強制軟體繪圖。另以 Node 22.16.0 乾淨匯出執行 `npm run check`，451 項通過。日誌移除本機絕對路徑，執行結果附在上方連結。

| 在遊戲目錄執行 | 792364e | 944d5ed |
|---|---|---|
| `npm run check` | 型別、36 檔 369 項、正式建置通過 | 型別、41 檔 451 項、正式建置通過 |
| `npm run layout` | 1,880 組，0 問題，51.4 秒 | 1,880 組，0 問題，52.4 秒 |
| `npm run play -- --sides` | broken，11 戰 1 敗，533 筆重播一致 | broken，11 戰 0 敗，460 筆一致 |
| `npm run play -- --portrait` | broken，9 戰 0 敗，397 筆重播一致 | broken，9 戰 0 敗，395 筆一致 |
| `npm run story:check` | 19 人 9 任務 21 事件，561 個引用目標 | 人物、任務、事件相同，710 個引用目標 |
| `npm run story:routes` | 原版 19 條覆蓋 41/41，原裁縫 20 條覆蓋 44/44 | 兩版全階段都有重播見證，皆含 broken、guard、oath |
| `npm run test:tailor` | 15 項通過 | 15 項通過 |
| `npx vitest run tests/coffin.test.ts` | 12 項通過 | 12 項通過 |

通關腳本走鍵盤與觸控事件，讀遊戲狀態選路並以固定步長快轉。兩次各自檢查存讀與重播。新局種子、交戰與走位會變，不能把單次戰鬥數差異解讀成平衡改變。下面的同種子對照另外驗證行為。路線測試只保證所列路線可走，不窮舉所有時間、操作與結局。單獨重跑的測試不重複加到 451。

**原有測試訂正**　[render-data](../tests/render-data.test.ts) 將村民鍵、結局角色鍵直接拼成 GLB 檔名，與 Director 實際按 actors.model 取檔不符。改查綁定模型，敵種檢查保留。標題從固定 hero、fubo、innkeeper 改為主角加鏡位目標附近兩人，本版是 hero、girl、smith。首次載入預算同時計入實際名單與舊名單，仍須低於 25 MB。原測試未刪。入口 JS gzip 從 98.26 增到 99.88 kB，這只是單個程式區塊。

## 六個壓測

| 情境與實作 | 結果與限制 |
|---|---|
| A [衛記衣鋪](WORLD-REVIEW.md) | 移除老鐵，衛飛絮、兩名養子女有關係、證詞、三段作息、避雨和新店。家人支線只付一次。阿錘承接舊店與淬鍊。Chrome 看見三個 66 骨骼角色。借用原模型和服裝，缺 31 句新語音，動作未全貼合 |
| B [刪除許掌櫃](../tests/world-review.test.ts) | 柳遲接帳、福伯接茶。三種交茶 × 三結局 9/9，另驗一人離場導致零目標及代管修復。結局走邏輯命令，瀏覽器驗交談入口與無舊模型請求 |
| C [調換原主線](../tests/fixtures/crossroads.ts) | 刪 ask，夜橋提前，插入 inquire 和 verdict。兩組人證各可正反序，水牌可早晚取得，拒接再談，具名與代守限制不同終局。16/16 路線，另驗舊 ask 遷移和連敗，共 [18 項](../tests/crossroads.test.ts)。在資料副本改主線，模擬轉區與勝負，未在 3D 從頭通關此變體 |
| D [雙向新門與場景](WORLD-REVIEW.md) | 移除 smithy 室內，新增 stitch 與織機碰撞、村外雨棚和返程，目標隨 NPC 變換，舊檔落在新門檻。驗路線、鏡位、按鍵、進出、存讀。A/B/D 共用 20 項測試。三項合計來源新增 8、修改 13、移除 3 檔，不能當作每次換人的固定成本 |
| E [借潮](HARBOR.md) | 晏回、三名新 NPC、七尺渡和斷纜礁、一主兩支、一店、實際 Battle、雙結局和跨重載存讀。12 項邏輯和一次直式 Chrome 操作，另驗跨作品拒讀。獨立 YAML 與介面，共用碰撞地形，以地點按鈕探索，沒有 3D 行走或新聲音 |
| F [規模](../tools/review-scale.mjs)與[異常](../tests/review.test.ts) | 五個臨時模組各加 20 人、20 任務、200 節點、200 事件。另測撞名、循環、缺件、壞檔、舊檔與跨作品。完整數據見下表 |

C 的多條蒐證路線會檢查同一組條件，最後一件證據到手才給 7 文。再問同一人不增次數，不能再撿、重領或改選。另一個測試讓真正的 Battle 在橋上不輸入，連敗五次並逐次選免費重試。**正式版每次得 25 經驗，達第 3 重餘 5。** 隔離版把獎勵移到一次性監聽器，仍可重試，最後第 1 重餘 25。若要當陪練需訂明上限與提示。本輪只改測試包，未調正式平衡。

### 故障注入及存讀

- 相同 [13 個設定錯誤](../tools/review-probes.mjs)從[只擋缺模型](evidence/review/before-probes.json)到[13 個都拒絕](evidence/review/after-probes.json)。包括零速度、非法時間、斷路、假門、卡出生、拾取撞名、敵種、技能、已刪任務、顯式與隱式自環、變數域和缺模型。另以獨立素材目錄查缺 GLB、human.anim、icons.webp 和一條語音，原有模組及監護人循環測試繼續執行。`--media` 是原版非空檔案檢查，不能保證檔案可解碼或風格一致。
- 05:40 等一小時，整點獎勵原為 20 文未變，現在 21 文。原版沒有整點監聽器。反轉無 ID 的 tea_offer，原本還有一筆錯誤日誌且重播失敗，現在保留已接茶的快照並清空錯鏈。另驗同版刪圖拒讀、跨兩版不必保留中繼地圖。
- [同種子對照](evidence/review/after-saves.json)直接匯入上游舊程式。`JSON.stringify(GameData)` 全文相同，216,251 bytes。試劍 6 種順序 × 2 個獎勵 × 9 條命令 = 108 個檢查點，逐點對照全部信號、存檔、重播和讀取。未用私人存檔，未覆蓋所有歷史發行版。
- [壞檔](../tests/save-review.test.ts)包括重算過雜湊的非法庫存、裝備、坐標、世界引用，破損 JSON、未支援版本及日誌分歧。新增拒讀後在 36cbc58 的標題續行測到黑幕透明度 1、標題數 0。修復後首次抽樣在 CSS 最後一幀讀到 1.48e-8，改等實際動畫完成，維持精確等於零的斷言。[Chrome 測試](../tools/review-recovery.mjs)驗到 0、標題數 1，可另開手動槽，模擬進入敗北選單後也可復甦。舊槽在失敗當下未被改寫。
- 《借潮》升版時改了敵種但沿用出生點，遷移和重播都通過，證人卻不再出現。現在未映射會拒讀，填完 `enemyKinds` 並驗到開閘。詳見[遷移手冊](CONTENT-MIGRATION.md)。

### 規模與代價

完成功能修改後循序重跑[舊版](evidence/review/before-paired.json)、[新版](evidence/review/after-scale.json)。另保留[最初基準](evidence/review/before-scale.json)，放大組載入 149.393 ms。下表使用最後一組同機對照。

| 每組獨立量測 | 原村舊版 | 原村新版 | 放大舊版 | 放大新版 |
|---|---:|---:|---:|---:|
| NPC／任務／節點／事件 | 19／9／264／21 | 19／9／264／21 | 119／109／1264／1021 | 119／109／1264／1021 |
| 載入含驗證 ms | 56.600 | 162.870 | 142.969 | 251.981 |
| 單跑引用驗證 ms | 0.496 | 0.644 | 1.579 | 2.124 |
| 1,000 次 Story.fire ms | 0.054 | 0.051 | 18.176 | 18.736 |
| 1,000 次完整派送 ms | 8.673 | 8.790 | 27.641 | 28.631 |
| heap MiB | 18.246 | 20.419 | 20.434 | 21.643 |

兩組共用的程序峰值 RSS 從 294.125 增至 309.313 MiB。放大後每次完整派送約 0.029 ms。原村多出的 106 ms 大部分來自建置期的[地形與路網檢查](WORLD-REVIEW.md)，其單獨量測約 94 ms。瀏覽器執行時載入預編譯結果。

單機 Node，先預熱再取 7 次牆鐘中位數。載入含讀檔、解析、Zod、組裝及所有建置檢查。反查時間為另跑 storyLinks，已包含在載入內。合成記錄以 YAML 可讀的 JSON 表示，人物共用一套原版模型和作息。原版無 batch 監聽器，反映空呼叫開銷。放大後每次發給 100 個監聽器，每輪有斷言確認累計 100,000 次巢狀條件成立。完整派送另含回滾副本與日誌。heap 是明示 GC 後的程序總用量，RSS 是兩組測量共用程序峰值。快取、系統負載會影響結果，不能外推到手機、百人同屏或 GPU 記憶體。

[讀檔](evidence/review/after-saves.json)以 500 筆和 4,000 筆測量，分別從 0.271 增到 4.546 ms、2.092 增到 35.351 ms。 同版讀檔新增逐指令核對，長日誌已有可見的同步成本。這裡只測 time 命令，正式戰鬥與大背包應另量。若真機卡頓，優先在淡出期間分批核對。

## 重現

需 Node ≥22.12、遊戲套件和本機既有 Playwright/Chromium。必要時設 `CHROMIUM` 為可執行檔，`NODE_PATH` 指既有安裝位置。先執行表中命令。基準需含上游提交物件，以下從遊戲目錄用獨立目錄重演，兩版共用未改動的 public 和套件。

```sh
prev=$(mktemp -d)
git archive 792364e data src tools tests/fixtures package.json | tar -x -C "$prev"
ln -s "$PWD/node_modules" "$prev/node_modules"
ln -s "$PWD/public" "$prev/public"
cp tools/review-probes.mjs tools/review-scale.mjs "$prev/tools/"
(cd "$prev" && node --experimental-strip-types tools/review-probes.mjs)
(cd "$prev" && node --expose-gc --experimental-strip-types tools/review-scale.mjs)
npm run review:probes
npm run review:scale
node --experimental-strip-types tools/review-saves.mjs "$prev"
npm run story:check -- --media
npm run test:harbor
export GPU=1
node tools/review-recovery.mjs
node --experimental-strip-types tools/world-review.mjs shots/world
node --experimental-strip-types tools/harbor.mjs --check shots/harbor
node tools/audio-live.mjs
```

## 能驗到哪裡

1. **程式邏輯通過**。451 項含新增 82 項。另執行[巡夜人範本](CONTENT-AUTHORING.md)、[960 次劇情交叉試驗](STORY-REVIEW.md)及上述探針。
2. **實際瀏覽器通過所列路線**。正式版從標題走兩趟到斷劍，另驗壞檔。衣鋪版有擺位，短篇走介面。音訊圖可測風聲、獨奏、重劈、台詞與靜音。
3. **畫面和素材部分驗證**。檢查版面、原版 413 句語音檔與模型動作資源，抽看[衣鋪與客棧](WORLD-REVIEW.md)、[戰鬥與閘門](HARBOR.md)。未做完整逐像素比對。正式 data、public、lockfile 對基準無差異。正式建置 JS 可找到望雲村，抽查衛飛絮、七尺渡、晏回、第十三口棺、weigh_tide、first_defeat 等字串未命中。另驗測試 YAML 不觸發原版開發頁重載。
4. **真機效能、操作手感及聽感未驗證**。自動快轉與音訊振幅不可替代。
5. **真人劇情理解度未驗證**。試讀的狀態與結局可重播，玩家能否自行推理仍待盲測。
