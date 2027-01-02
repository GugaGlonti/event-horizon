import { TernDeck } from '@/engine/characters/ternDeck';
import type { CombatSimulation } from '@/engine/combat/CombatSimulation';
import { TailGun } from '@/engine/combat/tailGun';

export class ShuttleControls {
  readonly gun = new TailGun();
  readonly crew = new TernDeck();
  private readonly held = new Set<string>();
  constructor(initial: 'pilot' | 'copilot' = 'pilot') {
    this.crew.board('player', initial);
  }
  get station() {
    return this.crew.station('player');
  }
  get walking() {
    return this.crew.walker('player');
  }
  get away() {
    return this.station !== 'pilot' && this.station !== 'copilot';
  }
  get prompt() {
    if (this.station === 'gunner')
      return 'Rear gun · Arrows aim · Tab track · Space fire · B leave seat';
    if (this.walking) {
      const seat = this.crew.nearest('player');
      return `WASD walk · Arrows look${seat ? ` · E take ${seat} seat` : ''}`;
    }
    return `${this.station === 'copilot' ? 'Copilot' : 'Pilot'} · B walk cabin`;
  }
  press(code: string, repeat: boolean) {
    if (!repeat && code === 'KeyB' && this.station) {
      this.crew.stand('player');
      this.clear();
      return true;
    }
    if (!repeat && code === 'KeyE' && this.walking && this.crew.sit('player')) {
      this.clear();
      return true;
    }
    if (!repeat) this.held.add(code);
    return false;
  }
  release = (e: KeyboardEvent) => {
    this.held.delete(e.code);
  };
  clear() {
    this.held.clear();
  }
  private axis(a: string, b: string) {
    return Number(this.held.has(a)) - Number(this.held.has(b));
  }
  step(sim: CombatSimulation, dt: number) {
    const turn = this.axis('ArrowLeft', 'ArrowRight'),
      look = this.axis('ArrowUp', 'ArrowDown');
    if (this.station === 'gunner') {
      this.gun.step(sim, dt, -turn, look, this.held.has('Tab'), this.held.has('Space'));
    } else if (this.walking) {
      this.crew.step(
        'player',
        dt,
        this.axis('KeyW', 'KeyS'),
        this.axis('KeyD', 'KeyA'),
        turn,
        look,
      );
    }
  }
}
