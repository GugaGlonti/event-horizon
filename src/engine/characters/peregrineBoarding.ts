import { MathUtils } from '@/engine/math/linear';
import type { Box } from '@/engine/physics/capsule';
import { BoardingJump, nearShip } from './boardingJump';
import { type BoardingLayout, peregrine } from './boardingLayout';
import {
  BodySweep,
  CharacterController,
  dogs,
  type WalkingInput,
  WalkingPose,
} from './CharacterController';
import { type Deck, supportAt, surveyDeckY, treadHeight } from './deck';
import type { BankWalk } from './fieldWalk';
import { GroundArsenal } from './groundArsenal';
import { GroundEncounter } from './groundEncounter';
import { injectors } from './groundWeapons';
import { deckSurface } from './nativeApron';
import { supplies } from './throwableTypes';
import { TargetSelection } from './walkingTargets';

export { box } from './boardingLayout';
export { surveyDeckY } from './deck';

export const { entryX, seatZ, sillY } = peregrine;
export const crossingSeconds = 6.8;
const end = crossingSeconds + 1;

// Standalone hull checks require only a support plane.
const previewDeck: Deck = {
  layout: peregrine,
  id: 'preview',
  floor: [deckSurface(0, 0, 24, 24)],
  obstacles: peregrine.hull,
};

interface PassengerLift {
  carry(walker: CharacterController): void;
}
export type PilotMode = 'seated' | 'exiting' | 'walking' | 'entering';
export interface DeckAnchor {
  x: number;
  z: number;
  yaw: number;
  orbit: number;
  pitch: number;
}

export class AccessPose extends WalkingPose {
  canopy = 0;
  controls = 1;
  stride = 0;
  leap = 0;
  flight = 0;
  gaze = 0;
  groundRun = false;
  sit = 0;
  climb = false;
  coil = 0;
  private cached: BoardingJump | undefined;

  // Remote actors only send the anchor and progress, not the route geometry.
  jumpPath(
    anchor: DeckAnchor,
    returning: boolean,
    landingY: number,
    layout: BoardingLayout,
    deck?: Deck,
  ) {
    if (!this.cached?.matches(anchor, returning, layout)) {
      this.cached = new BoardingJump(anchor, returning, landingY, layout, deck);
    }
    return this.cached;
  }

  sample(
    t: number,
    anchor: DeckAnchor,
    returning = false,
    landingY = surveyDeckY,
    layout = peregrine,
    path?: BoardingJump,
  ) {
    const jump = path ?? this.jumpPath(anchor, returning, landingY, layout);
    return jump.sample(this, jump.duration * (returning ? 1 - t / end : t / end));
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
  readonly arsenal: GroundArsenal;
  readonly encounter: GroundEncounter | undefined;
  readonly pilot: (typeof dogs)['crew-pilot'];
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
  private jump: BoardingJump;
  private readonly surroundings: readonly Box[];
  private readonly obstacles: readonly Box[];

  readonly deck: Deck;
  readonly landingY: number;
  private readonly field: BankWalk | null;
  private readonly lift: PassengerLift | null;
  constructor(
    shipId: string,
    obstacles: readonly Box[] = [],
    deck:
      | (Deck & {
          readonly rimeLift?: PassengerLift | null;
          readonly mantaLifts?: PassengerLift;
        })
      | BankWalk = previewDeck,
    pilot = dogs['crew-pilot'],
  ) {
    this.pilot = pilot;
    this.layout = deck.layout ?? peregrine;
    const { entryX, entryZ, seatX, seatZ } = this.layout;
    this.anchor = this.mark = {
      x: entryX,
      z: entryZ,
      yaw: Math.atan2(seatX - entryX, seatZ - entryZ),
      orbit: this.layout.model === 'tern' ? 0 : Math.PI,
      pitch: 0.23,
    };
    this.field = 'followWalker' in deck ? deck : null;
    this.lift =
      ('followWalker' in deck ? deck.port?.rimeLift : (deck.rimeLift ?? deck.mantaLifts)) ?? null;
    // The hull rests on the foundation, but paws land on the paving above it.
    this.landingY = this.field?.home.city
      ? (this.field.home.sample(entryX, entryZ)?.height ?? surveyDeckY)
      : surveyDeckY;
    this.deck = deck;
    this.surroundings = deck.obstacles.filter((part) => !this.layout.hull.includes(part));
    this.jump = this.getJump();
    this.shipId = shipId;
    if (deck.pilot && (deck.range?.sections || this.field?.patrolSite)) {
      this.encounter = new GroundEncounter(deck);
      if (this.field?.patrolSite) this.encounter.deployPatrol();
    }
    this.arsenal = new GroundArsenal(deck, shipId, undefined, this.encounter?.contacts);
    this.obstacles = obstacles;
  }

  private getJump() {
    return this.start.jumpPath(this.anchor, this.returning, this.landingY, this.layout, this.deck);
  }

  get approach() {
    return this.jump;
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
      ? this.field.exitDistance(p)
      : Math.hypot(p.x - this.layout.entryX, p.z - this.layout.entryZ);
  }

  get inReach() {
    return (
      this.mode === 'walking' &&
      !this.field?.roaming &&
      !!this.walker?.grounded &&
      nearShip(this.layout, this.walker.pose.position.x, this.walker.pose.position.z)
    );
  }

  get inventoryAccess() {
    const walker = this.walker;
    if (this.mode !== 'walking' || !walker?.grounded || this.field?.roaming) return false;
    const p = walker.pose.position;
    const shop = this.deck.range?.armory;
    return (
      this.inReach ||
      !!this.deck.wing?.inShop(p) ||
      !!(
        shop &&
        Math.abs(p.x - shop.x) < shop.halfWidth &&
        Math.abs(p.z - shop.z) < shop.halfDepth &&
        Math.abs(p.y - shop.y) < 0.3
      )
    );
  }
  get atGrenadeSupply() {
    const walker = this.walker;
    if (!walker?.grounded || this.mode !== 'walking' || this.field?.roaming) return false;
    const p = walker.pose.position;
    if (this.arsenal.supplyNear(p)) return true;
    const wing = this.deck.wing;
    if (!wing?.inShop(p)) return false;
    const { shopX, z } = wing.location;
    return Math.hypot(Math.abs(p.x - shopX) - 4.5, p.z - z + 7) < 2;
  }
  get atDispenser() {
    const point = this.deck.range?.medical;
    const p = this.walker?.pose.position;
    return (
      !!point &&
      !!p &&
      this.mode === 'walking' &&
      !!this.walker?.grounded &&
      p.x > point.x &&
      Math.hypot(p.x - point.x, p.z - point.z) < 2 &&
      Math.abs(p.y - point.y) < 0.3
    );
  }
  refill() {
    if (!this.walker?.grounded || this.mode !== 'walking' || this.field?.roaming) return false;
    const target = this.deck.wing?.front;
    if (
      !this.atDispenser &&
      (target?.id !== 'clinic' ||
        !new TargetSelection(this.pilot.scale).select(
          this.walker.pose,
          this.deck.obstacles,
          target,
          [target],
        ))
    )
      return false;
    this.arsenal.refillMedical();
    return true;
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
    if (this.traversing || mode === 'seated') this.jump = this.getJump();
    if (mode !== 'walking') this.walker = null;
    else if (!this.walker)
      this.walker = new CharacterController(
        this.deck,
        this.pilot,
        this.mark.x,
        this.mark.z,
        this.mark.yaw,
      );
  }

  stableAnchor() {
    return this.walker ? anchorAt(this.walker.pose) : null;
  }

  overlapsGate(boxes: readonly Box[]) {
    if (!this.traversing) return false;
    const pose = this.sample(this.start, 1);
    const { x, y, z } = pose.position;
    return this.hit.sweep(this.pilot, boxes, pose, x, y, z, pose.yaw, pose.incline);
  }

  // The initial request checks the whole route at once. Cull distant deck
  // boxes once for those chords, never across ticks (gates and lifts move).
  private routeSurroundings(steps: number) {
    let minX = Infinity,
      minZ = Infinity,
      maxX = -Infinity,
      maxZ = -Infinity;
    for (let i = 0; i <= steps; i++) {
      const { x, z } = this.next.sample(
        (end * i) / steps,
        this.anchor,
        this.returning,
        this.landingY,
        this.layout,
        this.jump,
      ).position;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
    // Both endpoints lie within |forward| of the sampled positions.
    // BodySweep adds at most 2 * |forward| for the intervening yaw arc.
    let reach = 0;
    for (const part of this.pilot.capsules)
      reach = Math.max(reach, part.radius + 3 * Math.abs(part.forward));
    return this.surroundings.filter(({ center, half, axis }) => {
      const c = Math.abs(axis?.x ?? 1);
      const s = Math.abs(axis?.z ?? 0);
      const dx = half.x * c + half.z * s + reach;
      const dz = half.x * s + half.z * c + reach;
      return (
        center.x + dx >= minX &&
        center.x - dx <= maxX &&
        center.z + dz >= minZ &&
        center.z - dz <= maxZ
      );
    });
  }

  private pathClear(from: number, to: number) {
    const steps = Math.ceil(Math.abs(to - from) * 30);
    const surroundings =
      from === 0 && to === end && this.surroundings.length
        ? this.routeSurroundings(steps)
        : this.surroundings;
    this.start.sample(from, this.anchor, this.returning, this.landingY, this.layout, this.jump);
    for (let i = 1; i <= steps; i++) {
      const t = from + ((to - from) * i) / steps;
      this.next.sample(t, this.anchor, this.returning, this.landingY, this.layout, this.jump);
      const { x, y, z } = this.next.position;
      if (this.next.groundRun) {
        const support = supportAt(this.deck, x, z);
        if (!support || Math.abs(treadHeight(support, z) - y) > this.pilot.step) return false;
      }
      if (
        this.hit.sweep(
          this.pilot,
          surroundings,
          this.start,
          x,
          y,
          z,
          this.next.yaw,
          this.next.incline,
        )
      )
        return false;
      if (
        this.hit.sweep(
          this.pilot,
          this.next.groundRun ? this.layout.hull : this.layout.crossing,
          this.start,
          x,
          y,
          z,
          this.next.yaw,
          this.next.incline,
          false,
          this.obstacles,
        )
      )
        return false;
      this.start.sample(t, this.anchor, this.returning, this.landingY, this.layout, this.jump);
    }
    return true;
  }

  private place(anchor: DeckAnchor, supportY?: number) {
    if (
      !Number.isFinite(anchor.x + anchor.z + anchor.yaw + anchor.pitch + anchor.orbit) ||
      anchor.pitch < -0.95 ||
      anchor.pitch > 1.05 ||
      !supportAt(this.deck, anchor.x, anchor.z, supportY)
    )
      return false;
    let walker: CharacterController;
    try {
      walker = new CharacterController(
        this.deck,
        this.pilot,
        anchor.x,
        anchor.z,
        anchor.yaw,
        supportY,
      );
    } catch {
      return false;
    }
    // A saved level disambiguates support only. Never accept an arbitrary
    // height, or resume on a different floor after the survey changes.
    if (supportY !== undefined && !(Math.abs(walker.pose.position.y - supportY) <= this.pilot.step))
      return false;
    walker.pose.orbit = anchor.orbit;
    walker.pose.pitch = anchor.pitch;
    walker.previous.interpolate(walker.pose, walker.pose, 0);
    if (
      this.hit.sweep(
        this.pilot,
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

  restore(anchor: DeckAnchor, supportY?: number) {
    if (this.away || !this.place(anchor, supportY)) return false;
    this.mode = 'walking';
    this.progress = this.previous = end;
    return true;
  }

  request() {
    if (this.traversing) return false;
    if (this.walker) {
      if (!this.inReach) {
        this.blocked = `Stand on clear ground near the ${this.layout.name.slice(this.layout.code.length + 1)}.`;
        return false;
      }
      this.anchor = anchorAt(this.walker.pose);
    } else this.anchor = this.mark;
    this.field?.checkConditions(this.walker?.pose.position);
    this.returning = !!this.walker;
    this.jump = this.getJump();
    if (!this.pathClear(0, end)) {
      this.blocked = 'Boarding route obstructed.';
      return false;
    }
    this.arsenal.stow();
    this.mode = this.walker ? 'entering' : 'exiting';
    this.blocked = '';
    return true;
  }

  tick(dt: number, input: WalkingInput) {
    this.field?.checkConditions(this.walker?.pose.position, dt);
    this.previous = this.progress;
    if (this.mode === 'walking') {
      if (this.walker && !this.field?.roaming) this.lift?.carry(this.walker);
      // Solo and room authority both tick through here, including when a
      // reconnecting pilot has released all movement inputs.
      if (this.walker && this.field?.world)
        this.field.current().city?.transit?.carry(this.walker, this.field.world.time);
      const leap =
        !this.arsenal.throws.ready &&
        !this.arsenal.injection &&
        this.arsenal.active === 'melee' &&
        this.arsenal.state === 'ready' &&
        !this.arsenal.cooldown &&
        input.weapon === 'fire' &&
        input.run &&
        input.forward > 0 &&
        !input.aim;
      this.walker?.step(
        this.arsenal.injection
          ? { ...input, run: false, jump: false, aim: false }
          : leap
            ? { ...input, jump: true }
            : input,
        dt,
        this.arsenal.boosted ? injectors.adrenaline.sprint : 1,
        this.arsenal.mobility,
        this.arsenal.throws.push,
      );
      if (input.weapon === 'medical-supply') this.refill();
      if ((input.weapon === 'restock' || input.weapon === 'supply') && this.atGrenadeSupply)
        Object.assign(this.arsenal.bag.grenades, supplies());
      if (this.walker)
        this.arsenal.step(dt, this.walker.pose, input, this.pilot.scale, this.inventoryAccess);
      if (this.walker && this.encounter) {
        const retry = this.encounter.step(dt, this.walker.pose, this.arsenal, this.pilot.scale);
        if (retry) this.place(retry);
      }
      if (this.walker && this.field) {
        const change = this.field.followWalker(this.walker);
        if (change) {
          this.arsenal.reframe(change.rotation, change.offset);
          this.encounter?.reframe(change.rotation, change.offset);
        }
      }
      if (this.walker?.pose.speed) this.blocked = '';
      return;
    }
    if (!this.traversing) return;
    this.arsenal.advance(dt);
    // Keep protocol 34's transfer range while playing each route at its own speed.
    const delta = (dt * end) / this.jump.duration;
    const to = MathUtils.clamp(this.progress + (this.mode === 'exiting' ? delta : -delta), 0, end);
    if (!this.pathClear(this.progress, to)) {
      this.blocked = 'Boarding route obstructed. Waiting for clearance.';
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
      this.jump,
    );
  }
}

export { ShipBoarding as PeregrineBoarding };
