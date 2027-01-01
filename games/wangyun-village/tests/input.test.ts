// 輸入層：用最小的假瀏覽器事件驅動真正的 Input，驗證裝置判定、方向鍵、死區與失焦歸零。
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Input, LOOK, shape } from '../src/input.ts';

let win: EventTarget, doc: EventTarget & { hidden?: boolean }, el: EventTarget, input: Input, seen: string[];
const fire = (t: EventTarget, type: string, p: object = {}) => { const e = Object.assign(new Event(type, { cancelable: true }), p); t.dispatchEvent(e); return e; };
const key = (code: string, down = true) => fire(win, down ? 'keydown' : 'keyup', { code });
const finger = (type: string, id: number, x: number, y: number) => fire(el, type, { changedTouches: [{ identifier: id, clientX: x, clientY: y }] });
beforeEach(() => {
  win = new EventTarget(); doc = new EventTarget(); el = new EventTarget(); for (const [k, v] of Object.entries({ addEventListener: win.addEventListener.bind(win), document: doc, innerWidth: 1000, innerHeight: 500, navigator: {} })) vi.stubGlobal(k, v);
  input = new Input(el as HTMLElement); input.active = true; seen = []; input.onDevice = d => seen.push(d);
});
const axes = () => { input.poll(1 / 60); return [input.mx, input.my]; };

describe('方向', () => {
  it('WASD 與方向鍵完全一致', () => {
    for (const [a, b, want] of [['KeyW', 'ArrowUp', [0, 1]], ['KeyS', 'ArrowDown', [0, -1]], ['KeyA', 'ArrowLeft', [-1, 0]], ['KeyD', 'ArrowRight', [1, 0]]] as const) for (const k of [a, b]) { key(k); expect(axes(), k).toEqual(want); key(k, false); expect(axes().map(Math.abs)).toEqual([0, 0]); }
  });
  it('斜走不會比直走快', () => { key('KeyW'); key('KeyD'); expect(Math.hypot(...axes() as [number, number])).toBeCloseTo(1, 6); });
  it('觸控搖桿：往右推就是右，往上推就是前，輕推保留力道', () => {
    finger('touchstart', 1, 200, 300); finger('touchmove', 1, 254, 300); expect(axes()[0]).toBeCloseTo(1, 1); finger('touchmove', 1, 200, 246); expect(input.poll(1 / 60), '').toBeUndefined(); expect(input.my).toBeGreaterThan(0.5);
    finger('touchend', 1, 200, 246); expect(axes().map(Math.abs)).toEqual([0, 0]); finger('touchstart', 2, 200, 300); finger('touchmove', 2, 227, 300); const half = axes()[0]!; expect(half).toBeGreaterThan(0.3); expect(half).toBeLessThan(0.6);
  });
});
describe('選單與對話裡挑選', () => {
  const stick = () => { const pad = { connected: true, axes: [0, 0, 0, 0], buttons: [] as { pressed: boolean }[] }; vi.stubGlobal('navigator', { getGamepads: () => [pad] }); return pad.axes; };
  const hold = (n: number) => { for (let i = 0; i < n; i++) input.poll(1 / 60); return input.take(); };
  const gamepad = () => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false }));
    vi.stubGlobal('navigator', { getGamepads: () => [{ connected: true, axes: [0, 0, 0, 0], buttons }] });
    return buttons;
  };
  it('手把 A 只確認一次，翻到選項不會連著作答，按住進出選單也不多送一次', () => {
    const a = gamepad()[0]!;
    input.active = false;
    a.pressed = true;
    expect(hold(1)).toEqual(['interact']);
    expect(hold(30)).toEqual([]);
    input.active = true;
    expect(hold(1)).toEqual([]);
    a.pressed = false;
    hold(1);
    a.pressed = true;
    expect(hold(1)).toEqual(['dodge']);
    input.active = false;
    expect(hold(1)).toEqual([]);
  });
  it('遊玩中 X 輕擊、RT 互動、B 用藥，選單中 B 返回，肩鍵只換頁', () => {
    const buttons = gamepad();
    const tap = (i: number) => {
      buttons[i]!.pressed = true;
      const actions = hold(1);
      buttons[i]!.pressed = false;
      hold(1);
      return actions;
    };
    expect(tap(2)).toEqual(['light']);
    expect(tap(7)).toEqual(['interact']);
    expect(tap(1)).toEqual(['drink']);
    expect(tap(5)).toEqual(['skill']);
    input.active = false;
    expect(tap(7)).toEqual(['interact']);
    expect(tap(1)).toEqual(['back']);
    expect(tap(4)).toEqual(['tabL']);
    expect(tap(5)).toEqual(['tabR']);
  });
  it('WASD 跟方向鍵一樣；走路時不會誤送', () => { input.active = false; for (const [k, want] of [['KeyW', 'up'], ['KeyS', 'down'], ['KeyA', 'left'], ['KeyD', 'right']] as const) { key(k); key(k, false); expect(input.take()).toEqual([want]); } input.active = true; key('KeyW'); expect(input.take()).toEqual([]); });
  it('左搖桿：推一下走一格，按住接著走；輕碰不算', () => {
    input.active = false; const a = stick(); a[1] = 0.4; expect(hold(30)).toEqual([]); a[1] = 1; expect(hold(20)).toEqual(['down']); const more = hold(40); expect(more.length).toBeGreaterThan(2); expect(more.length).toBeLessThan(7); expect(new Set(more)).toEqual(new Set(['down']));
    a[1] = 0; hold(1); a[1] = -1; expect(hold(5)).toEqual(['up']); a[1] = 0; a[0] = 1; expect(hold(5)).toEqual(['right']); a[0] = -1; expect(hold(5)).toEqual(['left']);
  });
  it('推著搖桿走過去開口：放開之前選項不亂跳', () => { const a = stick(); a[1] = -1; hold(10); input.active = false; expect(hold(120)).toEqual([]); a[1] = 0; hold(2); a[1] = 1; expect(hold(3)).toEqual(['down']); });
});
describe('兩根手指', () => {
  // 按鈕上的觸控會冒泡到 window；touches 是畫面上所有手指
  const press = (type: string, t: { identifier: number; clientX: number; clientY: number; target: object }, n: number) => fire(win, type, { changedTouches: [t], touches: Array.from({ length: n }) });
  const button = () => { let n = 0; return { click: () => { n++; }, get n() { return n; } }; }, at = (target: object, x = 700) => ({ identifier: 2, clientX: x, clientY: 200, target });
  it('左手還推著搖桿，右手點提示照樣有反應；搖桿不斷', () => {
    finger('touchstart', 1, 200, 300); finger('touchmove', 1, 254, 300); const b = button(); press('touchstart', at(b), 2); const e = press('touchend', at(b), 1); expect(b.n).toBe(1); expect(e.defaultPrevented, '不讓瀏覽器再補一次').toBe(true); expect(axes()[0]).toBeCloseTo(1, 1);
  });
  it('只有一根手指時交給瀏覽器，不會點兩下', () => { const b = button(); press('touchstart', at(b), 1); const e = press('touchend', at(b), 0); expect(b.n).toBe(0); expect(e.defaultPrevented).toBe(false); });
  it('滑過去的不算點；已經有人接手的按鈕不重複觸發', () => {
    const b = button(); press('touchstart', at(b), 2); press('touchend', at(b, 760), 1); expect(b.n).toBe(0);
    const c = button(), own = Object.assign(new Event('touchstart', { cancelable: true }), { changedTouches: [at(c)], touches: [0, 0] }); own.preventDefault(); win.dispatchEvent(own); press('touchend', at(c), 1); expect(c.n).toBe(0);
  });
  it('對話結束時拇指還在畫面上：動一下就接著走，不必抬起來重按', () => {
    finger('touchstart', 1, 200, 300); finger('touchmove', 1, 254, 300); input.active = false; input.release(); finger('touchmove', 1, 256, 300); expect(axes().map(Math.abs), '對話中不動').toEqual([0, 0]);
    input.active = true; finger('touchmove', 1, 258, 300); finger('touchmove', 1, 312, 300); expect(axes()[0]).toBeCloseTo(1, 1); finger('touchend', 1, 312, 300); expect(axes().map(Math.abs)).toEqual([0, 0]);
  });
});
describe('死區', () => {
  it('死區內歸零，出死區從零連續爬升，方向不變', () => {
    expect(shape(0.1, 0.05, 0.14)).toEqual([0, 0]); let last = 0; for (let m = 0.15; m <= 1; m += 0.01) { const [x, y] = shape(m * 0.6, m * 0.8, 0.14), l = Math.hypot(x, y); expect(l - last).toBeLessThan(0.03); expect(l - last).toBeGreaterThan(-1e-9); if (l) expect(x / l).toBeCloseTo(0.6, 6); last = l; } expect(last).toBeCloseTo(1, 6);
  });
});
describe('裝置只看最近一次真實輸入', () => {
  it('滑鼠怎麼點都不會變成觸控', () => { for (let i = 0; i < 5; i++) { fire(win, 'pointerdown', { pointerType: 'mouse' }); fire(win, 'pointermove', { pointerType: 'mouse', movementX: 40, movementY: 3 }); } expect(input.device).toBe('keys'); expect(seen).toEqual([]); });
  it('手指碰到螢幕才是觸控；之後滑鼠真的在動、或按了鍵盤，就換回來', () => {
    fire(win, 'pointerdown', { pointerType: 'touch' }); expect(input.device).toBe('touch');
    fire(win, 'pointermove', { pointerType: 'mouse', movementX: 3, movementY: 1 }); expect(input.device, '碰到桌子的抖動不算').toBe('touch');
    for (let i = 0; i < 10; i++) fire(win, 'pointermove', { pointerType: 'mouse', movementX: 6, movementY: 0 }); expect(input.device).toBe('keys');
    fire(win, 'pointerdown', { pointerType: 'touch' }); key('KeyW'); expect(input.device).toBe('keys'); expect(seen).toEqual(['touch', 'keys', 'touch', 'keys']);
  });
  it('手把有動作才切換，靜置的手把不搶', () => {
    const pad = { connected: true, axes: [0.05, 0, 0, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) }; vi.stubGlobal('navigator', { getGamepads: () => [pad] }); axes(); expect(input.device).toBe('keys');
    pad.axes[0] = 0.9; expect(axes()[0]).toBeGreaterThan(0.8); expect(input.device).toBe('pad');
  });
});
describe('離開視窗', () => {
  for (const how of ['blur', 'hidden'] as const) it(`${how === 'blur' ? '失焦' : '切到背景'}時全部放開，回來不會自己走`, () => {
    key('KeyW'); fire(el, 'mousedown', { button: 2 }); input.press('light'); expect(axes()[1]).toBe(1); expect(input.guard).toBe(true);
    if (how === 'blur') fire(win, 'blur'); else { doc.hidden = true; fire(doc, 'visibilitychange'); } expect(axes().map(Math.abs)).toEqual([0, 0]); expect(input.guard).toBe(false); expect(input.take()).toEqual([]);
  });
});
describe('視角', () => {
  it('一次長拖（半個畫面高）轉不到俯視；俯仰比水平慢', () => { expect(LOOK.mouse[1] * 360).toBeLessThan(0.5); expect(LOOK.touch[1] * 200).toBeLessThan(0.5); for (const k of ['mouse', 'touch', 'pad'] as const) expect(LOOK[k][1]).toBeLessThan(LOOK[k][0] * 0.62); });
  it('手把看四周與幀率無關', () => {
    const pad = { connected: true, axes: [0, 0, 1, 0], buttons: [] }; vi.stubGlobal('navigator', { getGamepads: () => [pad] }); const turn = (fps: number) => { input.takeLook(); for (let i = 0; i < fps; i++) input.poll(1 / fps); return input.takeLook()[0]; }; expect(turn(30)).toBeCloseTo(turn(144), 6);
  });
  it('瀏覽器不給鎖游標時：拖曳看四周，原地點一下算出劍', () => {
    (el as unknown as { requestPointerLock: () => Promise<void> }).requestPointerLock = () => Promise.reject(new Error('sandbox')); fire(doc, 'pointerlockerror');
    fire(el, 'mousedown', { button: 0, clientX: 5, clientY: 5 }); fire(win, 'mousemove', { movementX: 100, movementY: 0 }); fire(win, 'mouseup', { button: 0 }); expect(input.takeLook()[0]).toBeCloseTo(100 * LOOK.mouse[0], 6); expect(input.take()).toEqual([]);
    fire(el, 'mousedown', { button: 0, clientX: 5, clientY: 5 }); fire(win, 'mouseup', { button: 0 }); expect(input.take()).toEqual(['light']);
  });
  it('剛按過 Esc 會被拒絕一次；下一次點擊照樣鎖住游標，不會從此只能拖曳', async () => {
    const d = doc as unknown as { pointerLockElement: unknown }; let asked = 0; (el as unknown as { requestPointerLock: () => Promise<void> }).requestPointerLock = () => { asked++; if (asked === 1) return Promise.reject(new Error('剛剛才離開')); d.pointerLockElement = el; fire(doc, 'pointerlockchange'); return Promise.resolve(); };
    const click = async () => { fire(el, 'mousedown', { button: 0, clientX: 5, clientY: 5 }); await Promise.resolve(); await Promise.resolve(); fire(win, 'mouseup', { button: 0 }); };
    await click(); input.take(); await click(); expect(asked).toBe(2); expect(input.take(), '這一下只是鎖住游標').toEqual([]); fire(win, 'mousemove', { movementX: 100, movementY: 0 }); expect(input.takeLook()[0], '不必按著就能看四周').toBeCloseTo(100 * LOOK.mouse[0], 6); await click(); expect(asked).toBe(2); expect(input.take()).toEqual(['light']);
  });
});
