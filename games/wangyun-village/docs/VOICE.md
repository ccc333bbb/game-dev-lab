# 配音與繁體字型

## 遊戲內

19 位人物共 413 句中文合成語音，含街頭招呼及有分支的 NPC 對話，使用八套聲線，角色另有語速與音高設定。旁白、括號裡的動作、玩家選項與結局文字保留字幕。不同人物可能有相似的聲線，合成發音也可能誤讀姓氏、多音字或情緒。

在設定中可關閉「人物配音」。語音同時受總音量和音效控制。先開聲，顯示當前一句時才抓該句的 MP3，過場、換頁、靜音時取消先前的請求，閒話退場或開戰時停止招呼。下載中斷保留文字，不自動翻頁。播放時不連語音服務。

## 重做配音

角色的聲線、語速與音高現在由 [bindings.json](../data/bindings.json) 的 actors 提供。先檢查對應聲線在模型目錄中。檔名由角色 ID 和台詞決定，換聲線但保留原台詞時，先在獨立工作副本移出該角色的舊音檔再生成，避免續跑機制跳過。測試劇本不進正式語音清單。

原稿在 `data/dialogues/`、`data/npcs.yaml` 與 `data/modules/*/npcs.yaml`。用 [Kokoro-82M ONNX](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/1939ad2a8e416c0acfeecc08a694d14ef25f2231) 的通用普通話聲線，在開發機離線合成。權重依 Apache-2.0 發布。遊戲只散布自製台詞的合成音檔，不含模型或第三方錄音。

1. 在專案外準備模型目錄，保留該版本的 `onnx/model_quantized.onnx`、`voices/z*.bin` 和原模型的 [config.json](https://huggingface.co/hexgrad/Kokoro-82M/blob/main/config.json)。在 Python 虛擬環境安裝下方工具，另需系統的 FFmpeg、Node.js 與遊戲的 npm 套件。
2. 在遊戲目錄執行以下指令。程式轉換讀音供合成，不改繁體字幕。輸出為 24 kHz、單聲道、48 kbps。中途停下後可續跑。

```sh
python3 -m pip install 'misaki[zh]==0.9.4' opencc-python-reimplemented==0.1.7 numpy==2.6.0 onnxruntime==1.32.0
node --experimental-strip-types tools/voice-lines.ts
python3 tools/voice.py /path/to/kokoro
npm test -- tests/spoken.test.ts tests/audio.test.ts
npm run build
node tools/audio-live.mjs
```

3. [台詞清單](../tools/voice-lines.ts)和遊戲共用[檔名規則](../src/spoken.ts)。改字會產生新檔名。測試逐一核對檔名，依結果移除失效的舊檔。若只改了念法或聲線，先移開要重錄的那些 MP3 才會重做。
4. 先聽變更的句子，再從標題開聲，確認手動快翻、同時關閉音效與角色語音、斷線時的字幕。瀏覽器自動測試檢查音訊輸出與取消時機，不能代替實機試聽。

## 望雲宋

在使用者同意的字型授權例外下，把 [Noto Serif CJK TC 2.003](https://github.com/notofonts/noto-cjk/tree/main/Serif) 的 Regular 字重轉為改名子集 Wangyun Song。原作者 Adobe、Google，詳見隨附的 [SIL OFL 1.1](../public/assets/font/OFL.txt)。新增中文時在遊戲目錄重跑以下指令，連同新字型一起提交。

```sh
python3 -m pip install 'fonttools[woff]'
python3 tools/subset-font.py /path/to/NotoSerifCJK-Regular.ttc
```

腳本從介面、原始碼與劇本取字，缺少漢字會報錯。CSS、地圖及招牌畫布共用字型。無法載入時仍可用裝置字型遊玩。
