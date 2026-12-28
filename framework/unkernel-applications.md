# unkernel 應用收集與我們 repo 的用法（2026-12-29）
unkernel：真 Linux 內核編譯成 Wasm，<1 秒開機到 shell，
瀏覽器/Node 內跑未修改 arm64 二進位、持久磁碟、網路。
awesome-unkernel 已收錄大量應用。

## 生態應用分類
- Agent sandbox（最大類）：Airlock 套件安裝前檢查、
  armory 快照毫秒還原多機、bocal MCP 驅動一次性工作區、
  Loaner REST/MCP 拋棄式機器、wasmcode 瀏覽器跑
  Claude Code/Codex、uncontainer 每 worktree 一環境。
- 容器/K8s：undocker 瀏覽器跑 OCI 映像、tabernetes
  分頁即節點。
- 桌面/OS、playground、邊緣（Cloudflare Durable Objects
  內 Linux）、學習環境。

## 在 game-dev-lab 的應用
1. 多 AI 組織的 sandbox 層：每個 agent 一台拋棄式
   unkernel 機器，快照還原、隔離執行、審計——正是
   multi-agent-org 設計的「可轉移可恢復 sandbox」現成解。
2. 遊戲試稿台：瀏覽器內 Linux 跑建置/測試/資產管線
   （Blender headless、ffmpeg 烘焙），用戶開頁即驗收。
3. 安全執行外部代碼：拆解開源遊戲時在 sandbox 內跑
   不信任的建置腳本（Airlock 模式）。
4. SAO 共創貢獻環境：樓層開發環境打包成 unkernel
   映像，貢獻者零安裝。
5. CI 替代：原型頁建置與截圖驗證在瀏覽器/Node 內完成。
