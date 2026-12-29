# ASSETS — 資產授權表

Repo 原創程式與文件採 MIT（見 LICENSE，草稿可改）。
第三方資產各自授權如下；逐件登記在
`framework/assets-manifest.csv`，新素材下載時必須核實
授權並補登記。二進位資產多數不進 git（連接器只能推
文字檔），重建方式見 manifest 的 notes 欄。

## 🟢 可商用、免署名（CC0 / MIT / 公有領域）
| 資產 | 來源 | 授權 | 用途 |
|---|---|---|---|
| Universal Base Characters + Modular Outfits Fantasy | Quaternius | CC0-1.0 | 紙娃娃 65 關節基底與部件 |
| Universal Animation Library (UAL, Standard) | Quaternius | CC0-1.0 | 村民 / 主角動畫（裁剪版 Idle/Talking/Walk/Jog） |
| Stylized Nature MegaKit（經 Poly Pizza 逐件 GLB） | Quaternius via Poly Pizza | CC0-1.0（逐件核實） | 村莊植被 24 款，manifest 見 `experiments/shushan-village/assets/megakit-manifest.json`；壓縮版在 `assets/perf/` |
| Medieval Hexagon Pack 1.0 | KayKit (Kay Lousberg) | CC0-1.0 | art3d 驗證場景 |
| Kenney 各套件（City/Food/2D/Audio 等） | Kenney | CC0-1.0 | 候選素材庫（逐套核實） |
| Poly Haven HDRI / PBR / 模型 | Poly Haven | CC0-1.0 | 光照與材質（不含網站 logo/預覽圖） |
| ambientCG PBR 材質 | ambientCG | CC0-1.0 | 材質候選（法線選 OpenGL 版） |
| slashfx 刀光生成器與 flipbook | KanghyuckMoon | MIT | 四元素劍光（劍光青為自訂參數生成） |
| Golden Retriever Dog / Avocado / Lantern | Mint / Khronos glTF Sample Assets | CC0-1.0 | C++ renderer 試稿 |
| stb_image | Sean Barrett | Public domain | 貼圖解碼 |

Poly Pizza 是多作者平台：逐件授權不同（CC0 或 CC-BY），
只取 CC0 件進場，CC-BY 件必須登記署名。MegaKit 24 款
已逐件以 CC0 篩選，URL 清單在 megakit-manifest.json。

## 🟡 可用但有條件
| 資產 | 來源 | 授權 | 條件 |
|---|---|---|---|
| SimReady 村莊道具 kit（13/18 件） | NVIDIA SimReady | CC-BY-4.0 | 釋出時遊戲內署名 + 修改說明；已減面合併貼圖 |
| Mixamo 角色 / 動畫 | Adobe Mixamo | 免費商用、不可再散布原始檔 | 只能包進成品遊戲；原始檔**禁止**進公開 repo、禁止訓練 AI |
| LPC（Liberated Pixel Cup）部件 | OpenGameArt | 逐件 CC-BY / CC-BY-SA / GPL | 2D 路線候選，逐件核實，SA/GPL 件避開 |

## 🔴 只學思想，不抄碼不抄素材
- Wesnoth（GPL）、Cataclysm: Dark Days Ahead（CC-BY-SA）、
  Kandria（素材付費；上游拒絕 LLM 貢獻）— 拆解筆記在
  `framework/cases/`，只取設計思想。
- OpenCat 等無授權標示專案 — 只學做法。
- SAO 100 Floors 等粉絲 IP — 可參與共創，商業使用有邊界。
- 任何 NC（非商用）/ ND（禁止改作）素材不進場。

## 程序化自製資產（repo MIT 範圍）
中式衣物函數（交領長袍 / 短打 / 襦裙 / 圍裙 / 寬腿褲 /
頭巾）、建築斗栱與細節、竹林與天空邊界、水體 / 地面
shader、動物（鴨等）、水墨 UI 圖示、環境音（WebAudio）
皆為本 repo 程序化生成，隨 repo MIT 授權。
