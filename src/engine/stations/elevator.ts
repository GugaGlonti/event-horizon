import type { Drive, KitPlan, Piece, Point } from './structureKit';

export interface ElevatorPlatform {
  width: number;
  depth: number;
  rise: number;
  // Ungated two-stop platforms keep their direct, reversible switch.
  stops?: number;
  doorSeconds?: number;
  doorEasing?: number;
  dwell?: number;
  easing?: number;
}

// Keep a whole-body barrier across a partial opening, even for split leaves.
export const doorClearance = 0.94;
export function elevatorDoorClear(opening: number) {
  return opening > doorClearance;
}

export function travelFraction(t: number, easing = 1) {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  return (1 - easing) * t + easing * t * t * (3 - 2 * t);
}

// Absolute time keeps riders, renderers and remote visits on the same cycle,
// including negative scenario offsets and restores after many missed trips.
export class ElevatorSchedule {
  readonly leg: number;
  readonly bottom: number;
  readonly top: number;
  readonly dwell: number;
  readonly travel: number;
  readonly doorSeconds: number;
  readonly doorEasing: number;
  constructor(
    bottom: number,
    top: number,
    dwell: number,
    travel: number,
    doorSeconds = 1,
    doorEasing = 1,
  ) {
    this.bottom = bottom;
    this.top = top;
    this.dwell = dwell;
    this.travel = travel;
    this.doorSeconds = doorSeconds;
    this.doorEasing = doorEasing;
    this.leg = dwell + travel;
    if (!(top > bottom && travel > 0 && doorSeconds > 0 && dwell >= 2 * doorSeconds))
      throw RangeError('Invalid elevator cycle');
  }

  phase(time: number) {
    const cycle = 2 * this.leg;
    return time - Math.floor(time / cycle) * cycle;
  }

  height(time: number) {
    const phase = this.phase(time);
    const t = travelFraction(((phase % this.leg) - this.dwell) / this.travel);
    if (t === 0) return phase < this.leg ? this.bottom : this.top;
    return this.bottom + (this.top - this.bottom) * (phase < this.leg ? t : 1 - t);
  }

  door(time: number, upper: boolean) {
    const t = this.phase(time) - (upper ? this.leg : 0);
    return travelFraction(Math.min(t, this.dwell - t) / this.doorSeconds, this.doorEasing);
  }
}

// A kit owns the visual design. The same placement drives the mesh, camera slab
// and moving tread, including when a section is rotated in an assembly.
export function addElevator(
  plan: KitPlan,
  drive: Pick<Drive, 'id' | 'label' | 'range' | 'seconds'> & {
    at: Point;
    platform: ElevatorPlatform;
  },
  car: Pick<Piece, 'model' | 'explode' | 'solid' | 'solidOffset'>,
) {
  plan.drives.push({ ...drive, kind: 'lift' });
  plan.pieces.push({
    ...car,
    at: drive.at,
    drive: drive.id,
    layer: 'deck',
    travel: [0, drive.platform.rise, 0],
  });
}

// A separate controller per interactive cabin. Travel time is specified per
// storey. A blocked move must not advance the clock or open the next landing.
export class ElevatorController {
  readonly last: number;
  floor = 0;
  target = 0;
  door = 1;
  held = false;
  private elapsed = 0;
  private waiting = 0;
  private direction = 1;
  readonly platform: ElevatorPlatform;
  readonly seconds: number;
  private readonly move: (progress: number) => boolean;
  constructor(platform: ElevatorPlatform, seconds: number, move: (progress: number) => boolean) {
    this.platform = platform;
    this.seconds = seconds;
    this.move = move;
    this.last = (platform.stops ?? 2) - 1;
  }

  get next() {
    return this.floor + this.direction;
  }

  request(floor: number) {
    if (this.platform.dwell || this.floor !== this.target || this.door < 1) return;
    if (Number.isInteger(floor) && floor >= 0 && floor <= this.last) this.target = floor;
  }

  opening(index: number) {
    return index === this.floor ? travelFraction(this.door, this.platform.doorEasing) : 0;
  }

  step(dt: number, obstructed: boolean, progress: number, raised: boolean) {
    if (!this.platform.doorSeconds) {
      const next = raised
        ? Math.min(1, progress + dt / this.seconds)
        : Math.max(0, progress - dt / this.seconds);
      if (next !== progress) this.move(next);
      return;
    }
    // Snap round-off at fixed-tick boundaries so a cycle doesn't gain a tick per phase.
    const doorStep = dt / this.platform.doorSeconds;
    const opened = this.door + doorStep >= 1 - 1e-10 ? 1 : this.door + doorStep;
    this.held = obstructed && this.door > 0 && this.floor !== this.target;
    if (this.floor === this.target) {
      if (this.door < 1) this.door = opened;
      else if (this.platform.dwell) {
        this.waiting += dt;
        if (this.waiting >= this.platform.dwell - 1e-10) this.target = this.next;
      }
      return;
    }
    if (this.door > 0) {
      this.door = this.held ? opened : this.door <= doorStep + 1e-10 ? 0 : this.door - doorStep;
      return;
    }
    const distance = this.target - this.floor;
    const duration = Math.abs(distance) * this.seconds;
    const elapsed = this.elapsed + dt >= duration - 1e-10 ? duration : this.elapsed + dt;
    const t = travelFraction(elapsed / duration, this.platform.easing);
    if (!this.move((this.floor + t * distance) / this.last)) return;
    this.elapsed = elapsed;
    if (elapsed < duration) return;
    this.floor = this.target;
    this.direction = this.floor === this.last ? -1 : this.floor === 0 ? 1 : Math.sign(distance);
    this.waiting = this.elapsed = 0;
  }
}
