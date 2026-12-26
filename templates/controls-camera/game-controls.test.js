'use strict';

const assert = require('node:assert/strict');
const {
  InputBuffer,
  CharacterController2D,
  Camera2D,
  InteractionSystem,
  FixedStepper,
} = require('./game-controls.js');

function near(actual, expected, epsilon = 0.001, message = '') {
  assert.ok(Math.abs(actual - expected) <= epsilon,
    `${message} expected ${expected}, got ${actual}`);
}

// Input buffer: a press slightly before the target is ready still counts.
{
  const buffer = new InputBuffer(150);
  buffer.press('interact', 1000);
  assert.equal(buffer.consume('interact', 1140), true);
  buffer.press('interact', 1000);
  assert.equal(buffer.consume('interact', 1200), false);
}

// Acceleration and analog magnitude.
{
  const player = new CharacterController2D({ x: 0, y: 0, walkSpeed: 200 });
  player.update(1 / 60, { move: { x: 0.5, y: 0, magnitude: 0.5 }, run: false });
  assert.ok(player.vx > 0 && player.vx < 100, 'half tilt should accelerate toward half speed');
  for (let i = 0; i < 120; i++) {
    player.update(1 / 60, { move: { x: 0.5, y: 0, magnitude: 0.5 }, run: false });
  }
  near(player.vx, 100, 0.01, 'analog half tilt');
}

// Wall sliding: diagonal input into a vertical wall keeps tangential motion.
{
  const player = new CharacterController2D({ x: 80, y: 100, radius: 18, walkSpeed: 240 });
  const wall = { type: 'rect', x: 100, y: 0, w: 30, h: 600 };
  const startY = player.y;
  for (let i = 0; i < 90; i++) {
    player.update(1 / 60, {
      move: { x: Math.SQRT1_2, y: Math.SQRT1_2, magnitude: 1 },
      run: false,
    }, [wall]);
  }
  assert.ok(player.x <= 82.001, `player should stay outside wall, x=${player.x}`);
  assert.ok(player.y > startY + 80, `player should slide along wall, y=${player.y}`);
}

// Circle collision and world bounds.
{
  const player = new CharacterController2D({ x: 0, y: 0, radius: 10, walkSpeed: 300 });
  for (let i = 0; i < 120; i++) {
    player.update(1 / 60, { move: { x: 1, y: 0, magnitude: 1 }, run: false },
      [{ type: 'circle', x: 80, y: 0, radius: 20 }],
      { x: -100, y: -100, w: 400, h: 200 });
  }
  near(player.x, 50, 0.01, 'circle collision stops at combined radius');
}

// Camera dead zone: small target movement does not move the camera.
{
  const camera = new Camera2D({
    x: 500, y: 400, viewportWidth: 800, viewportHeight: 450,
    deadZoneX: 80, deadZoneY: 50, lookAhead: 0,
  });
  camera.update(1 / 60, { x: 540, y: 420 }, { x: 0, y: 0 });
  near(camera.x, 500, 0.001, 'dead zone x');
  near(camera.y, 400, 0.001, 'dead zone y');

  for (let i = 0; i < 240; i++) {
    camera.update(1 / 60, { x: 760, y: 400 }, { x: 0, y: 0 });
  }
  near(camera.x, 680, 0.1, 'camera settles with target on dead-zone edge');
}

// Camera lookahead and bounds.
{
  const camera = new Camera2D({
    x: 400, y: 300, viewportWidth: 800, viewportHeight: 600,
    deadZoneX: 0, deadZoneY: 0, lookAhead: 0.3, maxLookAhead: 90,
    bounds: { x: 0, y: 0, w: 1600, h: 1200 },
  });
  for (let i = 0; i < 240; i++) {
    camera.update(1 / 60, { x: 400, y: 300 }, { x: 300, y: 0 });
  }
  near(camera.x, 490, 0.1, 'lookahead');
  camera.snapTo(0, 0);
  near(camera.x, 400, 0.001, 'bounds clamp x');
  near(camera.y, 300, 0.001, 'bounds clamp y');
}

// Interaction chooses a nearby, faced target and consumes buffered input.
{
  const system = new InteractionSystem();
  const player = { x: 0, y: 0, facing: 0 };
  const behind = { id: 'behind', x: -45, y: 0, radius: 90 };
  const front = { id: 'front', x: 55, y: 0, radius: 90 };
  assert.equal(system.update(player, [behind, front]).id, 'front');

  const buffer = new InputBuffer(150);
  buffer.press('interact', 1000);
  const fakeInput = { consume: (action, now) => buffer.consume(action, now) };
  assert.equal(system.tryInteract(fakeInput, 1100).id, 'front');
  assert.equal(system.tryInteract(fakeInput, 1110), null, 'buffer is consumed once');
}

// Fixed timestep is frame-rate independent.
{
  const stepper = new FixedStepper(1 / 120);
  let steps = 0;
  stepper.advance(1 / 30, () => steps++);
  assert.equal(steps, 4);
}

console.log('game-controls: all tests passed');
