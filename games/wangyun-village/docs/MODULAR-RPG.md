# 望雲村｜RPG 內容模組與行為保留設計

> 以下保留決議 001、003 的歷史設計。現行規則見[決議 005](ARCHITECTURE-DECISIONS.md)。標題預載、世界驗證、時間、選項與遷移已修訂。改內容先讀[製作手冊](CONTENT-AUTHORING.md)。

2027-01-02 · 設計決議 001 · [基準 7bbbaf3](https://github.com/ccc333bbb/game-dev-lab/tree/7bbbaf3b9134b11e7145ed85da7074042be03fe9/games/wangyun-village) · [下一階段劇本提案](STORY-REBUILD.md)

[第二輪驗收、截圖與重現方式](MODULAR-QA.md) · [第二輪決議](#phase-two)

## 決定與界線

保留 TypeScript、Three.js、YAML、Zod、既有命令日誌及靜態站部署。將經常一起改動的任務、NPC、商店、事件放進同一個可審查的目錄。建置時組成原有 GameData，遊戲只載入一份資料。這次不改地名、台詞、數值、鏡頭、語音或存檔格式。試玩修補 PR #11 已在上游 ec4fff1 合併。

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
5. 測試白天、雨夜、認親前後、拒絕調查、提前拾物、讀檔、結局。附同機位截圖和音訊抽聽。正式版未換角。獨立版採下方第二輪設計。

<a id="phase-two"></a>

## 第二輪決議 003（2027-01-02）

上輪基準為 [4984a8e](https://github.com/fallrising/game-dev-lab/tree/4984a8ea7c9d3d89fcea06f672411ffa8a81491b/games/wangyun-village)。[驗收與三張截圖](MODULAR-QA.md)記錄這一輪的重現方式。正式劇情與測試劇本分開審查。

### 角色與職業如何替換

沿用 NPC 的穩定 ID。角色的掛接資料集中在 [bindings.json](../data/bindings.json)，由 [Bindings](../src/data/bindings.ts) 驗證型別，再由 [verifyBindings](../tools/verify-bindings.ts) 驗證引用。編譯後放在 GameData.bindings，原 YAML 欄位與排序保持相同。

| 改動 | 編輯位置與行為 |
|---|---|
| 換人或換衣著 | actors 的 model 選擇已打包的整套 GLB、臉型、色盤、髮型與服裝。預載、臨近載入、戰鬥與結局共用映射。NPC ID 繼續決定對話、關係與記憶。單改 look 不會重製模型 |
| 變更關係 | guardian 指向監護人角色 ID。編譯時檢查失聯與循環，查 npc:tailor 可找到關係使用者（在測試資料上執行 storyLinks）。身分揭露另由故事旗標控制 |
| 換聲音 | voice 三欄依序是聲線、語速、音高。[voice.py](../tools/voice.py) 讀同一份表。實際生成時檢查聲線檔，換聲線須重製該人的舊語音，請見 [VOICE](VOICE.md) |
| 換工作 | 作息的 act 與 place 配合 [動作表](../src/data/actions.ts)。手持道具、動作片段、工作聲響分別由既有動畫及 workSounds 消費。新動作仍須實作骨架和聲音 |
| 換建築 | [外觀與結構](../src/data/buildings.ts) 共用台基及柱腳尺寸。[室內預設](../src/render/room-presets.ts) 處理材質、燈具及窗型。外屋 style、招牌、入口、室內 style、props、surface、ambience、工作點與連線分開配置。layoutOf 和 spaceOf 共用道具擺放。路徑快取按區域物件隔離 |
| 換訓練 | training 指定任務、階段、教學名稱、提示、手冊、招式線索與有序 steps。先比對 move 或 scale，僅首個匹配且尚未記錄的步驟送事件。事件處理器負責寫旗標；教學由 done 指定結束旗標 |
| 換決鬥與戰後演出 | duels 按敵種定義停手血量比例、玩家落敗及敵人認輸的事件。aftermath 按敵種指定戰後 NPC、區域與延遲毫秒。正式值保留三成停手與原本 4200 毫秒等待 |

換裝以「可重用完整造型」為單位。現有特殊道具、挑水動作、武器、建築專用幾何、各招教學按鍵與故事文字仍由對應模組提供。製作全新衣版、臉、音樂、NPC 動畫或房型時仍要提供素材與演出，沒有自動合成這些內容。

### 測試包的邊界

[variant](../tools/variant.ts) 先深複製正式 GameData，再對副本明確增刪，校驗各資料表、事件唯一性、資產與故事引用。正式版只使用 yamlData。測試版用獨立建置入口 [tailor-preview](../tools/tailor-preview.mjs)，不讀 Vite 正式設定、不寫 dist、使用臨時目錄和獨立瀏覽器環境。不存在正式版切換開關。

[測試包](../tests/fixtures/tailor.ts) 移除 smith 的 NPC、對話和模型映射。阿錘留在室外修刀攤，承接店主、淬鍊與舊劍傳聞。保留原試劍任務、兩種獎勵及室外鐵具。smithy 保留為空間 ID，門牌、室內和進出提示改用針線鋪。裘三娘在織機工作，兩個孩子各有 ID、作息、雨天位置及獨立證詞。先拿到的證詞不清空，接任務與收證都發 family_review，收齊後只進一次 report。測試中「守密」給三文，僅用於檢查重領。

### 快照遷移

正式資料 rules 仍為 2，測試為 3。load 先驗證格式及雜湊，同版保持原有快照與重播，沒有 rules 的舊檔沿用原相容路徑。跨版才執行 [migrateSnapshot](../src/sim/migrate.ts)。migrations 的鍵是來源版本，每步加一，形如以下節錄。

```json
{
  "2": {
    "stages": { "old:probe": ["family", "ask"] },
    "actors": { "smith": "tailor" },
    "events": { "ev_old": "ev_trial_ok" },
    "zones": { "smithy": ["smithy", "door"] }
  }
}
```

表內的 old:probe 與 ev_old 只用於測試，不是正式存檔。actor 對應只搬移 met_ 計數，不替編劇判定其他秘密旗標。舊屋內玩家回到指定安全出生點。跨版成功後以新快照建立 logStart，清空新局的舊指令鏈，保留原輸入檔。不同版本的選項序號或指令效果不強行重播。缺少步驟、未映射的失效任務、事件、道具或區域、版本倒退或任務碰撞會拒絕載入。道具、技能、商店、自由旗標等跨版本改名不在這次映射範圍，改版時須先擴充規則並測試。多步遷移的出生點必須存在於目標資料。

### 任務可達性

`npm run story:routes` 用 [明列的路線](../tests/routes.test.ts) 從新局透過 DialogueRunner 與 GameCore 命令取得信號。每條紀錄先驗證重播。[routeCoverage](../tools/reachability.ts) 只計算同一條紀錄中最後已到終態的任務，逐一核對所有階段及三個結局。新增任務而未提供成功或失敗路線會列出缺少的階段。每次增加支線應同時增加正反路徑。

這種驗證證明每個現有階段至少有一條邏輯路線。它不枚舉所有旗標、時間、亂數和操作組合。指令層可直接模擬拾取與戰鬥結果，另用瀏覽器通關檢查導航、戰鬥和真實鍵盤／觸控輸入。要新增地圖時仍需驗證可走區域、碰撞、出入口、復活與教學。

新增查詢範例包括 `model:smith`、`voice:zm_yunjian`、`building:smithy`、`room:smithy`、`ambience:forge`、`move:light4` 和 `trigger:trial_light4`，使用 `npm run story:check -- 目標`。

## 第一輪回歸基準（歷史紀錄）

在基準與本次版本各執行下列命令，將 stdout 分別存檔後以 cmp 比較。兩者相同，含末尾換行共 214406 bytes。這個基準僅用於純重構，劇情正式改版後應另存新基準。

```sh
node --experimental-strip-types --input-type=module -e "import {loadGameData} from './tools/yaml-data.ts';console.log(JSON.stringify(loadGameData('data')))"
```

第二輪多了 bindings 欄位，比對方式見 [驗收報告](MODULAR-QA.md)。另跑 npm run check、npm run play -- --sides、npm run play -- --portrait、npm run layout。實測結果見 [PROGRESS](../PROGRESS.md) 與 PR。若需退回，整體撤回程式與資料搬移的提交，避免舊載入器只讀到根檔。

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
