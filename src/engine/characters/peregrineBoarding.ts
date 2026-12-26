import { MathUtils } from '@/engine/math/linear';
import type { Box } from '@/engine/physics/capsule';
import { type BoardingLayout, box, peregrine } from './boardingLayout';
import {
  BodySweep,
  CharacterController,
  dogs,
  type WalkingInput,
  WalkingPose,
  walkStride,
} from './CharacterController';

import { type Deck, supportAt } from './deck';
import type { BankWalk } from './fieldWalk';

import { surveyDeckY, workshopObstacles } from './surveyWorkshop';

export { box } from './boardingLayout';
export { surveyDeckY } from './surveyWorkshop';

export const { entryX, seatZ, liftX, sillY } = peregrine;
export const deckWidth = 17;
export const crossingSeconds = 6.8;
const end = crossingSeconds + 1;
const pilot = dogs['crew-pilot'];
const side = -Math.PI / 2;

export const perimeter = [
  box(-8.4, surveyDeckY + 0.53, 0, 0.18, 1.06, 17),
  ...[-1, 1].map((s) => box(0, surveyDeckY + 0.53, s * 8.4, 17, 1.06, 0.18)),
  box(8.4, surveyDeckY + 0.53, -7.4, 0.18, 1.06, 2.2),
  box(8.4, surveyDeckY + 0.53, 2.6, 0.18, 1.06, 11.8),
];
export const deckFixtures = [...perimeter, ...workshopObstacles];
export const serviceDeck: Deck = {
  layout: peregrine,
  id: 'solara-orbital/hangar-1',
  floor: [{ x: 0, z: 0, height: surveyDeckY, width: deckWidth, depth: deckWidth, grade: 0 }],
  obstacles: [...peregrine.hull, ...deckFixtures],
};

export type PilotMode = 'seated' | 'exiting' | 'walking' | 'entering';
export interface DeckAnchor {
  x: number;
  z: number;
  yaw: number;
  orbit: number;
  pitch: number;
}

function ramp(t: number, start: number, finish: number) {
  const x = MathUtils.clamp((t - start) / (finish - start), 0, 1);
  return x * x * (3 - 2 * x);
}

export class AccessPose extends WalkingPose {
  canopy = 0;
  lift = surveyDeckY;
  seat = 0;
  controls = 1;
  stride = 0;

  sample(
    t: number,
    anchor: DeckAnchor,
    returning = false,
    landingY = surveyDeckY,
    layout = peregrine,
  ) {
    const { seatX, seatY, seatZ, liftX, entryX, sillY } = layout;
    const heading = returning ? -side : side;
    this.canopy = ramp(t, 0, 1.1);
    this.seat = ramp(t, 1.1, 1.85);
    this.controls = 1 - ramp(t, 1.13, 1.92);
    this.lift = landingY + (sillY - landingY) * (ramp(t, 0.12, 1.65) - ramp(t, 3.62, 5.48));
    const across = ramp(t, 2.18, 3.58);
    const off = ramp(t, 5.5, crossingSeconds);
    const align = ramp(t, crossingSeconds, end);
    this.position.set(
      seatX + across * (liftX - seatX) + off * (entryX - liftX) + align * (anchor.x - entryX),
      t < 2.18 ? seatY + (sillY - seatY) * this.seat : this.lift,
      seatZ + align * (anchor.z - seatZ),
    );
    this.yaw =
      heading * ramp(t, 1.76, 2.25) +
      align * Math.atan2(Math.sin(anchor.yaw - heading), Math.cos(anchor.yaw - heading));
    this.time = t;
    this.travel =
      (across * (liftX - seatX) +
        off * (entryX - liftX) +
        align * Math.hypot(anchor.x - entryX, anchor.z - seatZ)) /
      walkStride;
    if (returning) this.travel = 16 - this.travel;
    this.stride = Math.min(
      1,
      Math.sin(across * Math.PI) * 2 +
        Math.sin(off * Math.PI) * 2 +
        Math.sin(align * Math.PI) *
          Math.min(2, Math.hypot(anchor.x - entryX, anchor.z - seatZ) * 4),
    );
    return this;
  }
}

function anchorAt(pose: WalkingPose): DeckAnchor {
  return {
    x: pose.position.x,
    z: pose.position.z,
    yaw: pose.yaw,
    orbit: pose.orbit,
    pitch: pose.pitch,
  };
}

export class ShipBoarding {
  readonly shipId: string;
  mode: PilotMode = 'seated';
  progress = 0;
  previous = 0;
  walker: CharacterController | null = null;
  blocked = '';
  readonly layout: BoardingLayout;
  private readonly mark: DeckAnchor;
  private anchor: DeckAnchor;
  private returning = false;
  private readonly start = new AccessPose();
  private readonly next = new AccessPose();
  private readonly hit = new BodySweep();
  private readonly obstacles: readonly Box[];

  readonly deck: Deck;
  readonly landingY: number;
  private readonly field: BankWalk | null;
  constructor(shipId: string, obstacles: readonly Box[] = [], deck: Deck | BankWalk = serviceDeck) {
    this.layout = deck.layout ?? peregrine;
    const { entryX, seatZ } = this.layout;
    this.anchor = this.mark = { x: entryX, z: seatZ, yaw: side, orbit: Math.PI, pitch: 0.23 };
    this.field = 'followWalker' in deck ? deck : null;
    // A ship on an unreserved street rests on the graded foundation. Stop
    // the lift and place its boarding ring on top of the paving.
    this.landingY = this.field?.home.city
      ? (this.field.home.sample(entryX, seatZ)?.height ?? surveyDeckY)
      : surveyDeckY;
    this.deck = deck;
    this.shipId = shipId;
    this.obstacles = obstacles;
  }

  get away() {
    return this.mode !== 'seated';
  }
  get traversing() {
    return this.mode === 'exiting' || this.mode === 'entering';
  }
  get distance() {
    const p = this.walker?.pose.position;
    if (!p) return Infinity;
    return this.field?.roaming
      ? this.field.guidance(p).distance
      : Math.hypot(p.x - this.layout.entryX, p.z - this.layout.seatZ);
  }

  get inReach() {
    return (
      !this.field?.roaming &&
      !!this.walker?.grounded &&
      this.distance <= 0.85 &&
      this.walker.pose.position.x >= this.layout.entryX - 0.55
    );
  }

  get transfer() {
    return { anchor: { ...this.anchor }, returning: this.returning };
  }
  // Apply the server's transfer without running local collision or movement.
  mirror(mode: PilotMode, progress: number, returning: boolean, anchor?: DeckAnchor) {
    this.previous = this.away === (mode !== 'seated') ? this.progress : progress;
    this.mode = mode;
    this.progress = progress;
    this.anchor = anchor ?? this.mark;
    this.returning = returning;
    if (mode !== 'walking') this.walker = null;
    else if (!this.walker)
      this.walker = new CharacterController(this.deck, pilot, this.mark.x, this.mark.z, side);
  }

  stableAnchor() {
    return this.walker ? anchorAt(this.walker.pose) : null;
  }

  private pathClear(from: number, to: number) {
    const steps = Math.ceil(Math.abs(to - from) * 30);
    this.start.sample(from, this.anchor, this.returning, this.landingY, this.layout);
    for (let i = 1; i <= steps; i++) {
      const t = from + ((to - from) * i) / steps;
      this.next.sample(t, this.anchor, this.returning, this.landingY, this.layout);
      const { x, y, z } = this.next.position;
      if (
        this.hit.sweep(
          pilot,
          this.layout.crossing,
          this.start,
          x,
          y,
          z,
          this.next.yaw,
          0,
          false,
          this.obstacles,
        )
      )
        return false;
      this.start.sample(t, this.anchor, this.returning, this.landingY, this.layout);
    }
    return true;
  }

  private place(anchor: DeckAnchor) {
    if (
      !Number.isFinite(anchor.x + anchor.z + anchor.yaw + anchor.pitch + anchor.orbit) ||
      anchor.pitch < -0.12 ||
      anchor.pitch > 1.05 ||
      !supportAt(this.deck, anchor.x, anchor.z)
    )
      return false;
    let walker: CharacterController;
    try {
      walker = new CharacterController(this.deck, pilot, anchor.x, anchor.z, anchor.yaw);
    } catch {
      return false;
    }
    walker.pose.orbit = anchor.orbit;
    walker.pose.pitch = anchor.pitch;
    walker.previous.interpolate(walker.pose, walker.pose, 0);
    if (
      this.hit.sweep(
        pilot,
        this.deck.obstacles,
        walker.pose,
        anchor.x,
        walker.pose.position.y,
        anchor.z,
        anchor.yaw,
        0,
        false,
        this.obstacles,
      )
    )
      return false;
    this.field?.checkConditions(walker.pose.position);
    this.walker = walker;
    this.anchor = anchor;
    return true;
  }

  restore(anchor: DeckAnchor) {
    if (this.away || !this.place(anchor)) return false;
    this.mode = 'walking';
    this.progress = this.previous = end;
    return true;
  }

  request() {
    if (this.traversing) {
      this.mode = this.mode === 'exiting' ? 'entering' : 'exiting';
      this.blocked = '';
      return true;
    }
    if (this.walker) {
      if (!this.inReach) {
        this.blocked = 'Move to the amber lift marker.';
        return false;
      }
      this.anchor = anchorAt(this.walker.pose);
    } else this.anchor = this.mark;
    this.field?.checkConditions(this.walker?.pose.position);
    this.returning = !!this.walker;
    if (!this.pathClear(0, end)) {
      this.blocked = 'Lift route obstructed.';
      return false;
    }
    this.mode = this.walker ? 'entering' : 'exiting';
    this.blocked = '';
    return true;
  }

  tick(dt: number, input: WalkingInput) {
    this.field?.checkConditions(this.walker?.pose.position, dt);
    this.previous = this.progress;
    if (this.mode === 'walking') {
      this.walker?.step(input, dt);
      if (this.walker) this.field?.followWalker(this.walker);
      if (this.walker?.pose.speed) this.blocked = '';
      return;
    }
    if (!this.traversing) return;
    const to = MathUtils.clamp(this.progress + (this.mode === 'exiting' ? dt : -dt), 0, end);
    if (!this.pathClear(this.progress, to)) {
      this.blocked = 'Lift route obstructed. Waiting for clearance.';
      return;
    }
    this.blocked = '';
    if (to === end) {
      if (!this.place(this.anchor)) {
        this.blocked = 'Deck contact blocked.';
        return;
      }
      this.mode = 'walking';
    } else if (to === 0) {
      this.walker = null;
      this.mode = 'seated';
    }
    this.progress = to;
  }

  sample(out: AccessPose, alpha: number) {
    return out.sample(
      this.previous + (this.progress - this.previous) * alpha,
      this.anchor,
      this.returning,
      this.landingY,
      this.layout,
    );
  }
}

export { ShipBoarding as PeregrineBoarding };
