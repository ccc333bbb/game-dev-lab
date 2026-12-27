# 免費遊戲素材庫盤點與授權表

盤點日期：2026-12-27。授權以各站官方頁面為準，下載當下再確認一次；
本表是工作紀錄，不是法律意見。

## 原則

1. **世界先於系統**：先選一套風格統一的資產套件把場景建成立，
   無角色走查通過後才加玩法系統。
2. **一個世界一套主套件**：不同套件的比例、色板、貼圖風格不同，
   混用正是「不和諧」的來源。主套件之外只補單品，並做風格對齊。
3. **授權分級**：
   - 🟢 CC0：商用、修改、再散布皆可，不需署名。優先。
   - 🟡 CC-BY / OGA-BY / QAL / Mixamo 條款：可用，但要署名或有
     再散布限制，必須逐項登記在 `assets-manifest.csv`。
   - 🔴 CC-BY-SA / GPL / NC / ND：條件會傳染或禁止商用，
     原則上不用，除非該世界明確接受。
4. 每個實際下載的資產都要登記：名稱、來源 URL、授權、作者、
   下載日期、檔案路徑、用途。CC0 也登記，方便日後查證。

## 3D 模組化套件（建世界的主力）

| 來源 | 內容 | 規模 | 格式 | 授權 | 評級與備註 |
|---|---|---|---|---|---|
| [Kenney](https://kenney.nl/assets) | 城市、自然、地牢、城堡、家具、食物、載具等 50+ 個 3D 套件，另有 2D/UI/音效 | 每套數十至數百件 | GLB、FBX、OBJ | 全部 CC0 | 🟢 風格最統一、色板共用，適合整套建世界；造型偏玩具感。注意模型引用 `Textures/colormap.png`，要一起複製 |
| [Quaternius](https://quaternius.com) | MegaKit 系列（中世紀村莊、城市、自然、奇幻道具）、動畫角色/怪物/動物 | 84 套、約 4,160 件 | glTF、FBX、OBJ、Blend | 82 套 CC0；最新 2 套為 QAL（可商用、不可再散布資產本身） | 🟢/🟡 模組化環境最完整，動畫資產多；下載前看該套授權標示 |
| [KayKit](https://kaylousberg.itch.io) | 地牢（200+ 模組件）、中世紀六角格、城市建造、冒險者/骷髏角色、161 個動畫 | 17 套 | FBX、glTF、OBJ | 免費層 CC0（付費層加內容與 .blend） | 🟢 單張漸層圖集、造型厚實好讀，適合 RPG/地牢/策略地圖 |

## 單品補充與寫實材質

| 來源 | 內容 | 規模 | 格式 | 授權 | 評級與備註 |
|---|---|---|---|---|---|
| [Poly Pizza](https://poly.pizza) | 多作者低多邊形單品搜尋（含 Kenney、Quaternius 上架） | 10,700+ 件 | GLB（API）、OBJ/glTF | 逐件 CC0 或 CC-BY | 🟢/🟡 找特定物件最快；用授權篩選只看 CC0，CC-BY 要登記署名。API 需免費 key |
| [Poly Haven](https://polyhaven.com) | HDRI、PBR 材質、寫實模型 | 1,000+ HDRI、875 材質、500+ 模型 | EXR/HDR、JPG/PNG、glTF、Blend | 全部 CC0 | 🟢 光照與寫實表面的首選；有免費 API。CC0 只涵蓋資產本身，不含網站 logo/預覽圖 |
| [ambientCG](https://ambientcg.com) | PBR 材質、貼花、HDRI、地形 | 2,000+ 材質、420+ HDRI | JPG/PNG 圖組、EXR | 全部 CC0 | 🟢 材質庫最大；法線貼圖選 OpenGL 版（`NormalGL`） |
| [Khronos glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets) | PBR 範例模型（酪梨、燈籠柱等） | 150 件 | GLB | 逐件：多數 CC0 或 CC-BY，少數不可商用 | 🟡 品質高但逐件查授權；我們已用 Avocado、Lantern（皆 CC0） |
| [Mint](https://mint.gg/free-3d-models) | AI 生成低多邊形模型 | 數百件 | GLB | 宣稱 CC0 | 🟡 我們已用金毛模型；AI 生成資產的權利基礎較弱，重要角色建議換手工資產或自製 |

## 角色與動畫

| 來源 | 內容 | 授權 | 評級與備註 |
|---|---|---|---|
| KayKit Adventurers / Skeletons | 綁骨動畫角色＋武器 | 免費層 CC0 | 🟢 與 KayKit 場景同風格 |
| Quaternius 角色/動物包、Universal Animation Library | 動畫角色、120+ 可重定向動畫 | CC0（逐套確認） | 🟢 動物動畫對金毛主角最有用 |
| Kenney Mini Characters | 動畫小角色 | CC0 | 🟢 |
| [Mixamo](https://www.mixamo.com) | 人形角色＋2,500+ 動作捕捉動畫、自動綁骨 | 免費、免版稅商用；**不可再散布原始檔**、不可訓練 AI | 🟡 需 Adobe ID；只能包進成品遊戲，不能把原始檔放進公開 repo |

## 2D / HD-2D

| 來源 | 內容 | 授權 | 評級與備註 |
|---|---|---|---|
| Kenney 2D | 圖塊、精靈、UI、字體、音效 | CC0 | 🟢 |
| [OpenGameArt](https://opengameart.org) | 社群圖塊/精靈/音樂/音效，含 LPC 系列 | 逐件 CC0、CC-BY、CC-BY-SA、OGA-BY、GPL | 🟡 只篩 CC0/CC-BY；SA/GPL 原則不用。風格逐件差異大 |
| [itch.io 免費資產](https://itch.io/game-assets/free) | 獨立作者圖塊包、角色包 | 逐包由作者定 | 🟡 品質高但授權逐包讀；注意「免費下載」不等於可商用或可再散布 |

## 音效、圖示、字體

| 來源 | 內容 | 授權 | 評級與備註 |
|---|---|---|---|
| Kenney Audio | UI 音效、衝擊、音樂片段 | CC0 | 🟢 |
| [Freesound](https://freesound.org) | 環境音、音效 | 逐件 CC0/CC-BY/NC | 🟡 篩 CC0/CC-BY 並登記 |
| [game-icons.net](https://game-icons.net) | 遊戲圖示 | CC-BY 3.0 | 🟡 需署名 |
| [Google Fonts](https://fonts.google.com) | 字體 | 多數 OFL | 🟢 可嵌入遊戲；逐字體確認 |

## 對我們各世界的建議主套件

| 世界 | 主套件 | 補充 |
|---|---|---|
| 金毛小島（海岸節慶） | Quaternius Stylized Nature MegaKit + Medieval Village | Poly Pizza 單品（鳥居、燈籠需自製或找 CC0）；Poly Haven HDRI 打光 |
| 曼谷午餐保衛戰（城市） | Kenney City Kit（Roads/Commercial）或 Quaternius Downtown City MegaKit | Kenney Food Kit |
| 長安星圖（唐代夜市） | 無現成唐代套件：KayKit Medieval Hexagon 打底＋自製關鍵建築 | ambientCG 材質（磚、瓦、木）；燈籠用 emissive 材質 |
| 齒輪與咒文（蒸汽龐克英格蘭） | KayKit Dungeon + Quaternius Fantasy Props | Poly Haven 金屬/石材 PBR |
| 策略/六角地圖 | KayKit Medieval Hexagon | Kenney Hexagon Kit |

## 已實際使用的資產

登記在 `assets-manifest.csv`（同目錄）。目前三件皆 CC0：
金毛（Mint）、酪梨與燈籠柱（Khronos Sample Assets）。

### NVIDIA SimReady（2026-12-27 用戶提供）

- 3285 件免費 3D 道具，Hugging Face 託管，**CC BY 4.0**
  （商用可、需標出處與修改說明——黃燈，逐件登記）。
- 無人物/動物/整棟建築；強項是道具密度：food 567、
  kitchenware 180、box 154、dishware 111、decor 104、
  handTool 97、grocery 90。
- 原廠 USD 面數與貼圖巨大（19 件 126 萬面、貼圖 1.9GB），
  必須減面+貼圖合併。工具：typeu910722-gife/nvidia-simready-3d
  （MIT，中文搜尋、自動減面、KTX2 壓縮、碰撞體、
  three.js 擺放程式；19 件減至 9,144 面、貼圖 64MB，
  壓縮後 16MB）。
- 蜀山村莊可用：木椅/木凳/木長椅、陶鍋、柳編籃、米袋、
  貨架、圍欄、盆栽、鐵匠手工具、糧食店/小賣店貨品。
  現代塑膠/醫院/工業件避開，風格混搭提醒適用。
- 定位：道具密度層，與參數化建築（結構層）、
  生成工廠（地標層）互補。
