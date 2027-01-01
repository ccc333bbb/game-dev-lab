# Game Dev Lab

一個人與 AI agent 協作的遊戲開發實驗室：拆解開源遊戲與
設計案例、沉澱方法論為知識樹與技能、並行開發原型，
逐步把「醜」這個最大問題系統性解決。

## 玩望雲村

水墨武俠瀏覽器 RPG，從標題玩到結局約 40–50 分鐘（推估），鍵鼠、手把、手機都能玩。
裝好 Node.js 22.12 以上，下載這個 repo 後執行：

```
cd games/wangyun-village
npm start
```

再用瀏覽器打開 <http://localhost:5173>。素材都在 repo 裡，不必另外抓。
詳細步驟見[說明](games/wangyun-village/README.md)，操作與攻略見
[遊戲手冊](games/wangyun-village/docs/MANUAL.md)。

## Video VFX Lab

[獨立短片實驗室](experiments/video-vfx-lab/README.md)可從合成示例開始，完成去背、雙劍標記、光軌、鏡湖倒影與半速對照。另有[通用 Cloudflare 臨時站工具](scripts/cf-temporary/README.md)，預設只在本機檢查。

## 方法

- 世界先於系統（玩家在世界內）／模擬先於世界（玩家俯瞰）
- 分解結構塊再組裝；素材、效果模組、系統特色分開收集
- 預設矩陣 × 種子隨機；生產規格即提示詞；驗收是量測
- 讀書法：先掃描讀薄（索引與覆蓋地圖），再深拆讀厚
- 試稿台與生產管線分離；迭代速度是第一性原理
- WBS 管理分支，GitHub 是紀錄本體，展示層可換

## 目錄

- `framework/` — 知識樹、研究筆記、拆解案例、WBS
- `skills/` — 遊戲開發技能（設計/美術/地圖/規格/操控）
- `experiments/` — 原型與試稿台，含 [MR Video Lab 即時換景](experiments/mr-video/README.md)
- `games/` — 遊戲正式版：[望雲村](games/wangyun-village/README.md)
- `AGENTS.md` / `CONTRIBUTING.md` / `TASKS.md` / `ASSETS.md` — 加入開發入口、任務看板、資產授權
- `templates/` — 共用模板

## 任務清單（最上層）

- [ ] 蜀山村莊：世界品質升級（地面/水體/植被/建築/人物）
- [ ] 紙娃娃：中式部件覆蓋與衣物生產路線
- [ ] RPG 底層：事件、戰鬥、存檔（換劇本不改底層）
- [ ] 開源遊戲拆解：索引深拆補知識樹缺口
- [ ] 生成工廠：帳號與管線拍板
- [ ] 多 AI 協作組織：帳號、分支、PR 驗證、sandbox
- [ ] 既有遊戲深化與實機驗收
- [ ] 社群共創參與（SAO 100 Floors 等）
- [ ] 介面設計系統與交互規範落地
- [ ] 發佈與展示：入口頁、儀表板、宣傳素材

具體進度見 `framework/progress-wbs.md`，不在此維護細節。
