# 《借潮》獨立短篇與內容包範例

晏回守的水閘只剩一齒。開閘，海潮能把擱淺的船托過礁，鹽水也會漫進田。落閘，十二個人能攀上甚麼？船上有一隻少了尾指的手。

從 `games/wangyun-village` 執行，需安裝本專案套件。使用 Node 22.12 以上版本。

```sh
npm run preview:harbor
# 在瀏覽器打開 http://127.0.0.1:4196/ ，終端按 Ctrl+C 結束
npm run test:harbor
# 選用 Playwright 或 playwright-core 與 Chromium，最後一個參數為截圖目錄
node --experimental-strip-types tools/harbor.mjs --check shots/harbor
```

| 斷纜礁迎戰 | 七尺渡抉擇 |
| --- | --- |
| [![斷鏈獒、行囊與招式](img/review/harbor-fight.png)](img/review/harbor-fight.png) | [![兩條支線都完成後的選擇](img/review/harbor-gate.png)](img/review/harbor-gate.png) |

## 玩法與隔離

- 點地點前往，點人物交談，按「繼續」逐句翻頁。行囊上方列出已接任務。戰鬥每次輸入推進 60 幀，倒下或勝出可提早結束。思考時暫停。
- 在探索畫面或終卷使用「存檔」「讀檔」。重新整理會起新局，需按「讀檔」取回進度。單一存檔槽在固定來源的 `localStorage`，鍵為 `short-rpg:harbor`。確認落閘後當局不能改選，仍可讀取事前保存的檔案。更換瀏覽器、來源或清除網站資料會影響存檔。
- [試玩工具](../tools/harbor.mjs)指定 [harbor](../tests/fixtures/harbor/) 為唯一資料根。使用同一個 `yamlData`、Zod、`assemble`、引用與世界驗證。建置採獨立 Vite 設定、臨時目錄和本機服務，結束清理該次建置，不寫正式 dist。自動測試另用臨時連接埠與獨立瀏覽器環境。
- 本篇使用新寫的 SVG 船景、現有紙紋與裝置字型。NPC 借用 zaopo、wang、farmer 模型 ID 供編譯檢查，犬沿用 wolf，木樁沿用 dummy 類別。沒有畫出 3D 人物、套用動作或播放聲音。兩張圖使用既有 arena 地形計算碰撞，場景探索採地點選單，手動行走、3D 鏡頭、人物辨識、配音和真機手感未驗證。

## 改成自己的短篇

1. 另複製 [harbor](../tests/fixtures/harbor/) 到同層新目錄。複製 [試玩工具](../tools/harbor.mjs)，把 root 和固定預覽埠改成新值。同步重寫工具的 `check()` 點按路線、存檔鍵斷言和 [測試](../tests/harbor.test.ts)。
2. 先改 [bindings.json](../tests/fixtures/harbor/bindings.json) 的 `start`。例如 `{"id":"newbook","name":"季沉舟","zone":"quay","spawn":"jetty","hand":"hook","skill":"undertow"}`。作品 ID 必須唯一且穩定，同一作品改規則用 revision 與 migrations。舊版望雲村沒有 start，保留原初始狀態。
3. [兩張地圖](../tests/fixtures/harbor/zones/) 使用成對 portal，位置寫成 `quay__gate`。變更人物時核對 [NPC](../tests/fixtures/harbor/npcs.yaml)、模型與對話。商店由厲七娘的 `signal: shop` 開啟，數量與售價分別查 [商店](../tests/fixtures/harbor/shops.yaml)、[道具](../tests/fixtures/harbor/items.yaml)。主角起始兩份補藥固定使用 herb，復活也會補藥。
4. [任務](../tests/fixtures/harbor/quests.yaml)記錄讀者看到的目標。[事件](../tests/fixtures/harbor/events.yaml)在拾牌、接令、訪人和擊退犬隻後檢查相同條件。每個[選項](../tests/fixtures/harbor/dialogues/warden.yaml)附節點內穩定 ID。抉擇同時檢查進入條件與選項條件，事件只結算一次。終局關閉尚未完成的委託，保留已完成支線對[尾聲](../tests/fixtures/harbor/endings.yaml)的影響。
5. [閱讀介面](../tests/fixtures/harbor/main.ts)以唯一主線終態 ID 查找同名結局。這個小樣每圖同時只需一個交戰對象。訓練綁定仍必填，本例讓放筏支線真的使用重斬命中事件。若取消訓練、增加多敵選擇、改成自由行走或中途存戰鬥畫面，需另改相應程式與測試。

## 實驗結論與成本

在 [792364e 的初始狀態](https://github.com/ccc333bbb/game-dev-lab/blob/792364e/games/wangyun-village/src/sim/state.ts) 啟動本篇，預設位置指向不存在的 village，身上有四件未定義裝備與 liuguang。舊驗證器以資料根的相鄰目錄找 GLB，在 tests 內會找錯位置。兩個同 rules 數值的作品也無法單靠版本辨別。這三件事分別由可選 start、明確素材目錄、存檔與重播驗證作品 ID 處理。

本篇有 15 個內容檔（14 YAML、1 JSON）、兩個閱讀介面檔，另有試玩工具和測試。無新增相依。共用模擬提供角色數值、對話、時段位置、購物、碰撞、戰鬥、效果、結局信號與存讀。若要複製同型短篇，主要工作在改資料與重錄路線。正式 3D 入口仍有望雲村專有開場、場景與 UI，不能直接把資料根換成本篇。

- **邏輯 12/12**。四種蒐證方式（先取牌、後取牌、僅問證人、兩者皆有且最後接令）各跑兩個結局。拒絕後再接、重新排序選項、途中 JSON 往返、敵人不重生、互斥與無法回頭均有斷言。另測同規則版本 2 的兩款遊戲雙向拒讀和拒重播、起始資料異常、缺貨、先取浮子再接案、輕擊無效、斷樁與重複領獎。另在擊倒守獒、尚未接令時升版改敵種，要求擊倒數與證人都保留且仍可開閘，漏填敵種遷移須拒讀。
- **Chrome 直式 390 × 844**。真實點按介面，先拒接、取牌、買梅湯、受託，渡礁戰鬥。初次腳本預計兩招打完，實跑第二招被中途截斷，晏回受傷 23。保留戰鬥參數，腳本驗受傷後再出逆捲潮。完成兩條支線，接閘令，存檔重載，落閘見五雙筷子，再讀檔開閘見紅浮子。檢查只有本篇的儲存鍵與零頁面錯誤。這一趟透過 UI 驗證兩個分歧，其他順序只跑邏輯。真人對抉擇代價的理解待測。
