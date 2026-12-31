import type { WeaponSlot } from '@/engine/combat/combatTypes';
import { createFlightInput, type SublightThrottlePreset } from '@/engine/simulation/flightTypes';

interface InputCallbacks {
  onActiveChange: (active: boolean) => void;
  onCamera: () => void;
  onFlightMode: () => void;
  onWeapon: (slot: WeaponSlot) => void;
  isSublight: () => boolean;
  /** Present only for direct speed control. Reverse requires a fresh press at rest. */
  canReverse?: (() => boolean) | undefined;
  onStop?: () => void;
  onResume?: () => boolean;
  onManualSteering?: () => void;
}

const THROTTLE_DOUBLE_TAP_MS = 300;
const WEAPON_KEYS = new Map<string, WeaponSlot>([
  ['Digit1', 1],
  ['Digit2', 2],
  ['Digit3', 3],
  ['Digit4', 4],
  ['Numpad1', 1],
  ['Numpad2', 2],
  ['Numpad3', 3],
  ['Numpad4', 4],
]);
const STEERING_KEYS = [
  'KeyQ',
  'KeyE',
  'KeyA',
  'KeyD',
  'KeyR',
  'KeyV',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
];
const FLIGHT_KEYS = new Set([
  ...STEERING_KEYS,
  ...WEAPON_KEYS.keys(),
  'KeyW',
  'KeyS',
  'KeyC',
  'KeyG',
  'Space',
  'ShiftLeft',
  'ShiftRight',
]);

/** Browser adapter. Only active piloting installs flight key listeners. */
export class FlightInputManager {
  private readonly target: HTMLElement;
  private readonly callbacks: InputCallbacks;
  private readonly keys = new Set<string>();
  private readonly input = createFlightInput();
  private lastThrottleTap: { code: string; time: number } | null = null;
  private throttlePreset: SublightThrottlePreset | null = null;
  private active = false;
  private keyboardBlocked = false;
  private disposed = false;

  constructor(target: HTMLElement, callbacks: InputCallbacks) {
    this.target = target;
    this.callbacks = callbacks;
  }

  startKeyboard() {
    if (this.disposed || this.active) return;
    this.active = true;
    this.syncKeyboard();
    this.callbacks.onActiveChange(true);
  }

  pause = () => {
    if (!this.active) return false;
    this.active = false;
    this.syncKeyboard();
    this.callbacks.onActiveChange(false);
    return true;
  };

  /** A dialog can own the keyboard while flight continues, even across blur and focus. */
  setKeyboardBlocked(blocked: boolean) {
    if (this.keyboardBlocked === blocked) return;
    this.keyboardBlocked = blocked;
    if (this.active) this.syncKeyboard();
  }

  private syncKeyboard() {
    if (this.active && !this.keyboardBlocked) {
      window.addEventListener('keydown', this.onKeyDown);
      window.addEventListener('keyup', this.onKeyUp);
      this.target.focus({ preventScroll: true });
      return;
    }
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.keys.clear();
    this.clearThrottleShortcut();
    Object.assign(this.input, createFlightInput());
  }

  private onKeyDown = (event: KeyboardEvent) => {
    if (!FLIGHT_KEYS.has(event.code) || event.metaKey || event.ctrlKey || event.altKey) return;
    const element = event.target as HTMLElement | null;
    if (
      element?.isContentEditable ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(element?.tagName ?? '') ||
      (element?.tagName === 'BUTTON' && event.code === 'Space')
    )
      return;
    const continuous = this.callbacks.canReverse;
    if (continuous && ['KeyG', 'ShiftLeft', 'ShiftRight'].includes(event.code)) return;
    event.preventDefault();
    if (event.repeat) return;
    if ((event.code === 'KeyW' || event.code === 'KeyS') && this.callbacks.isSublight()) {
      const { code, timeStamp } = event;
      if (this.keys.has(code)) return;
      // The first W after a hold restores cruise without adjusting the saved throttle.
      if (code === 'KeyW' && this.callbacks.onResume?.()) return;
      const opposite = code === 'KeyW' ? 'KeyS' : 'KeyW';
      if (continuous)
        this.input.reverse = code === 'KeyS' && !this.keys.has(opposite) && continuous();
      if (this.keys.has(opposite) || (continuous && code === 'KeyW')) this.lastThrottleTap = null;
      else if (
        this.lastThrottleTap?.code === code &&
        timeStamp - this.lastThrottleTap.time <= THROTTLE_DOUBLE_TAP_MS
      ) {
        this.throttlePreset = code === 'KeyW' ? 'max' : 'min';
        if (code === 'KeyS') this.callbacks.onStop?.();
        this.lastThrottleTap = null;
        if (continuous) {
          this.input.reverse = false;
          return;
        }
      } else this.lastThrottleTap = { code, time: timeStamp };
    }
    this.keys.add(event.code);
    if (STEERING_KEYS.includes(event.code)) this.callbacks.onManualSteering?.();
    if (event.code === 'KeyC') this.callbacks.onCamera();
    if (event.code === 'KeyG') this.callbacks.onFlightMode();
    const weapon = WEAPON_KEYS.get(event.code);
    if (weapon) this.callbacks.onWeapon(weapon);
  };

  private onKeyUp = (event: KeyboardEvent) => {
    if (FLIGHT_KEYS.has(event.code)) {
      event.preventDefault();
      this.keys.delete(event.code);
      if (event.code === 'KeyS') this.input.reverse = false;
    }
  };

  get steering() {
    return STEERING_KEYS.some((key) => this.keys.has(key));
  }

  get firing() {
    return this.active && this.keys.has('Space');
  }

  clearFire() {
    this.keys.delete('Space');
  }

  releaseThrottle() {
    this.input.reverse = false;
    this.keys.delete('KeyW');
    this.keys.delete('KeyS');
    this.keys.delete('ShiftLeft');
    this.keys.delete('ShiftRight');
    this.clearThrottleShortcut();
  }

  clearThrottleShortcut() {
    this.lastThrottleTap = null;
    this.throttlePreset = null;
  }

  sample() {
    const keys = this.keys;
    this.input.pitch = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'));
    this.input.yaw = Number(keys.has('KeyE')) - Number(keys.has('KeyQ'));
    this.input.roll = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
    this.input.throttleAdjust = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
    this.input.throttlePreset = this.throttlePreset;
    this.throttlePreset = null;
    this.input.boost = keys.has('ShiftLeft') || keys.has('ShiftRight');
    this.input.strafe = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
    this.input.lift = Number(keys.has('KeyR')) - Number(keys.has('KeyV'));
    return this.input;
  }

  dispose() {
    this.disposed = true;
    this.pause();
  }
}
