# ASSETS — 資產授權表

Repo 原創程式與文件採 MIT（見 LICENSE，草稿可改）。
第三方資產各自授權如下；逐件登記在
`framework/assets-manifest.csv`，新素材下載時必須核實
授權並補登記。二進位資產多數不進 git（連接器只能推
文字檔），重建方式見 manifest 的 notes 欄。

## ⚠ clone 後第一步（不做就是空村）

二進位資產不進 git，所以 fresh clone 直接開
`experiments/shushan-village/village-v13.html` 會看到
空村：植被 0/24、主角與村民載入失敗、只剩房子地面。
先跑資產抓取腳本（Node ≥ 18，解 zip 需 python3 或 unzip）：

```bash
node scripts/fetch-assets.mjs           # 抓缺的資產並校驗（53 件）
node scripts/fetch-assets.mjs --check   # 只校驗清單
```

它從原始來源重抓 CC0 資產到正確路徑：Poly Pizza 逐件
GLB（植被 24 款 + 狗/貓/雞 → `assets/perf/`）、Quaternius
itch.io 免費 Standard 包三套（基底/動畫/服裝，免登入，
zip 快取 `.cache/assets/`，抽 gltf/bin/貼圖 →
`assets/villagers/`）。注意抓回的是**原版**資產：本地
`assets/perf/` 曾做貼圖壓縮（≤512px）、村民貼圖曾降
512px 並剝法線貼圖，原版較大但功能等價（壓縮流程見
`framework/perf-optimization.md`）。原版 gltf 引用法線/
ORM 貼圖且有 `_png` 後綴 bug，腳本已自動補齊與別名。

網路受限環境需放行：`static.poly.pizza`、
`quaternius.itch.io`（及其簽名 CDN）。放行不了就手動
下載 Standard 包，把檔案放進對應目錄再跑 `--check`。

### slashfx 劍光重建（無下載點）

四元素劍光是 slashfx（MIT）依 `experiments/slashfx/*.toml`
參數自產的 flipbook，png 不進 git。重建：

```bash
git clone https://github.com/KanghyuckMoon/slashfx
cd slashfx && cargo build --release
for e in swordcyan fire water lightning; do
  ./target/release/slashfx flipbook --element \
    ../game-dev-lab/experiments/slashfx/$e.toml \
    --path sweep --out /tmp/slash-$e
done
# 把產出的 *_sweep.png 放到 experiments/slashfx/，
# 再跑 node scripts/fetch-assets.mjs 複製到村莊 assets/
```

技能圖示 `assets/ui/skill_*.png` 是 sweep 幀裁切；
缺時腳本以 sweep 圖代替（可用，僅較大）。

### 基準圖 benchmark-dawn.webp

`experiments/shushan-village/benchmark-dawn.webp` 是
2026-12-27 用戶批准的清晨氛圍基準，來源是初版村莊
`village.html` 的場景截圖（相機 34,30,50、目標 2,1,3、
晨光 0xffe2b0、霧 55–150，參數寫在該檔場景段）。
webp 不進 git；重建：起本地 server 開 `village.html`，
等載入完成截圖存回同路徑，或直接以 v13 村莊全景
截圖作新基準（須用戶重新批准才可換基準）。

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
| 00GameDevs VFX Library（109 程序化 3D 特效） | 00vchannel | MIT | Three.js 特效候選（武器拖尾/劍雨/護盾/霧）；零貼圖零 GLB，單檔拷貝進場；目標 three ≥0.186，村莊 0.170 引入前先試稿台驗證，見 `framework/cases/vfx-library-00.md`；官網 UI/品牌不在授權範圍 |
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
| Quixel Megascans / Megaplants（Fab 全庫免費，~23,000 件） | Quixel / Epic | Fab Standard License（非 CC0） | 可商用、不限引擎、**允許訓練 AI**；原始檔不可單獨再散布、**禁止進公開 repo**，只能本地/私人存放包進成品；需 Epic 帳號領取，商用前重讀 EULA；寫實風格不進望雲村，未來寫實遊戲候選，見 `framework/cases/quixel-megascans.md` |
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
