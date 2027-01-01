# E0 測試紀錄 · 2026-12-31

**桌面重播已跑通。iPhone 13 Pro Max 驗收待辦。** 這一批只驗證 E0。錄影已可重播，樣本中的字幕誤判也能以單人過濾減少。測試片只有一人和淺色牆，手指伸到臉部前方，沒有完整轉頭或雜亂背景。不可據此判斷手機速度、靜止髮邊品質或多人的穩定度。

## 量測結果

Apple M4 Max、macOS 27.2、Chrome 159.0.8154.113 無頭模式、Node 24.22.3、FFmpeg 8.1.1。MediaPipe Tasks Vision 0.10.32，CPU / XNNPACK、Selfie Segmenter landscape v1、WebGL 2。輸入 1280 × 720、30 FPS，輸出同尺寸。所有組別開啟時序平滑。表中每列各跑一次，速度差異不能當作統計結論。

| 次序 | 變動 | 合成幀 / 秒數 | 合成 FPS | 解碼幀 / 片長 | 字幕區疑似殘留幀 |
| --- | --- | --- | ---: | --- | ---: |
| 01 | 初版，限制擷取為 30 FPS | 299 / 10.0004 | 29.90 | 153 / 9.9093 秒 | 7 |
| 02 | 同幀取樣，移除擷取上限並預留封裝時間 | 304 / 10.1519 | 29.95 | 304 / 10.0935 秒 | 21 |
| 03 | 加入單人過濾，預設開啟 | 304 / 10.1523 | 29.94 | 304 / 10.0909 秒 | 0 |
| 04 | 同一版關閉單人過濾 | 305 / 10.1509 | 30.05 | 304 / 10.0813 秒 | 19 |

[四輪數據與影片校驗碼](results/e0-desktop.json)只含摘要。真人影像、原始逐幀紀錄及瀏覽器截圖留在本機。初版錄影未滿十秒且遺失大量畫面，已保留失敗紀錄。修正後以畫布變動驅動擷取，錄影計時 10.15 秒，讓編碼過程保有首尾餘量。用 ffprobe 實際解碼計數，不能用串流標稱幀率推算成片幀數。

- 第 03 輪分割前處理與推論 p50 / p95 為 5.1 / 5.7 ms，遮罩後處理及 WebGL 提交為 0.6 / 0.8 ms，最長合成間隔 52.9 ms。此處不含螢幕掃描與相機感光時間。
- 每次進入逐幀回呼時只用遞增的來源時間戳，從同一份快照產生 RGB 和 256 × 144 分割輸入。模型信心圖在回呼內讀取，先做選擇性平滑，再選最大四連通區與羽化。手在快速動作時仍有模糊，頭髮細節尚待真人近看。若手或道具與主體在遮罩上斷開，單人過濾也可能刪掉它們。遇到此情況請關閉單人過濾做對照。
- 原片約第 10 至 11 秒，右側黑色字母 C 偶爾混入合成畫面。固定觀測矩形左上角 (850,180)、大小 180 × 250，灰階值低於 24 的像素超過 100 即標為疑似殘留。第 03、04 輪分別有 0/304、19/304 幀達此條件，單幀峰值為 1 和 5799 個深色像素。兩次來源時間範圍約 1.37–11.47、1.30–11.43 秒，均涵蓋該動作。這是針對此片與村景的檢查，不能推算整體分割準確率或閃爍率。
- 5 項單元測試通過。Chrome 實跑檔案選取、三種檢視、錄影與 JSON 下載、錄影中斷判無效、結果清除、390 × 844 寬度檢查、模擬相機啟停及軌道釋放。瀏覽器測試攔截非本機請求，未偵測到外部連線。模擬相機只驗證控制流程。

## 乾淨安裝複驗

僅取預定提交的檔案到新目錄，依 README 從鎖檔安裝並重新下載模型，校驗碼吻合。5 項單元測試通過，單人模式 10.1506 秒合成 304 幀（29.95 FPS），錄影 10.0568 秒解碼 303 幀，字幕區疑似殘留 0 幀。編碼幀數與合成幀數可相差一幀，兩者分開記錄。

## 重現第 03 和 04 輪

先依 [README](README.md) 安裝，準備桌面 Chrome、ffmpeg 和 ffprobe。在 `experiments/mr-video` 內執行。程式會啟動暫時的 loopback 服務，測完關閉。每次重跑使用新目錄。

原始測試片為 Uprising Man 的 [Alphabets – Ghanaian Sign Language](https://commons.wikimedia.org/wiki/File:Alphabets_-_Ghanaian_Sign_Language.webm)，Wikimedia Commons，CC0 1.0。取開頭 16 秒、靜音縮至 720p，校驗碼見數據檔。不同 FFmpeg 建置可能產生不同的轉碼校驗碼。

```sh
mkdir -p samples
curl --fail --location 'https://upload.wikimedia.org/wikipedia/commons/d/d8/Alphabets_-_Ghanaian_Sign_Language.webm' --output samples/source.webm
echo 'fe1e673df3cd854aaea3214a6c2bb51344ec120a4162a024e5a752d698fa0d27  samples/source.webm' | shasum -a 256 -c -
ffmpeg -nostdin -ss 0 -i samples/source.webm -an -t 16 -vf scale=1280:720 -c:v libx264 -crf 17 -pix_fmt yuv420p -movflags +faststart samples/e0-720p.mp4
npm run replay -- samples/e0-720p.mp4 samples/single single
npm run replay -- samples/e0-720p.mp4 samples/control all
python3 test/check-letter.py samples/single samples/control
```

## 下一個決策

iPhone 13 Pro Max 在普通室內、雜亂背景下錄製，檢查 720p、未四捨五入的合成速度 ≥20 FPS、至少 10 秒可解碼影片與靜止邊緣觀感。JSON 的 `measurementValid` 只記載計時和錄製流程是否完整，`thresholds` 另記來源解析度和合成速度，`phoneAcceptance` 仍須人工確認。無真機證據前不進 E1。
