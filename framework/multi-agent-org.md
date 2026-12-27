# 多 AI 協作組織設計

> 用戶構想（2026-12-27）：每個 AI 各自一個 GitHub 帳號，在自己資料夾開發，
> 可看他人代碼，任務來自拆分（WBS），提 PR 由我們合併檢驗，有問題返工。
> 關鍵問題：怎麼讓他們變成長時間運行的智能體。

## 身份層：帳號 vs App

- GitHub 協作者邀的是帳號。六個帳號需用戶逐個註冊（信箱驗證、2FA），
  我無法代註冊；GitHub 允許機器帳號，但批量建號易觸發濫用檢測。
- 更正規的身份是 **GitHub App**：ChatGPT/Codex、Claude 都有官方 App，
  安裝到 repo 即有獨立身份與權限範圍，commit/PR 有歸屬。
- Antigravity、opencode 是本地工具，用本機 git 身份（可設專屬
  user.name/email 區分 commit 歸屬，不必真帳號）。
- Grok、DeepSeek 無原生 GitHub 整合：給 fine-grained PAT（僅此 repo、
  僅 contents+PR 權限）走 API，或由外部 harness 代操作。

## 運行層：長時間智能體的三種形態

1. **平台原生雲端 agent**：Codex cloud tasks、Claude Code on web——
   連上 repo 後可接 issue、開分支、提 PR，有自己的沙箱與時限。
2. **本地常駐**：Antigravity、opencode 在用戶電腦上跑，電腦開著才活；
   可用排程喚醒（cron + headless 模式）。
3. **自建 harness**：對沒有 agent 形態的模型（Grok/DeepSeek API），
   用 GitHub Actions 或一台小伺服器當運行時：定時/事件觸發 → 讀 issue
   任務 → 調 API 生成 → 跑測試 → 提 PR。Actions 免費額度可作起步。

## 任務層：WBS → Issue → PR → 驗收 → 返工

```mermaid
flowchart LR
  W[WBS拆分] --> I[Issue任務單<br/>規格+驗收標準]
  I --> A[指派AI<br/>label: agent/codex等]
  A --> B[自己分支+資料夾開發]
  B --> P[PR]
  P --> C{CI檢查+<br/>Muse驗收}
  C -->|通過| M[合併main]
  C -->|問題| R[Review留言返工]
  R --> B
```

## Repo 結構約定

```
agents/<ai-name>/     各 AI 工作區（自己的資料夾）
framework/            共享知識（WBS、拆分、規範，只讀為主）
experiments/          共享實驗區（PR 合併後歸檔）
AGENTS.md             全域規範：分支命名、PR 格式、驗收定義
.github/CODEOWNERS    資料夾歸屬，PR 自動請求對應 review
```

- 分支命名：`agent/<name>/<task-id>`；main 開分支保護（需 PR + review）。
- 任務單格式：目標、規格（製作規範選擇器產出）、驗收標準、禁止事項、
  參考文件連結。規格完整度決定產出下限（見 game-production-spec）。
- 驗收：CI 跑得動的自動查（語法、連結、檔案存在）；視覺/手感由
  Muse 截圖驗證或用戶試玩；不過關在 PR 留言，agent 改完再推。
- 返工上限與升級：同一任務返工 2 次不過，升級給用戶裁決或換 AI。

## 落地順序

1. 先寫 AGENTS.md + PR 模板 + 任務單模板（不依賴任何帳號）。
2. 接第一個雲端 agent（Codex 或 Claude）驗證全流程：issue→PR→驗收。
3. 本地工具（Antigravity/opencode）設 git 身份接入。
4. 最後才考慮 Grok/DeepSeek 的 harness（成本與維護最高）。

## 長時間運行智能體：三層封裝（2026-12-27 用戶擴展）

```mermaid
flowchart TD
  subgraph L3[外層：沙箱 Sandbox]
    subgraph L2[中層：CLI 載體 Harness]
      subgraph L1[內層：LLM API 推理核心]
        M[模型 Grok/DeepSeek/Claude/GPT<br/>無狀態 每輪餵上下文]
      end
      T[工具集 檔案/Shell/Git/瀏覽器]
      LP[Agent Loop 觀察→推理→行動→驗證]
      ST[狀態 任務進度/記憶/檢查點]
    end
    ISO[隔離 檔案系統/網路/資源上限]
    SNAP[快照 掛起/恢復/遷移]
  end
  GH[GitHub Issue/PR] <--> L3
```

### 內層：LLM API 是無狀態推理核心
- 模型本身不記得任何事；「長時間運行」是外層每輪把任務、進度、
  檔案狀態組裝成上下文餵進去，再執行它輸出的工具調用。
- 換模型 = 換 API endpoint + 工具格式適配，架構不變（這就是
  opencode 這類工具能接多家模型的原因）。

### 中層：CLI 是操作載體（Harness）
- 職責：agent loop、工具執行（讀寫檔、跑指令、git）、權限閘門
  （哪些指令可自動跑、哪些要人批准）、上下文管理（壓縮、檢索）、
  檢查點（每步落盤，中斷可續）、預算控制（token/時間上限）。
- 現成載體：opencode、Claude Code、Codex CLI、Aider——都可 headless
  被調用；自建只在需要特殊工具/流程時。
- 一次調用 = 一個任務單元：讀 issue → 工作 → 提 PR → 退出。
  「長時間」靠排程反覆調用 + 狀態落盤，不是進程永生。

### 外層：沙箱封裝，可轉移可恢復
- 隔離：容器（Docker）或 microVM，限定檔案系統（只掛 repo 工作區）、
  網路（白名單：GitHub + 模型 API）、CPU/記憶體/時長上限。
- 可轉移：沙箱定義即代碼（Dockerfile/compose），任何機器拉起同環境；
  工作區是 git checkout，狀態檔案隨 repo 或物件儲存走。
- 可恢復：檢查點 = git commit（WIP 分支）+ 狀態 JSON；崩潰/換機後
  從最後檢查點續跑，不重做已完成步驟。
- 運行載體選項：GitHub Actions（免費起步、事件觸發、天然沙箱）、
  自有小伺服器/VPS（常駐排程）、雲端容器按需啟停。

### 與任務層的接合
- 觸發：issue 加 label `agent/<name>` 或排程掃描待辦。
- 身份：沙箱內注入該 agent 的受限 token（fine-grained PAT 或 App token）。
- 驗收返工：PR review 留言即新一輪調用的輸入上下文。
- 成本護欄：每任務 token 預算、每日上限、超限自動停並留言說明。
