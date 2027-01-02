# 望雲村

水墨武俠瀏覽器 RPG。兩座村、一條山道、一處劍塚，三種結局。主線加支線估計 40–50 分鐘。

![標題畫面](docs/img/title.webp)

[內容製作與範本](docs/CONTENT-AUTHORING.md) · [存檔升版](docs/CONTENT-MIGRATION.md) · [架構審查](docs/ARCHITECTURE-AUDIT.md) · [隔離短篇《借潮》](docs/HARBOR.md) · [驗收](docs/STRESS-TEST-REPORT.md)

## 開始玩

需要 [Node.js](https://nodejs.org/) 22.12 以上（到官網裝 LTS 版即可），以及支援 WebGL 2 的瀏覽器。建議用電腦版 Chrome 或 Edge；Firefox 與 Safari 還沒有測過。

1. 下載這個 repo：GitHub 頁面上按 **Code → Download ZIP** 後解壓縮，或用 `git clone`。
2. 打開終端機，進到遊戲目錄：

   ```
   cd games/wangyun-village
   ```

3. 安裝並啟動（第一次要連網下載套件）：

   ```
   npm start
   ```

4. 用瀏覽器打開 <http://localhost:5173>。要結束時，回終端機按 `Ctrl + C`。

美術素材都在 repo 裡，不必另外抓。直接點兩下 `index.html` 不能玩，一定要用上面的指令啟動。

**第一次玩，從標題的「設定」打開「遊戲手冊」。** 入村、操作、交手、疑難四頁可隨時查閱。想看全部招式、支線與三種結局提示，請看[完整手冊](docs/MANUAL.md)。

點一下畫面或按鍵開聲。先聽風，再聽六音琴句〈借燈〉。設定裡的「試聽」先敲磬，再撥三音，分別跟隨音效與配樂。「人物配音」預設開啟，音量跟隨音效。

## 用手機玩

電腦照上面啟動後，終端機會多印一行 `Network: http://192.168.…:5173`。手機連同一個 Wi-Fi，用瀏覽器打開那個網址，橫拿、直拿都可以。打不開時，多半是電腦的防火牆擋住了 Node.js。

## 已知限制

- 真機幀率、觸控、手把手感與外放效果待試玩者確認。
- 人物與動物採 CC0 基模加自製服飾、毛髮與動作修正。近看仍有簡化。
- 繁體字型已內嵌。人物台詞按句載入，網路中斷仍能讀字幕。詳見[配音與字型](docs/VOICE.md)。
- 可重跑的測試與已知限制見 [PROGRESS.md](PROGRESS.md)。

## 給開發者

[底層模組驗收與獨立裁縫鋪測試](docs/MODULAR-QA.md) · `npm run test:tailor`、`npm run story:routes`。

修改角色或任務前請讀[內容模組設計與引用查詢](docs/MODULAR-RPG.md)。[下一版命名與劇情提案](docs/STORY-REBUILD.md)含謎底，尚未實裝。

```
npm run check    # 型別、測試、建置
npm run build    # 輸出靜態網站到 dist/，任何靜態主機都能放
npm run preview  # 在本機看建置結果
```

- 進度、架構、決策、其他工具指令：[PROGRESS.md](PROGRESS.md)
- 任務書：[BRIEF.md](BRIEF.md)；逐條驗收證據：[ACCEPTANCE.md](ACCEPTANCE.md)
- 素材來源與授權：[`framework/assets-manifest.csv`](../../framework/assets-manifest.csv)，遊戲標題畫面的「名錄」也有列出
- 程式授權：MIT
