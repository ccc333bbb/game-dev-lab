# Case: VERA20K（2026-12-28 拆解，只學思路）
- YuriPlanet/vera20k：Rust 重寫紅色警戒2尤里的復仇引擎，
  社群主導。GPLv3 + 附加條款（名稱/品牌限制、非商業請求；
  GPL 本身允許商業，專案政策要求不用於營利）。EA 資產不碰：
  bring your own copy，玩家自帶原版遊戲檔案。
- 規模：離線遭遇戰 120 人、聯機 30 人、快速配對/天梯/
  觀戰/回放/共享軍隊、戰役單人+合作。Win/Mac/Linux/Android
  + 瀏覽器預覽，非官方 Switch/HarmonyOS 移植。

## 引擎架構
- 三分：Simulation（玩法狀態與邏輯）/ Rendering（GPU 繪製
  地形單位建築）/ Application（輸入選單音訊平台整合）。
  數據流：App 送命令→Sim 回世界狀態；App 送繪製數據→Render。
  分離支撐確定性玩法——模擬是本體，渲染是投影的實證。
- 平台 shell 模式：引擎 repo 只放 Rust 入口與橋接原生半邊，
  各平台 app（Kotlin/Swift/ArkTS、打包簽名發佈）在 shell
  repo。引擎與外殼分離，移植成本被隔離。
- architecture_guards 目錄：架構守衛以程式碼強制邊界。

## 確定性與聯機
- lockstep 命令同步（src/net/lockstep.rs）：只同步命令，
  各端跑同一模擬；checksums 驗一致性、frame pacing、
  可靠 UDP、斷線處理。線上走 Cloudflare HTTPS 大廳 +
  認證 UDP relay，relay 排序命令、客戶端保留模擬權威。
- 回放：命令流即回放（與 Wesnoth 動作日誌同族）；另有
  replay-video 文件。rng_continuation 模組處理隨機續接。
- 開局前驗證 build/rules/地圖一致性；地圖傳輸與房間事件
  並行，慢上傳不阻塞設定變更。

## RTS 系統清單
- 尋路改進、陣型命令、VERA AI（基地建造/防禦/單位選擇
  分模組且各有測試）、擴展隨機地圖、可破壞冰面
  （ts-ice，地形可變形進模擬）、Ares/Phobos mod 相容層
  （數十份 hooks 文件：武器/建築/超武/觸發器等）。
- 規則數據化：rules 目錄 + INI 相容（ares-ini-syntax），
  換規則不改引擎——WML/JSON 數據驅動的 RTS 版。

## 素材管線
- 讀原版 mix 檔案（ra2md.mix/ra2.mix）與原版美術，
  引擎不分發 EA 資產；自帶遊戲資產模式（BYO）是法律
  與分發的解法。asset_tools、pack_resource 處理打包。
- 對照我們：素材授權分級、manifest 登記；BYO 模式適用
  任何「引擎開源、資產自備」的分發形態。

## 跨平台與模組
- Wasm 模組系統（wasm-modules/guide）：第三方模組以
  Wasm 載入，沙盒隔離；瀏覽器版引擎預覽。
- multi-mod-mode、modding 文件：多模組共存。
- Android 官方 shell、Switch/HarmonyOS 社群移植——
  shell 模式讓社群移植不侵入引擎。

## 社群治理
- 12 語言 README 同步維護（改一處全譯本跟上）、CI
  （Linux/Windows 測試徽章）、Discord+QQ 雙社群、
  貢獻者認領引擎區塊有廣泛自由、maintainer 做整合。
- AI 協作明文：agent 在人類指導審查下開發，AGENTS.md
  約束 agent；native_oracle 對照工具驗證原版相容性——
  以原版行為為 oracle 的回歸測試範式。

## 可借鑑（對照知識樹缺口）
1. 模擬/渲染/App 三分 + 命令介面：我們 RPG 底層與
   世界模擬的架構模板，確定性免費附贈回放與聯機。
2. lockstep+checksum：存檔/回放/多人一體化（繼 Wesnoth
   後第二實證），命令日誌即存檔格式。
3. 規則數據化+mod 相容層：換劇本不改底層，hooks 文件化。
4. Wasm 模組沙盒：效果模組的載入形態（斷尾類特例的
   掛載介面可借此設計）。
5. BYO 資產模式與授權分離：引擎與資產法律邊界。
6. oracle 對照測試：以基準行為驗證重寫/重構。
7. 平台 shell 分離：移植與發佈不污染核心。
- 不借：GPL 代碼不抄、EA 資產不碰、品牌名稱不用。
