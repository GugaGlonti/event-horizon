import { neutralWalk } from '@/engine/characters/CharacterController';

import type { ChamberInput } from '@/engine/characters/GravityChamber';

const chamberKeys = new Set(['KeyR', 'KeyV', 'KeyQ', 'KeyZ', 'KeyX']);
const keys = new Set([
  'KeyW',
  'KeyS',
  'KeyA',
  'KeyD',
  'ShiftLeft',
  'ShiftRight',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'KeyC',
  'Space',
]);

/** Attached only while the course owns input. A held key cannot re-arm on repeat. */
export class WalkingKeyboard {
  private readonly held = new Set<string>();
  private readonly input: ChamberInput = { ...neutralWalk };
  private readonly chamber: boolean;

  constructor(chamber = false) {
    this.chamber = chamber;
  }
  private recenter = false;
  private jump = false;

  private down = (event: KeyboardEvent) => {
    if (
      (!keys.has(event.code) && !(this.chamber && chamberKeys.has(event.code))) ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey
    )
      return;
    if (event.target instanceof HTMLElement) {
      if (event.target.isContentEditable || event.target.matches('select,input,textarea')) return;
      const button = event.target.closest<HTMLElement>('button,a,summary');
      // Keep native Space activation after Tab. Moving or orbiting returns
      // keyboard control to the dog, even beside the boarding prompt.
      if (button && event.code === 'Space') return;
      if (button && !event.repeat && !event.code.startsWith('Shift')) button.blur();
    }
    if (!event.code.startsWith('Shift')) event.preventDefault();
    if (event.repeat || this.held.has(event.code)) return;
    if (event.code === 'Space') this.jump = true;
    if (event.code === 'KeyC') this.recenter = true;
    this.held.add(event.code);
  };
  private up = (event: KeyboardEvent) => {
    this.held.delete(event.code);
  };
  clear = () => {
    this.held.clear();
    this.jump = false;
    this.recenter = false;
  };

  listen() {
    window.addEventListener('keydown', this.down);
    window.addEventListener('keyup', this.up);
    window.addEventListener('blur', this.clear);
    document.addEventListener('visibilitychange', this.clear);
    return () => {
      this.clear();
      window.removeEventListener('keydown', this.down);
      window.removeEventListener('keyup', this.up);
      window.removeEventListener('blur', this.clear);
      document.removeEventListener('visibilitychange', this.clear);
    };
  }

  sample() {
    const k = this.held;
    this.input.forward = Number(k.has('KeyW')) - Number(k.has('KeyS'));
    this.input.right = Number(k.has('KeyD')) - Number(k.has('KeyA'));
    this.input.run = k.has('ShiftLeft') || k.has('ShiftRight');
    this.input.orbit = Number(k.has('ArrowLeft')) - Number(k.has('ArrowRight'));
    this.input.pitch = Number(k.has('ArrowUp')) - Number(k.has('ArrowDown'));
    if (this.chamber) {
      this.input.reel = Number(k.has('KeyX')) - Number(k.has('KeyZ'));
      this.input.vertical = Number(k.has('KeyR')) - Number(k.has('KeyV'));
      this.input.roll = k.has('KeyQ') ? (this.input.run ? -1 : 1) : 0;
      this.input.brake = k.has('Space');
    }
    this.input.jump = this.jump;
    this.jump = false;
    this.input.recenter = this.recenter;
    this.recenter = false;
    return this.input;
  }
}
