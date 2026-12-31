# Cloudflare 臨時靜態站

給 Agent 或人使用的獨立 CLI。只需要此目錄、Node.js 22.12+ 和一個已整理好的靜態網站。預檢和測試離線執行。實際發布另需 npm、npx 和網路，會使用固定版 Wrangler 4.156.0。在 macOS 測過，其他作業系統待驗。

## 先檢查

在 repo 根目錄執行，將最後的路徑改為你的站點。任何有 `index.html` 且符合下述限制的獨立目錄都能使用。

```sh
node --test scripts/cf-temporary/test.mjs
node scripts/cf-temporary/cli.mjs experiments/video-vfx-lab/runs/demo/site --name vfx-review
```

預檢不啟動 Wrangler。檢查 JSON 中 `published` 為 false，核對每個相對路徑、位元組數與 SHA-256。審閱實際畫面、聲音、頁面程式、外連與檔案內容，記下整份清單的 `digest`。預設部署名稱為 `static-preview`，自訂值使用小寫英數及連字號，以字母開頭。

- 只準備單獨的展示資料夾。不要拿 repo、使用者目錄、影片工作目錄或帶憑證的建置輸出做發布來源。
- 上限 1,000 個檔案，每檔 5 MiB。工具把檔案快照放在記憶體，適合小型展示。允許 HTML、CSS、JS、部分圖片、字型、影片、音訊、WASM 和 GLB，完整清單在 [cli.mjs](cli.mjs)。為減少無意公開，預設拒絕 JSON、原始影片慣用名稱、隱藏檔、設定檔、連結及部分疑似秘密。
- 檔案過濾無法辨識私人畫面、人聲、所有憑證或惡意腳本。只使用已審閱、可公開的可信站點。網站可能依自己的程式向外載入資源。

## 得到發布授權後才執行

確認使用者允許把這批檔案公開交給 Cloudflare，並接受其[服務條款](https://www.cloudflare.com/terms/)與[隱私政策](https://www.cloudflare.com/privacypolicy/)。若只有本機檢查、GitHub 程式提交或測試要求，就停在預檢。以下範例先指定審閱過的摘要，勿自動從最新預檢取值來跳過審閱。

```sh
node scripts/cf-temporary/cli.mjs experiments/video-vfx-lab/runs/demo/site \
  --name vfx-review --publish --accept-terms --expect REPLACE_WITH_REVIEWED_DIGEST
```

目錄內容與摘要不符會終止。通過後用當次讀到的同一批位元組建立暫存站點，隔離工作目錄、HOME、設定與日誌，不傳遞既有 Cloudflare API 環境變數。只執行 `wrangler deploy --temporary`。結束時清除此工具建立的暫存目錄，沒有提供認領或續期功能。若程序遭強制終止，請保護或檢查系統暫存目錄內該次的 `cf-temporary-*`，不要公開日誌或認領網址。

第一行結果只列出公開網址與可讀到的 UTC 到期時間。到期時間為 null 時不要猜確切時間。[Cloudflare 臨時帳號規則](https://developers.cloudflare.com/workers/platform/claim-deployments/)說明未認領的預覽約一小時回收。任何取得網址的人都可觀看或下載，已保存的副本不會隨站點消失。

等待命令成功結束，確認第二行的 `verified` 等於預檢檔數，再用瀏覽器核對。工具會比對所有檔案內容，影片和音訊另驗證開頭的 HTTP 206 分段回應。Worker 支援單一 byte range、尾段、HEAD 與 416，請勿使用其作為大型影音服務。首頁和子目錄以 index.html 載入，其他頁面保留完整副檔名。

若部署或讀回失敗，站點可能已上線。工具只重試讀取，不會再次發布。不要直接重跑公開命令。先檢查現有公開網址、傳播延遲、環境和服務狀態，並向使用者說明未完成的驗證。
