# 共用操作與鏡頭模板

給瀏覽器 2D／2.5D 遊戲的共用底層，目標是先把「手感」做成可重用資產，
再套到《金毛小島》《長安星圖》和後續新遊戲。3D 遊戲可重用輸入、緩衝、
互動與時間系統；角色控制器與鏡頭需換成 3D 版本。

## 檔案

- `game-controls.js`：無依賴核心模組，瀏覽器全域為 `window.GameControls`，
  Node 可直接 `require` 做測試。
- `demo-template.html`：示範場景原始檔。
- `build.mjs`：把核心模組內嵌進示範，產生單檔 `demo.html`。
- `game-controls.test.js`：輸入緩衝、類比移動、滑牆、碰撞、鏡頭死區／預判／邊界、
  互動選擇與固定時間步測試。

## 已包含

### InputManager

- WASD／方向鍵、Shift 奔跑、E 互動、空白鍵攻擊、Esc 取消。
- 浮動虛擬搖桿：拇指落點就是搖桿中心，含死區與類比幅度。
- 觸控按鈕綁定、遊戲手把左搖桿與常用按鈕。
- 150–160ms 輸入緩衝：稍早按下互動／攻擊不會被吞掉。
- 視窗失焦或切到背景時自動清除按鍵與搖桿，避免角色自己走。

### CharacterController2D

- 加速度／減速度、走路／奔跑速度、類比幅度、平滑轉向。
- 圓形角色對矩形與圓形障礙物的碰撞。
- 撞牆只移除朝牆速度，保留切線速度，因此能沿牆滑行。
- 子步進移動，避免高速穿牆；世界邊界碰撞。

### Camera2D

- 死區：小幅移動不晃鏡頭。
- 依速度預判：奔跑時鏡頭先看向前方。
- 指數平滑、世界邊界夾制、響應式 zoom。
- Trauma 式震屏：小震動克制，連續命中才增強並自然衰減。
- 世界／螢幕座標互換，方便點擊、提示與特效定位。

### InteractionSystem

- 自動選最近且較面向的互動目標。
- 每個目標可設半徑、標籤與 `onInteract`。
- 與輸入緩衝配合，避免玩家站在邊緣按 E 沒反應。

### 時間與回饋

- `FixedStepper`：120Hz 固定更新，幀率不同手感一致。
- `JuiceClock`：hit-stop，讓攻擊命中有一瞬間重量感。
- `vibrate`：手機觸覺回饋入口。

## 快速使用

```html
<script src="game-controls.js"></script>
<script>
const { InputManager, CharacterController2D, Camera2D, InteractionSystem, FixedStepper } = GameControls;

const input = new InputManager({ bufferMs: 160 }).attach();
const player = new CharacterController2D({ x: 300, y: 300 });
const camera = new Camera2D({ x: player.x, y: player.y, bounds: WORLD });
const interactions = new InteractionSystem();
const stepper = new FixedStepper(1 / 120);

function update(dt) {
  const state = input.getState();
  player.update(dt, state, colliders, WORLD);
  camera.update(dt, player, { x: player.vx, y: player.vy });
  const active = interactions.update(player, targets);
  interactions.tryInteract(input);
  if (input.consume('attack')) attack();
}
</script>
```

觸控介面：

```js
input.bindJoystick(joyZone, joyBase, joyKnob, { radius: 54 });
input.bindButton(interactButton, 'interact');
input.bindButton(attackButton, 'attack');
input.bindButton(runButton, 'run');
```

## 預設調校

| 項目 | 預設 | 意圖 |
|---|---:|---|
| 走路／奔跑 | 225／345 px/s | 探索不拖沓，奔跑明顯更快 |
| 加速／減速 | 1900／2400 px/s² | 起步靈敏，停下不滑冰 |
| 搖桿死區 | 0.14 | 防漂移，又保留慢走 |
| 輸入緩衝 | 150–160ms | 容忍稍早按鍵 |
| 鏡頭死區 | 72×48px | 小調整不晃畫面 |
| 鏡頭預判 | 0.32s，上限 115px | 看見前方路況 |
| 鏡頭平滑 | lambda 5.8 | 跟得上但不僵硬 |

這些是起點，不是定律。地圖比例、角色大小和遊戲類型不同就要重調；
調校時一次只改一個參數，並在真機上試。

## 驗證

```sh
node game-controls.test.js
node build.mjs
```

自動測試只能證明邏輯與數值行為；手感仍要在手機和桌面各玩一輪，
特別檢查斜撞牆、窄道轉向、鏡頭邊界、搖桿拇指遮擋與按鈕誤觸。
