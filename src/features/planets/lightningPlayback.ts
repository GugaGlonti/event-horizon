import type { VectorLike } from '@/engine/math/linear';
import {
  FLASH_DURATION,
  type LightningStrike,
  lightningStrike,
  SOUND_SPEED,
  STRIKE_INTERVAL,
  THUNDER_RANGE,
} from '@/engine/planetary/lightning';
import type { CelestialDefinition } from '@/engine/world/worldTypes';

export interface ThunderCue {
  readonly strike: LightningStrike;
  readonly distance: number;
  readonly arrival: number;
}

/** One listener. Only a crossing of a live strike can create a sound. No wall-clock timers. */
export class LightningPlayback {
  private body?: CelestialDefinition;
  private previous = -Infinity;
  private slot = -1;
  private event: LightningStrike | null = null;
  private readonly pending: ThunderCue[] = [];
  visible: LightningStrike | null = null;
  distance = 0;

  reset() {
    this.previous = -Infinity;
    this.slot = -1;
    this.visible = this.event = null;
    this.pending.length = 0;
  }

  update(body: CelestialDefinition, time: number, listener: VectorLike, audible: boolean) {
    if (this.body !== body || time < this.previous || time - this.previous > 0.5) {
      this.reset();
      this.body = body;
      this.previous = time;
    }
    const slot = Math.floor(time / STRIKE_INTERVAL);
    if (slot !== this.slot) {
      this.slot = slot;
      this.event = lightningStrike(body, slot);
    }
    if (!audible) this.pending.length = 0;
    const event = this.event;
    if (event && this.previous < event.time && time >= event.time) {
      this.distance = event.end.distanceTo(listener);
      this.visible = event;
      if (audible && this.distance < THUNDER_RANGE) {
        if (this.pending.length === 8) this.pending.shift();
        this.pending.push({
          strike: event,
          distance: this.distance,
          arrival: event.time + this.distance / SOUND_SPEED,
        });
      }
    }
    this.previous = time;
    if (this.visible && time - this.visible.time >= FLASH_DURATION) this.visible = null;
    // A close strike can overtake a distant roll. Coalesce arrivals in the same frame.
    let cue: ThunderCue | null = null;
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const sound = this.pending[i];
      if (!sound || sound.arrival > time) continue;
      this.pending.splice(i, 1);
      if (time - sound.arrival < 0.25 && (!cue || sound.distance < cue.distance)) cue = sound;
    }
    return cue;
  }
}
