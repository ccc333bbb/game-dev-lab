---
name: game-controls-camera
description: Build and tune shared browser-game controls, character movement, collision sliding, camera follow, interaction targeting, touch joystick/buttons, input buffering, and game-feel feedback.
---

# Game Controls and Camera

## When this applies

- Apply before building or rebuilding any playable browser game with a moving character.
- Reuse the shared template at `~/workspace/game-dev-lab/templates/controls-camera/` instead of writing per-game key handlers, joystick code, collision, or camera follow from scratch.
- Pair with `game-design` for rules, `game-art-2d` or the future 3D art skill for visuals, and `browser_mini_game_playtest_qa` for verification.

## Start from the shared template

- Copy or inline `game-controls.js`; it exposes `InputManager`, `CharacterController2D`, `Camera2D`, `InteractionSystem`, `FixedStepper`, `JuiceClock`, and `vibrate` with no dependencies.
- Keep game-specific code to scene data, colliders, targets, rendering, and callbacks. Do not fork the input or camera logic for one game unless the genre truly differs; improve the template and its tests instead.
- Run `node game-controls.test.js` after changing the core, and rebuild the single-file demo with `node build.mjs` when delivering a playable check.

## Input rules

- Support keyboard, floating touch joystick, touch buttons, and gamepad through one action map: move, run, interact, attack, cancel.
- Preserve analog magnitude. A half-tilted joystick means half speed; do not normalize every input to full speed.
- Use a joystick dead zone around 0.14 and rescale the remaining range so slow movement is still controllable.
- Buffer interact and attack presses for about 150–160ms. A press slightly before range, animation recovery, or dialogue readiness must not be swallowed.
- Clear held keys, buttons, joystick, and buffered actions on blur and visibility change. A character walking by itself after a window switch is a defect.
- Map taps never trigger interaction by themselves. Interaction requires the explicit key or button; joystick and buttons are separate touch targets.

## Movement and collision rules

- Tune acceleration and deceleration separately. Starting defaults for a 2D exploration game: walk 225px/s, run 345px/s, acceleration 1900px/s², deceleration 2400px/s², turn smoothing lambda about 15.
- Move with a fixed timestep (120Hz) and sub-step fast movement so frame rate and speed do not change collision behaviour or tunnel through thin obstacles.
- Resolve collision by removing only the into-surface velocity component. Tangential velocity remains, so diagonal input slides along walls instead of sticking.
- Author colliders from the visible scene: building bases, tree trunks, rocks, water edges, and permanent props. Walkable ground is a whitelist; rooftops, walls, and water stay solid.
- Remove a consumable object's collision with its sprite and glow. Permanent scenery keeps collision after interaction.

## Camera rules

- Use a dead zone (start around 72×48px) so small position corrections do not move the whole frame.
- Add velocity lookahead (start at 0.32 seconds, capped near 115px) so running reveals the road ahead without losing the character.
- Smooth with frame-rate-independent exponential damping (lambda about 5.8), clamp to world bounds, and choose zoom from viewport size with a mobile floor.
- Screen shake uses trauma that decays; small hits stay subtle. Never shake during ordinary movement or dialogue.
- Keep world/screen conversion in the camera so prompts, clicks, particles, and objective markers agree.

## Interaction and feedback

- Select the nearest enabled target, with a small bonus for targets the character faces. Show one prompt naming the current input method and the action.
- Give every verb immediate feedback: animation or swipe arc, sound, particles, counter/message change, and optional short haptics on touch devices.
- Use brief hit-stop for attacks and impacts, then return to normal time. Feedback must not delay the next buffered input beyond the buffer window.
- Dialogue pauses movement, advances one line per press, closes on the press after the last line, and clears held input on close.

## Tuning and QA checklist

- Diagonal into a long wall: character slides, never sticks or tunnels.
- Narrow doorway and tree gaps: turn and pass without snagging on invisible corners.
- Start, stop, reverse, and half-tilt: acceleration feels responsive, stopping does not feel like ice, slow movement is possible.
- Camera: small steps do not jitter; running looks ahead; corners and world edges do not reveal outside the map.
- Interaction edge: pressing slightly early still works; the prompt matches the actual target; consumed objects disappear with collision.
- Touch: floating joystick origin feels natural, buttons do not overlap the thumb path, safe areas are respected, page scroll/zoom never hijacks play.
- Blur/background/foreground: no stuck keys, joystick, run state, or buffered action fires late.
- Report automated tests as logic verification only. Feel requires a real-device pass; ask for concrete sticking points rather than declaring controls good from code.
