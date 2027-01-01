# Case: SpriteKiln（2026-12-31 收藏分析）

> 本體 [LucasJRamos/spritekiln](https://github.com/LucasJRamos/spritekiln)
> （2026-10-21 建 repo，查證時 254 stars / 32 forks / 84 commits，
> v0.4.0 2026-11-12）。前身是遊戲 Hunt Tower 的內部工具 `pxforge`。
> 回連 [spritecast.md](spritecast.md)、
> [pixel-building-workshop.md](pixel-building-workshop.md)、
> [gpt63-game-collection.md](gpt63-game-collection.md) #12 ply2d、
> [paper-doll-knowledge.md](../paper-doll-knowledge.md)。
> 證據等級：📄 README 文件為主，**未實跑**（執行克隆程式碼需批准）。

## 一句話

**角色是一份小 YAML：骨架 + 程序化 3D 形狀 + 材質 + 動畫，
渲染成八方向（俯視 3/4）或側視像素精靈。** 一致性由構造強制——
同一相機、同一世界光、同一色板貫穿所有方向與幀；改帽子大小是一行
編輯，不是重畫 300 幀。專為 coding AI 駕駛而設計：人下指令，
AI 寫 spec、渲染、看圖、修正。

## 基本資訊

- 類型：精靈生產管線（非遊戲）；純 Python（numpy/Pillow/PyYAML），
  Python 3.10+，無 GPU、無 Blender；pipx 安裝 `spritekiln[mcp]`，
  `[fast]` 編譯渲染器約 6× 快 📄。
- 輸出：atlas + normal map（動態光）+ emissive 層 + Aseprite 相容
  JSON + 逐幀 sockets（槍口/手/打擊點）+ GIF/contact sheet；
  引擎整合 Godot 4 / Unity 2022.3+ / MonoGame，generic 吃
  Aseprite JSON（Phaser/LÖVE/Defold/GameMaker）📄。
- 展示量級：Thor 俯視 100px、13 clips × 8 向 = 696 幀；
  Ranger 64px、4 clips × 8 向 = 288 幀；RIN-7 側視 48px、
  7 clips 84 幀。皆由 Claude Code 從 splash art 做出 📄。

## 劇情 / 玩法

無劇情、無玩法——是工具。但它把「遊戲語義」寫進產物：
逐幀精確時長、gameplay events（`hit`/`step_l`/`windup` 落在
正確幀）、pivot 在地面供 y-sorting、sockets 逐幀座標。
與 VfxSmith 的 rig-binding 同一規律：**判定幀與掛點進產物本體，
不留在工具裡**。`validate` 可查 timing target（如「impact 在
300ms」）、浮空部件；QA 報告查裁切/色板/剪影穩定度。

## 美術

- **風格先行訪談**：第一件資產前，AI 先問視角/螢幕像素高/方向數/
  色彩/描邊/著色/比例/臉部露出/動畫手感/參考圖，答案存
  `spritekiln.toml`，之後每件資產自動套用，只在用戶要求時改。
  即我們「selector 選擇內化為 preset 自動套用、不是表單」的現成實作，
  且 renderer 真的執行它（outline、soft/flat/toon 著色、內線、
  dither、光），`style preview` 並排看選項 📄。
- **建模詞彙**：骨骼帶表達式（`"0.045*sin(p)"`）、2-bone IK、
  `_L`/`_R` 鏡像部件；SDF 形狀從橢球/膠囊等平滑融合體，0.3 起
  加擠出/旋轉剖面、管、殼、平面切、倒角階梯融合——刀刃/甲片/
  帽簷/披風有銳邊，不再是充氣團塊 📄。
- **材質**：palette ramps + finishes（metal/soft/matte/glossy）
  帶高光/摺痕/邊光；surface paint 在表面畫條紋/鉚釘/徽記不加幾何；
  emissive/glow、雙面膜 📄。
- **bases 與 kits**：`extends: humanoid` + 20 個內置 kits（武器/
  盾/頭飾/披風/腰帶/頭/髮）帶參數，角色只述說自己獨有的部分，
  騎士範例約 20 行 📄。這是紙娃娃契約的另一種形態：共享基底 +
  參數化部件 + 配方即角色定義。
- **辨識層工具**：`review.keep` 把不可丟的特徵（「琥珀色鏡片」）
  綁到部件，每次渲染 QA 報告它在哪個方向/幀停止可讀；
  `pose --focus head` 臉部特寫；`review` 量 value range/對比/
  每材質像素數/可讀性，並在自家遊戲地板（`--bg`）與光色
  （`--tint`）下預覽。對照我們身份層驗收（遮標籤可辨識）：
  它把「特徵可讀性」變成逐幀量測，是可借的驗收口徑 📄。
- **動畫**：表達式循環或 keyframes + 逐幀時長/tween/easing/
  smears/逐方向 cheat；`arcs` 把一 clip 幀畫成 ghost 並描手/腳/
  socket 路徑，走路報告不滑腳的地面速度——正對我們 foot-trajectory
  anti-slide 與動作接觸量測缺口 📄。
- **splash art 路**：`ref prep` 摳圖抽色板，`ref compare` 以
  pitch 校正 IoU 評剪影並說要改什麼、顏色偏離多少 📄。

## 引擎/技術

```
spec.yaml ─► 骨架+IK ─► SDF 形狀 ─► raymarched 渲染 ─► pixelize ─► atlas+JSON
             表達式逐幀    擠出/旋轉/    色/法線/深度/    色板 ramp/    +normal/emissive
             循環/鍵/事件   管/切        paint,3x超採樣   描邊/專案風格  +GIF/QA
                                        固定世界光
```

- 光固定在世界、模型轉向，八方向著色連貫——與像素建築工坊
  「固定俯角同一渲染器」同規律：一致性來自單一渲染管線，
  不是逐張要求 📄。
- **Agent 介面（對我們最值錢）**：一套指令給所有 assistant
  （Claude Code/Codex/Gemini/Copilot/Cursor/generic AGENTS.md，
  `init --ai` 從單一源頭生成）；MCP server 工具回傳圖片；
  spec 有 JSON Schema；錯誤帶 `file:line:column`；給看不見圖的
  assistant 一份「數字版美術指導 review」。分工 recipe：
  modeler 建形 → art director 對照原畫 review → modeler 修 →
  animator 動畫 → director 再 review 📄。
- 速度：`pose --dirs all` 約 1 秒/方向 📄；draft 預覽、渲染快取
  （重打光不重追蹤）；`pose --changes` 只顯示改動方向，省 AI
  上下文。效能數字為 README 宣稱，未實測 ❓。

## 數值 / 運營

- 無經濟數值。成本結構是它與 SpriteCast 的分水嶺：**全本地免費**，
  無 API key、無 credits；代價是 AI 的 token 與迭代輪數
  （`spritekiln usage` 量 session 用量 📄）。
- 運營：GitHub 開源，2026-10-22 首發至 11-12 已 v0.4，四版
  迭代快；多語 README（英/葡/韓/日/簡中）；單人維護 🔍。

## 授權

- 程式碼/文件/整合：**MIT** 🟢。
- 範例資產（gargoyle/hunter/knight/Wren、道具、templates 與
  kits、gothic/props 色板、範例精靈）：**CC0 1.0** 🟢——
  kits 可直接用、可改作、商用無署名義務。
- Showcase 資產（Templar/Huntress 出自 Hunt Tower；RIN-7/Ranger/
  Thor 的 splash/渲染/截圖）：© Lucas Ramos **all rights
  reserved，僅供演示** 🔴——學做法不抄角色。
- `REUSE.toml` 逐路徑標授權，登記範式值得學。
- 自己 YAML 產出的精靈權利 README 未明文宣示 ❓，正式商用前
  讀 LICENSE/terms 原文確認（工具 MIT + 自有 spec，推測乾淨，
  但不以推測登記）。

## 與現有收藏對接（四條 2D/2.5D 精靈路線定位）

| 路線 | 輸入 | 一致性來源 | 成本 | 產物 |
|---|---|---|---|---|
| **SpriteKiln** | YAML spec（AI 寫） | SDF 幾何 + 單一渲染器 | 免費本地 | 八向像素 + normal/emissive + events/sockets |
| SpriteCast | 插畫 → 3D guide → AI 重繪 | 幾何管姿勢、模型管畫風 | $0.54–2.9/角色 | 八向 strips + 陰影 + anchor |
| ply2d/sprite-stacking | GLB/OBJ/VOX 切片 | 切片堆疊假 3D | 免費（MIT） | 2.5D 渲染層（runtime） |
| 像素建築工坊 | 參數 recipe | 確定性渲染、配方內嵌 PNG | 免費（圖集 🟡） | 建築 1/2/4/8 向 PNG |

- **SpriteCast 的免費對照組**：同樣「3D 負責動、一致性由幾何
  強制」，SpriteCast 靠圖像模型重繪換畫面質感（付費、會漂），
  SpriteKiln 靠 SDF 程序化換零成本與逐幀確定（免費、風格上限
  受程序化造型詞彙限制）。按「花錢的先不用」，SpriteKiln 是
  現在就能驗證的那條；SpriteCast 試驗（約 $0.75）可等它
  驗完風格上限再決定要不要花。
- **像素建築工坊的角色版**：建築有參數化確定性渲染器了，
  角色一直缺——SpriteKiln 正補。兩者同規律（參數即規格、
  配方可重產、CLI/agent 介面、ink/bbox 式數字驗收），
  2.5D 望雲村可建築走工坊、角色走 Kiln，俯角需對齊
  （工坊實測 32° 門面可讀；Kiln 俯視 3/4 具體 pitch 未查 ❓，
  對齊是試產第一件事）。
- **ply2d 的上游**：ply2d 是 runtime 切片渲染層，吃 GLB；
  Kiln 是離線烘焙精靈集。兩者不衝突：若 2.5D 採烘焙精靈，
  Kiln 產角色、工坊產建築；若採 ply2d runtime，Kiln 的
  YAML 骨架/動畫語義（events/sockets/時長）仍可作規格參考。
- **紙娃娃契約**：`extends` + kits + 參數 ≈ 共享骨架 + slot
  部件 + 配方 JSON 的像素烘焙後端；換裝改一行參數重渲染，
  比 SpriteCast 換裝重畫（$0.12/look）便宜且不漂。中國服飾
  缺口（斗笠/長袍/髮髻）可用 kits 形式自建部件——SDF 擠出/
  旋轉剖面做斗笠簷、tube/shell 做長袍下襬，是具體可試的
  建模路徑 🔍，垂墜感上限需實產驗證。
- **金毛小島**：八向像素村民/主角若重做，免費候選；
  normal map 讓精靈吃場景光，正對 HD-2D 縫合（精靈受光、
  色溫一致）需求，夜祭燈籠光可打在角色身上 📄🔍。
- **可學規律（不裝也學）**：①風格訪談存檔、renderer 執行
  preset；②`review.keep` 特徵可讀性逐幀量測；③`arcs`
  動作路徑圖 + 不滑腳地面速度報告；④錯誤 file:line:column +
  JSON Schema + 數字版 review 給盲眼 agent；⑤REUSE.toml
  逐路徑授權登記。

## 未驗證 / 風險

- **未實跑**：執行克隆程式碼需用戶批准；上述全為 📄 文件證據。
  免費驗證法：一名望雲村村民（福伯，brief 已有）寫 YAML →
  `pose --dirs all` 看八向剪影 → idle/walk 渲染 → 與紙娃娃/
  像素街景並排盲評（俯角、色板、像素密度是否同場）。
- 程序化造型上限：SDF 融合體易出「充氣感」，0.3 銳邊詞彙
  是否夠做中式服裝/髮髻/斗笠，未驗證 ❓；showcase 是作者
  精選（demo 折扣），普通 spec 的下限未知。
- 臉部：64px 八向臉部可讀性是它自家訪談題目，身份層
  （髮/臉/體型/膚色遮標籤可辨）在像素尺度能做到幾分 ❓。
- 版本年輕（2026-10 建、v0.4），0.3 改過著色——升級會改
  既有資產外觀，釘版本、spec 入庫可重產是自保法。
- 產出權利未明文 ❓（見授權節）；showcase 角色 🔴 不抄。
