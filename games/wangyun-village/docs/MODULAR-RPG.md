# 望雲村｜RPG 內容模組與行為保留設計

2027-01-02 · 設計決議 001 · [基準 7bbbaf3](https://github.com/ccc333bbb/game-dev-lab/tree/7bbbaf3b9134b11e7145ed85da7074042be03fe9/games/wangyun-village) · [下一階段劇本提案](STORY-REBUILD.md)

## 決定與界線

保留 TypeScript、Three.js、YAML、Zod、既有命令日誌及靜態站部署。將經常一起改動的任務、NPC、商店、事件放進同一個可審查的目錄。建置時組成原有 GameData，遊戲只載入一份資料。這次不改地名、台詞、數值、鏡頭、語音或存檔格式。尚未合併的試玩修補 PR #11 另行審查。

可單獨編輯的模組仍有跨包引用。移除模組要處理所有引用，不能任意熱拔。既有任務是由條件、效果與事件共同驅動，強行改成單一路徑的 next 清單會遺失例如三種攻擊任意次序完成的語義。

### 從現成工具取用的做法

| 參考 | 採用的判準 | 在本作的落點 |
|---|---|---|
| [RPG Maker MZ Traits](https://rpgmakerofficial.com/product/MZ_help-en/01_08_15.html) | 角色、職業與裝備能各自提供特性 | 職業、對外稱呼與服務分開設計。淬鍊入口由對話信號提供，商店另有 keeper。未來移交能力時各自驗收 |
| [Godot Resources](https://docs.godotengine.org/en/stable/tutorials/scripting/resources.html) | 資料可重用，由使用者執行行為 | 唯讀定義與每局可變狀態分開。多個 GameCore 不分享 fired、持有物或劇情進度 |
| [Solarus Map API](https://docs.solarus-games.org/lua-api/map/) | 地圖擁有場景實體及生命週期事件 | 保留區域、出生點、出入口與進圖事件的界線。跨圖故事使用 ID 連結，渲染器不持有存檔進度 |

僅參考公開設計。沒有引入外部引擎、腳本、專案素材或新執行期依賴。現階段同時維護第二套圖形編輯器會產生兩份真相，先以文字檔和可重現的查詢做 review。

## 已落地的流程

```mermaid
flowchart LR
  Y[根資料與排序模組] --> Z[逐檔 Zod]
  Z --> M[組裝並拒絕重複 ID]
  M --> R[跨檔引用檢查]
  R --> D[GameData]
  D --> S[Story 事件索引]
  C[玩家命令] --> G[GameCore.dispatch]
  G --> S
  S --> E[DSL 條件與效果]
  E -->|同步觸發| S
  E --> V[當局狀態與表現信號]
```

| 責任 | 唯一入口 | 修改合約 |
|---|---|---|
| 形狀與條件語彙 | [schema.ts](../src/data/schema.ts) | 擴充條件時同步更新 DSL、引用器和測試 |
| 組裝 | [yaml-data.ts](../tools/yaml-data.ts)、[modules.ts](../tools/modules.ts) | 根檔先載入，再按目錄名字典序組裝。NPC、任務、商店按各類 ID 唯一，事件按 id 唯一，同 on 可多個 |
| 引用 | [story-links.ts](../tools/story-links.ts) | 建置與測試載入時檢查，訊息採來源欄位及目標 ID |
| 事件 | [story.ts](../src/sim/story.ts) | 依 on 建索引，宣告順序執行。保留原本未按 priority 重排的行為。每個條件在輪到時才判斷，once 先記後執行 |
| 原子性 | [core.ts](../src/sim/core.ts) | 命令失敗由核心回滾。Story 每次接收當下 state，避免重播或回滾後持有舊物件。巢狀深度超過 8 即失敗 |

### 檔案如何放

- [data 根目錄](../data)保留開場、主線任務、茶與藥、前五名居民及基礎商店。四個根檔仍是必備入口，空表用 `{}`，空事件用 `[]`。
- [10_forge](../data/modules/10_forge) 包含老鐵、阿錘、試劍、鋪子與四個試劍事件。
- [20_valley](../data/modules/20_valley) 收納後段村民、橋與山道、劍塚事件及紙鳶、棋局、石榴支線。
- [30_mason](../data/modules/30_mason) 收納石匠村兩位居民、灶與石獅任務及返鄉事件。石敢本人留在 20，石敢返鄉效果在 30。這條跨包關係是刻意保留的。
- 新目錄形如 `data/modules/40_case/`。可選檔名為 npcs.yaml、quests.yaml、events.yaml、shops.yaml。禁止同 ID 覆寫，也不要跨 YAML 檔引用錨點。目錄順序影響事件與列舉，移動後須再比對。
- 對話仍按檔名放 [dialogues](../data/dialogues)，地圖按區域放 [zones](../data/zones)。道具、結局、招式、人物模型及配音保留既有管線。新增檔案後重啟開發服務，避免依賴尚未註冊的檔案監看。

## 修改前先查依賴

在 games/wangyun-village 以 Node 22.12 以上執行。以下查詢回傳直接引用，沒有命中時不代表可以安全刪除。

```sh
npm run story:check
npm run story:check -- npc:achui
npm run story:check -- dialogue:smith
npm run story:check -- quest:trial
npm run story:check -- stage:trial:report
npm run story:check -- signal:refine
rg -n 'smith|achui|trial|鐵匠|阿錘|淬鍊' src tools data tests docs
```

已覆蓋任務階段讀寫（僅讀取允許 inactive）、巢狀條件、對話入口和跳轉、賭局雙分支、NPC 作息位置、地圖目標、商店、結局演員、部分道具及事件引用。反向索引只列使用處。NPC 自己的台詞需另查 dialogue 與檔內內容。無法證明觸發條件必然可達，也不解析自由文字、動態拼接、模型骨架、音色、動畫或光照。既有 tests/data.test.ts 繼續檢查其他 DSL 與資料規則。

| 操作 | 需要一起處理 | 驗收 |
|---|---|---|
| 改顯示名 | 保留 ID，搜尋 giver、speaker、提示、招牌、旁白、配音及圖片 | 新名可見，舊名只出現在刻意保留的別名與歷史文件 |
| 插入階段 | 新增 stages 定義、進入效果、離開條件、地圖目標與中途讀檔 | 從所有前驅抵達，重複交談不重送，先拿證物也能推進 |
| 替換或刪除 | 查所有讀寫、事件觸發字串、教學與自動通關。先補替代路徑，再刪舊節點 | 舊存檔有明確落點，無死路、無重領或跳過關鍵選擇 |
| 新地點 | 先評估既有查看點。新增區域要雙向 portal、spawn、碰撞、音景與導航 | 去回均可、失敗能復歸、直式可讀。新區域種類另改 schema 與渲染 |

## 壓力案例：把鐵匠鋪換成裁縫鋪

1. 先查 achui、smith、smithy、trial、signal:refine。阿錘是店主和交差點，老鐵還提供淬鍊、舊劍來歷與頭目提示。不能只刪老鐵的對話。
2. 職業變動但仍是同一人時保留人物 ID。完全不同的人建立新 ID，另列舊存檔對應。裁縫與兩個孩子各自有作息、雨天位置、對話與可見條件。飛賊身分揭穿由旗標驅動，避免重複生成同一人。
3. 先決定兵器成長、木人教學、鐵礦及試劍獎勵的新去處。核對 battle.ts 的 trial 判定、ui/ui.ts、guide.ts、結局與經濟測試。別把武器升級悄悄改成只顯示文字的服務。
4. 分開送審人物與店面。檢查 face.ts、角色生成工具、工作動畫、voice.py、語音清單、rooms.ts、house.ts、招牌、碰撞、環境聲與配樂觸發。保留既有音樂的段落也應記錄理由。
5. 測試白天、雨夜、認親前後、拒絕調查、提前拾物、讀檔、結局。附同機位截圖和音訊抽聽。此次未替換美術或角色。

## 存檔與後續工作

本次不變更 SAVE_VERSION、命令或既有 ID。故事重建若刪除階段、移動對話選項序號或改變效果，快照能讀並不保證舊命令日誌能重播。改版前保存各階段舊檔，分別制定 snapshot、logStart、log、fired、任務、背包及地圖位置策略。不能安全轉換就保留舊版讀取路徑或明示不相容，禁止靜默重置。

| 次序 | 尚待實作 | 完成證據 |
|---|---|---|
| 1 | 將 battle.ts 的試劍專名、教學與服務條件抽成可驗證設定 | 換訓練任務無需改戰鬥判定，原三招與獎勵相同 |
| 2 | 人物外觀、聲線、工作動作和場景資產清單 | 故意漏一個動作或聲線時能指出角色、資產與缺口 |
| 3 | 舊檔遷移與路線覆蓋 | 舊檔分段回放，二選一、亂序訪談、永久錯過都有案例 |
| 4 | 裁縫鋪小樣 | 只做一間店、三人、兩條證詞，人工驗收後才擴地圖 |

## 回歸基準

在基準與本次版本各執行下列命令，將 stdout 分別存檔後以 cmp 比較。兩者相同，含末尾換行共 214406 bytes。這個基準僅用於純重構，劇情正式改版後應另存新基準。

```sh
node --experimental-strip-types --input-type=module -e "import {loadGameData} from './tools/yaml-data.ts';console.log(JSON.stringify(loadGameData('data')))"
```

另跑 npm run check、npm run play -- --sides、npm run play -- --portrait、npm run layout。實測結果見 [PROGRESS](../PROGRESS.md) 與 PR。若需退回，整體撤回程式與資料搬移的提交，避免舊載入器只讀到根檔。

### 跨版本存檔實驗

這是用舊程式產生的合成存檔。覆蓋 6 種出招次序 × 2 種交差選項 × 9 筆命令，合計 108 個檢查點。每步核對信號、完整存檔、舊檔重播，再以舊快照繼續。未涵蓋所有玩家存檔。重現時在上方基準版本執行序列化命令，將 stdout 存到工作目錄外，設定環境變數 BASE_JSON 指向該檔。在新版遊戲目錄執行下列命令，需有基準提交的本機歷史。

```sh
export PREV=$(mktemp -d)
git archive 7bbbaf3 src/sim src/data package.json | tar -x -C "$PREV"
node --experimental-strip-types --input-type=module <<'JS'
import { GameCore } from './src/sim/core.ts'
import { loadGameData } from './tools/yaml-data.ts'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const { GameCore: Old } = await import(process.env.PREV + '/src/sim/core.ts')
const data = loadGameData('data')
const base = JSON.parse(readFileSync(process.env.BASE_JSON, 'utf8'))
const moves = ['trial_light4', 'trial_heavy', 'trial_skill']
const fire = name => ({ type: 'event', name })
const choose = (node, option) => ({ type: 'choose', file: 'achui', node, option })
let checks = 0
for (const a of moves) for (const b of moves.filter(x => x !== a)) for (const option of [0, 1]) {
  const old = new Old(base, 7), now = new GameCore(data, 7)
  const c = moves.find(x => x !== a && x !== b)
  for (const cmd of [
    fire('new_game'), choose('offer', 0), fire(a), fire(b), fire(c),
    { type: 'node', file: 'achui', node: 'report' }, choose('report', option),
    fire('shigan_home'), fire('shigan_home')
  ]) {
    assert.deepEqual(now.dispatch(cmd), old.dispatch(cmd))
    const save = old.save()
    assert.deepEqual(now.save(), save)
    assert.ok(GameCore.replay(data, save).ok)
    now.load(save)
    checks++
  }
}
assert.equal(checks, 108)
console.log({ checks })
JS
```
