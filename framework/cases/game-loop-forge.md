# game-loop-forge：動機理論驅動的循環設計檢查器（2026-12-30 調研）

來源：https://github.com/kj-huang/game-loop-forge/ （MIT，2026-12-29 建立，
11 stars，Node ≥22.13，零依賴；已 clone 至 `~/workspace/tools/game-loop-forge`）。
定位一句話：**先寫規則與循環的 JSON，再用模擬抓矛盾與耗盡，建造之前先驗證。**
與我們「規格先行、驗收是量測」同構，是設計層的 lint + 模擬器，不是引擎。

## 機制

- **Octalysis 八大核心驅動**（Yu-kai Chou）：選至多三個「人為什麼想玩」，
  forge 生成可跑的起始規則，再列矛盾、耗盡、待決策。白帽/黑帽、左右腦、
  玩家旅程四階段（onboarding→scaffolding→endgame）。它明說 Octalysis
  缺實證驗證，所以只用來提問、永不評分——沒有 fun score。
- **JSON 設計格式**：一個檔案 = resources（kind: limit/spend/progress，
  start/cap/resets）+ actions（costs/gains 可為區間、choice 抉擇、
  feedback）+ loops（scale: moment/session/long-term，steps+repeat）
  + rules（win/care）+ accept（接受警告並寫理由，理由留在檔案裡）。
- **三級 findings**：error=自相矛盾、warning=大概跑不通、
  question=理論提問（「是的，故意的」是合格答案）。檢查來源標明出處：
  Daniel Cook 循環、Adams & Dormans 遊戲經濟、Salen & Zimmerman 規則。
  代表檢查：impossible-action、open-loop（產出不回饋自身=苦工）、
  no-decision（無取捨）、no-sink（賺了沒處花）、out-of-reach、
  island-loop（孤島循環）、paid-chance/progress/relief（付費倫理）、
  punishes-absence（懲罰缺席）、pressure-heavy（黑帽過重）。
- **模擬**：`play` 跑 N 次 × 30 sessions，報勝率、首次達成 session、
  「無事可做」比例。`compare` 掃單一參數多個值。
- **玩家原型測試**：寫期望（趕時間的人、健忘的人、付費的人），
  每原型模擬 1000 次驗證期望區間；`test` 失敗 exit 1，可進 CI，
  `check --strict/--json` 同理。JS API：forge/checkDesign/simulate/
  runTests/writeReport。
- **MCP**：`forge mcp ../my-forge` 生成自有 MCP server（本地、不連網、
  只寫 designs/），可加自有 starter 循環、機制卡、工具，讓 AI 邊聊邊
  forge/check/simulate/test。另有瀏覽器 playground 免安裝。
- Nationcraft 全國性設計為可選模組，與我們無關。

## 試跑實測（2026-12-30 本機）

- `check examples/lantern-keepers.json` → 0 errors/warnings/questions。
- `test` 三原型全過：耐心玩家 session 22 獲勝（期望 15–28，99.5%）；
  健忘玩家 91.5%；小袋子（cap 40）0% 獲勝——正是 README 的經典案例：
  攜帶上限 40、最後一戶要 44，紙面每條規則都合理，模擬才抓到不可能。
- `compare ember.cap 40 60 80` → never / 99% session22 / 100% session22，
  一眼看出門檻在哪。
- 壞範例 `gem-rush.json` → 13 warnings + 6 questions：open-loop、
  no-decision×2、no-sink×2、out-of-reach、paid-chance/progress/relief、
  punishes-absence、pressure-heavy（83% 黑帽）等，條條有修法建議。

## 與我們的對接

- **RPG core**：命令日誌/確定性模擬是「執行層」真相，forge 是「設計層」
  預檢。任務獎勵、商店價格、裝備數值改版前，先把經濟寫成 design JSON
  跑 check+compare，再進 v13 的數值接線——避免「數值是裝飾」或
  「目標永遠達不到」這類事後才發現的問題。accept+理由機制與我們的
  驗收清單、決策清單同構，可直接借格式。
- **任務設計**：Kandria 五態管狀態正確性，forge 管動機與經濟正確性。
  兩條解法並行（採藥/買藥）正是 choice 取捨；obsolete 子任務要檢查
  是否造成 no-sink（買的止血草沒處用）或 island-loop。
- **放置 MMO 數值模擬**：idle-mmo-knowledge 的「單機派工原型數值模擬
  跑 30 天」可直接用它起步——派工=action、產速=gains 區間、
  離線上限=limit resets、轉生=long-term loop；原型測試對應
  「一天上線一次/三天上線一次/付費加速」三種玩家，compare 掃離線
  上限 8/12/24 小時看節奏。伺服器權威結算前，設計層先證明不矛盾。
- **MCP**：若日後讓其他 LLM Agent 參與設計，可生成自有 forge server
  掛進工作流，設計文件與檢查結果都留在 repo，符合交接標準。

## 望雲村循環檢查建議（下一步可做，未執行）

把現行 v15 經濟寫成 `designs/wangyun-village.json`：
resources=銀錢（spend）、體力/真氣（limit resets）、止血草/雲霧茶
（spend）、任務進度（progress）；actions=買茶買藥、賣茶、採藥、
試劍連段、打野豬山賊、喝藥回氣；loops=moment（戰鬥連段）、
session（接任務→採買→回報）、long-term（攢錢換裝備/學技能）。
預期能抓的真問題：銀錢 sink 是否足夠（目前只有買藥買茶）、
真氣消耗 vs 回復是否平衡、第二條任務鏈獎勵是否讓商店經濟崩壞、
「無事可做」在三條任務做完後是否 100%（endgame 空缺）。
跑法：`node bin/forge.js check` + 三原型 test（趕進度/悠閒逛村/
只打怪不做任務），結果寫回 goal-charter 驗收表。

## 授權注意

- repo 程式碼與文字 MIT，可自由使用、改編、進我們的工具鏈。
- **Octalysis 框架本身不在 MIT 範圍**：NOTICE.md 明說商用（付費工作、
  產品、客戶專案）需向 The Octalysis Group 取得授權；Nationcraft 同。
  我們現階段是非商用開發學習，可用；若望雲村日後上架收費，
  要嘛取得授權，要嘛只保留檢查器與經濟模擬、拿掉八大驅動的
  名稱與分類表述（檢查本身多源自 Cook/Adams/Salen 等公開理論）。
- 專案很新（建立隔天調研），star 少；鎖版本使用，設計 JSON 格式
  若變動以 examples 為準。
