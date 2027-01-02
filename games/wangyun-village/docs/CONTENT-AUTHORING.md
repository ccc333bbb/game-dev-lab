# 內容製作手冊

從 `games/wangyun-village` 操作。先用任務分支與獨立測試存檔，保留舊版一份。原村內容在 [data](../data/)，獨立短篇看[借潮](HARBOR.md)，局部改造看[換角改圖](WORLD-REVIEW.md)。只做文字試稿可從 `npm run preview:case` 開始。格式的準據是 [schema.ts](../src/data/schema.ts) 和 [bindings.ts](../src/data/bindings.ts)。

## 改稿前先找引用

```sh
npm run story:check -- npc:achui stage:trial:report var:global.fog_talks spawn:village:start
npm run story:check -- quest:trial shop:smithy skill:liuguang enemy:lu
npm run story:check -- --root tests/fixtures/harbor quest:tide trigger:weigh_tide listener:weigh_tide
rg -n 'achui|阿錘|smithy|鐵匠鋪' data src tools tests
```

例如 `stage:trial:report` 會找到寫階段的 `events.ev_trial_ok` 和讀階段的 `dialogues.achui.entries.0`。結果是合併後的邏輯位置，以 `rg` 找原始檔。`trigger` 找明寫的呼叫，`listener` 找接收者。另可查 `model`、`voice`、`zone`、`place`、`pickup`、`foe`、`item`、`node:檔名:節點` 等。查無直接引用會傳回非零。它無法證明可以安全刪除，還要找自由文字、拼接出的變數、渲染表與存檔。檔案已損壞時先修編譯錯誤，或在上一版查。

- 根目錄要有 `bindings.json`、`items/moves/skills/enemies/endings` 各自的 YAML、`npcs/quests/shops/events` 四個 YAML 及 `dialogues/`、`zones/`。空事件表用 `[]`，空字典用 `{}`。同一類別的鍵不能重複。
- 模組目錄如 `modules/40_letters/`，兩位數加底線與英文小寫開頭的名稱。只放所需的 `npcs.yaml`、`quests.yaml`、`shops.yaml`、`events.yaml`。根檔先讀，模組依名稱排序，同一觸發器照宣告順序執行。`priority` 不排序。同一模組可缺部分檔案。換資料根時 `--public` 指向包含 assets 的素材目錄，預設為目前目錄下的 public。
- 新 ID 用小寫英文字母開頭，後接小寫英數或底線。把 ID 當持久識別，顯示文字可改。不要讓角色名、地點和任務標記互相遮蔽。拾取物及敵人出生點的 ID 分別全世界唯一。不要把一個模組的事件順序當成另一模組的隱藏前提。

## 可直接試的委託

在原村的**副本**加一位巡夜人。第 1 次對話可以推辭。答應後再交談才交卷，給三文。以下相對於該資料根。用現成模型與位置作邏輯排練，正式安排要選不擋路的站位、製作聲音及覆核字型。

**modules/40_letters/npcs.yaml**

```yaml
night_wu:
  name: 吳更
  dialogue: night_wu
  speed: 1.2
  look: {}
  barks: [{ text: 還有人沒回來。 }]
  schedule:
    - { at: '06:00', place: gate, act: idle }
    - { at: '19:00', place: pier, act: lantern }
  rain: { place: gate, act: idle }
```

**bindings.json**　把下一段物件的成員併入 `actors`，保留其他演員、教學和版本。

```json
{"night_wu":{"model":"smith","voice":["zm_yunjian",1.03,0.97]}}
```

**modules/40_letters/quests.yaml**

```yaml
watch_note:
  name: 燈下寄信
  giver: 吳更
  summary: 吳更不識字，要人替他念封信。
  stages:
    read: { text: 再找吳更，替他念信, at: [night_wu] }
    done: { text: 今夜有人留門, end: complete }
```

**dialogues/night_wu.yaml**

```yaml
entries:
  - { when: { quest: watch_note, stage: inactive }, node: offer }
  - { when: { quest: watch_note, stage: read }, node: read }
  - { node: after }
nodes:
  offer:
    lines: [信上的字我認不得。肯替我念嗎？]
    options:
      - id: yes_read
        label: 我來念
        when: { quest: watch_note, stage: inactive }
        effects: [{ quest_stage: [watch_note, read] }]
      - { id: later, label: 改日 }
  read:
    lines: [上頭說，今夜留門。]
    options:
      - id: deliver
        label: 把信還他
        when: { quest: watch_note, stage: read }
        effects: [{ quest_stage: [watch_note, done] }]
  after:
    lines: [我得回家把門閂卸了。]
```

**modules/40_letters/events.yaml**

```yaml
- id: pay_watch_note
  on: quest_watch_note_done
  once: true
  effects: [{ gold: 3 }]
```

複製及驗證以上範例，可整段執行。只會建立暫存副本。預期 20 人、10 任務、22 事件及 23 文。要改稿可沿用輸出的暫存路徑，另執行 `npm run story:check -- --root 路徑 npc:night_wu`。

```sh
node --experimental-strip-types --input-type=module <<'JS'
import { cpSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
import { loadGameData } from './tools/yaml-data.ts'
import { GameCore } from './src/sim/core.ts'
import { DialogueRunner } from './src/sim/dialogue.ts'
const file = readFileSync('docs/CONTENT-AUTHORING.md','utf8')
const blocks = [...file.matchAll(/^```(?:yaml|json)\n([\s\S]*?)^```/gm)].map(m => m[1])
const root = mkdtempSync(join(tmpdir(),'wy-letter-'))
cpSync('data',root,{recursive:true})
const dir = join(root,'modules/40_letters')
mkdirSync(dir)
for (const [name, i] of [['npcs',0],['quests',2],['events',4]]) writeFileSync(join(dir,name+'.yaml'),blocks[i])
writeFileSync(join(root,'dialogues/night_wu.yaml'),blocks[3])
const path = join(root,'bindings.json'), b = JSON.parse(readFileSync(path))
Object.assign(b.actors, JSON.parse(blocks[1]))
writeFileSync(path,JSON.stringify(b))
const data = loadGameData(root,'public'), c = new GameCore(data)
for (const option of [1,0,0,null]) {
  const d = new DialogueRunner(c,'night_wu','night_wu')
  d.start()
  if (option === null) assert.equal(d.nodeId,'after')
  else d.choose(option)
}
c.dispatch({type:'event',name:'quest_watch_note_done'})
assert.equal(c.state.quests.watch_note,'done')
assert.equal(c.state.gold,23)
assert.ok(GameCore.replay(data,c.save()).ok)
console.log(root,Object.keys(data.npcs).length,Object.keys(data.quests).length,data.events.length,c.state.gold)
JS
```

## 按工作選檔

| 需求 | 要動的檔案與判定 |
|---|---|
| 新增、換名或刪角 | 新增時最少人物表、bindings.actors 與對話。只調班改人物表即可。改名還要搜尋手札、招呼、台詞、手冊與結局。刪角先把每項服務、`at`、`talk_`、`guardian`、`aftermath` 和 `cast.who` 分給接手者，再移除人物與掛接。多位角色可共用對話或模型，最後一個使用者移除後才評估清理 |
| 換人或換職 | 同一人轉職保留 ID，改 `title`、`schedule`、`rain`、招呼、道具、店主和對話上的 `shop/refine` 信號。不同人用新 ID。`guardian` 表示監護人，親情、舊恩與知情範圍另寫條件。職稱不授予能力。參考 [weaver 與阿錘](../tests/fixtures/world-review.ts)，測晴雨、夜間、離場、讀檔和沒錢時能否交接 |
| 新增或刪任務 | 已有人物的最小改動是 quests 和其 dialogue。有跨人或一次性效果再加 events。`giver` 是文字，`at` 才導航。`inactive` 是尚無鍵。以 `quest_stage` 推進，終態註明 complete、failed 或 obsolete。刪除時查各階段和 `quest_任務_階段`、變數、店貨、進場和教學依賴。已有存檔先給可續的新階段或保留退役終態 |
| 分支與結局 | entries 第一個成立者優先，最後留兜底。`onEnter` 重訪會再執行。新選項每個都給唯一、固定 ID，入口與不可逆選項都加 `when`，先寫入決定及終態再由一次性事件發 `signal: ending`。在 `endings.yaml` 加頁面、`when` 和演員，正式 3D 另驗 scene 鏡位、動畫與演職員表。參考[水閘](../tests/fixtures/harbor/dialogues/warden.yaml)和[事件](../tests/fixtures/harbor/events.yaml) |
| 多路調查 | 記錄各人證與物證，接案、拾得、擊倒、問人都呼叫同一判定。報酬與可重試的狀態轉換分開，`once` 鎖報酬。以 `at: [[water, npc.water_fog]]` 隱去問過的人。測早拿、逆序、拒接後回來、漏問、重複交付、敗北和每個被禁止的結局。參考[改主線](../tests/fixtures/crossroads.ts) |
| 道具、裝備與商店 | [items.yaml](../data/items.yaml) 指定類別、說明、圖示、售價和效果。裝備須有 slot 與要加的 stats，另驗實際數值。`shops.yaml` 的 `keeper`、`stock` 見[鐵匠鋪](../data/modules/10_forge/shops.yaml)。把 `effects: [{ signal: shop, arg: smithy }]` 加在營業對話的選項上。每店同一商品只列一次，價格取自物品，限量存於 `shop:物品`。測售罄、存讀及轉售。新圖示、配方或穿戴外觀需接 UI、模擬或渲染 |
| 新作品 | 從[借潮操作步驟](HARBOR.md#改成自己的短篇)複製獨立資料根、入口及測試，給作品唯一 `start.id` 和儲存鍵。先跑 `npm run test:harbor` 及 `npm run preview:harbor` 理解現有契約。`training` 仍必填，保留藥草和實際可觸發的教學。正式 3D 的標題、初始演出、場景、手冊和決鬥還有專用程式 |

## 世界、時間與媒體

1. 從相同 kind 的 `zones/*.yaml` 複製。先畫 bounds、尺寸、碰撞與相機實牆，再配 layout、地點、links、進出門和 spawns。兩邊 `portals[].to` 都寫 `[區域,出生點]`，外觀 `building.door` 指同圖門。室內要有南牆出口。檢查 [stitch](../tests/fixtures/world-review/zones/stitch.yaml) 和[村外接法](../tests/fixtures/world-review.ts)。換圖時重查導航、復活、敵人、舊存檔、聲景和人物跨夜回程。原村遊戲開場會去 village.start，核心初始座標與鏡位還有固定值。新地形、房型、鏡位要同步更新 `sim/layout.ts`、`render/room-presets.ts`、`render/shots.ts` 等實際消費端。
2. `schedule` 使用引號內的 24 小時制。速度必須正數，地點寫 `區域__地點`，省略前綴指 village。`when` 為假時人物消失。`overrides` 第一個成立者直接定位，正常行程由時鐘、腳程與 `rain` 推算。兩張非原村地圖直通時，彼此要有 `door_對方圖名`、links 與 portal。不能假定任意多跳可走。驗白天、雨前後、深夜、換日、通道上鎖及舊檔。整點用 `hour_06` 等，睡到同時刻指翌日。整點先限狀態與手札，跨場演出須另外驗 Game 的轉場。
3. 模型名稱對應 `public/assets/chars/<model>.glb`，整套服裝、骨架、圖集和動作庫要相容。`look` 不會自動重製服裝。檢查 [ACTS、STYLES](../src/data/actions.ts) 與 `render/chores.ts` 的手位、座位和道具。`work` 依地點尾碼選動作。新動作或新服裝需製作資產、接動畫和檢查近景。戰鬥模型另查 `render/director.ts`。先核授權並按[素材清單](../../../framework/assets-manifest.csv)登記。
4. `actors.voice` 順序為聲線、語速、音高。按[配音及字型](VOICE.md)離線重建。只換聲線也要換音檔。場景 `music/ambience`、對話 `cues`、`src/audio.ts` 和 `src/workSounds.ts` 一起核對。用 `npm run story:check -- --media` 查原版已知缺件，檔案存在仍要看貼圖、聽銜接及檢查錯音。未配音試稿用字幕並註明缺項。

## 交付

先用 [遷移表](CONTENT-MIGRATION.md) 判斷舊檔成本，再跑[完整驗收](STRESS-TEST-REPORT.md)。新設定要附一條從新局到結果的可重播路線、一條禁止路徑及一次中途讀檔。在瀏覽器實際進出、找人、購物、交付及查看結局。程式、內容、素材和遷移拆開提交，記下回退順序、舊版編號及未驗的裝置。借模型的小樣不要直接發行。
