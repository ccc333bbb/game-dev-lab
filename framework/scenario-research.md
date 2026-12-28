# Scenario 調研（2026-12-28 查證，未註冊未花錢）

來源：scenario.com/pricing、help.scenario.com、scenario.com/features/mcp、
scenario.com/terms-and-conditions（v2.1.1，2026-07-16）、
help.scenario.com Meshy 成本頁、meshy.ai/pricing。價格 USD，未稅。

## 1) 定價與額度

| 方案 | 月付 | 年付/月 | 額度 | 備註 |
|---|---|---|---|---|
| Free | $0 | — | 50 CU/日（00:00 UTC 重置，不累積） | 1 seat、1 project、同時 2 生成、全部模型；無 API、無 Relax、不可加購；需綁付款方式才解鎖免費額度（不扣款，說法在 pricing 與 help 間略有出入） |
| Starter | $15 | $10 | 1,500 CU/月 | API、50GB、私有生成 |
| Pro | $45 | $30 | 5,000 CU/月 | 自訂模型訓練、優先佇列、500GB、10% 運算折扣 |
| Max | $75 | $50 | 10,000 CU/月 | 多人（seat $30/月起）、1TB、20% 折扣 |
| Enterprise | 定制 | — | — | help 稱 $125/user/月起 |

- CU = Compute Units = credits。Starter 換算 **$0.01/CU**；
  Pro $0.009/CU（折扣前）、Max $0.0075/CU。
- 月額度不結轉；加購 CU 有效期 90 天至 1 年（第三方整理，待官網確認）。
- 單價級距（help 官方頁）：圖片約 2–15 CU；Meshy 7.5 Text-to-3D
  120–200 CU、Image-to-3D 80（無貼圖）–200 CU；Rigging/Remesh/
  UV 各 20 CU；Retexture 40 CU。手冊範例：Rodin Gen-2.5 60–80 CU、
  Tripo P2 240–260 CU。
- **免費檔現實**：50 CU/日不夠跑一次完整 Meshy 3D（80 CU 起），
  只能試圖片/貼圖/低價模型；且無 API，MCP 能否用免費額度未確認。

## 2) MCP 接入

- Endpoint：`https://mcp.scenario.com/mcp`，Streamable HTTP。
- 認證：OAuth（推薦，首次請求開瀏覽器登入，零設定）或 API key
  （headless/靜態憑證；API key 在 Free 檔不可用）。
- 相容：Claude Code（一行 `claude mcp add --transport http scenario
  https://mcp.scenario.com/mcp`）、Cursor、VS Code、Codex、Gemini CLI、
  Warp；Claude Desktop/Windsurf/Zed 經 mcp-remote。
- 工具集：預設含生成迴圈 + asset/job/model 查詢，`?toolsets=full`
  全開；呼叫需帶 team_id/project_id。生成前報價（技能層）。
- 對我們的意義：接入成本低，OAuth 需用戶本人瀏覽器授權一次。

## 3) 生成物授權

- 付費檔：完整商用授權。條款 §4.3：生成物所有權轉讓用戶，
  可商用、販售、修改、再授權，無版稅；取消訂閱後已生成物
  商用權保留（help/pricing 說法）。
- 免費檔：pricing 明示「personal and evaluation use only」；
  升級不追溯免費期生成物的商用權，需在付費檔重生。
  （條款 §4.3 本身未寫免費檔例外，兩處不一致，採嚴格說法。）
- 自助檔：Scenario 可用用戶內容與匿名洞察改進服務（不販售、
  不分享其他客戶）；Enterprise 才有合約級不用於訓練保證。
- 無標註（attribution）要求。帳號終止後 30 天匯出期。

## 4) 與 Tripo/Meshy 直購對比（聚合溢價）

以 Starter $0.01/CU 計單次帶貼圖 3D：
- Meshy 經 Scenario：120–160 CU ≈ **$1.20–1.60**
  vs Meshy 直購 Pro $20/1,000 credits、約 30 credits/件 ≈ $0.60
  （Premium $40/3,000 ≈ $0.40）。**溢價約 2–4 倍。**
- Rodin 經 Scenario：60–80 CU ≈ $0.60–0.80
  vs 直購 Creator $30/約 60 件 ≈ $0.50。溢價約 1.2–1.6 倍。
- Tripo 經 Scenario：240–260 CU ≈ $2.40–2.60
  vs Tripo 直購約 $0.10–0.35/件。**溢價近十倍，最不划算。**
- Meshy 直購方案：Free 100 credits/月（CC BY 4.0、限下載）、
  Pro $20/1,000、Premium $40/3,000、Ultra $100/8,000；
  網頁版有免費 retry，經 Scenario/API 每次重跑都計費。

結論：Scenario 賣的不是便宜生成，是聚合（500+ 模型一個帳號）、
一致性/自訂訓練、技能層與 MCP 工作流。若只做 3D 部件量產，
直購 Meshy/Tripo 便宜得多；若要圖/貼圖/skybox/音訊/3D 全鏈
加 agent 自動化，Starter $15 是入場券，但每件 3D 成本要按
$1.2–1.6 預算。免費檔適合試圖片管線，不適合試 3D。

## 不確定處
- MCP 是否可用免費額度、加購 CU 官方價格、年付折扣細節、
  免費檔綁卡要求（pricing 與 help 說法略異），註冊前再核。
- 模型單價隨版本變（Meshy 6 已停、7 退役中），引用時看日期。
