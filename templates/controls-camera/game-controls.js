/*
 * Shared browser-game controls and camera template.
 * Works as a browser global (window.GameControls) and as a CommonJS module
 * for Node tests. No dependencies.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.GameControls = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
  const length = (x, y) => Math.hypot(x, y);
  const expDamp = (current, target, lambda, dt) =>
    current + (target - current) * (1 - Math.exp(-lambda * dt));

  function applyDeadZone(x, y, deadZone) {
    const mag = length(x, y);
    if (mag <= deadZone) return { x: 0, y: 0, magnitude: 0 };
    const scaled = clamp((mag - deadZone) / (1 - deadZone), 0, 1);
    return { x: (x / mag) * scaled, y: (y / mag) * scaled, magnitude: scaled };
  }

  function angleDelta(from, to) {
    let d = (to - from) % (Math.PI * 2);
    if (d > Math.PI) d -= Math.PI * 2;
    if (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  class InputBuffer {
    constructor(windowMs = 150) {
      this.windowMs = windowMs;
      this.pressedAt = new Map();
    }
    press(action, now = Date.now()) {
      this.pressedAt.set(action, now);
    }
    consume(action, now = Date.now(), windowMs = this.windowMs) {
      const at = this.pressedAt.get(action);
      if (at === undefined) return false;
      this.pressedAt.delete(action);
      return now - at <= windowMs;
    }
    peek(action, now = Date.now(), windowMs = this.windowMs) {
      const at = this.pressedAt.get(action);
      return at !== undefined && now - at <= windowMs;
    }
    clear() {
      this.pressedAt.clear();
    }
  }

  const DEFAULT_KEYS = {
    left: ['KeyA', 'ArrowLeft'],
    right: ['KeyD', 'ArrowRight'],
    up: ['KeyW', 'ArrowUp'],
    down: ['KeyS', 'ArrowDown'],
    run: ['ShiftLeft', 'ShiftRight'],
    interact: ['KeyE', 'Enter'],
    attack: ['Space', 'KeyJ'],
    cancel: ['Escape', 'KeyK'],
  };

  class InputManager {
    constructor(options = {}) {
      this.target = options.target || (typeof window !== 'undefined' ? window : null);
      this.document = options.document || (typeof document !== 'undefined' ? document : null);
      this.keys = options.keys || DEFAULT_KEYS;
      this.deadZone = options.deadZone ?? 0.14;
      this.preventDefault = options.preventDefault ?? true;
      this.enabled = true;
      this.heldCodes = new Set();
      this.heldButtons = new Map();
      this.touchVector = { x: 0, y: 0, magnitude: 0 };
      this.buffer = new InputBuffer(options.bufferMs ?? 150);
      this.gamepadButtons = new Set();
      this._cleanups = [];
      this._onKeyDown = (e) => this._keyDown(e);
      this._onKeyUp = (e) => this._keyUp(e);
      this._onBlur = () => this.clear();
      this._onVisibility = () => {
        if (this.document && this.document.hidden) this.clear();
      };
    }

    attach() {
      if (!this.target || this._attached) return this;
      this._attached = true;
      this.target.addEventListener('keydown', this._onKeyDown, { passive: false });
      this.target.addEventListener('keyup', this._onKeyUp, { passive: false });
      this.target.addEventListener('blur', this._onBlur);
      if (this.document) this.document.addEventListener('visibilitychange', this._onVisibility);
      return this;
    }

    detach() {
      if (!this.target || !this._attached) return;
      this.target.removeEventListener('keydown', this._onKeyDown);
      this.target.removeEventListener('keyup', this._onKeyUp);
      this.target.removeEventListener('blur', this._onBlur);
      if (this.document) this.document.removeEventListener('visibilitychange', this._onVisibility);
      this._cleanups.splice(0).forEach((fn) => fn());
      this._attached = false;
      this.clear();
    }

    _actionForCode(code) {
      for (const [action, codes] of Object.entries(this.keys)) {
        if (codes.includes(code)) return action;
      }
      return null;
    }

    _keyDown(e) {
      if (!this.enabled || e.metaKey || e.ctrlKey || e.altKey) return;
      const action = this._actionForCode(e.code);
      if (!action) return;
      if (this.preventDefault) e.preventDefault();
      this.heldCodes.add(e.code);
      if (!e.repeat && ['interact', 'attack', 'cancel'].includes(action)) {
        this.buffer.press(action);
      }
    }

    _keyUp(e) {
      const action = this._actionForCode(e.code);
      if (action && this.preventDefault) e.preventDefault();
      this.heldCodes.delete(e.code);
    }

    clear() {
      this.heldCodes.clear();
      this.heldButtons.clear();
      this.touchVector = { x: 0, y: 0, magnitude: 0 };
      this.buffer.clear();
      this.gamepadButtons.clear();
    }

    setEnabled(enabled) {
      this.enabled = !!enabled;
      if (!this.enabled) this.clear();
    }

    isHeld(action) {
      const codes = this.keys[action] || [];
      return codes.some((code) => this.heldCodes.has(code)) ||
        (this.heldButtons.get(action) || 0) > 0 ||
        this.gamepadButtons.has(action);
    }

    press(action, now = Date.now()) {
      this.buffer.press(action, now);
    }

    consume(action, now = Date.now()) {
      return this.buffer.consume(action, now);
    }

    setTouchVector(x, y) {
      this.touchVector = applyDeadZone(x, y, this.deadZone);
    }

    bindButton(element, action) {
      if (!element) return () => {};
      const down = (e) => {
        e.preventDefault();
        e.stopPropagation();
        element.setPointerCapture?.(e.pointerId);
        this.heldButtons.set(action, (this.heldButtons.get(action) || 0) + 1);
        if (['interact', 'attack', 'cancel'].includes(action)) this.buffer.press(action);
        element.classList?.add('is-pressed');
      };
      const up = (e) => {
        e.preventDefault();
        const next = Math.max(0, (this.heldButtons.get(action) || 0) - 1);
        if (next) this.heldButtons.set(action, next);
        else this.heldButtons.delete(action);
        element.classList?.remove('is-pressed');
      };
      element.addEventListener('pointerdown', down, { passive: false });
      element.addEventListener('pointerup', up, { passive: false });
      element.addEventListener('pointercancel', up, { passive: false });
      element.addEventListener('lostpointercapture', up, { passive: false });
      const cleanup = () => {
        element.removeEventListener('pointerdown', down);
        element.removeEventListener('pointerup', up);
        element.removeEventListener('pointercancel', up);
        element.removeEventListener('lostpointercapture', up);
      };
      this._cleanups.push(cleanup);
      return cleanup;
    }

    /*
     * Floating joystick: the base appears where the thumb lands inside zone.
     * zone/base/knob are DOM elements; base and knob are positioned by CSS
     * transform from this method. Returns an unbind function.
     */
    bindJoystick(zone, base, knob, options = {}) {
      if (!zone) return () => {};
      const radius = options.radius || 52;
      let pointerId = null;
      let origin = { x: 0, y: 0 };

      const place = (el, x, y) => {
        if (!el) return;
        el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      };
      const reset = () => {
        pointerId = null;
        this.setTouchVector(0, 0);
        if (base) base.style.opacity = '0';
        if (knob) knob.style.opacity = '0';
      };
      const update = (e) => {
        let dx = e.clientX - origin.x;
        let dy = e.clientY - origin.y;
        const mag = length(dx, dy);
        if (mag > radius) {
          dx = (dx / mag) * radius;
          dy = (dy / mag) * radius;
        }
        place(knob, origin.x + dx, origin.y + dy);
        this.setTouchVector(dx / radius, dy / radius);
      };
      const down = (e) => {
        if (pointerId !== null) return;
        e.preventDefault();
        pointerId = e.pointerId;
        origin = { x: e.clientX, y: e.clientY };
        zone.setPointerCapture?.(pointerId);
        if (base) base.style.opacity = '1';
        if (knob) knob.style.opacity = '1';
        place(base, origin.x, origin.y);
        update(e);
      };
      const move = (e) => {
        if (e.pointerId !== pointerId) return;
        e.preventDefault();
        update(e);
      };
      const up = (e) => {
        if (e.pointerId !== pointerId) return;
        e.preventDefault();
        reset();
      };

      zone.addEventListener('pointerdown', down, { passive: false });
      zone.addEventListener('pointermove', move, { passive: false });
      zone.addEventListener('pointerup', up, { passive: false });
      zone.addEventListener('pointercancel', up, { passive: false });
      const cleanup = () => {
        zone.removeEventListener('pointerdown', down);
        zone.removeEventListener('pointermove', move);
        zone.removeEventListener('pointerup', up);
        zone.removeEventListener('pointercancel', up);
        reset();
      };
      this._cleanups.push(cleanup);
      return cleanup;
    }

    _pollGamepad() {
      const pads = typeof navigator !== 'undefined' && navigator.getGamepads
        ? navigator.getGamepads()
        : [];
      const pad = [...pads].find(Boolean);
      if (!pad) return { x: 0, y: 0, magnitude: 0 };

      const vector = applyDeadZone(pad.axes[0] || 0, pad.axes[1] || 0, this.deadZone);
      const mapping = { interact: 0, cancel: 1, attack: 2, run: 5 };
      const next = new Set();
      for (const [action, index] of Object.entries(mapping)) {
        if (pad.buttons[index]?.pressed) {
          next.add(action);
          if (!this.gamepadButtons.has(action) && action !== 'run') {
            this.buffer.press(action);
          }
        }
      }
      this.gamepadButtons = next;
      return vector;
    }

    getState() {
      if (!this.enabled) {
        return { move: { x: 0, y: 0, magnitude: 0 }, run: false };
      }
      let x = (this.isHeld('right') ? 1 : 0) - (this.isHeld('left') ? 1 : 0);
      let y = (this.isHeld('down') ? 1 : 0) - (this.isHeld('up') ? 1 : 0);
      const keyboard = applyDeadZone(x, y, 0);
      const gamepad = this._pollGamepad();
      const candidates = [keyboard, this.touchVector, gamepad];
      const move = candidates.reduce((best, v) =>
        v.magnitude > best.magnitude ? v : best, candidates[0]);
      return { move, run: this.isHeld('run') };
    }
  }

  class CharacterController2D {
    constructor(options = {}) {
      this.x = options.x || 0;
      this.y = options.y || 0;
      this.vx = 0;
      this.vy = 0;
      this.radius = options.radius ?? 18;
      this.walkSpeed = options.walkSpeed ?? 210;
      this.runSpeed = options.runSpeed ?? 330;
      this.acceleration = options.acceleration ?? 1800;
      this.deceleration = options.deceleration ?? 2200;
      this.turnSpeed = options.turnSpeed ?? 14;
      this.facing = options.facing ?? Math.PI / 2;
      this.moving = false;
      this.speed = 0;
    }

    teleport(x, y) {
      this.x = x;
      this.y = y;
      this.vx = 0;
      this.vy = 0;
    }

    update(dt, input, colliders = [], bounds = null) {
      if (dt <= 0) return;
      const move = input.move || { x: 0, y: 0, magnitude: 0 };
      const maxSpeed = input.run ? this.runSpeed : this.walkSpeed;
      const desiredVx = move.x * maxSpeed;
      const desiredVy = move.y * maxSpeed;
      const hasInput = move.magnitude > 0.01;
      const rate = hasInput ? this.acceleration : this.deceleration;

      const dvx = desiredVx - this.vx;
      const dvy = desiredVy - this.vy;
      const dv = length(dvx, dvy);
      const maxDelta = rate * dt;
      if (dv <= maxDelta || dv === 0) {
        this.vx = desiredVx;
        this.vy = desiredVy;
      } else {
        this.vx += (dvx / dv) * maxDelta;
        this.vy += (dvy / dv) * maxDelta;
      }

      if (hasInput) {
        const targetFacing = Math.atan2(move.y, move.x);
        this.facing += angleDelta(this.facing, targetFacing) *
          (1 - Math.exp(-this.turnSpeed * dt));
      }

      // Sub-step so fast movement cannot tunnel through thin obstacles.
      const distance = length(this.vx, this.vy) * dt;
      const steps = Math.max(1, Math.ceil(distance / Math.max(4, this.radius * 0.45)));
      const stepDt = dt / steps;
      for (let i = 0; i < steps; i++) {
        this.x += this.vx * stepDt;
        this.y += this.vy * stepDt;
        for (const collider of colliders) this._resolve(collider);
        if (bounds) this._resolveBounds(bounds);
      }

      this.speed = length(this.vx, this.vy);
      this.moving = this.speed > 8;
    }

    _pushOut(nx, ny, penetration) {
      if (penetration <= 0) return;
      this.x += nx * penetration;
      this.y += ny * penetration;
      const intoSurface = this.vx * nx + this.vy * ny;
      if (intoSurface < 0) {
        // Remove only the into-wall component: tangential velocity remains,
        // which is what makes the character slide along walls.
        this.vx -= intoSurface * nx;
        this.vy -= intoSurface * ny;
      }
    }

    _resolve(collider) {
      if (!collider || collider.enabled === false) return;
      if (collider.type === 'circle') {
        const dx = this.x - collider.x;
        const dy = this.y - collider.y;
        const minDist = this.radius + collider.radius;
        const dist = length(dx, dy);
        if (dist >= minDist) return;
        if (dist < 0.0001) return this._pushOut(1, 0, minDist);
        return this._pushOut(dx / dist, dy / dist, minDist - dist);
      }
      if (collider.type === 'rect') {
        const closestX = clamp(this.x, collider.x, collider.x + collider.w);
        const closestY = clamp(this.y, collider.y, collider.y + collider.h);
        const dx = this.x - closestX;
        const dy = this.y - closestY;
        const distSq = dx * dx + dy * dy;
        if (distSq > this.radius * this.radius) return;
        if (distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          return this._pushOut(dx / dist, dy / dist, this.radius - dist);
        }
        // Centre is inside the rectangle: exit through the nearest side.
        const exits = [
          { nx: -1, ny: 0, depth: this.x - collider.x },
          { nx: 1, ny: 0, depth: collider.x + collider.w - this.x },
          { nx: 0, ny: -1, depth: this.y - collider.y },
          { nx: 0, ny: 1, depth: collider.y + collider.h - this.y },
        ].sort((a, b) => a.depth - b.depth);
        const exit = exits[0];
        return this._pushOut(exit.nx, exit.ny, exit.depth + this.radius);
      }
    }

    _resolveBounds(bounds) {
      const minX = bounds.x + this.radius;
      const maxX = bounds.x + bounds.w - this.radius;
      const minY = bounds.y + this.radius;
      const maxY = bounds.y + bounds.h - this.radius;
      if (this.x < minX) { this.x = minX; this.vx = Math.max(0, this.vx); }
      if (this.x > maxX) { this.x = maxX; this.vx = Math.min(0, this.vx); }
      if (this.y < minY) { this.y = minY; this.vy = Math.max(0, this.vy); }
      if (this.y > maxY) { this.y = maxY; this.vy = Math.min(0, this.vy); }
    }
  }

  class Camera2D {
    constructor(options = {}) {
      this.x = options.x || 0;
      this.y = options.y || 0;
      this.viewportWidth = options.viewportWidth || 960;
      this.viewportHeight = options.viewportHeight || 540;
      this.zoom = options.zoom || 1;
      this.deadZoneX = options.deadZoneX ?? 72;
      this.deadZoneY = options.deadZoneY ?? 48;
      this.lookAhead = options.lookAhead ?? 0.32; // seconds of velocity
      this.maxLookAhead = options.maxLookAhead ?? 110;
      this.smoothLambda = options.smoothLambda ?? 5.5;
      this.bounds = options.bounds || null;
      this.trauma = 0;
      this.shakeX = 0;
      this.shakeY = 0;
      this.random = options.random || Math.random;
    }

    resize(width, height, zoom = this.zoom) {
      this.viewportWidth = width;
      this.viewportHeight = height;
      this.zoom = zoom;
    }

    snapTo(x, y) {
      this.x = x;
      this.y = y;
      this._clampToBounds();
    }

    addTrauma(amount) {
      this.trauma = clamp(this.trauma + amount, 0, 1);
    }

    update(dt, target, velocity = { x: 0, y: 0 }) {
      if (dt <= 0) return;
      let lookX = clamp(velocity.x * this.lookAhead, -this.maxLookAhead, this.maxLookAhead);
      let lookY = clamp(velocity.y * this.lookAhead, -this.maxLookAhead, this.maxLookAhead);
      const focusX = target.x + lookX;
      const focusY = target.y + lookY;

      // Only move once the focus leaves the dead zone; then aim to put it
      // back on the dead-zone edge rather than dead centre.
      const offsetX = focusX - this.x;
      const offsetY = focusY - this.y;
      const desiredX = Math.abs(offsetX) <= this.deadZoneX
        ? this.x
        : focusX - Math.sign(offsetX) * this.deadZoneX;
      const desiredY = Math.abs(offsetY) <= this.deadZoneY
        ? this.y
        : focusY - Math.sign(offsetY) * this.deadZoneY;

      this.x = expDamp(this.x, desiredX, this.smoothLambda, dt);
      this.y = expDamp(this.y, desiredY, this.smoothLambda, dt);
      this._clampToBounds();

      this.trauma = Math.max(0, this.trauma - dt * 1.8);
      const shake = this.trauma * this.trauma * 18;
      this.shakeX = (this.random() * 2 - 1) * shake;
      this.shakeY = (this.random() * 2 - 1) * shake;
    }

    _clampToBounds() {
      if (!this.bounds) return;
      const halfW = this.viewportWidth / (2 * this.zoom);
      const halfH = this.viewportHeight / (2 * this.zoom);
      const b = this.bounds;
      this.x = b.w <= halfW * 2
        ? b.x + b.w / 2
        : clamp(this.x, b.x + halfW, b.x + b.w - halfW);
      this.y = b.h <= halfH * 2
        ? b.y + b.h / 2
        : clamp(this.y, b.y + halfH, b.y + b.h - halfH);
    }

    worldToScreen(x, y) {
      return {
        x: (x - this.x) * this.zoom + this.viewportWidth / 2 + this.shakeX,
        y: (y - this.y) * this.zoom + this.viewportHeight / 2 + this.shakeY,
      };
    }

    screenToWorld(x, y) {
      return {
        x: (x - this.viewportWidth / 2 - this.shakeX) / this.zoom + this.x,
        y: (y - this.viewportHeight / 2 - this.shakeY) / this.zoom + this.y,
      };
    }

    apply(ctx) {
      ctx.translate(this.viewportWidth / 2 + this.shakeX, this.viewportHeight / 2 + this.shakeY);
      ctx.scale(this.zoom, this.zoom);
      ctx.translate(-this.x, -this.y);
    }
  }

  class InteractionSystem {
    constructor(options = {}) {
      this.defaultRadius = options.defaultRadius ?? 84;
      this.facingBonus = options.facingBonus ?? 22;
      this.active = null;
    }

    update(player, targets) {
      let best = null;
      let bestScore = Infinity;
      const facingX = Math.cos(player.facing || 0);
      const facingY = Math.sin(player.facing || 0);
      for (const target of targets) {
        if (!target || target.enabled === false) continue;
        const dx = target.x - player.x;
        const dy = target.y - player.y;
        const dist = length(dx, dy);
        const radius = target.radius ?? this.defaultRadius;
        if (dist > radius) continue;
        const facingDot = dist > 0 ? (dx / dist) * facingX + (dy / dist) * facingY : 1;
        const score = dist - Math.max(0, facingDot) * this.facingBonus;
        if (score < bestScore) {
          best = target;
          bestScore = score;
        }
      }
      this.active = best;
      return best;
    }

    tryInteract(input, now = Date.now()) {
      if (!this.active) return null;
      if (!input.consume('interact', now)) return null;
      const target = this.active;
      if (typeof target.onInteract === 'function') target.onInteract(target);
      return target;
    }
  }

  class FixedStepper {
    constructor(stepSeconds = 1 / 120, maxFrameSeconds = 0.1) {
      this.step = stepSeconds;
      this.maxFrame = maxFrameSeconds;
      this.accumulator = 0;
    }
    advance(frameDt, update) {
      this.accumulator += Math.min(frameDt, this.maxFrame);
      let steps = 0;
      while (this.accumulator >= this.step) {
        update(this.step);
        this.accumulator -= this.step;
        steps++;
      }
      return steps;
    }
  }

  class JuiceClock {
    constructor() {
      this.scale = 1;
      this.hitStopRemaining = 0;
      this.hitStopScale = 0.08;
    }
    hitStop(seconds = 0.055, scale = 0.08) {
      this.hitStopRemaining = Math.max(this.hitStopRemaining, seconds);
      this.hitStopScale = scale;
    }
    update(realDt) {
      if (this.hitStopRemaining > 0) {
        this.hitStopRemaining = Math.max(0, this.hitStopRemaining - realDt);
        return realDt * this.hitStopScale;
      }
      return realDt * this.scale;
    }
  }

  function vibrate(pattern = 12) {
    if (typeof navigator !== 'undefined' && navigator.vibrate) {
      navigator.vibrate(pattern);
    }
  }

  return {
    clamp,
    applyDeadZone,
    angleDelta,
    InputBuffer,
    InputManager,
    CharacterController2D,
    Camera2D,
    InteractionSystem,
    FixedStepper,
    JuiceClock,
    vibrate,
  };
});
