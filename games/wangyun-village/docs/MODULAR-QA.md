# 望雲村｜第二輪底層重構驗收

> 以下為第二輪驗收。第三輪改用完整來源重編[換角、刪角與改圖](WORLD-REVIEW.md)，並加入[獨立短篇](HARBOR.md)和[舊版對照](STRESS-TEST-REPORT.md)。

2027-01-02 · 基準 [4984a8e](https://github.com/fallrising/game-dev-lab/commit/4984a8ea7c9d3d89fcea06f672411ffa8a81491b) · [程式與測試 bbada0e](https://github.com/fallrising/game-dev-lab/commit/bbada0ee46ed51d854f7131fd7bf8aba05df117e) · [設計決議](MODULAR-RPG.md)

**隔離結果**　正式版仍是老鐵與阿錘。針線鋪只出現在測試用 GameData 副本及臨時建置。正式 data 目錄只新增 bindings.json，原有 YAML 與 public 資產沒有修改。未改正式故事、命名與任務數值。

## 同機位對照

兩張圖均由瀏覽器進入 smithy，遊戲時間 12:45，主角放在 (0, 2.8)，面向 π，畫面 1060 × 680。兩次啟動後的提示淡出時機稍有不同。這是實際遊戲畫面，沒有後製替換角色。

| 原版 | 獨立測試版 |
|---|---|
| [![老鐵與阿錘，爐、砧和兵器架](img/modules/original.png)](img/modules/original.png) | [![左側裘三娘在織機工作，右側七斤與阿雁](img/modules/tailor.png)](img/modules/tailor.png) |

[夜間互動截圖](img/modules/tailor-night.png) 顯示阿雁的交談提示。瀏覽器分別核對三人進場、套用的模型、動作及對話模式。測試直接呼叫遊戲的對話入口，非完整手動遊玩。

造型借用 girl、douzi、shiliu。名字、親屬關係、對話、旗標和角色 ID 獨立。使用已有的織布動作與聲音觸發，沒有製作新臉、新服裝、針線動作、配音或配樂。新台詞採字幕，沒有把既有角色的錄音當成測試台詞。未做真機外放、效能和手感驗收。

## 驗證紀錄

環境為 macOS、Node 22.24.0、Chrome、Playwright Core。瀏覽器驗收使用 GPU=1。命令從 games/wangyun-village 執行。

| 驗收 | 結果 |
|---|---|
| npm run check | 型別、35 個測試檔、356 項測試及正式建置通過。原 341 項保留，新增 15 項 |
| npm run story:check | 19 名 NPC、9 個任務、21 個事件、561 個直接引用目標 |
| npm run test:tailor | 15 項通過，已算入上述總數 |
| npm run story:routes | 正式版 19 條紀錄，41/41 階段。獨立版 20 條紀錄，44/44 階段。兩版均觸發晴、守、同守，重播一致 |
| npm run preview:tailor | 原屋兩人、針線鋪三人均可見，三名新角色均可開對話。兩次建置的瀏覽器監測沒有報錯 |
| npm run play -- --sides | 鍵盤含試劍、茶、石匠村支線，晴，10 戰，零倒下，存讀一致，491 筆重播一致 |
| npm run play -- --portrait | 直式觸控，晴，9 戰，零倒下，存讀一致，397 筆重播一致 |
| npm run layout | 1,880 種畫面，0 個問題 |
| 舊檔與聲線 | 108 個合成舊檔檢查點全過。19 人的聲線、語速及音高與舊配音腳本相同，原有語音清單 413 句 |

兩次瀏覽器通關均為正式版，進入動作時即時編譯著色器為零。戰鬥場數與命令筆數是本次路線的觀察值，不作為每趟固定值。所有階段的覆蓋以指令和對話路線判定，使用模擬的戰鬥結果，不宣稱已走遍所有地圖、時辰與選項排列。

### 獨立測試驗收點

- [換角與遷移測試](../tests/foundation.test.ts) 覆蓋拒接、兩種詢問次序各搭配提前詢問 0、1、2 人、途中存讀、重複交談。六條順序都能確認收養關係，三文獎勵只發一次。
- 白天、雨時與夜間檢查屋內工作點和連通性，並檢查鐵匠與裁縫不共用路徑快取。織機聲測試採動作相位越界時刻。初測取樣在發聲點前得到空值，改以跨過接觸點的時間窗驗證，未動正式音效。
- 在測試副本驗證阿錘開店、買鐵石、淬鍊與試劍兩種獎勵。另把教學的第一招換成普通輕擊，真的擊中木人兩次，任務事件僅記一次。原設定仍為第四段連斬。
- 失敗案例涵蓋缺模型、動作、房型、戰鬥事件、監護人循環、損毀存檔、降版、缺少遷移步驟與任務撞名。故意拿掉主線路線後，覆蓋檢查能指出 main:complete 不可證實。
- 版本 2 轉測試版本 3，屋內角色安全落在新屋門口，見面紀錄移交，保留舊輸入檔。新快照後的命令另起重播鏈。這是合成存檔試驗，不使用玩家個人存檔。

## 重現與審查

```sh
npm run check
npm run story:check
npm run story:routes
npm run test:tailor
# 需要本機 Playwright 或 playwright-core，CHROMIUM 可指定可執行檔路徑
GPU=1 npm run preview:tailor -- shots/tailor
GPU=1 npm run play -- --sides
GPU=1 npm run play -- --portrait
GPU=1 npm run layout
```

以 [4984a8e](https://github.com/fallrising/game-dev-lab/tree/4984a8ea7c9d3d89fcea06f672411ffa8a81491b/games/wangyun-village) 版本的 loadGameData('data') 匯出 JSON（不加換行）作 BASE_JSON，以下檢查新版本移除新增的設定欄位後與舊版完全相同。本次兩邊皆為 214405 bytes。另依[設計文件末節](MODULAR-RPG.md)的 108 點腳本，把 git archive 的版本替換成 4984a8e 即可重跑。

```sh
node --experimental-strip-types --input-type=module <<'JS'
import { loadGameData } from './tools/yaml-data.ts'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const {bindings, ...original} = loadGameData('data')
assert.equal(bindings.revision, 2)
assert.equal(JSON.stringify(original), readFileSync(process.env.BASE_JSON,'utf8'))
JS
```

最後在正式 dist 查找裘三娘、七斤、阿雁、三娘針線鋪、family_review、ev_family，本次無命中。檢查方式與原始碼邊界搭配使用，不單靠字串搜尋判定隔離。
