# 開源遊戲拆解索引（讀薄 → 讀厚）

> 來源：[bobeff/open-source-games](https://github.com/bobeff/open-source-games)（2026-12-28 下載解析）。用戶定案：像讀書先掃描讀薄（索引+覆蓋地圖），再讀厚（深拆缺口）。

## 接手順序（其他 agent 從這裡接手）

1. 先讀本文件頂部協議與狀態，再讀 [progress-wbs.md](progress-wbs.md) 的「開源拆解」分支確認當前波次。
2. 從覆蓋地圖空白格挑一款（優先對照 WBS 缺口：RPG 存檔/戰鬥/事件、模擬、塔防），把狀態改 📖 並註明日期/agent，避免重複拆。
3. 掃描（讀薄）只讀 README/文件/目錄結構，產出 `cases/<slug>.md`（格式見下方協議）；深拆（讀厚）才讀關鍵系統碼。
4. 完成後：本索引該行狀態改 🔍/✅ 並連結 case；case 回連本索引與 WBS 節點；新知識節點才進知識樹，已覆蓋只登錄。
5. 授權逐款核：GPL/AGPL 只學思路不抄碼；素材授權與程式授權分開看。不要未經批准推 GitHub。

## 拆解協議（每款 case 必含）

引擎/語言/授權、核心循環、系統清單、美術管線（素材來源/風格統一法）、音訊、架構模式（存檔/事件/ECS）、可遷移模組、知識樹覆蓋差（對照 [rpg-engine-and-knowledge-tree.md](rpg-engine-and-knowledge-tree.md) 與 [progress-wbs.md](progress-wbs.md) 缺口）。

## 狀態圖例

⬜ 未拆 · 🔍 已掃描（讀薄） · 📖 深拆中 · ✅ 已深拆（讀厚）。狀態欄直接改字元即可勾選更新。

## 總覽：173 款 / 17 類

- Action games：1
- Adventure games：6
- Business and Tycoon games：5
- City-Building games：10
- First-Person games：40
- Platformers：14
- Puzzle games：3
- Racing games：12
- Real-Time strategies：25
- Roguelikes：7
- Role-Playing games：23
- Sandbox games：1
- Shoot 'em up games：2
- Sport games：2
- Third-Person games：8
- Tower Defence games：1
- Turn-Based strategies：13

## 第一波代表作（2026-12-28 掃描中）

- Kandria → [cases/kandria.md](cases/kandria.md) · 深拆 [cases/kandria-quest.md](cases/kandria-quest.md)
- OpenTTD → [cases/openttd.md](cases/openttd.md)
- Citybound → [cases/citybound.md](cases/citybound.md)
- Mindustry → [cases/mindustry.md](cases/mindustry.md)
- Cataclysm: Dark Days Ahead → [cases/cataclysm-dda.md](cases/cataclysm-dda.md) · 深拆 [cases/cdda-data-pipeline.md](cases/cdda-data-pipeline.md)
- Minosoft → [cases/minosoft.md](cases/minosoft.md)
- Frogatto & Friends → [cases/frogatto.md](cases/frogatto.md)
- The Battle for Wesnoth → [cases/wesnoth.md](cases/wesnoth.md) · [深拆：存檔/重播/事件](cases/wesnoth-save-replay.md)（第二波 ✅）

## Action games（1）

| 狀態 | 遊戲 | 來源 repo | 一句話 |
|---|---|---|---|
| ⬜ | [Hypersomnia](https://hypersomnia.io) | [source](https://github.com/TeamHypersomnia/Hypersomnia) | Competitive top-down shooter with extreme dynamics and pixely nostalgia. Comes with a built-in map Editor. |
## Adventure games（6）

| 狀態 | 遊戲 | 來源 repo | 一句話 |
|---|---|---|---|
| ⬜ | [Dead Ascend](https://blackgrain.dk/games/deadascend) | [source](https://github.com/larpon/DeadAscend) | A zombie adventure, escape room, with twists. |
| ⬜ | [Endless Sky](https://endless-sky.github.io) | [source](https://github.com/endless-sky/endless-sky) | Space exploration, trading, and combat game. |
| ⬜ | [Pioneer](https://pioneerspacesim.net) | [source](https://github.com/pioneerspacesim/pioneer) | A space adventure game set in our galaxy at the turn of the 33rd century. |
| ⬜ | [ScummVM](https://www.scummvm.org) | [source](https://github.com/scummvm/scummvm) | A program which allows you to run certain classic graphical adventure and role-playing games. |
| ⬜ | [The Legend of Zelda: Twilight Princess](https://zsrtp.link) | [source](https://github.com/zeldaret/tp) | A reverse engineering project to decompile *Twilight Princess* into human-readable and modifiable source code. |
| ⬜ | Zelda 3 | [source](https://github.com/snesrev/zelda3) | A reverse engineered clone of *The Legend of Zelda: A Link to the Past*. |
## Business and Tycoon games（5）

| 狀態 | 遊戲 | 來源 repo | 一句話 |
|---|---|---|---|
| ⬜ | [CorsixTH](https://corsixth.com) | [source](https://github.com/CorsixTH/CorsixTH) | Open source clone of Theme Hospital. |
| ⬜ | [Hurry Curry!](https://hurrycurry.org) | [source](https://codeberg.org/hurrycurry/hurrycurry) | Cooperative fast-paced multiplayer cooking game. |
| ⬜ | [OpenLoco](https://openloco.io) | [source](https://github.com/OpenLoco/OpenLoco) | An open source re-implementation of Chris Sawyer's Locomotion. |
| ⬜ | [OpenRCT2](https://openrct2.org) | [source](https://github.com/OpenRCT2/OpenRCT2) | An open-source re-implementation of *RollerCoaster Tycoon 2*. |
| 🔍 | [OpenTTD](https://www.openttd.org) · [case](cases/openttd.md) | [source](https://github.com/OpenTTD/OpenTTD) | An open source simulation game based upon *Transport Tycoon Deluxe*. |
## City-Building games（10）

| 狀態 | 遊戲 | 來源 repo | 一句話 |
|---|---|---|---|
| ⬜ | [Akhenaten](https://dalerank.itch.io/akhenaten) | [source](https://github.com/dalerank/Akhenaten) | A strategic city-building game, based on assets and gameplay mechanics from *Pharaoh + Cleopatra)* title, where players take on the role … |
| 🔍 | [Citybound](https://aeplay.org/citybound) · [case](cases/citybound.md) | [source](https://github.com/citybound/citybound) | A city building game that uses microscopic models to vividly simulate the organism of a city arising from the interactions of millions of… |
| ⬜ | [Cytopia](https://cytopia.itch.io/cytopia) | [source](https://github.com/CytopiaTeam/Cytopia) | A free, open source retro pixel-art city building game. |
| ⬜ | Egregoria | [source](https://github.com/Uriopass/Egregoria) | Egregoria is an indie city builder, mostly inspired by *Cities: Skylines*. |
| ⬜ | [IsoCity](https://iso-city.com) | [source](https://github.com/amilich/isometric-city) | Isometric city-building simulation game built with NextJS, TypeScript and TailwindCSS. |
| ⬜ | Julius | [source](https://github.com/bvschaik/julius) | An open source re-implementation of *Caesar III*. |
| ⬜ | [micropolisJS](http://www.graememcc.co.uk/micropolisJS) | [source](https://github.com/graememcc/micropolisJS) | A handmade Javascript port of the open-source city simulator *Micropolis*. |
| ⬜ | [Unknown Horizons](https://unknown-horizons.org) | — | A 2D realtime strategy simulation with an emphasis on economy and city building. |
| ⬜ | Original: | [source](https://github.com/unknown-horizons/unknown-horizons) | （原清單無描述） |
| ⬜ | Godot port: | [source](https://github.com/unknown-horizons/godot-port) | （原清單無描述） |
## First-Person games（40）

| 狀態 | 遊戲 | 來源 repo | 一句話 |
|---|---|---|---|
| ⬜ | [.kkrieger](https://en.wikipedia.org/wiki/.kkrieger) | [source](https://github.com/farbrausch/fr_public/tree/master/werkkzeug3_kkrieger) | A first-person shooter video game created by German demogroup .theprodukkt (a former subdivision of Farbrausch), which won first place in… |
| ⬜ | [Anarch](https://drummyfish.gitlab.io/anarch) | [source](https://gitlab.com/drummyfish/anarch) | This isn't a 90s style retro shooter, this is a 90s shooter. |
| ⬜ | [AssaultCube](https://assault.cubers.net) | [source](https://github.com/assaultcube/AC) | A FREE, multiplayer, first-person shooter game. |
| ⬜ | [Cube 2: Sauerbraten](http://sauerbraten.org) | [source](https://sourceforge.net/projects/sauerbraten) | A free multiplayer & singleplayer first person shooter. |
| ⬜ | [Descent 3](https://en.wikipedia.org/wiki/Descent_3) | [source](https://github.com/kevinbentley/Descent3) | A first-person shooter video game/ |
| ⬜ | [Liblast](https://libla.st) | [source](https://codeberg.org/liblast/liblast) | A Libre Multiplayer FPS Game built with Godot 4 engine and a fully open-source toolchain. |
| ⬜ | [Red Eclipse](https://www.redeclipse.net) | [source](https://github.com/redeclipse/base) | An old-school arena shooter for the modern age. |
| ⬜ | Surreal Engine | [source](https://github.com/dpjudas/SurrealEngine) | Unreal Tournament Engine Reimplementation. |
| ⬜ | [The Dark Mod](https://www.thedarkmod.com/main) | [source](https://svn.thedarkmod.com/publicsvn/darkmod_src/trunk) | First-person stealth video game. |
| ⬜ | [Xonotic](https://xonotic.org) | [source](https://gitlab.com/xonotic/xonotic) | An addictive arena-style first person shooter with crisp movement and a wide array of weapons. |
| | _— Aliens Versus Predator) game source ports —_ | | |
| ⬜ | AvP Forever | [source](https://github.com/dreamer/avp-forever) | Project focuses on maintenance of available source code for *Aliens versus Predator (1999)* game. |
| ⬜ | avpmp | [source](https://github.com/mbait/avpmp) | Fork of the original AvP port for Linux, expanded with multiplayer and other features. |
| ⬜ | NakedAVP | [source](https://github.com/libsdl-org/SDL) | A port of *Aliens vs Predator Classic (2000)* to modern systems, based on the icculus port for Linux, macOS and Windows using SDL3 (). |
| | _— Build engine) [[source]](https://advsys.net/ken/buildsrc) based games —_ | | |
| ⬜ | [Duke Nukem 3D](https://en.wikipedia.org/wiki/Duke_Nukem_3D) | [source](https://github.com/videogamepreservation/dukenukem3d) | By 3D Realms Entertainment, Inc. |
| ⬜ | Shadow Warrior | [source](https://github.com/Azarien/shadow-warrior) | Official source release for Shadow Warrior). |
| | _— Source Ports and Re-Implementations —_ | | |
| ⬜ | BuildGDX | [source](https://github.com/vogonsorg/BuildGDX) | （原清單無描述） |
| ⬜ | [EDuke32](https://voidpoint.io/terminx/eduke32) | — | The official EDuke32 Git repository: home to the source code to EDuke32, Ion Fury, VoidSW, Mapster32, and related projects based on the B… |
| ⬜ | [JFDuke3D](https://www.jonof.id.au/jfduke3d) | [source](https://github.com/jonof/jfduke3d) | Port of the 3D Realms game Duke Nukem 3D |
| ⬜ | [JFShadowWarrior](https://www.jonof.id.au/jfsw) | — | Port of the 3D Realms game Shadow Warrior). |
| ⬜ | [NBlood](https://github.com/NBlood/NBlood) | [source](https://github.com/NBlood/NBlood) | Reverse-engineered ports of Build games using EDuke32 engine technology and development principles (NBlood/Rednukem/PCExhume d) |
| ⬜ | NuBuildGDX | [source](https://github.com/atsb/NuBuildGDX) | A fork of BuildGDX aiming for stability, bug fixing and performance. |
| ⬜ | [Raze](https://github.com/ZDoom/Raze) | — | Build engine port backed by GZDoom tech. Currently supports Duke Nukem 3D, Blood), Shadow Warrior), Redneck Rampage and Powerslave/Exhumed. |
| | _— id Software Games —_ | | |
| ⬜ | [Doom](https://en.wikipedia.org/wiki/Doom_(1993_video_game)) | [source](https://github.com/id-Software/DOOM) | （原清單無描述） |
| ⬜ | DOOM64-RE | [source](https://github.com/Erick194/DOOM64-RE) | Complete reverse engineering of Doom 64. |
| ⬜ | [Doom 3](https://en.wikipedia.org/wiki/Doom_3) BFG Edition | [source](https://github.com/id-Software/DOOM-3-BFG) | （原清單無描述） |
| ⬜ | [Quake](https://en.wikipedia.org/wiki/Quake_(video_game)) | [source](https://github.com/id-Software/Quake) | （原清單無描述） |
| ⬜ | [Quake II](https://en.wikipedia.org/wiki/Quake_II) | [source](https://github.com/id-Software/Quake-2) | （原清單無描述） |
| ⬜ | [Quake III Arena](https://en.wikipedia.org/wiki/Quake_III_Arena) | [source](https://github.com/id-Software/Quake-III-Arena) | （原清單無描述） |
| ⬜ | [Wolfenstein 3D](https://en.wikipedia.org/wiki/Wolfenstein_3D) | [source](https://github.com/id-Software/wolf3d) | （原清單無描述） |
| | _— Source Ports and Re-Implementations —_ | | |
| ⬜ | [Catacomb 3-D](https://en.wikipedia.org/wiki/Catacomb_3-D) | — | （原清單無描述） |
| ⬜ | CatacombGL | [source](https://github.com/ArnoAnsems/CatacombGL) | A source port of Catacomb 3D and the Catacomb Adventure series. |
| ⬜ | [Doom](https://en.wikipedia.org/wiki/Doom_(1993_video_game)) | — | （原清單無描述） |
| ⬜ | [Chocolate Doom](https://www.chocolate-doom.org) | [source](https://github.com/chocolate-doom/chocolate-doom) | A Doom source port that accurately reproduces the experience of Doom as it was played in the 1990s. |
| ⬜ | [ZDoom](https://zdoom.org) | [source](https://github.com/UZDoom/UZDoom) | A feature centric port for all Doom engine games. |
| ⬜ | [Quake](https://en.wikipedia.org/wiki/Quake_(video_game)) | — | （原清單無描述） |
| ⬜ | Chocolate Quake | [source](https://github.com/Henrique194/chocolate-quake) | A purist Quake source port that restores the original look and feel of v1.09 and earlier. |
| ⬜ | [FTEQW](https://www.fteqw.org) | [source](https://github.com/fte-team/fteqw) | Powerful engine for playing and modding idTech based games. |
| ⬜ | [Wolfenstein 3D](https://en.wikipedia.org/wiki/Wolfenstein_3D) | — | （原清單無描述） |
| ⬜ | ECWolf | [source](https://bitbucket.org/ecwolf/ecwolf) | A port of the Wolfenstein 3D engine based of Wolf4SDL. |
| ⬜ | Wolf4SDL | [source](https://github.com/lazd/wolf4sdl) | An open-source port of id Software's classic first-person shooter Wolfenstein 3D to the cross-platform multimedia library SDL. |
## Platformers（14）

| 狀態 | 遊戲 | 來源 repo | 一句話 |
|---|---|---|---|
| ⬜ | [Commander Keen](https://en.wikipedia.org/wiki/Commander_Keen) | — | （原清單無描述） |
| ⬜ | Commander-Genius | — | An open-source interpreter for the |
| ⬜ | [Commander Keen in Keen Dreams](https://en.wikipedia.org/wiki/Commander_Keen_in_Keen_Dreams) | [source](https://github.com/keendreams/keen) | A side-scrolling platform video game developed by id Software. |
| ⬜ | Omnispeak | [source](https://github.com/sulix/omnispeak) | An open-source re-implementation of Commander Keen in Goodbye Galaxy. |
| ⬜ | [DDraceNetwork](https://ddnet.tw) | [source](https://github.com/ddnet/ddnet) | Cooperative 2D online platformer. |
| ⬜ | [Fish Folk](https://fishfolk.org) Games | — | （原清單無描述） |
| ⬜ | [Jumpy](https://fishfolk.org/games/jumpy) | [source](https://github.com/fishfolk/jumpy) | A tactical 2D shooter. |
| ⬜ | [Punchy](https://github.com/fishfolk/punchy) | [source](https://github.com/bevyengine/bevy) | A 2.5D side-scroller beatemup, made in Bevy. |
| 🔍 | [Frogatto & Friends](https://frogatto.com) · [case](cases/frogatto.md) | [source](https://github.com/frogatto/frogatto) | An action-adventure platformer game, starring a certain quixotic frog. |
| ⬜ | [OpenGOAL](https://opengoal.dev) | [source](https://github.com/water111/jak-project) | This project is to port Jak & Daxter Series to PC. |
| ⬜ | Rigel Engine | [source](https://github.com/lethal-guitar/RigelEngine) | This project is a re-implementation of the game Duke Nukem II, originally released by Apogee Software in 1993 for MS-DOS. |
| ⬜ | [Sonic Robo Blast 2](https://www.srb2.org) | [source](https://git.do.srb2.org/STJr/SRB2) | A 3D open-source Sonic the Hedgehog fangame built on Doom. |
| ⬜ | Super Mario 64 | [source](https://github.com/n64decomp/sm64) | A full decompilation of Super Mario 64. |
| ⬜ | [VVVVVV](https://thelettervsixtim.es/) | [source](https://github.com/TerryCavanagh/VVVVVV) | （原清單無描述） |
## Puzzle games（3）

| 狀態 | 遊戲 | 來源 repo | 一句話 |
|---|---|---|---|
| ⬜ | [BlockOut II](http://www.blockout.net/blockout2) | [source](https://sourceforge.net/projects/blockout/files/blockout/BlockOut%202.5) | A free adaptation of the original BlockOut® DOS game edited by California Dreams in 1989. |
| ⬜ | Portal64 | [source](https://github.com/mwpenny/portal64-still-alive) | A demake (remake for an older platform) of Portal) for the Nintendo 64. |
| ⬜ | [Whatajong](https://whatajong.com) | [source](https://github.com/masylum/whatajong) | （原清單無描述） |
## Racing games（12）

| 狀態 | 遊戲 | 來源 repo | 一句話 |
|---|---|---|---|
| ⬜ | [Dust Racing 2D](https://github.com/juzzlin/DustRacing2D) | [source](https://github.com/cflavio/yorg) | A traditional top-down car racing game including a level editor. |
| ⬜ | [ManiaDrive](http://maniadrive.raydium.org) | [source](http://maniadrive.raydium.org/index.php?downloads=yes) | A free clone of TrackMania, the great game from Nadéo studio. |
| ⬜ | [Rigs of Rods](https://www.rigsofrods.org) | [source](https://github.com/RigsOfRods/rigs-of-rods) | An open-source physics sandbox simulation game that can simulate the motion and deformation of vehicles in real time. |
| ⬜ | [RVGL](https://re-volt.io) | [source](https://gitlab.com/re-volt) | A cross-platform rewrite / port of Re-Volt that runs natively on both Windows and GNU/Linux. |
| ⬜ | [Speed Dreams](https://www.speed-dreams.net) | [source](https://forge.a-lec.org/xavi/speed-dreams-code) | A free and open source motorsport simulator. |
| ⬜ | [Stunt Rally](https://stuntrally.tuxfamily.org) | [source](https://github.com/stuntrally/stuntrally3) | 3D racing game with Sci-Fi elements and own Track Editor. |
| ⬜ | [SuperTuxKart](https://supertuxkart.net) | [source](https://github.com/supertuxkart/stk-code) | A free kart racing game. It focuses on fun and not on realistic kart physics. |
| ⬜ | [TORCS - The Open Racing Car Simulator](https://torcs.sourceforge.net) | [source](https://sourceforge.net/projects/torcs) | A highly portable multi platform car racing simulation. It is used as ordinary car racing game, as AI racing game and as research platform. |
| ⬜ | [Trigger Rally](https://trigger-rally.sourceforge.io) | [source](https://sourceforge.net/projects/trigger-rally) | A fast-paced single-player racing game for Linux and Windows. |
| ⬜ | [VDrift](https://vdrift.net) | [source](https://github.com/VDrift/vdrift) | A cross-platform, open source driving simulation made with drift racing in mind. |
| ⬜ | [Yorg](https://ya2.itch.io/yorg) | [source](https://github.com/cflavio/yorg) | Yorg (Yorg's an Open Racing Game) is a free open source racing game developed by Ya2 using Panda3D for Windows, OSX and Linux. |
| ⬜ | [wipEout](https://phoboslab.org/log/2023/08/rewriting-wipeout) | [source](https://github.com/phoboslab/wipeout-rewrite) | This is a re-implementation of the 1995 PSX game Wipeout). |
## Real-Time strategies（25）

| 狀態 | 遊戲 | 來源 repo | 一句話 |
|---|---|---|---|
| ⬜ | [0 A.D.](https://play0ad.com) | [source](https://gitea.wildfiregames.com/0ad/0ad) | A free, open-source game of ancient warfare. |
| ⬜ | [BAR](https://www.beyondallreason.info) | [source](https://github.com/beyond-all-reason/Beyond-All-Reason) | Beyond All Reason. |
| ⬜ | [Dune II The Maker](https://dune2themaker.fundynamic.com) | [source](https://github.com/stefanhendriks/Dune-II---The-Maker) | A Dune 2 remake. |
| ⬜ | Freeserf.net | [source](https://github.com/Pyrdacor/freeserf.net) | Аn authentic remake of the game The Settlers I by BlueByte. |
| ⬜ | [Keeper FX](https://keeperfx.net) | [source](https://github.com/dkfans/keeperfx) | An open-source remake and fan expansion of Dungeon Keeper. |
| 🔍 | [Mindustry](https://mindustrygame.github.io) · [case](cases/mindustry.md) | [source](https://github.com/Anuken/Mindustry) | A sandbox tower-defense game. |
| ⬜ | [OpenAge](https://openage.sft.mx) | [source](https://github.com/SFTtech/openage) | A free (as in freedom) cross-platform RTS game engine that provides the mechanics of Age of Empires. |
| ⬜ | [OpenHV](https://www.openhv.net) | [source](https://github.com/OpenHV/OpenHV) | An Open Source Pixelart Science-Fiction Real-Time-Strategy game. |
| ⬜ | [OpenRA](https://www.openra.net) | [source](https://github.com/OpenRA/OpenRA) | Command & Conquer, Dune 2000 and Red Alert rebuild for the Modern Era. |
| ⬜ | Permafrost Engine | [source](https://github.com/eduard-permyakov/permafrost-engine) | An OpenGL 3.3 Real Time Strategy game engine written in C. |
| ⬜ | Standard Of Iron | [source](https://github.com/djeada/Standard-of-Iron) | A modern real-time strategy (RTS) game engine built with C++20, Qt 6, and OpenGL 3.3 Core. |
| ⬜ | [Warzone 2100](https://wz2100.net) | [source](https://github.com/Warzone2100/warzone2100) | A free, open source, 3D real-time strategy game with a story-driven single-player campaign, online multi-player, offline skirmish, and more. |
| ⬜ | [Widelands](https://www.widelands.org) | [source](https://github.com/widelands/widelands) | A free, open source real-time strategy game. |
| ⬜ | [Zero-K](https://zero-k.info/) | — | RTS game with physical projectiles, smart units |
| | _— Blizzard Entertainment Games Re-Implementations —_ | | |
| ⬜ | [Brood War API](https://bwapi.github.io) | [source](https://github.com/OpenBW/openbw) | （原清單無描述） |
| ⬜ | [Strategus](https://stratagus.com) | [source](https://github.com/Wargus/stratagus) | Engine Games |
| ⬜ | [War1gus](https://stratagus.com/war1gus.html) | [source](https://github.com/Wargus/war1gus) | A re-implementation of Warcraft: Orcs & Humans that that can be played on modern platforms. |
| ⬜ | [Wargus](https://stratagus.com) | [source](https://github.com/Wargus/wargus) | Importer and scripts for Warcraft II: Tides of Darkness, the expansion Beyond the Dark Portal, and Aleonas Tales. |
| ⬜ | [Wyrmsun](https://andrettin.github.io) | [source](https://github.com/Andrettin/Wyrmsun) | A strategy game which features elements of mythology, history and fiction. |
| ⬜ | [Stargus](https://stratagus.com/stratagus.html) | [source](https://github.com/Wargus/stargus) | Importer and scripts for Starcraft. |
| ⬜ | Warsmash Mod Engine | [source](https://github.com/Retera/WarsmashModEngine) | An emulation engine to improve Warcraft III modding. |
| | _— Westwood Studios and EA Games from Command & Conquer Series —_ | | |
| ⬜ | Command & Conquer Remastered Collection | [source](https://github.com/electronicarts/CnC_Remastered_Collection) | TiberianDawn.dll, RedAlert.dll and the Map Editor for the Command & Conquer Remastered Collection. |
| ⬜ | Generals | [source](https://github.com/electronicarts/CnC_Generals_Zero_Hour) | Command & Conquer Generals, and its expansion pack Zero Hour. |
| ⬜ | [Red Alert](https://en.wikipedia.org/wiki/Command_%26_Conquer:_Red_Alert) | [source](https://github.com/electronicarts/CnC_Red_Alert) | （原清單無描述） |
| ⬜ | [Tiberian Dawn](https://en.wikipedia.org/wiki/Command_%26_Conquer_(1995_video_game)) | [source](https://github.com/electronicarts/CnC_Tiberian_Dawn) | （原清單無描述） |
## Roguelikes（7）

| 狀態 | 遊戲 | 來源 repo | 一句話 |
|---|---|---|---|
| ⬜ | [Brogue CE](https://sites.google.com/site/broguegame/) | [source](https://github.com/tmewett/BrogueCE) | Brogue is a minimalist, turn-based, procedurally-generated roguelike game where you descend a perilous dungeon to retrieve the Amulet of … |
| ✅ | [Cataclysm: Dark Days Ahead](https://cataclysmdda.org) · [case](cases/cataclysm-dda.md) · [深拆](cases/cdda-data-pipeline.md) | [source](https://github.com/CleverRaven/Cataclysm-DDA) | A turn-based survival game set in a post-apocalyptic world. |
| ⬜ | [Dungeon Crawl Stone Soup](https://crawl.develz.org) | [source](https://github.com/crawl/crawl) | An open source roguelike adventure through dungeons filled with dangerous monsters in a quest to find the mystifyingly fabulous Orb of Zot. |
| ⬜ | [NetHack](https://nethack.org) | [source](https://github.com/NetHack/NetHack) | Single player dungeon exploration game. |
| ⬜ | [Meritous](http://asceai.net/meritous) | [source](https://github.com/Patashu/Meritous) | An action-adventure dungeon crawl game. |
| ⬜ | OpenNefia | [source](https://github.com/OpenNefia/OpenNefia) | Moddable engine reimplementation of the Japanese roguelike Elona). |
| ⬜ | [Shattered Pixel Dungeon](https://shatteredpixel.com) | [source](https://github.com/00-Evan/shattered-pixel-dungeon) | An open-source traditional roguelike dungeon crawler with randomized levels and enemies, and hundreds of items to collect and use. |
## Role-Playing games（23）

| 狀態 | 遊戲 | 來源 repo | 一句話 |
|---|---|---|---|
| ⬜ | [Ambermoon.net](https://pyrdacor.itch.io/ambermoon) | [source](https://github.com/Pyrdacor/Ambermoon.net) | A full C# rewrite of Ambermoon. |
| ⬜ | [Daggerfall Unity](https://www.dfworkshop.net) | [source](https://github.com/Interkarma/daggerfall-unity) | An open source recreation of Daggerfall in the Unity engine. |
| ⬜ | [Exult](https://exult.sourceforge.io) | [source](https://github.com/exult/exult) | A project to recreate Ultima VII for modern operating systems. |
| ⬜ | Fallout Community Edition | [source](https://github.com/alexbatalov/fallout1-ce) | A fully working re-implementation of Fallout). |
| ⬜ | Fallout 2 Community Edition | [source](https://github.com/alexbatalov/fallout2-ce) | A fully working re-implementation of Fallout 2. |
| ⬜ | [GemRB](https://gemrb.org) | [source](https://en.wikipedia.org/wiki/Infinity_Engine) | A portable open-source implementation of Bioware’s Infinity Engine |
| ✅ | [Kandria](https://kandria.com) · [case](cases/kandria.md) · [深拆](cases/kandria-quest.md) | [source](https://codeberg.org/shirakumo/kandria) | An action RPG made in Common Lisp. |
| ⬜ | [Naev](https://naev.org) | [source](https://codeberg.org/naev/naev) | A 2d action/rpg space game that combines elements from the action, rpg and simulation genres. |
| ⬜ | [Oolite](https://www.oolite.space/) | [source](https://github.com/OoliteProject/oolite) | An open-world space opera. |
| ⬜ | OpenEnroth | [source](https://github.com/OpenEnroth/OpenEnroth) | Might and Magic VI-VIII engine remake using original data & code. |
| ⬜ | [OpenMW](https://openmw.org) | [source](https://github.com/OpenMW/openmw) | A free, open source, and modern engine which re-implements and extends the 2002 Gamebryo engine for the open-world role-playing game The … |
| ⬜ | OpenNox | [source](https://github.com/noxworld-dev/opennox) | An open-source community collaboration project extending the Nox engine. |
| ⬜ | reone | [source](https://github.com/seedhartha/reone) | A free and open source game engine, capable of running Star Wars: Knights of the Old Republic and its sequel, The Sith Lords. |
| ⬜ | [Severed Chains](https://legendofdragoon.org/projects/severed-chains) | [source](https://github.com/Legend-of-Dragoon-Modding/Severed-Chains) | The Legend of Dragoon decompiled, reverse engineered, and ported to PC/Mac/Linux/Steam Deck. |
| ⬜ | [Space Station 14](https://spacestation14.io/) | [source](https://github.com/space-wizards/space-station-14) | Open-source remake of Space Station 13. |
| ⬜ | [Ultima VII: Revisited](https://www.u7revisited.com) | [source](https://github.com/ViridianGames/U7Revisited) | A replacement engine for Ultima VII that presents the game in 3D and fixes various issues with the game. |
| ⬜ | [Veloren](https://www.veloren.net/) | [source](https://github.com/veloren/veloren) | multiplayer voxel RPG written in Rust. |
| | _— Diablo) Re-Implementations —_ | | |
| ⬜ | Abyss Engine | [source](https://github.com/AbyssEngine/AbyssEngine) | Clean-room reimplementation of Diablo 2, written in C. |
| ⬜ | [DevilutionX](https://devilutionx.com/) | [source](https://github.com/diasurgical/devilutionX) | A port of Diablo) and Hellfire that strives to make it simple to run the game while providing engine improvements, bugfixes, and some opt… |
| ⬜ | [Freeablo](https://freeablo.org) | [source](https://github.com/wheybags/freeablo) | A work-in-progress free and open-source replacement for the Diablo I) engine. |
| ⬜ | Open Diablo II | [source](https://github.com/OpenDiablo2/OpenDiablo2) | An open source re-implementation of Diablo 2. |
| | _— Massively Multiplayer Online Role-Playing Games —_ | | |
| ⬜ | OpenKO | [source](https://github.com/Open-KO/KnightOnline) | An open source version of the old school Knight Online MMORPG. |
| ⬜ | OpenKore | [source](https://github.com/OpenKore/openkore) | A custom client and intelligent automated assistant for Ragnarok Online. |
## Sandbox games（1）

| 狀態 | 遊戲 | 來源 repo | 一句話 |
|---|---|---|---|
| 🔍 | Minosoft · [case](cases/minosoft.md) | [source](https://github.com/bixilon/minosoft) | An open source minecraft client, written from scratch in Kotlin (and java). |
## Shoot 'em up games（2）

| 狀態 | 遊戲 | 來源 repo | 一句話 |
|---|---|---|---|
| ⬜ | [SDL Sopwith](https://fragglet.github.io/sdl-sopwith) | [source](https://github.com/fragglet/sdl-sopwith) | A port of the classic biplane shoot ‘em-up “Sopwith” to run on modern computers and operating systems. |
| ⬜ | [Taisei Project](https://taisei-project.org) | [source](https://github.com/taisei-project/taisei) | A free and open-source fangame of the Tōhō series, written in C using SDL3 and OpenGL. |
## Sport games（2）

| 狀態 | 遊戲 | 來源 repo | 一句話 |
|---|---|---|---|
| ⬜ | [Open Golf](https://mgerdes.github.io/minigolf.html) | [source](https://github.com/mgerdes/Open-Golf) | A cross-platform minigolf game written in C. |
| ⬜ | [Pooltool](https://pooltool.readthedocs.io) | [source](https://github.com/ekiefl/pooltool) | A sandbox billiards game that emphasizes realistic physics. |
## Third-Person games（8）

| 狀態 | 遊戲 | 來源 repo | 一句話 |
|---|---|---|---|
| ⬜ | [Command & Conquer Renegade](https://en.wikipedia.org/wiki/Command_%26_Conquer:_Renegade) | [source](https://github.com/electronicarts/CnC_Renegade) | （原清單無描述） |
| ⬜ | CroftEngine | [source](https://github.com/stohrendorf/CroftEngine) | An open-source Tomb Raider 1) engine remake. |
| ⬜ | [Lugaru: The Rabbit's Foot](http://www.wolfire.com/lugaru) | [source](https://github.com/WolfireGames/lugaru) | Cross-platform, open-source 3D action game. |
| ⬜ | [OpenLara](http://xproger.info/projects/OpenLara) | [source](https://github.com/XProger/OpenLara) | Classic Tomb Raider open-source engine. |
| ⬜ | [OpenRW](https://openrw.org) | [source](https://github.com/rwengine/openrw) | A Grand Theft Auto III re-implementation. |
| ⬜ | [Overgrowth](https://overgrowth.wolfire.com) | [source](https://github.com/WolfireGames/overgrowth) | The sequel to Lugaru. |
| ⬜ | RE3 | [source](https://github.com/VideogameSources/gta3-decomp-alt) | The fully reversed source code for GTA III and GTA VC. |
| ⬜ | [Tomb Engine](https://tombengine.com) | [source](https://github.com/TombEngine/TombEngine) | An open-source engine for custom Tomb Raider adventures. Core Design era (1 - 5). |
## Tower Defence games（1）

| 狀態 | 遊戲 | 來源 repo | 一句話 |
|---|---|---|---|
| ⬜ | [Server Survival](https://pshenok.github.io/server-survival) | [source](https://github.com/pshenok/server-survival) | Tower defense game that teaches cloud architecture. Build infrastructure, survive traffic, learn scaling. |
## Turn-Based strategies（13）

| 狀態 | 遊戲 | 來源 repo | 一句話 |
|---|---|---|---|
| ⬜ | [Ancient Beast](https://ancientbeast.com) | [source](https://github.com/FreezingMoon/AncientBeast) | A turn based strategy indie game project played online against other people. |
| ⬜ | [Athena Crisis](https://athenacrisis.com) | [source](https://github.com/nkzw-tech/athena-crisis) | A modern-retro turn-based tactical strategy game. |
| ⬜ | [C-evo](http://c-evo.org/) | [source](http://c-evo.org/files/files.php) | A freeware empire-building game for Windows. |
| ⬜ | [fheroes2](https://ihhub.github.io/fheroes2) | [source](https://github.com/ihhub/fheroes2) | A recreation of Heroes of Might and Magic II game engine. |
| ⬜ | [FreeCol](https://www.freecol.org/) | [source](https://github.com/FreeCol/freecol) | A turn-based strategy game based on the old gameColonization, and similar to Civilization). |
| ⬜ | [Freeciv](http://www.freeciv.org/) | [source](https://github.com/freeciv/freeciv) | A Free and Open Source empire-building strategy game. |
| ⬜ | [FreeOrion](https://www.freeorion.org/index.php/Main_Page) | [source](https://github.com/freeorion/freeorion) | A free, open source, turn-based space empire and galactic conquest (4X) computer game. |
| ⬜ | [Hnefatafl](https://hnefatafl.org/) | [source](https://github.com/dcampbell24/hnefatafl) | The game of Copenhagen Hnefatafl. Sort of like chess. |
| ⬜ | [OpenPanzer](https://www.linuxconsulting.ro/openpanzer) | [source](https://github.com/nicupavel/openpanzer) | Javascript/HTML5 rewrite of Panzer General II game. |
| ⬜ | [OpenXcom](https://openxcom.org/) | [source](https://github.com/OpenXcom/OpenXcom) | An open-source clone of the popular UFO: Enemy Unknown and X-COM: Terror From the Deep video games by MicroPros. |
| ✅ | [The Battle for Wesnoth](https://www.wesnoth.org/) · [case](cases/wesnoth.md) · [深拆：存檔/重播/事件](cases/wesnoth-save-replay.md) | [source](https://github.com/wesnoth/wesnoth) | A turn-based strategy game with a high fantasy theme. |
| ⬜ | [Unciv](https://yairm210.itch.io/unciv) | [source](https://github.com/yairm210/Unciv) | Open-source Android/Desktop remake of Civilization V. |
| ⬜ | [VCMI Project](https://vcmi.eu) | [source](https://github.com/vcmi/vcmi) | Open-source engine for Heroes of Might and Magic III. |

## 工具（非遊戲，未計入款數）

| 狀態 | 遊戲 | 來源 repo | 一句話 |
|---|---|---|---|
| 🔍 | SpriteCast · [case](cases/spritecast.md) | [source](https://github.com/Sunghwan0112/spritecast) | Claude Code plugin：一張插畫→3D 骨架定姿勢/鏡頭/陰影→AI 按原風格逐幀重繪，86 CC0 動作、253 CC0 像素特效，輸出 Godot/Unity/Phaser/Aseprite；MIT，自備 OpenAI/Tripo key 付費（2026-12-29 收藏）。 |

## 其他清單（Other lists，未計入款數）

Awesome Game Remakes / Awesome Open Source Games / Games on GitHub / Libre Game Wiki / OS Game Clones / Wikipedia list 等，見原 repo。
