import type { WeaponSlot } from '@/engine/combat/combatTypes';
import { createFlightInput } from '@/engine/simulation/flightTypes';

interface InputCallbacks {
  onActiveChange: (active: boolean) => void;
  onCamera: () => void;
  onFlightMode: () => void;
  onWeapon: (slot: WeaponSlot) => void;
}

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
const FLIGHT_KEYS = new Set([
  ...WEAPON_KEYS.keys(),
  'KeyW',
  'KeyS',
  'KeyQ',
  'KeyE',
  'KeyC',
  'KeyF',
  'KeyA',
  'KeyD',
  'KeyR',
  'KeyV',
  'Space',
  'ShiftLeft',
  'ShiftRight',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
]);

/** Browser adapter. Only active piloting installs flight key listeners. */
export class FlightInputManager {
  private readonly target: HTMLElement;
  private readonly callbacks: InputCallbacks;
  private readonly keys = new Set<string>();
  private readonly input = createFlightInput();
  private active = false;
  private disposed = false;

  constructor(target: HTMLElement, callbacks: InputCallbacks) {
    this.target = target;
    this.callbacks = callbacks;
  }

  startKeyboard() {
    if (this.disposed || this.active) return;
    this.active = true;
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.target.focus({ preventScroll: true });
    this.callbacks.onActiveChange(true);
  }

  pause = () => {
    if (!this.active) return false;
    this.active = false;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.keys.clear();
    Object.assign(this.input, createFlightInput());
    this.callbacks.onActiveChange(false);
    return true;
  };

  private onKeyDown = (event: KeyboardEvent) => {
    if (!FLIGHT_KEYS.has(event.code) || event.metaKey || event.ctrlKey || event.altKey) return;
    const element = event.target as HTMLElement | null;
    if (
      element?.isContentEditable ||
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(element?.tagName ?? '') ||
      (element?.tagName === 'BUTTON' && event.code === 'Space')
    )
      return;
    event.preventDefault();
    if (event.repeat) return;
    this.keys.add(event.code);
    if (event.code === 'KeyC') this.callbacks.onCamera();
    if (event.code === 'KeyF') this.callbacks.onFlightMode();
    const weapon = WEAPON_KEYS.get(event.code);
    if (weapon) this.callbacks.onWeapon(weapon);
  };

  private onKeyUp = (event: KeyboardEvent) => {
    if (FLIGHT_KEYS.has(event.code)) {
      event.preventDefault();
      this.keys.delete(event.code);
    }
  };

  get firing() {
    return this.active && this.keys.has('Space');
  }

  clearFire() {
    this.keys.delete('Space');
  }

  sample() {
    const keys = this.keys;
    this.input.pitch = Number(keys.has('ArrowDown')) - Number(keys.has('ArrowUp'));
    this.input.yaw = Number(keys.has('KeyE')) - Number(keys.has('KeyQ'));
    this.input.roll = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
    this.input.throttleAdjust = Number(keys.has('KeyW')) - Number(keys.has('KeyS'));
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
