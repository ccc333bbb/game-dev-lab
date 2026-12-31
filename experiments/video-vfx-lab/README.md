# Video VFX Lab

用同一段動作做實景光效、日蝕鏡湖和半速三欄對照。先跑自製的雙劍動畫，再換成自己的素材。影片處理、標記與驗收都在本機，公開發布是獨立步驟。

[Agent 接手](AGENTS.md) · [實測與限制](VALIDATION.md) · [通用 Cloudflare 工具](../../scripts/cf-temporary/README.md)

## 第一輪，從乾淨環境產生成片

使用 Python 3.12、FFmpeg 7 以上與 ffprobe，FFmpeg 需提供 libx264、AAC 和 FFV1。下列指令適用於 macOS / Linux shell，從 repo 根目錄開始。安裝 Python 套件後即可離線重跑，無需相機、模型、遊戲資產或帳號。

```sh
cd experiments/video-vfx-lab
python3.12 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
python -m unittest -v
python vfx.py demo --out runs/demo
```

打開 `runs/demo/site/index.html`。預期原速各 72 幀、半速 144 幀。比較金劍在前與青劍繞到身後的遮擋，再看快速回旋和水面倒影。桌面可直接打開檔案預覽，若要在本機試下載，可執行下列指令並開啟 <http://127.0.0.1:8788/>。結束按 Ctrl+C。

```sh
python -m http.server 8788 --bind 127.0.0.1 --directory runs/demo/site
```

每輪用新的輸出目錄。Lab 只在自身的 `runs/` 或 repo 外建立結果。中斷時保留已寫好的檔案供檢查，不把半成品當成成功。短片從 720p 開始，三欄母片使用原寬的三倍，4K 片請先在本機縮小。

## 第二輪，換一支影片

範例用環境變數 `CLIP` 指向本機影片。先將來源轉成正向、方形像素、固定幀率的工作片。建議 MP4 或 MOV，也接受 FFmpeg 可讀的 WebM、MKV 和 AVI。若省略 `--fps`，採 ffprobe 的 r_frame_rate。手機變幀率素材請指定目標值，可用 `30000/1001`。

```sh
CLIP="$HOME/Movies/input.mp4"
python vfx.py prepare "$CLIP" --fps 30 --out runs/guide
```

1. 打開 [annotate.html](annotate.html) 的**本機檔案**，選取 `runs/guide/source.mp4`，填入終端顯示的精確幀率與總幀數。想先練習可載入示例的 `source.mp4` 和 `cues.json`，示例幀率為 24。
2. 選一把劍，點護手再點劍尖，至少標起點與終點。轉折、遮擋、脫手和落回手中要加點。設定「身後」會讓人物遮住該劍，「離手」停用局部吸附。完全消失期間取消顯示，出現時再加鍵。下載標記到本機，例如 `runs/guide/cues.json`。不用劍光就省略 `--cues`。
3. 以同一支來源、同一幀率重跑。下例使用 macOS 原生 Vision，需 Swift 與 Xcode Command Line Tools。若沒有人像或換成其他環境，見下一節。

```sh
python vfx.py render "$CLIP" --fps 30 --vision \
  --cues runs/guide/cues.json --out runs/shot01
python vfx.py verify runs/shot01
```

### 遮罩與自訂背景

四種模式擇一。要另加一張自己的場景，於 render 或 demo 加上 `--background /path/to/still.png`。背景會置中裁切，額外產生 `custom.mp4`，它不會進入分享包。

| 參數 | 來源與適用情況 |
| --- | --- |
| `--green` | 對綠幕做色鍵。綠色衣物也可能消失 |
| `--mask /path/to/matte.mkv` | 外部灰階影片，白為前景。畫面比例、幀數和準備後的時間戳需相符，可提供逐幀修過的遮罩 |
| `--vision` | macOS Apple Vision 人像分割，依賴 Apple 原生框架 |
| `--mediapipe` | 使用 Google Selfie Segmenter landscape v1，以下提供獨立安裝方式 |

MediaPipe 有自己的 OpenCV 依賴。請另開 Python 環境，避免與 headless 版混裝。首次執行 `person.py` 會下載[固定模型](https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter_landscape/float16/1/selfie_segmenter_landscape.tflite)到忽略版控的 `.models/`，校驗 SHA-256。渲染時只讀本機模型。此模型較適合上半身，遠景、快速手部和細道具需要目視檢查。參考 [Google Image Segmenter](https://developers.google.com/edge/mediapipe/solutions/vision/image_segmenter?tab=Python)。

```sh
python3.12 -m venv .venv-person
.venv-person/bin/python -m pip install -r requirements-person.txt
.venv-person/bin/python person.py
.venv-person/bin/python vfx.py render "$CLIP" --fps 30 --mediapipe --out runs/shot02
```

### 讓另一位 Agent 直接產生標記

以下為合成座標範例，適用於 24 fps 且至少 13 幀的片段。兩條陣列依序為青劍、金劍。幀號從 0 起嚴格遞增，原點在左上，座標以寬、高正規化，容許 −0.5 至 1.5。只有第一和最後一個關鍵幀之間會出現光效。端點線性插值，其他欄位沿用前一個關鍵幀，亮度 gain 從 0 到 1。

```json
{
  "fps": "24",
  "tracks": [
    [
      {"frame": 0, "guard": [0.46, 0.55], "tip": [0.18, 0.32], "behind": true},
      {"frame": 6, "guard": [0.50, 0.53], "tip": [0.54, 0.15], "airborne": true},
      {"frame": 12, "guard": [0.62, 0.58], "tip": [0.91, 0.43], "gain": 0.8}
    ],
    []
  ]
}
```

## 產物與重跑

| 檔案 | 用途 |
| --- | --- |
| `source.mp4`、`matte.mkv`、`tracks.json` | 工作片、無損遮罩與逐幀像素座標。confidence 只描述局部對比，無法代表追蹤正確率 |
| `room.mp4`、`eclipse.mp4` | 實景與鏡湖原速成片，複製工作片第一條 AAC 音軌，沒有聲音時維持無聲 |
| `light.mp4` | 黑底光效層，身前與身後的遮擋已烘入，可用濾色混合 |
| `triptych.mp4` | 左為工作片，中為實景，右為鏡湖。逐幀重複兩次，無聲，完整構圖 |
| `checks.json` | 解碼後幀數、時間戳與音軌核對通過後的摘要，另有三欄逐幀最低 PSNR |
| `site/` | 僅含播放頁、三張封面與三支壓縮 MP4。**三欄含原始畫面，其他成片可能含人聲** |

`--no-gallery` 可先略過打包，日後用 `python vfx.py pack runs/shot01` 重新驗證並建立尚不存在的 site。每檔上限 5 MiB，封裝器會降低碼率與解析度，無法達標時請縮短影片。檢查失敗的 run 不要對外分享。

## 瀏覽器驗收與發布預檢

可選用 Node.js 22.12+、npm 和本機 Chrome，或以 `CHROME_BIN` 指向可解碼 H.264 的 Chromium。以下仍在 Lab 目錄。標記測試固定用 72 幀示例，展示測試只在 127.0.0.1 暫時提供七個檔案。命令均不發布。

```sh
npm ci --ignore-scripts --no-audit --no-fund
node check-annotate.mjs runs/demo
node check-gallery.mjs runs/demo/site
node --test ../../scripts/cf-temporary/test.mjs
node ../../scripts/cf-temporary/cli.mjs runs/demo/site --name vfx-review
```

只有使用者授權公開這批素材後，才依[通用臨時站操作說明](../../scripts/cf-temporary/README.md)進行。另有[早期即時相機與 WebGL 試稿台](https://github.com/fallrising/game-dev-lab/pull/3)，兩者可以分開執行。
