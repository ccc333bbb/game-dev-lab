// 輸入：鍵鼠、觸控、手把收斂成同一份狀態。邊緣觸發的動作排進佇列，模擬幀取用一次。
// 目前是哪一種裝置，只看「最近一次真的動到什麼」：手指碰到螢幕才算觸控，滑鼠與鍵盤不會喚出觸控介面。
export type Act = 'light' | 'heavy' | 'dodge' | 'skill' | 'drink' | 'lock' | 'interact' | 'menu' | 'back' | 'tabL' | 'tabR' | 'up' | 'down' | 'left' | 'right' | 'skill1' | 'skill2' | 'skill3' | 'skill4' | 'map' | 'journal' | 'bag';
export type Device = 'keys' | 'touch' | 'pad';
const KEYS: Record<string, Act> = { KeyJ: 'light', KeyK: 'heavy', KeyF: 'heavy', Space: 'dodge', KeyU: 'skill', KeyQ: 'skill', KeyH: 'drink', KeyR: 'drink', Tab: 'lock', KeyT: 'lock', KeyE: 'interact', Enter: 'interact', Escape: 'back', KeyI: 'bag', KeyC: 'bag', KeyM: 'map', KeyN: 'journal', Digit1: 'skill1', Digit2: 'skill2', Digit3: 'skill3', Digit4: 'skill4', ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', BracketLeft: 'tabL', BracketRight: 'tabR' };
/** 選單與對話裡，WASD 也當方向鍵。 */
const WASD: Record<string, Act> = { KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };
/** 手把標準配置：A 閃避 B 飲藥 X 輕擊 Y 重擊 LB 格擋 RB 劍意 LT 奔跑 RT 互動 右搖桿鎖定。 */
const PAD: Record<number, Act> = { 0: 'dodge', 1: 'drink', 2: 'light', 3: 'heavy', 5: 'skill', 7: 'interact', 8: 'map', 9: 'menu', 11: 'lock', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
/** 對話與選單只送一個動作，避免按 A 翻頁又立刻選了新頁的第一項。 */
const PAD_UI: Record<number, Act> = { ...PAD, 0: 'interact', 1: 'back', 4: 'tabL', 5: 'tabR' };

/** 視角靈敏度 [水平, 俯仰]。滑鼠與觸控是弧度／像素，手把與鍵盤是弧度／秒。俯仰刻意慢一截：一次長拖不該把鏡頭翻到頭頂。 */
export const LOOK = { mouse: [0.0021, 0.0012], touch: [0.0054, 0.0024], pad: [3.1, 1.3], keys: 2.1 } as const;
const DEAD = { touch: 0.14, pad: 0.16 }, /** 觸控搖桿推到底的半徑（像素） */ R = 54, /** 畫面左邊多寬歸搖桿 */ LEFT = 0.42;
/** 死區外重新映到 0..1：方向不變、力道連續，輕推就是慢走，推到九成六算到底。 */
export function shape(x: number, y: number, dead: number): [number, number] {
  const l = Math.hypot(x, y); if (l <= dead) return [0, 0];
  const k = Math.min(1, (l - dead) / (0.96 - dead)) / l; return [x * k, y * k];
}
interface Stick { id: number; x: number; y: number; dx: number; dy: number }

export class Input {
  mx = 0; my = 0; run = false; guard = false; device: Device = 'keys'; sens = 1; invert = false; autoRun = true;
  /** 遊玩中才擷取滑鼠與觸控。 */ active = false;
  onDevice: ((d: Device) => void) | null = null; onStick: ((s: Stick | null) => void) | null = null;
  private keys = new Set<string>(); private q: Act[] = []; private look: [number, number] = [0, 0]; private wheel = 0; private walk = false;
  private stick: Stick | null = null; private cam: { id: number; x: number; y: number } | null = null; private tguard = false;
  private locked = false; private noLock = false; private drag: { x: number; y: number; t: number; far: number } | null = null; private mguard = false;
  private padPrev: boolean[] = []; private held: Act | 'walk' | null = null; private heldT = 0;

  constructor(private el: HTMLElement) { this.device_(); this.keyboard(); this.mouse(); this.touch(); this.second(); }

  // ---------- 裝置判定 ----------
  /** 換成這種裝置的提示與介面。 */
  use(d: Device) { if (d !== this.device) { this.device = d; this.onDevice?.(d); } }
  /** 用 pointerType 分辨：觸控後瀏覽器補發的 mousemove／click 沒有對應的滑鼠 pointer 事件，不會誤判。 */
  private device_() {
    let nudge = 0; const o = { capture: true, passive: true };
    addEventListener('pointerdown', e => { nudge = 0; this.use(e.pointerType === 'mouse' ? 'keys' : 'touch'); }, o);
    addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || this.device === 'keys') return; nudge += Math.abs(e.movementX) + Math.abs(e.movementY); /* 桌子震一下不算 */ if (nudge > 24) { nudge = 0; this.use('keys'); } }, o);
  }
  // ---------- 鍵盤 ----------
  private keyboard() {
    addEventListener('keydown', e => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return; this.use('keys');
      if (e.code === 'Tab' || e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault(); if (e.repeat) return;
      this.keys.add(e.code); const a = KEYS[e.code] ?? (this.active ? undefined : WASD[e.code]); if (a) this.q.push(a); if (e.code === 'CapsLock') this.walk = !this.walk;
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.reset()); document.addEventListener('visibilitychange', () => { if (document.hidden) this.reset(); });
  }
  // ---------- 滑鼠 ----------
  private mouse() {
    const el = this.el;
    el.addEventListener('mousedown', e => {
      if (!this.active) return;
      if (e.button === 1) { this.q.push('lock'); e.preventDefault(); } else if (e.button === 2) this.mguard = true;
      else if (e.button === 0) { if (this.locked) { this.q.push('light'); return; } this.drag = { x: e.clientX, y: e.clientY, t: e.timeStamp, far: 0 }; this.grab(); }
    });
    /* 有些內嵌瀏覽器不給鎖游標：那就拖曳看四周，原地點一下算出劍 */
    addEventListener('mouseup', e => { if (e.button === 2) this.mguard = false; if (e.button !== 0) return; const d = this.drag; this.drag = null; if (d && this.noLock && this.active && d.far < 6 && e.timeStamp - d.t < 300) this.q.push('light'); });
    addEventListener('mousemove', e => { const d = this.drag; if (!this.locked && !(d && this.active)) return; if (d) d.far += Math.abs(e.movementX) + Math.abs(e.movementY); this.look[0] += e.movementX * LOOK.mouse[0]; this.look[1] += e.movementY * LOOK.mouse[1]; });
    el.addEventListener('contextmenu', e => e.preventDefault()); el.addEventListener('wheel', e => { this.wheel += Math.sign(e.deltaY) * 0.1; e.preventDefault(); }, { passive: false });
    document.addEventListener('pointerlockerror', () => { this.noLock = true; });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === el; this.drag = null; if (this.locked) this.noLock = false; if (was && !this.locked && this.active) this.q.push('menu'); });
  }
  /** 每次點擊都再要一次游標：剛按過 Esc 的一秒多內瀏覽器會拒絕，那不代表以後都不給。 */
  private grab() { const no = () => { this.noLock = true; }; if (!this.el.requestPointerLock) { no(); return; } try { (this.el.requestPointerLock() as Promise<void> | undefined)?.catch?.(no); } catch { no(); } }
  // ---------- 觸控 ----------
  private touch() {
    const el = this.el, each = (e: TouchEvent, f: (t: Touch) => void) => Array.from(e.changedTouches).forEach(f);
    /** 左邊歸搖桿，右邊歸視角。對話或選單關掉時拇指還在畫面上，動一下就接著用，不必抬起來重按。 */
    const grab = (t: Touch) => { if (!this.active) return; if (t.clientX < innerWidth * LEFT && !this.stick) { this.stick = { id: t.identifier, x: t.clientX, y: t.clientY, dx: 0, dy: 0 }; this.onStick?.(this.stick); } else if (!this.cam) this.cam = { id: t.identifier, x: t.clientX, y: t.clientY }; };
    el.addEventListener('touchstart', e => { e.preventDefault(); each(e, grab); }, { passive: false });
    el.addEventListener('touchmove', e => { e.preventDefault(); each(e, t => {
      const s = this.stick, c = this.cam;
      if (s && t.identifier === s.id) { let dx = t.clientX - s.x, dy = t.clientY - s.y; const l = Math.hypot(dx, dy); /* 拖過頭時底盤跟著手指走，反向時才不用先拖回來 */ if (l > R) { s.x += dx * (1 - R / l) * 0.6; s.y += dy * (1 - R / l) * 0.6; dx *= R / l; dy *= R / l; } s.dx = dx / R; s.dy = dy / R; this.onStick?.(s); }
      else if (c && t.identifier === c.id) { this.look[0] += (t.clientX - c.x) * LOOK.touch[0]; this.look[1] += (t.clientY - c.y) * LOOK.touch[1]; c.x = t.clientX; c.y = t.clientY; }
      else grab(t);
    }); }, { passive: false });
    const end = (e: TouchEvent) => each(e, t => { if (this.stick?.id === t.identifier) { this.stick = null; this.onStick?.(null); } if (this.cam?.id === t.identifier) this.cam = null; });
    el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
  }
  /** 左手拇指還按著搖桿時，瀏覽器不替另一根手指送出 click；互動提示、對話選項、「重來」都靠 click，在這裡補上。只有一根手指時照瀏覽器原樣。 */
  private second() {
    const down = new Map<number, Touch>(); let many = false;
    addEventListener('touchstart', e => { many = e.touches.length > 1; if (!e.defaultPrevented) for (const t of Array.from(e.changedTouches)) down.set(t.identifier, t); }, { passive: true });
    const up = (e: TouchEvent) => { for (const t of Array.from(e.changedTouches)) { const s = down.get(t.identifier); down.delete(t.identifier); if (!s || !many || e.type !== 'touchend' || Math.hypot(t.clientX - s.clientX, t.clientY - s.clientY) > 12) continue; e.preventDefault(); (s.target as HTMLElement).click?.(); } };
    addEventListener('touchend', up, { passive: false }); addEventListener('touchcancel', up);
  }

  /** 觸控按鈕與自動化測試從這裡進。 */
  press(a: Act) { this.q.push(a); }
  hold(g: boolean) { this.tguard = g; }
  /** 交出滑鼠與搖桿（開選單、進對話）；還按著的方向鍵保留，關掉選單接著走。 */
  release() { if (document.pointerLockElement) document.exitPointerLock(); this.stick = null; this.cam = null; this.drag = null; this.onStick?.(null); this.tguard = false; this.mguard = false; }
  /** 視窗失焦或切到背景：放開的事件收不到，全部當作放開，回來才不會自己一直走。 */
  reset() { this.keys.clear(); this.q = []; this.look = [0, 0]; this.wheel = 0; this.release(); }

  poll(dt: number) {
    const k = this.keys, on = (...c: string[]) => c.some(q => k.has(q)), ar = this.active;
    let x = +(on('KeyD') || (ar && on('ArrowRight'))) - +(on('KeyA') || (ar && on('ArrowLeft'))), y = +(on('KeyW') || (ar && on('ArrowUp'))) - +(on('KeyS') || (ar && on('ArrowDown')));
    let run = this.autoRun !== (on('ShiftLeft', 'ShiftRight') || this.walk), guard = on('KeyL', 'AltLeft') || this.mguard || this.tguard;
    if (on('KeyZ')) this.look[0] -= LOOK.keys * dt; if (on('KeyX')) this.look[0] += LOOK.keys * dt;
    if (this.stick) { [x, y] = shape(this.stick.dx, -this.stick.dy, DEAD.touch); run = true; }
    const pad = navigator.getGamepads?.()?.find(p => p?.connected);
    if (pad) {
      const [ax, ay] = shape(pad.axes[0] ?? 0, pad.axes[1] ?? 0, DEAD.pad), [rx, ry] = shape(pad.axes[2] ?? 0, pad.axes[3] ?? 0, DEAD.pad);
      this.tilt(ax, ay, dt); if (ax || ay) { x = ax; y = -ay; run = true; if (pad.buttons[6]?.pressed) { const l = Math.hypot(x, y); x /= l; y /= l; } this.use('pad'); }
      if (rx || ry) this.use('pad'); const e = Math.hypot(rx, ry); this.look[0] += rx * e * LOOK.pad[0] * dt; this.look[1] += ry * e * LOOK.pad[1] * dt; if (pad.buttons[4]?.pressed) guard = true;
      const bindings = ar ? PAD : PAD_UI;
      pad.buttons.forEach((b, i) => {
        if (b.pressed && !this.padPrev[i]) {
          this.use('pad');
          const action = bindings[i];
          if (action) this.q.push(action);
        }
        this.padPrev[i] = b.pressed;
      });
    }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.mx = x; this.my = y; this.run = run; this.guard = guard;
  }
  /** 選單與對話裡，左搖桿也能挑：推過一半走一格，按住就連著走。走路時一路推進來的要先放開，不然一開口選項就亂跳。 */
  private tilt(x: number, y: number, dt: number) {
    const d: Act | null = Math.max(Math.abs(x), Math.abs(y)) < 0.5 ? null : Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up';
    if (this.active) this.held = 'walk'; else if (!d) this.held = null; else if (this.held !== 'walk' && (d !== this.held || (this.heldT -= dt) <= 0)) { this.heldT = d === this.held ? 0.13 : 0.42; this.held = d; this.q.push(d); }
  }
  takeLook(): [number, number, number] { const r: [number, number, number] = [this.look[0] * this.sens, this.look[1] * this.sens * (this.invert ? -1 : 1), this.wheel]; this.look = [0, 0]; this.wheel = 0; return r; }
  take(): Act[] { const r = this.q; this.q = []; return r; }
}
/** 各裝置的按鍵名稱，提示文字用。 */
export const HINT: Record<Device, Partial<Record<Act | 'move' | 'guard' | 'look' | 'run', string>>> = {
  keys: { move: 'W A S D', look: '滑鼠', light: '左鍵', heavy: 'F', dodge: '空白', guard: '右鍵', skill: 'Q', drink: 'R', lock: 'Tab', interact: 'E', bag: 'I', map: 'M', journal: 'N', back: 'Esc', run: 'Shift' },
  touch: { move: '左側搖桿', look: '右側滑動', light: '劍', heavy: '重', dodge: '閃', guard: '擋', skill: '招式圖示', drink: '藥', lock: '鎖', interact: '點提示', bag: '囊', map: '囊 → 地圖', journal: '囊 → 手札', back: '收', run: '推到底' },
  pad: { move: '左搖桿', look: '右搖桿', light: 'X', heavy: 'Y', dodge: 'A', guard: 'LB', skill: 'RB', drink: 'B', lock: 'R3', interact: 'RT', bag: 'Start', map: 'Back', journal: 'Start → 手札', back: 'B', run: 'LT' },
};
