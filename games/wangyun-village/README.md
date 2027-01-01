# 望雲村

水墨武俠瀏覽器 RPG。兩座村、一條山道、一處劍塚，三種結局。主線加支線估計 40–50 分鐘。

![標題畫面](docs/img/title.webp)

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

**怎麼操作、怎麼打、卡關怎麼辦：[遊戲手冊](docs/MANUAL.md)。**

## 用手機玩

電腦照上面啟動後，終端機會多印一行 `Network: http://192.168.…:5173`。手機連同一個 Wi-Fi，用瀏覽器打開那個網址，橫拿、直拿都可以。打不開時，多半是電腦的防火牆擋住了 Node.js。

## 已知限制

- 幀率、操作手感、聲音、實體手把與手機都還沒有在真實裝置上驗證，只在開發環境用自動程式跑過。
- 人物與動物是 CC0 替代模型，不是最終美術。
- 中文字型用系統內建的楷體，各裝置長得不一樣。
- 其他小瑕疵列在 [PROGRESS.md](PROGRESS.md) 的「待改」。

## 給開發者

```
npm run check    # 型別、測試、建置
npm run build    # 輸出靜態網站到 dist/，任何靜態主機都能放
npm run preview  # 在本機看建置結果
```

- 進度、架構、決策、其他工具指令：[PROGRESS.md](PROGRESS.md)
- 任務書：[BRIEF.md](BRIEF.md)；逐條驗收證據：[ACCEPTANCE.md](ACCEPTANCE.md)
- 素材來源與授權：[`framework/assets-manifest.csv`](../../framework/assets-manifest.csv)，遊戲標題畫面的「名錄」也有列出
- 程式授權：MIT
