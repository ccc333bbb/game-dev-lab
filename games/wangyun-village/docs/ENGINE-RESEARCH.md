# 內容製作工具與引擎實作對照

**建議保留單一模擬核心和建置期資料檢查，優先補查詢與局部試玩。** 一般換角、換店主、插入調查節點，作者應能從一個穩定 ID 找回受影響的內容，從指定狀態試走，最後在真實場景確認。這三個步驟比新增一套編輯器更能直接降低本案目前的改稿風險。

對照基準為 [望雲村 792364e](https://github.com/ccc333bbb/game-dev-lab/tree/792364ed5c64609374eab6ff499572998486ee98/games/wangyun-village)。下文將官方文件、指定提交的原始碼觀察和本案建議分開。只讀公開資料，未移植程式或素材、安裝其他引擎或測量其效能。[EasyRPG Player](https://easyrpg.org/player/) 針對 RPG Maker 2000/2003，與 MZ 的規則分別核對，不能拿其中一個證明另一個版本的實作。

## 一、資料與行為的界線

### 1. 引擎和內容

[Godot Resources](https://docs.godotengine.org/en/stable/tutorials/scripting/resources.html) 把資料裝進可共用的資源，由節點讀取處理。預設重載同一路徑會共用已載入的資源。[RPG Maker MZ 資料庫](https://rpgmakerofficial.com/product/MZ_help-en/01_08.html) 按演員、技能、物品等類別管理資料，地圖及地圖事件另編。

**本案取捨**　[組裝器](../tools/modules.ts) 已能整理四類常一起修改的內容。保留 [Vite 資料入口](../tools/yaml-data.ts) 產生一份定義。各局分開持有命令、背包、事件與任務狀態。只有隔離改稿才複製定義，防止一個測試改動下一個。新故事若還得先載入原村、再大量刪掉原村，優先找出強制初始值與預載名單。直接給每個包一套獨立的 TypeScript 模擬器會增加存讀檔和回歸測試的維護成本。

### 2. 人物、職業與能力

[MZ 特性](https://rpgmakerofficial.com/product/MZ_help-en/01_08_15.html) 可由演員、職業、裝備和狀態提供。[RPG Paper Maker 的角色資料](https://rpg-paper-maker.com/docs/heroes-classes-and-items/) 允許在職業的基礎上配置角色。兩者提供了選擇能力來源的例子，套用到村民時仍要想清楚誰做事。

**本案取捨**　以「誰認識誰、誰能淬鍊、誰看店、誰敲鐵、長什麼樣」五個問題檢查換人。它們分別落在當局記憶、對話信號、[店主](../data/modules/10_forge/shops.yaml)、作息動作及 [模型綁定](../data/bindings.json)。同一人改行可保留見面記錄。兩個不同的人即使共用 GLB，也不應自動轉移舊交情。現有服務種類少，先沿用條件與信號，避免維護一整棵職業繼承樹。

### 3. 任務與事件

[OpenMW 的 Quest::addEntry](https://github.com/OpenMW/openmw/blob/ee6e603dde60b41f1ce8dd2db6e80f3eec4e8597/apps/openmw/mwdialogue/quest.cpp#L69-L101) 會檢查任務記錄 ID，區別完成和重開，按較高進度更新索引，且另查是否已收錄該條日誌。值得借用的是**進度、結束狀態、已知線索能分開判斷**。望雲村的調查分支可以保留具名階段與線索旗標，強制階段只能遞增反而妨礙拒絕再接和任意次序取證。

不同引擎有不同的事件選擇規則，不能只看欄名推斷順序。

| 實作 | 符合多項條件時 | 對本案的啟示 |
|---|---|---|
| [MZ 地圖事件頁](https://rpgmakerofficial.com/product/MZ_help-en/01_09_03.html) | 同頁條件須全滿足，多頁成立時選最高頁 ID | 需要寫明「只選一個」和優先方向。 |
| [EasyRPG RefreshPage](https://github.com/EasyRPG/Player/blob/49822362ff4fa3c9cae17d52625fdd8096e83498/src/game_event.cpp#L152-L180) | 倒序找第一個符合的頁，沒有就清除等待並允許穿過 | NPC 消失時還要測碰撞、等待互動與替代任務出口。 |
| [RPG Paper Maker MapObject.receiveEvent](https://github.com/RPG-Paper-Maker/Game-Scripts/blob/bd7816c030da53f2d6424ab7f41c1fd99b33aadb/src/Core/MapObject.ts#L2055-L2086) | 依當前狀態找到反應，可設定每幀只接一個事件 | 這是畫面幀內的限制。一次性獎勵必須跨幀、跨地圖、跨存檔去重。 |
| 望雲村 [對話](../src/sim/dialogue.ts) 與 [事件](../src/sim/story.ts) | 基準中對話入口取第一個符合項，事件同名者依宣告順序逐項驗條件，前項可改變後項結果 | 預設入口放最後。調查在「拿證物」和「接任務」時都覆核，條件齊才消耗 `once`。 |

[EasyRPG 的呼叫深度檢查](https://github.com/EasyRPG/Player/blob/49822362ff4fa3c9cae17d52625fdd8096e83498/src/game_interpreter.cpp#L111-L125) 與 [單輪執行迴圈上限](https://github.com/EasyRPG/Player/blob/49822362ff4fa3c9cae17d52625fdd8096e83498/src/game_interpreter.cpp#L414-L425) 是兩種防線。對照本作，遞迴上限能中止深鏈，擋不了很寬的多層扇出。測試要包括直接回呼、兩事件互叫、一次性事件自我觸發與高扇出，並確認失敗時沒有留下半份獎勵。可重訪的對話選單不應一律判為非法循環。

### 4. 地圖與場景

[Solarus 地圖](https://docs.solarus-games.org/lua-api/map/) 先建立資料檔中的實體，再執行地圖腳本。[Destination](https://docs.solarus-games.org/lua-api/map-entities/destination/) 可以決定抵達後是否更新重啟位置。

**本案取捨**　分開檢查玩家入口、死後復歸、舊檔遷移、NPC 路網與任務標記。只搜 `portals` 會漏掉 [作息](../src/sim/schedule.ts) 的跨區門名規約。對調建築用途先檢查每條去回路徑及目標出生點，再用 [碰撞工具](../tools/walls.mjs) 和 [鏡頭工具](../tools/camera.mjs) 驗證實際幾何。保留室內預設和共用擺放，新增地形類型仍需另估渲染和導航工時。

### 5. 對話與條件分支

[ink 寫作手冊](https://github.com/inkle/ink/blob/4011b8c0a01828c61dd2331613c1038a3a5f294b/Documentation/WritingWithInk.md#L849-L875) 示範條件選項和分流後再匯合。匯合省下重複台詞，先前選擇的後果要有後續內容讀取才看得見。

**本案取捨**　新選擇分三類。語氣差異可立即匯流，承諾寫旗標並驗後續台詞，不可逆決定要互斥且讀檔後不能重領。範例見[棺案實測](STORY-REVIEW.md)，過橋方法不同卻沒有後續狀態差異。先用現有 `when`、`effects`、`next`，避免另一套分支語言與重播規則。

### 6. 道具、裝備與商店

[Solarus 物品](https://docs.solarus-games.org/lua-api/equipment-items/) 將一次次取得的寶物與共享的種類定義分離。[地圖資料的商店寶物](https://docs.solarus-games.org/files-specs/map-data-file/) 可指定存檔變數記住購買狀態。[RPG Paper Maker Game.save](https://github.com/RPG-Paper-Maker/Game-Scripts/blob/bd7816c030da53f2d6424ab7f41c1fd99b33aadb/src/Core/Game.ts#L282-L311) 分開保存物品、貨幣、當前地圖、商店與角色狀態。

**本案取捨**　玩家能否買到限量武器取決於 [庫存條件](../data/modules/10_forge/shops.yaml)、價格及 [買賣命令](../src/sim/core.ts)。基準以 `shop:item` 記已售量。同一店換店主保留店 ID 可以延續庫存，拆店要先決定舊已購量分給哪家。驗證最後一件買斷、換店主後重讀、裝備後數值變化與唯一裝備不可售出。關鍵證物若能消耗或賣掉，另設「已驗過」的事實或補取管道。

## 二、演出、時間與長期相容

### 7. 美術與動畫

[Godot 動畫軌](https://docs.godotengine.org/en/stable/tutorials/animation/animation_track_types.html) 能將屬性與聲音放在同一時間軸。[4.4 的 audio_track_insert_key](https://github.com/godotengine/godot/blob/4c311cbee68c0b66ff8ebb8b0defdd9979dd2a41/scene/resources/animation.cpp#L3649-L3670) 保存聲音資源、時間及偏移。設計重點是能在同一時基上查到「哪個動作何時發聲」。

**本案取捨**　沿用 [ACTS 與 actAt](../src/data/actions.ts)、[workSound](../src/workSounds.ts)。模型檔存在只能說有這個檔案，還需核對片段名、骨架、握點、手持物和接觸幀。基準中 `work` 隨地點名解析，未知地點退回 `sort`。`hammer` 會用 `shigan` 判斷鑿石聲。換成新人或改工作點名稱要測實際動作、聲響及雨天。新動作在多處使用後才值得把接觸幀抽成共用資料。

### 8. 音效、音樂與語音

[Godot 音訊效果](https://docs.godotengine.org/en/stable/tutorials/audio/audio_effects.html) 說明語音壓低背景音量的用途。[Yarn Spinner 的在地化與資源流程](https://docs.yarnspinner.dev/yarn-spinner-for-unity/assets-and-localization) 用唯一句 ID 串接文字表、翻譯與語音，能輸出 CSV 供外部編輯。

**本案取捨**　[聲音系統](../src/audio.ts) 已可依區域進入音景、換句取消舊聲音與壓低背景。[語音檔名](../src/spoken.ts) 依角色與清理後台詞產生，聲線、語速和音高不在檔名內。只改聲線仍可能命中舊檔。現階段先依 [VOICE](VOICE.md) 比較聲線與輸出清單，缺音保留字幕。等要同句多演法或第二語言，再引進穩定句 ID 並保留文字與聲線變更檢查。驗收含靜音、急翻、斷線及換圖。混音與真機外放要另聽。

### 9. 世界狀態與時間

[Solarus timers](https://docs.solarus-games.org/lua-api/timers/) 把計時器綁到地圖、遊戲或實體，所在對象終止時取消。例如地圖上的臨時開門和跨圖攜帶熱水有不同壽命。

**本案取捨**　[遊戲時鐘](../src/sim/clock.ts) 與 [作息](../src/sim/schedule.ts) 已能推算雨天和位置。保留可重算的作息，劇情以持久旗標覆寫去留。短暫語音、動作音和鏡頭跟隨所在場景結束。跨時段休息要和逐步走時比對，尤其是基準 `time` 先寫終點時刻再發出跨過的各個整點事件。依賴觸發當時天氣的任務可能看到終點天氣。

### 10. 存檔相容性

[Godot 存檔教學](https://docs.godotengine.org/en/stable/tutorials/io/saving_games.html) 先挑出需要保存的物件，再由各自提供資料。[ink StoryState](https://github.com/inkle/ink/blob/4011b8c0a01828c61dd2331613c1038a3a5f294b/ink-engine-runtime/StoryState.cs#L687-L716) 寫入拜訪次數、回合、亂數及版本，讀取時檢查最低可載入版本。格式能讀，不保證舊的選擇仍指向同一個故事結果。

**本案取捨**　分開識別作品、存檔格式與劇情規則。基準的選擇命令存原選項序號，單換文字或調序要分別檢查「舊快照能否繼續」與「舊日誌能否原義重播」。跨規則時以明列遷移取得新快照，在新規則重啟命令鏈。拒收不支援的版本及錯包，保留原檔。對話可顯示的第幾列不能當作永久身份。

### 11. 內容依賴與完整性

[Godot ResourceUID](https://docs.godotengine.org/en/stable/classes/class_resourceuid.html) 讓資源搬家後仍能被找到。[ResourceLoader.get_dependencies](https://docs.godotengine.org/en/stable/classes/class_resourceloader.html) 可列出路徑或 UID 與備用路徑。[4.4 原始碼](https://github.com/godotengine/godot/blob/4c311cbee68c0b66ff8ebb8b0defdd9979dd2a41/core/io/resource_loader.cpp#L1107-L1117) 把依賴查詢交給能讀取該格式的載入器。

**本案取捨**　保留領域 ID 和 [欄位引用索引](../tools/story-links.ts)，讓同一套檢查支援建置和查詢。刪除一名角色要找正式 ID、模型、對話、目標、商店、演出、舊存檔，再另搜文字及動態鍵。找不到靜態引用仍要用路線驗證「能否到達交付點」，最後進瀏覽器檢查「玩家看不看得到、按不按得到」。

### 12. 編劇和內容製作者的工作流

[RPG Paper Maker 物件與事件](https://rpg-paper-maker.com/docs/objects-and-events/) 可預設變數、物品與錢，單試某個指令。[Inky](https://www.inklestudios.com/ink/) 讓作者邊寫邊試讀。兩者共同降低了重走前置流程的成本。

**本案取捨**　先提供可重跑的最短路線，附「前置、行動、可見回應、不可重領的結果」。讓作者從 [終端試讀](../tools/coffin.mjs) 或 [測試輔助函式](../tests/helpers.ts) 試驗，正式提交再跑建置、路線和瀏覽器。固定相機、工作點或道具常因座標錯置返工時，優先考慮唯讀地圖標記預覽。只有實際作者反覆因 YAML 語法或大型分支迷路，才評估可雙向編輯的圖形工具。先算清楚保存註解與順序、顯示跨檔錯誤、重現版本差異的長期成本。

## 如何判斷借來的設計有沒有用

- **換店主**可保留售出紀錄。若店主已離開，玩家仍要找到服務入口並買到剩餘物品。
- **拆任務**可在舊中途檔載入後先取證再接案。兩路匯合後要有可查的差異。獎勵只能領一次。
- **換地圖**須從舊座標回到安全出生點。重載後和新開局都能進出，角色不會因下雨消失在錯誤場景。
- **改一句話**應清楚知道需重錄哪些檔案、要不要重建字型。改旁白不應影響說話者的骨架動作或他人的配音。

上列是設計判準。實作和實測範圍以本輪驗收報告及原有 [模組化紀錄](MODULAR-QA.md) 各自標示的基準為準。
