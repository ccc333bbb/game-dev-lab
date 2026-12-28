# 遊戲介面設計系統（2026-12-28，源自 Meta Astryx MIT）
Astryx：Meta 八年設計系統開源，150+ 組件、主題化、agent-ready。
我們不直接用 React 組件，萃取原則套遊戲介面。

## 原則 → 遊戲場景
1. Token 化主題：顏色/間距/字級是變數不是硬編碼。
   → 裝備欄/狀態欄/物品介紹共用一套 token，換主題
   （蜀山水墨/霧都蒸汽）只換 token 不改組件。
2. 組件可組合、開放內部：building blocks 直接匯出，
   需要時 swizzle 彈出源碼自有。→ 物品格、屬性行、
   稀有度邊框是積木，裝備欄與商店與掉落提示共用。
3. 同一參考給人與 agent：API/文件/CLI 同步，init 把
   指南寫進 AGENTS.md。→ 我們的 UI 規格寫進技能，
   agent 生成介面不靠猜。
4. 無障礙內建：對比、焦點、鍵盤。→ 手柄/鍵盤導航、
   色盲稀有度不只靠顏色（加圖標/邊框形狀）。
5. 模板先行：ready-to-ship templates。→ 狀態欄、裝備欄、
   物品 tooltip、對話框、任務日誌各一份模板，換皮複用。
6. 暗色模式是一等公民。→ 夜間場景 UI 自動降亮，
   與晨霧/夜祭色板聯動。

## 場景清單
- 主角裝備欄：token 主題+物品格積木+稀有度雙編碼。
- 狀態欄：屬性行積木+數值變化動畫紀律（只動 opacity/
  translate，錯峰）。
- 物品介紹：tooltip 模板+資訊分級（名稱/稀有度/屬性/
   lore 減法展示）。
- 商店/背包/任務日誌：同一組件庫換佈局。
- 儀表板與入口頁：直接可用 Astryx 組件（React 場景）。

## Google Modern Web Guidance（2026-12-28，Apache-2.0）
- Chrome/Edge/Firefox/MDN 共管的技能集：把現代 Web 平台
  最佳實踐嵌入 agent，糾正 LLM 預設舊寫法。CLI 可 search/
  retrieve 指南、legacy-scan 掃舊模式。
- 與 Astryx 分工：Astryx 是設計系統（組件/token），
  MWG 是平台能力（原生 API 優先）。遊戲交互適用：
  View Transitions 做場景/UI 轉場、dialog/popover 原生
  頂層做物品介紹與對話框、container queries 做響應式
  HUD、oklch 色彩空間管色板、scroll-driven animations
  做任務日誌、效能與無障礙原生優先、輕量 fallback
  不堆 polyfill。
- 用法：做 Web 介面時先 search 相關指南再寫，legacy-scan
  檢查既有原型頁。
