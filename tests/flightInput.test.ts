import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FlightInputManager } from '@/engine/input/FlightInputManager';

describe('flight input lifecycle', () => {
  let manager: FlightInputManager;
  let windowTarget: EventTarget;
  let doc: EventTarget;
  let target: HTMLElement;
  const onActiveChange = vi.fn();
  const onCamera = vi.fn();
  const onWeapon = vi.fn();

  function key(type: string, code: string, repeat = false, timeStamp?: number) {
    const event = Object.assign(new Event(type, { cancelable: true }), { code, repeat });
    if (timeStamp !== undefined) Object.defineProperty(event, 'timeStamp', { value: timeStamp });
    windowTarget.dispatchEvent(event);
    return event;
  }

  beforeEach(() => {
    vi.clearAllMocks();
    windowTarget = new EventTarget();
    doc = new EventTarget();
    target = { focus: vi.fn() } as unknown as HTMLElement;
    vi.stubGlobal('window', windowTarget);
    vi.stubGlobal('document', doc);
    manager = new FlightInputManager(target, {
      onActiveChange,
      onCamera,
      onWeapon,
      canReverse: () => false,
      canContinueThrottle: () => true,
    });
  });

  afterEach(() => {
    manager.dispose();
    vi.unstubAllGlobals();
  });

  it('cancels auto acceleration and only requests reverse on a fresh S at rest', () => {
    manager.dispose();
    const canReverse = vi.fn(() => false);
    manager = new FlightInputManager(target, {
      onActiveChange,
      onCamera,
      onWeapon,
      canReverse,
      canContinueThrottle: (action) => action === 'accelerate' || !canReverse(),
    });
    manager.startKeyboard();
    key('keydown', 'KeyG');
    key('keydown', 'ShiftLeft');
    key('keydown', 'KeyW', false, 0);
    key('keyup', 'KeyW');
    key('keydown', 'KeyW', false, 100);
    expect(manager.sample()).toMatchObject({ throttlePreset: null, boost: false });
    key('keyup', 'KeyW');
    expect(manager.sample()).toMatchObject({ throttleAdjust: 1, boost: false });
    canReverse.mockReturnValue(true);
    key('keydown', 'KeyS', false, 400);
    expect(manager.sample()).toMatchObject({ throttleAdjust: -1, reverse: false });
    key('keyup', 'KeyS');
    key('keydown', 'KeyS', false, 500);
    expect(manager.sample()).toMatchObject({ throttlePreset: 'min', reverse: false });
    expect(manager.sample().throttleAdjust).toBe(0);
    key('keyup', 'KeyS');
    key('keydown', 'KeyS', false, 1200);
    expect(manager.sample().reverse).toBe(true);
    manager.pause();
    expect(manager.sample().reverse).toBe(false);
  });

  it('applies either Shift only with a throttle command and clears it on pause', () => {
    manager.startKeyboard();
    key('keydown', 'ShiftRight');
    expect(manager.sample().boost).toBe(false);
    key('keydown', 'KeyS');
    expect(manager.sample()).toMatchObject({ throttleAdjust: -1, boost: true });
    key('keydown', 'ShiftLeft');
    key('keyup', 'ShiftRight');
    expect(manager.sample().boost).toBe(true);
    key('keyup', 'ShiftLeft');
    expect(manager.sample()).toMatchObject({ throttleAdjust: -1, boost: false });
    key('keydown', 'ShiftRight');
    manager.pause();
    manager.startKeyboard();
    key('keydown', 'KeyW');
    expect(manager.sample().boost).toBe(false);
  });

  it('ignores flight keys before launch and after pause', () => {
    expect(key('keydown', 'KeyS').defaultPrevented).toBe(false);
    manager.startKeyboard();
    expect(key('keydown', 'KeyS').defaultPrevented).toBe(true);
    expect(manager.sample().throttleAdjust).toBe(-1);
    manager.pause();
    expect(manager.sample().throttleAdjust).toBe(0);
    expect(key('keydown', 'KeyS').defaultPrevented).toBe(false);
  });

  it('selects weapons with number-row/numpad keys only while active, ignoring repeats/modifiers', () => {
    key('keydown', 'Digit2');
    expect(onWeapon).not.toHaveBeenCalled();
    manager.startKeyboard();
    for (const [code, slot] of [
      ['Digit1', 1],
      ['Digit2', 2],
      ['Digit3', 3],
      ['Digit4', 4],
      ['Numpad1', 1],
      ['Numpad2', 2],
      ['Numpad3', 3],
      ['Numpad4', 4],
    ] as const) {
      expect(key('keydown', code).defaultPrevented).toBe(true);
      expect(onWeapon).toHaveBeenLastCalledWith(slot);
    }
    expect(onWeapon).toHaveBeenCalledTimes(8);
    key('keydown', 'Digit3', true);
    windowTarget.dispatchEvent(
      Object.assign(new Event('keydown'), { code: 'Digit2', ctrlKey: true }),
    );
    expect(onWeapon).toHaveBeenCalledTimes(8);
    manager.pause();
    key('keydown', 'Digit1');
    expect(onWeapon).toHaveBeenCalledTimes(8);
  });

  it('uses W and S to adjust throttle without generating a reverse command', () => {
    manager.startKeyboard();
    key('keydown', 'KeyS');
    expect(manager.sample()).toMatchObject({
      throttleAdjust: -1,
      brake: false,
      reverse: false,
    });
    key('keydown', 'KeyW');
    key('keydown', 'ShiftLeft');
    expect(manager.sample()).toMatchObject({ throttleAdjust: 0, boost: false });
    key('keyup', 'KeyS');
    expect(manager.sample()).toMatchObject({ throttleAdjust: 1, boost: true });
    key('keyup', 'KeyW');
    expect(manager.sample()).toMatchObject({ throttleAdjust: 0, boost: false });
  });

  it('keeps double W active through release until S, pause or throttle release', () => {
    manager.startKeyboard();
    for (const cancel of ['KeyS', 'pause', 'release']) {
      for (const time of [100, 280]) {
        key('keydown', 'KeyW', false, time);
        key('keyup', 'KeyW');
      }
      expect(manager.sample()).toMatchObject({ throttleAdjust: 1, boost: false });
      key('keydown', 'ShiftRight');
      expect(manager.sample()).toMatchObject({ throttleAdjust: 1, boost: true });
      key('keyup', 'ShiftRight');
      if (cancel === 'KeyS') {
        key('keydown', 'KeyS');
        key('keyup', 'KeyS');
      } else if (cancel === 'pause') {
        manager.pause();
        manager.startKeyboard();
      } else manager.releaseThrottle();
      expect(manager.sample()).toMatchObject({ throttleAdjust: 0, throttlePreset: null });
    }
  });

  it.each(['KeyW', 'KeyS'])('toggles Shift only for the current automatic %s run', (code) => {
    manager.startKeyboard();
    const tap = (code: string) => {
      key('keydown', code);
      key('keydown', code, true);
      key('keyup', code);
    };
    tap(code);
    tap(code);
    expect(manager.sample().boost).toBe(false);
    tap('ShiftRight');
    expect(manager.sample().boost).toBe(true);
    expect(manager.sample().boost).toBe(true);
    tap('ShiftLeft');
    expect(manager.sample().boost).toBe(false);
    tap('ShiftLeft');
    tap(code === 'KeyW' ? 'KeyS' : 'KeyW');
    expect(manager.automaticThrottle).toBeNull();
    expect(manager.sample().boost).toBe(false);
    tap(code);
    tap(code);
    expect(manager.sample().boost).toBe(false);
  });

  it('samples a released double S exactly once', () => {
    const code = 'KeyS';
    manager.startKeyboard();
    key('keydown', code, false, 100);
    key('keydown', code, true, 150);
    key('keydown', code, false, 160);
    expect(manager.sample().throttlePreset).toBeNull();
    key('keyup', code);
    key('keydown', code, false, 280);
    key('keyup', code);
    expect(manager.sample()).toMatchObject({ throttleAdjust: 0, throttlePreset: 'min' });
    expect(manager.sample().throttlePreset).toBeNull();
  });

  it('discards slow taps, repeated W presses and tap history across pause', () => {
    manager.startKeyboard();
    key('keydown', 'KeyW', false, 100);
    key('keyup', 'KeyW');
    key('keydown', 'KeyW', false, 500);
    key('keyup', 'KeyW');
    expect(manager.sample().throttleAdjust).toBe(0);
    manager.pause();
    manager.startKeyboard();
    key('keydown', 'KeyW', false, 600);
    key('keyup', 'KeyW');
    expect(manager.sample().throttleAdjust).toBe(0);
    key('keydown', 'KeyW', false, 650);
    key('keyup', 'KeyW');
    key('keydown', 'KeyW', false, 700);
    expect(manager.sample()).toMatchObject({ throttleAdjust: 1, throttlePreset: null });
  });

  it.each(['KeyY', 'KeyZ', 'KeyG'])('leaves %s unbound instead of engaging reverse', (code) => {
    manager.startKeyboard();
    expect(key('keydown', code).defaultPrevented).toBe(false);
    expect(manager.sample().reverse).toBe(false);
  });

  it('reads primary fire only while actively piloting and prevents active-flight scrolling', () => {
    expect(key('keydown', 'Space').defaultPrevented).toBe(false);
    manager.startKeyboard();
    key('keydown', 'KeyW');
    const before = { ...manager.sample() };
    expect(key('keydown', 'Space').defaultPrevented).toBe(true);
    expect(manager.firing).toBe(true);
    expect(manager.sample()).toEqual(before);
    manager.clearFire();
    key('keydown', 'Space', true);
    expect(manager.firing).toBe(false);
    expect(key('keyup', 'Space').defaultPrevented).toBe(true);
    expect(manager.firing).toBe(false);
    expect(manager.sample()).toEqual(before);
    key('keydown', 'Space');
    manager.pause();
    expect(manager.firing).toBe(false);
    expect(key('keydown', 'Space').defaultPrevented).toBe(false);
  });

  it('leaves mouse movement, clicks, scrolling and context menus to the browser', () => {
    manager.startKeyboard();
    for (const type of ['mousemove', 'mousedown', 'wheel', 'contextmenu']) {
      const event = Object.assign(new Event(type, { cancelable: true }), {
        button: 0,
        movementX: 100,
        movementY: -100,
      });
      Object.defineProperty(event, 'target', { value: target });
      doc.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    }
    expect(manager.sample()).toMatchObject({ pitch: 0, yaw: 0, throttleAdjust: 0 });
    expect(manager.firing).toBe(false);
  });

  it('maps horizontal and vertical translation and clears them with fire on pause', () => {
    manager.startKeyboard();
    for (const code of ['KeyD', 'KeyR', 'KeyS', 'Space']) key('keydown', code);
    expect(manager.sample()).toMatchObject({ strafe: 1, lift: 1, throttleAdjust: -1 });
    key('keydown', 'KeyV');
    expect(manager.sample().lift).toBe(0);
    key('keyup', 'KeyR');
    expect(manager.sample().lift).toBe(-1);
    expect(manager.firing).toBe(true);
    manager.pause();
    expect(manager.sample()).toMatchObject({ strafe: 0, lift: 0, reverse: false });
    expect(manager.firing).toBe(false);
  });

  it('handles simultaneous controls and does not repeat camera changes', () => {
    manager.startKeyboard();
    key('keydown', 'KeyW');
    key('keydown', 'ArrowUp');
    key('keydown', 'ArrowLeft');
    key('keydown', 'KeyE');
    key('keydown', 'ShiftLeft');
    expect(manager.sample()).toMatchObject({
      throttleAdjust: 1,
      pitch: -1,
      yaw: 1,
      roll: -1,
      boost: true,
    });
    key('keydown', 'KeyC');
    key('keydown', 'KeyC', true);
    key('keydown', 'KeyF');
    key('keydown', 'KeyG');
    key('keydown', 'KeyG', true);
    expect(onCamera).toHaveBeenCalledTimes(1);
    key('keyup', 'KeyW');
    expect(manager.sample().throttle).toBe(0);
  });

  it.each([
    ['ArrowUp', { pitch: -1, yaw: 0, roll: 0 }],
    ['ArrowDown', { pitch: 1, yaw: 0, roll: 0 }],
    ['ArrowLeft', { pitch: 0, yaw: 0, roll: -1 }],
    ['ArrowRight', { pitch: 0, yaw: 0, roll: 1 }],
    ['KeyQ', { pitch: 0, yaw: -1, roll: 0 }],
    ['KeyE', { pitch: 0, yaw: 1, roll: 0 }],
  ] as const)('maps %s to its flight axis and clears it on release', (code, axes) => {
    manager.startKeyboard();
    key('keydown', code);
    expect(manager.sample()).toMatchObject(axes);
    key('keyup', code);
    expect(manager.sample()).toMatchObject({ pitch: 0, yaw: 0, roll: 0 });
  });

  it('cancels opposing yaw and roll keys independently and restores held input on release', () => {
    manager.startKeyboard();
    for (const code of ['ArrowLeft', 'ArrowRight', 'KeyQ', 'KeyE']) key('keydown', code);
    expect(manager.sample()).toMatchObject({ yaw: 0, roll: 0 });
    key('keyup', 'ArrowRight');
    key('keyup', 'KeyE');
    expect(manager.sample()).toMatchObject({ yaw: -1, roll: -1 });
    key('keyup', 'ArrowLeft');
    key('keyup', 'KeyQ');
    expect(manager.sample()).toMatchObject({ yaw: 0, roll: 0 });
  });

  it.each(['KeyW', 'KeyS'])(
    'clears held %s on pause and ignores its repeat until a fresh press',
    (code) => {
      manager.startKeyboard();
      key('keydown', code);
      const direction = code === 'KeyW' ? 1 : -1;
      expect(manager.sample().throttleAdjust).toBe(direction);
      manager.pause();
      expect(manager.sample().throttleAdjust).toBe(0);
      expect(onActiveChange).toHaveBeenLastCalledWith(false);
      manager.startKeyboard();
      key('keydown', code, true);
      expect(manager.sample().throttleAdjust).toBe(0);
      key('keyup', code);
      key('keydown', code);
      expect(manager.sample().throttleAdjust).toBe(direction);
    },
  );

  it('removes all event handling on disposal and cannot restart', () => {
    manager.startKeyboard();
    manager.dispose();
    onActiveChange.mockClear();
    manager.startKeyboard();
    key('keydown', 'KeyC');
    expect(onCamera).not.toHaveBeenCalled();
    expect(onActiveChange).not.toHaveBeenCalled();
  });
});
