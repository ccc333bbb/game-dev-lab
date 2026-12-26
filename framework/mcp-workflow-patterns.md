# MCP 工作流規律（遊戲 + 影片，2026-12-26 調研）

## 核心規律

主力模型不直接生成最終產物，而是當「製作人/導演」：
寫 brief、拆分鏡或任務、選工具、調度、驗收、組裝。
第三方 MCP 提供主力模型沒有的「手」和「工廠」。

三類第三方能力：
1. **編輯器之手**：連到正在運行的軟體，改場景/時間線/專案
   - 遊戲：Blender MCP、Unity MCP、Godot MCP、Unreal MCP、Roblox Studio MCP
   - 影片：DaVinci Resolve MCP、Premiere MCP、After Effects MCP
2. **生成工廠**：文字/圖片 → 模型/影片/音訊
   - 遊戲素材：Meshy、Tripo、Rodin、Hunyuan3D、Sprixen（風格鎖定 sprite）
   - 影片：Higgsfield、Runway、Kling、fal（1000+ 模型聚合）、ElevenLabs（聲音）
3. **知識層（skill）**：教模型怎麼寫某個技術棧的程式、命名規範、專案規則
   - 例：Three.js skill、awesome-gamedev-agent-skills（79 skills / 12 引擎 + 路由器）
   - Claude Code Game Studios：49 agents + 75 workflow skills 的工作室模板

最佳組合 = 每類各一：一個編輯器 server + 一個生成服務 + 一份規則/skill 文件。
再加一個驗證之手：Playwright MCP（開遊戲、按鍵、截圖、讀 console）。

## 遊戲工作流

brief → 設計（GDD）→ 素材生成（Meshy/Tripo/Higgsfield 或生圖）→
引擎組裝（Godot/Unity MCP 建場景節點、寫腳本）→
運行驗證（Playwright/引擎 debug output）→ 迭代 → 發佈（itch.io / Pages / Drop）

主力模型幹：設計、寫程式、拆任務、看截圖驗收、修 bug。
第三方幹：3D 模型生成、編輯器操作、渲染、物理。
效果：單人可完成小遊戲；素材一致性是主要瓶頸（風格鎖定服務因此出現）。

替代選項：
- 引擎：Godot（免費、社群 MCP）/ Unity（官方 CLI MCP）/ Unreal（官方 Experimental）/ 純 Three.js（無編輯器，靠 skill）
- 素材：Meshy（API 深）/ Tripo（免費含 MCP）/ Spline（網頁可編輯場景）/ 免費素材庫（Kenney/Poly Pizza）
- 我們現在：生圖素材 + Canvas/Three.js 程式 + 自寫 skill，相當於「知識層 + 弱生成」，
  缺編輯器之手和 3D 生成工廠，所以 3D 畫面敷衍。

## 影片工作流

brief（腳本/角色表/ house rules）→ 概念幀（生圖鎖定長相）→
分鏡（帶時間碼的 prompt）→ 逐鏡生成（Higgsfield/Runway/Kling，按鏡頭選模型）→
聲音（ElevenLabs 配音/音效/音樂）→ 組裝（ffmpeg/Remotion 程式剪輯，或 DaVinci MCP 時間線）→
調色/字幕 → 發佈

主力模型幹：寫腳本、分鏡、選模型、比價、驗收、組裝指令。
第三方幹：影片生成、配音、剪輯軟體操作。
效果：10 分鐘出 40 秒短片（行銷數字，低解析）；真實成本按秒計，
1080p 約 $0.2/秒量級，訂閱另計。角色一致性仍是瓶頸。

替代選項：
- 生成聚合：Higgsfield（鏡頭控制強）/ Runway（Aleph 改片強）/ fal（模型最多、按量付費）
- 剪輯：DaVinci Resolve MCP（專業）/ ffmpeg skill（本地免費）/ Remotion（程式化模板）
- 聲音：ElevenLabs 為主

## 對我們的啟示

1. skill 框架方向正確：我們缺的是「生成工廠」和「編輯器之手」兩層，
   不是再寫更多 prompt。
2. 3D 升級路徑：先接免費的 Tripo（3D 生成）或裝 Blender + Blender MCP，
   再用 Three.js 載入 GLTF + PBR + 後處理。game-art-3d skill 應按此寫。
3. 驗證之手：Playwright 類瀏覽器自動化可補我們 QA 的真機手感缺口。
4. 成本意識：生成服務按 credits 計費，工作流要先低解析預覽、鎖定後再高解析，
   跟我們「預覽圖先行」同一原則。
5. 帳號策略不變：生成服務多需付費訂閱，按需開，不囤。
