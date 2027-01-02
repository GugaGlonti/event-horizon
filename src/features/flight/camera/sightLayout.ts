import type { CombatMarker } from '@/stores/combatStore';

export const SIGHT_HALF_HEIGHT = 100 / 0.26;
export const SIGHT_EDGE = 87;

/** All clearances are CSS pixels on the live camera projection. Never move a bearing. */
export interface SightPoint {
  readonly x: number;
  readonly y: number;
}

export function near(a: SightPoint, b: SightPoint | null, radius: number) {
  return !!b && (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < radius ** 2;
}

/** Release a few pixels farther out so subpixel camera motion cannot toggle the symbol. */
export class VelocitySight {
  private compact = false;
  private masked = false;

  resolve(
    point: SightPoint,
    nose: SightPoint,
    impact: SightPoint | null,
    scale: number,
    lock: CombatMarker | null = null,
  ) {
    // The short wings span twelve units on either side of the projected centre.
    this.masked = near(point, impact, 12 * scale + 11 + (this.masked ? 5 : 0));
    const gap = this.compact ? 6 : 0;
    this.compact =
      near(point, nose, 20 * scale + 4 + gap) ||
      near(point, impact, 20 * scale + 12 + gap) ||
      (!!lock &&
        !lock.edge &&
        (near(point, lock, 30 + gap) ||
          (lock.leadX !== null &&
            lock.leadY !== null &&
            (point.x - lock.leadX) ** 2 + (point.y - lock.leadY) ** 2 < (20 * scale + gap) ** 2)));
    return this.masked ? 'masked' : this.compact ? 'split' : 'full';
  }
}

/** Keep the whole rotated gate clear, including the stroke. Reuse each slot's
 * last decision as a dead band when a gate retreats from a protected point. */
export class GateClearance {
  private blocked = false;

  allows(
    point: SightPoint,
    radius: number,
    nose: SightPoint,
    impact: SightPoint | null,
    velocity: SightPoint | null,
    previous: SightPoint | null,
    critical: boolean,
  ) {
    const margin = radius + (this.blocked ? 5 : 0);
    this.blocked =
      near(point, nose, margin + 15) ||
      near(point, impact, margin + (critical ? 32 : 14)) ||
      near(point, velocity, margin + 22) ||
      near(point, previous, margin + 8);
    return !this.blocked;
  }
}

/** Only the two-line label moves. Reserve both sides of the pitch corridor
 * when a candidate and the current lock share a bearing. */
export function sightLabelOffset(
  y: number,
  x: number,
  halfWidth: number,
  above: boolean,
  nose: SightPoint,
  velocity: SightPoint | null,
  impact: SightPoint | null,
) {
  let offset = 26;
  for (let i = 0; i < 3; i++) {
    const point = i === 0 ? nose : i === 1 ? velocity : impact;
    if (!point || Math.abs(point.x - x) > halfWidth + 18) continue;
    const dy = (point.y - y) * (above ? -1 : 1);
    const radius = point === nose ? 48 : 25;
    if (dy + radius > offset && dy - radius < offset + 32) offset = dy + radius;
  }
  return offset;
}
