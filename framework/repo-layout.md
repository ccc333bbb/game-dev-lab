# Repo 目錄佈局（2026-12-31 重構）

原則：**遊戲進 `games/`，試稿台進 `experiments/`，知識進
`framework/`，部署副本進 `dist/`（不是源碼）**。新東西先問
「這是遊戲、試稿台、知識還是部署副本」，再放，不要就近塞。

## games/ — 所有遊戲，一款一資料夾

| 資料夾 | 遊戲 | 狀態 | 入口 |
|---|---|---|---|
| `wangyun-village/` | 望雲村正式版 | 主線；大改版已併入，改了什麼見 `games/wangyun-village/PLAYTEST-FIXES.md` | `cd games/wangyun-village && npm start`（Vite，不能直接開檔案） |
| `wangyun-idle/` | 望雲村放置 | 第二主線，單機原型 | `wangyun-idle.html` |
| `golden-island/` | 金毛小島 · 星星燈籠祭典 | 第三，約一半，擱置 | `golden-island-v3.html`（最新；`golden-island.html`/`-map2` 為舊版，`build_game*.py` 為產生器） |
| `bangkok-lunch/` | 曼谷午餐保衛戰 | 早期塔防，擱置練功 | `bangkok-lunch-td.html` |
| `tang-star-map/` | 長安星圖 | 早期 HD-2D，擱置練功 | `tang-star-map-hd2d.html`（`tang-star-map.html` 為舊版，`build_hd2d.py` 為產生器） |
| `gear-and-spell/` | 齒輪與咒文 · 霧都騎士 | 早期 3D，擱置練功 | `gear-and-spell.html` |

望雲村單 HTML 原型血統（v18 凍結參考）在
`experiments/shushan-village/`，不進 games/，避免與正式版混淆；
正式版合併回來後再決定 v18 去留。

## experiments/ — 只留試稿台

每個子目錄是一個可獨立開啟的試稿台/驗證台，不是遊戲本體：
anima-test、art3d-validation、combat、cpp-software-renderer、
dashboard、film、[mr-video](../experiments/mr-video/README.md)、ground-splat、paper-doll、paper-doll-3d、
pixel-building、rpg-core、shushan-village（各 atelier +
village-v18 凍結參考 + archive/ 舊版）、slashfx、spec-builder、
tts-test、ui-panels、vegetation、void-scythe、water-shader。

[video-vfx-lab](../experiments/video-vfx-lab/README.md) 是可獨立運行的離線短片試稿台。共用發布工具放在 [scripts/cf-temporary](../scripts/cf-temporary/README.md)。

試稿台長成遊戲時，整包移入 `games/<slug>/` 並在本文件登記，
不要在 experiments/ 裡繼續長大（idle 原型即因此移出）。

## 其他目錄

- `framework/` 知識樹與案例（cases/）；本文件在此。
- `designs/` 數值/循環設計 JSON（game-loop-forge）。
- `skills/`、`templates/`、`scripts/` 技能、模板、工具腳本。
- `dist/` 部署展示副本（四款舊遊戲的單檔拷貝 + 索引頁），
  **不是源碼**；源碼在 games/，改遊戲改 games/ 再同步 dist/。
  例外歷史：曼谷午餐原本只有 dist/ 副本，2026-12-31 已回填
  `games/bangkok-lunch/` 為源碼，dist/ 保留展示副本。

## 2026-12-31 重構清單（本地已執行，未推 GitHub）

- [x] `~/workspace/games/golden-island` → `games/golden-island/`（整包移動，18MB 含 art/ 與預覽圖）
- [x] `~/workspace/games/tang-star-map` → `games/tang-star-map/`（整包移動，3.3MB）
- [x] `~/workspace/games/gear-and-spell` → `games/gear-and-spell/`（整包移動）
- [x] 曼谷午餐：`~/workspace/games/` 下**沒有**此遊戲，源碼只剩
      `dist/bangkok-lunch-td.html`（與 proactivity 副本相同）；
      複製回填 `games/bangkok-lunch/bangkok-lunch-td.html`，
      dist/ 副本保留作展示。
- [x] `experiments/idle/wangyun-idle.html` → `games/wangyun-idle/`，
      experiments/ 不再放遊戲本體。
- [x] shushan-village 舊版歸檔：v11–v17 移入
      `experiments/shushan-village/archive/`（與既有 v2–v10 同處）；
      上層只留 v18（凍結參考）、各 atelier 試稿台、assets/。
      archive 內 HTML 的相對資產路徑按上層寫，直接開載不到資產，
      要跑舊版複製回上層（見 archive/README.md）。
- [x] 入口指標更新：AGENTS.md 驗證版改 v18、放置原型路徑改
      games/wangyun-idle/；games/README.md 改寫為遊戲索引。
- [x] 未動 `games/wangyun-village/`（大改版合併中）。
- [x] 未推 GitHub（等用戶批准）。

repo 外 `~/workspace/games/` 只剩 `agent-sprite-forge/`
（第三方工具，不是我們的遊戲），留在原地。

## 推 GitHub 前注意

- golden-island（18MB）與 tang-star-map（3.3MB）含大量
  PNG/WebP/JPG 與內嵌素材的 HTML；現行 push 工具為文字檔
  通道，二進位與超大 HTML 需另議（比照望雲村資產不進 git
  的既有規則，見 ASSETS.md），不要整包硬推。
- 歷史文件（framework/cases/ 等）中提到的舊路徑是當時紀錄，
  不回改；以本文件為現行佈局依據。
