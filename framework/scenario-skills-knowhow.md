# Scenario Skills Know-how 萃取（全量版）

> 出處：https://github.com/scenario-labs/skills（MIT License），
> 2026-12-28 clone 萃取，改寫摘要不整段複製。技能即 domain
> know-how：讀取免費，執行生成才需 Scenario 帳號付費。
> 範圍：122 個 scenario-* 技能 + DCC 專家組 68 + 引擎組 52。
> 遊戲相關深萃、其餘中萃、DCC/引擎重點萃。

## 總綱：跨技能共通紀律（最值得內化）

1. **能力找模型、名稱才搜尋**：recommend 吃 capability+原話；
   search 是關鍵字。no_match 就停，不默默放寬。
2. **schema 是合約**：欄位名/型別/上限/互斥逐模型不同，
   不跨成員搬 payload；陣列永遠包陣列，裸值被靜默丟棄。
3. **先登記後花錢**：rubric/評判標準生成前寫好；dry_run
   報價才是真價，recommend 只是估計；預算硬上限。
4. **錨定 baseline 不接力**：每件錨同一核准基準，輸出接
   輸出漂移複利；baseline-plus-delta prompt 只改一句。
5. **便宜階段核准、昂貴階段執行**：靜圖/分鏡/draft 先行；
   草稿升定稿多半是新 take，保 take 靠 draft-complete/upscale。
6. **生成管表演、程式管精確**：文字/logo/價格/loop/字幕
   後製合成；物理/編舞/頭髮交模型。
7. **驗收是量測不是狀態**：抽幀、contact sheet、bbox、
   接縫分數、ffprobe；成功狀態不證明內容正確。
8. **評分單位=淘汰單位**：合成圖切開評、影片掃全幀。
9. **修法路由由便宜到貴**：局部 inpaint→確定性工具→
   改 delta 重跑→收緊 reference→換模型；三輪上限。
10. **證據分級**：實測數字 vs practitioner reports 明標；
    參數寫作當時值，每 session 重讀 schema。

## 遊戲深萃要點

- **game-assets**：專用模型優先（sprite/icon/tileset/iso）；
  透明策略選型時決定（原生 alpha>純色 key>去背）；
  reference 先裁邊界剝特效；iso 錨點地面中心、幾何與
  風格分離；tileset 寬高是單 tile；量測驗收（alpha bbox）。
- **sprite-animation**：路線依控制需求（專用模型/sheet/
  首尾幀影片/keyframe）；對齊是後製不是 prompt；接縫用
  像素差基線判；單一色盤防閃爍；directional 鏡像省一半，
  不對稱角色列入生成；walk 8幀7-10fps 等規格表。
- **side-view-game-kit**：定裝雙姿勢→img2video 動作片段→
  本地去背/loop 搜尋/像素化；洋紅 key、58%/82% 首幀幾何、
  共用畫布與色票、關卡五層可讀性控制（背景壓暗/中景留空）。
- **3d**：概念圖先行（單主體純色底、T/A pose）；面數
  10-50k 道具；delight 去烘焙光；分段鏈幾何→UV→retexture
  →rig；分件獨立一趟；quad 需 FBX。
- **textures/skyboxes**：專用模型保無縫/極點；1024 生成
  再放大；邊欄對邊欄免費驗 tile；PBR roughness/smoothness
  方向確認；skybox 2:1。
- **consistency**：錨點耐久度階梯（baseline 列舉<reference
  <style ref<control map<LoRA）；seed 不轉移身分；sheet
  不是 reference；訓練門檻（數百張/四身分/全域風格）。
- **quality-gate/refine-loop**：verdict 盲區（抓瑕疵不抓
  合理性、沒看 reference、合成平均）；rubric 先行、
  critique 逐圖 pass/fail、一輪一變量、三輪停。
- **model-comparison**：同 brief 正規化、預登記標準、
  dry_run 計價、接觸表+全尺寸雙看、贏家不寫死。

## DCC/引擎專家組要點（120 技能）

共通 agent 範式：先找執行通道（live vs headless）、inspect
先行、大到小分階段量測、look AND check、保護原檔、
品味留給人、Numbers 表+Quality gates 且標證據等級。
- **Blender**（最可能用）：headless 旗標、GLB+meshopt 匯出
  round-trip 驗證、動畫時機表（snap2-3幀/hold6幀）、
  geometry nodes 思維、texel density 表、rig 規格。
- **Godot**：2D 手感數字（coyote0.1s/buffer0.1s）、3D 控制器
  與散布串流、架構紀律、音訊預算、效能分類——多數可回
  移植瀏覽器。
- **Photoshop**：無縫貼圖 seam ratio<1.5、key-art 安全區、
  合成陰影參數——直接可用。
- **AE**：easing 實測表、2D rig 步行參數、Lottie。
- Maya/ZBrush/Max/Unity/Unreal/Roblox：概念移植為主，
  Maya/Unreal 腳本未實跑可信度較低。

## 其餘類別中萃要點

- **圖像**：尺寸/prompt 上限/reference 契約三坑；每 reference
  一職責防洩漏；靈感四階段（prime/widen/choose/board）；
  品牌先 spec 後生成；產品永不生成；精確文字 overlay；
  格式衍生不重生；身分庫 collection 命名即 registry；
  訓練先證明 reference 不夠。
- **影片**：首幀/末幀/reference 分工；聲音正面命名、
  排除詞觸發審核；母帶音樂組裝時一次鋪；分鏡單格一跑；
  draft 經濟學；字幕先問目的地；動態字程式引擎+模型補素材；
  UGC 語域紀律；playable ads 設計鐵律。
- **音訊**：四 lane 路由；SFX 一 clip 一事件；TTS 標籤
  語法逐模型；audio-studio 程式化音樂可修訂、loop 按小節算。
- **工作流/治理**：workflow 雙表示與 publish；task_id
  永不發明；moderation 先路由後措辭；刪除還原方案門檻；
  用量會計口徑（折後不重扣）。
- **模型專屬**（圖像22/影片音訊3D29）：共通模板（路由
  description、hard limits、保 take 階梯、驗證清單）；
  差異化在文字能力、mask、seed、成套、拆層、透明、
  專門題材——選型速查見各技能，仍以 recommend 即時排序為準。

## 對照我們現有技能

已覆蓋：生產規格 prompt（game-production-spec）、素材
和諧/一 kit 定風格（game-art-3d/map-architecture）、
截圖驗證、紙娃娃契約（近 identity-library）、抽卡工單
（近 refine-loop 雛形）。
新增知識：選模型決策程序與 schema 紀律、一致性錨點階梯、
rubric/refine/quality-gate 形式化、sprite/iso/tileset
格式規格與量測驗收、3D 分段鏈、DCC agent 操作範式與
參數表、保 take 經濟學、moderation 路由、格式衍生階梯。
建議下一步：把 refine-loop+consistency 併入
game-production-spec；Blender headless 管線列入資產工單。

## 技能索引（122 scenario-*）

| 技能 | description（節錄） |
|---|---|
| scenario-3d-worlds | "Use when generating navigable 3D worlds or Gaussian splat scenes on Scenario via MCP: tex |
| scenario-3d | Use when generating or handling 3D assets through the Scenario MCP server, including text- |
| scenario-ace-step | "Use when creating or editing music with ACE-Step models on Scenario via MCP: text-to-musi |
| scenario-ad-variants | "Use when making multiple independent ad or campaign edits from existing footage with Scen |
| scenario-admin-analytics | "Use when answering Scenario admin analytics questions about Creative Unit consumption, mo |
| scenario-asset-analysis | "Use when finished Scenario assets have to give something back: a caption for a dataset or |
| scenario-audio-studio | "Use when making or revising music and sound effects with Scenario Audio Studio via MCP: i |
| scenario-audio | Use when generating or handling audio on Scenario via MCP. Triggers include music tracks,  |
| scenario-blender-2d-animation | "Use when a 2D side-scroller shot, platformer cutscene, game trailer or parallax animation |
| scenario-brand-kit | "Use when building a visual identity or brand kit with Scenario: a logo, wordmark, or icon |
| scenario-bria | "Use when generating or editing images with Bria models on Scenario via MCP: text-to-image |
| scenario-caption-studio | "Use when a video needs its spoken words on screen through Scenario via MCP: burned-in sty |
| scenario-chatgpt-pet-create | "Use when creating a ChatGPT pet or Codex pet with Scenario: hatching an animated companio |
| scenario-chatgpt-pet-update | "Use when changing an existing ChatGPT pet or Codex pet sprite sheet with Scenario: fixing |
| scenario-comic-creator | "Use when a user wants to make their own comic, manga, BD, graphic novel or illustrated bo |
| scenario-consistency | "Use when one look must hold across Scenario generations: one character across scenes, a t |
| scenario-delete-restore | "Use when deleting Scenario assets, models, or collections through MCP, or undoing a delet |
| scenario-elevenlabs | "Use when generating or transforming audio with ElevenLabs models on Scenario via MCP: tex |
| scenario-fan-cam | "Use when putting a person from a photo into live-broadcast crowd footage with Scenario: a |
| scenario-flux-image | "Use when generating or editing images with FLUX models on Scenario via MCP: text-to-image |
| scenario-flux-video | "Use when generating, extending, editing, or upscaling video with FLUX models on Scenario  |
| scenario-formats | "Use when one approved visual, image or video, must ship at many sizes or placements throu |
| scenario-game-assets | "Use when creating game art through Scenario MCP: sprites, sprite sheets, icons, props, lo |
| scenario-game-ua-ads | "Use when making a finished mobile game user-acquisition (UA) video ad with Scenario at an |
| scenario-gemini-image | "Use when generating or editing images with Google's Gemini image models (Nano Banana) on  |
| scenario-gemini-omni | "Use when generating, editing, extending, or upscaling video with Gemini Omni models on Sc |
| scenario-gemini-tts | "Use when generating speech with Gemini TTS models on Scenario via MCP: narration and voic |
| scenario-gpt-image | "Use when generating or editing images with OpenAI's GPT Image models on Scenario via MCP: |
| scenario-grok-imagine-image | "Use when generating or editing images with Grok Imagine models on Scenario via MCP: text- |
| scenario-grok-imagine-video | "Use when generating or editing video with Grok Imagine models on Scenario via MCP: text-t |
| scenario-happywan-films | "Use when making a long single-pass video, short film, animation, or music video with Alib |
| scenario-heygen-video | "Use when generating or editing video with HeyGen models on Scenario via MCP: a shot with  |
| scenario-heygen-voice | "Use when making or changing a spoken track with HeyGen voice models on Scenario via MCP:  |
| scenario-identity-library | "Use when a named character or prop must become a reusable identity in Scenario: creating  |
| scenario-ideogram | "Use when generating or editing images with Ideogram models on Scenario via MCP: posters,  |
| scenario-image-editing | "Use when editing an existing image on Scenario through MCP with a tool model, not a new g |
| scenario-image-segmentation | "Use when an image must be cut apart on Scenario via MCP: a mask of a named, boxed or clic |
| scenario-image | "Use when generating or editing images with Scenario through MCP: text-to-image, image-to- |
| scenario-inspiration | "Use when a creative task has no direction yet: finding inspiration, exploring looks or st |
| scenario-kinetic-film | "Use when making a launch film, game teaser, trailer, product promo or brand film from a b |
| scenario-kinetic-music-video | "Use when turning a song into a kinetic-typography or motion-design music video, lyric vid |
| scenario-kling-image | "Use when generating or editing images with Kling models on Scenario via MCP: text-to-imag |
| scenario-kling | "Use when generating or editing video with Kling models on Scenario via MCP: text-to-video |
| scenario-krea | "Use when generating or editing images with Krea models on Scenario via MCP: text-to-image |
| scenario-ltx-editing | "Use when changing an existing video with LTX models on Scenario via MCP: retake a time ra |
| scenario-ltx | "Use when generating video with LTX models on Scenario via MCP: text-to-video, image-to-vi |
| scenario-luma-image | "Use when generating or editing images with Luma Uni-1 models on Scenario via MCP: text-to |
| scenario-luma-video | "Use when generating or editing video with Luma Ray models on Scenario via MCP: text-to-vi |
| scenario-lyria | "Use when generating music with Google Lyria models on Scenario via MCP: full songs with v |
| scenario-magi | "Use when generating video with Sand AI's MAGI models (MAGI-2) on Scenario via MCP: 4 to 3 |
| scenario-mai-image | "Use when generating or editing images with Microsoft MAI Image models on Scenario via MCP |
| scenario-mangaka | "Use when a comic must read and look like manga, made with Scenario: a manga one-shot or c |
| scenario-meshy | "Use when creating, editing, or refining 3D assets with Meshy models on Scenario via MCP:  |
| scenario-minimax-image | "Use when generating or editing images with MiniMax image models on Scenario via MCP: text |
| scenario-minimax-music | "Use when making music with MiniMax models on Scenario via MCP: a full song sung from a ly |
| scenario-minimax-speech | "Use when generating speech with MiniMax Speech models on Scenario via MCP: narration, voi |
| scenario-minimax-video | "Use when generating or editing video with MiniMax H3 (Hailuo) models on Scenario via MCP: |
| scenario-model-comparison | "Use when comparing Scenario models on the same brief through MCP: a bake-off with shared  |
| scenario-model-training | "Use when generated assets must keep a consistent style, character, or product look and re |
| scenario-moderation | "Use when a Scenario generation is blocked, refused, or returns a moderation or sensitive- |
| scenario-motion-loops | "Use when someone wants seamless looping motion graphics for video in their own brand colo |
| scenario-multi-reference | "Use when one image must be composed from several reference pictures through the Scenario  |
| scenario-muse-image | "Use when generating or editing images with Meta Muse models on Scenario via MCP: text-to- |
| scenario-muse-video | "Use when generating or editing video with Meta Muse models on Scenario via MCP: text-to-v |
| scenario-orbit-views | "Use when a single image of a character, creature, prop, vehicle, or building must be seen |
| scenario-patina-retexture | "Use when retexturing an existing 3D asset with PATINA PBR materials through the Scenario  |
| scenario-patina | "Use when making materials and textures with PATINA models on Scenario via MCP: a seamless |
| scenario-phota | "Use when generating, editing or enhancing photos with Phota models on Scenario via MCP: p |
| scenario-pixverse | "Use when generating or editing video with PixVerse models on Scenario via MCP: one multi- |
| scenario-playable-ads | "Use when a mobile game's gameplay recording, screenshots, existing art and sound, or only |
| scenario-product-shots | "Use when producing product photography with Scenario from a real product photo: e-commerc |
| scenario-pruna-image | "Use when generating or editing images with Pruna's P-Image models on Scenario via MCP: te |
| scenario-pruna-video | "Use when generating or editing video with Pruna's P-Video models on Scenario via MCP: tex |
| scenario-quality-gate | "Use when a generated Scenario image needs a quality check or a brand-brief compliance ver |
| scenario-qwen-image | "Use when generating or editing images with Alibaba's Qwen image models on Scenario via MC |
| scenario-qwen-tts | "Use when generating speech with Qwen Audio TTS models on Scenario via MCP: narration or c |
| scenario-recraft | "Use when generating images or vector graphics with Recraft models on Scenario via MCP: lo |
| scenario-reel-recast | "Use when recreating a trending reel, TikTok or Short with a different performer: the same |
| scenario-refine-loop | "Use when a Scenario output must be checked and improved rather than accepted first roll:  |
| scenario-report | "Use when a Scenario user wants to report a bug or request a change, on the public tracker |
| scenario-retro-diffusion | "Use when making pixel art with Retro Diffusion models on Scenario via MCP: sprites, icons |
| scenario-reve | "Use when generating or editing images with Reve models on Scenario via MCP: text-to-image |
| scenario-riverflow | "Use when generating or editing images with Sourceful Riverflow models on Scenario via MCP |
| scenario-rodin | "Use when generating or processing 3D assets with Rodin Hyper3D models on Scenario via MCP |
| scenario-runway | "Use when generating or editing video with Runway models on Scenario via MCP: text-to-vide |
| scenario-seed-audio | "Use when generating speech or scene audio with Seed Audio or Seed TTS models on Scenario  |
| scenario-seedance-drafts | "Use when exploring several Seedance video takes before paying for a final: cheap 480p pre |
| scenario-seedance-music-video | "Use when turning a song, track, or audio master into a finished music video with Scenario |
| scenario-seedance-storyboard | "Use when a Seedance video must hold continuous movement across shots: dance choreography, |
| scenario-seedance | "Use when generating or editing video with Seedance models on Scenario via MCP: text-to-vi |
| scenario-seedream | "Use when generating or editing images with Seedream models on Scenario via MCP: text-to-i |
| scenario-side-view-game-kit | "Use when making the art for a side-scroller or 2D platformer: side-view pixel-art sprite  |
| scenario-skyboxes | Use when a task involves generating or iterating on skyboxes, 360 panoramas, equirectangul |
| scenario-sonilo | "Use when adding sound to a video or generating standalone audio with Sonilo models on Sce |
| scenario-sparc3d | "Use when turning images into dense 3D meshes with Hitem3D (Hi3D) or Sparc3D models on Sce |
| scenario-sprite-animation | "Use when animating 2D game art with Scenario: walk, idle or attack cycles in 4 or 8 direc |
| scenario-storyboards | "Use when a story must unfold across a sequence of Scenario images: a comic page or strip, |
| scenario-sync-labs | "Use when lip-syncing with Sync Labs models on Scenario via MCP: new speech or a song on a |
| scenario-task-tracking | "Use when a Scenario billed call is refused with task-id-required, when a project attribut |
| scenario-team-admin | "Use when administering a Scenario team from an agent through MCP: restricting which model |
| scenario-text-overlay | "Use when text must appear letter-perfect on generated media: taglines, CTAs, prices, lega |
| scenario-textures | "Use when a task involves game textures or materials through the Scenario MCP: seamless or |
| scenario-thumbnails | "Use when creating or revising finished video thumbnails or cover images with Scenario: ga |
| scenario-ugc | "Use when producing UGC-style creator video with Scenario: a talking-head ad or testimonia |
| scenario-veed | "Use when lip-syncing, dubbing, reframing or animating a talking portrait with VEED models |
| scenario-veo | "Use when generating or extending video with Google Veo models on Scenario via MCP: text-t |
| scenario-video-ads | "Use when producing a video ad with Scenario from a product shot or brand assets: a mobile |
| scenario-video-assembly | "Use when generated clips must become a finished video on Scenario via MCP: cutting a shot |
| scenario-video-color-grade | "Use when color grading, color correcting, or relighting an existing video or still with d |
| scenario-video-editing | "Use when editing footage already on Scenario through MCP with a tool model, not a new gen |
| scenario-video-segmentation | "Use when a clip must be cut apart on Scenario via MCP: a mask video of a named object, tr |
| scenario-video-to-motion | "Use when animating a 3D character from a reference video or a text prompt through the Sce |
| scenario-video | "Use when generating or editing video on Scenario via MCP: text-to-video, a music video fr |
| scenario-vidu | "Use when generating or editing video with Vidu models on Scenario via MCP: text-to-video, |
| scenario-viggle-video | "Use when moving a character with existing footage using Viggle video models on Scenario v |
| scenario-walkable-room | "Use when one interior photo, uploaded or generated on Scenario, should become a room a vi |
| scenario-wan-image | "Use when generating or editing images with Alibaba's Wan image models on Scenario via MCP |
| scenario-wan | "Use when generating or editing video with Alibaba's Wan, HappyWan, or Happy Horse models  |
| scenario-workflow-authoring | "Use when a task involves creating or editing a Scenario workflow graph through MCP: build |
| scenario-workflows | "Use when a task involves running a Scenario workflow through MCP, including anything the  |
| scenario-z-image | "Use when generating or transforming images with Z-Image models on Scenario via MCP: fast  |
| scenario | Use when connecting an AI agent to Scenario (scenario.com) through MCP, or when a task inv |

DCC 專家組：dcc/{blender,maya,zbrush,3dsmax,photoshop,after-effects}；引擎組：game-engines/{godot,unity,unreal,roblox}。
