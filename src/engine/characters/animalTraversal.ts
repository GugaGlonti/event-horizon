import { MathUtils, Vector3 } from '@/engine/math/linear';
import { type Box, Contact, sweepCapsule } from '@/engine/physics/capsule';
import type { CharacterController } from './CharacterController';
import { type Deck, supportAt, treadHeight } from './deck';

// Metres, measured in the unscaled walking rigs. Fore and side are support
// half-spans. Drop is pelvis travel. Bend is forward lean in radians. Lever is the distance from the bend to the grip pivot.
export const stances = {
  latch: {
    fore: 0.22,
    side: 0.1,
    radius: 0.29,
    tall: 1.07,
    low: 0.88,
    drop: 0.19,
    lever: 0,
    bend: 0,
    front: 0.52,
    rear: 0.31,
  },
  inkwell: {
    fore: 0.24,
    side: 0.12,
    radius: 0.32,
    tall: 1.04,
    low: 0.82,
    drop: 0.22,
    lever: 0,
    bend: 0,
    front: 0.5,
    rear: 0.33,
  },
  gravel: {
    fore: 0.15,
    side: 0.21,
    radius: 0.65,
    tall: 2.12,
    low: 1.68,
    drop: 0.15,
    lever: 0.69,
    bend: 0.6,
    front: 0.42,
    rear: 0.21,
  },
  bramble: {
    fore: 0.23,
    side: 0.18,
    radius: 0.47,
    tall: 1.42,
    low: 1.16,
    drop: 0.16,
    lever: 0.34,
    bend: 0.29,
    front: 0.52,
    rear: 0.25,
  },
  crowbar: {
    fore: 0.1,
    side: 0.074,
    radius: 0.32,
    tall: 1.01,
    low: 0.83,
    drop: 0.1,
    lever: 0.28,
    bend: 0.39,
    front: 0.26,
    rear: 0.25,
  },
  cowl: {
    fore: 0.23,
    side: 0.21,
    radius: 0.45,
    tall: 0.78,
    low: 0.61,
    drop: 0,
    lever: 0.37,
    bend: 1.02,
    front: 0.32,
    rear: 0.26,
  },
  silt: {
    fore: 0.32,
    side: 0.36,
    radius: 0.49,
    tall: 0.89,
    low: 0.74,
    drop: 0.1,
    lever: 0.15,
    bend: 0.28,
    front: 0.86,
    rear: 0.51,
  },
} as const;
export type AnimalRig = keyof typeof stances;
type Stance = (typeof stances)[AnimalRig];

export function animalBody(id: AnimalRig, scale: number) {
  const fit = stances[id];
  const body = {
    prints: fit,
    scale,
    step: Math.max(0.11, 0.13 * scale),
    height: fit.tall,
    capsules: [0, fit.front, -fit.rear].map((forward, i) => ({
      forward,
      radius: i ? Math.min(fit.radius * 0.74, 0.26) : Math.min(fit.radius, fit.low / 2 - 0.055),
      y: 0,
      half: 0,
    })),
  };
  shape(body, fit, 0);
  return body;
}

function shape(body: CharacterController['body'], fit: Stance, crouch: number) {
  body.height = fit.tall + (fit.low - fit.tall) * crouch;
  for (const part of body.capsules) {
    const top = part.forward < 0 ? body.height * 0.73 : body.height;
    // Leave room beneath the barrel of the body for the supporting
    // feet. Otherwise a rounded capsule catches the lip of a flush ramp.
    const bottom = Math.min(0.1, top - 2 * part.radius);
    part.y = (top + bottom) / 2;
    part.half = Math.max(0, (top - bottom) / 2 - part.radius);
  }
}

// Query the physical corridor, not an eye-level sight line. A raised beam
// is traversable only if the animal can fold low enough. Use box-local
// coordinates so a rotated jamb has the same clearance as a straight one.
export class AnimalTraversal {
  private readonly hit = new Contact();
  private readonly start = new Vector3();
  private readonly delta = new Vector3();
  private readonly corner = new Vector3();
  private readonly tread = new Vector3();
  private readonly id: AnimalRig;
  private readonly fit: Stance;
  private readonly deck: Deck;
  private nextCheck = 0;
  private duck = false;
  constructor(deck: Deck, id: AnimalRig) {
    this.id = id;
    this.deck = deck;
    this.fit = stances[id];
  }

  // The armed grizzly stays upright. A crocodile uses its belly-low walk
  // even when pursuing. Do not play those clips at canine sprint speeds.
  pace(run: boolean) {
    switch (this.id) {
      case 'gravel':
        return run ? 0.43 : 1;
      case 'silt':
        return run ? 0.48 : 0.93;
      case 'crowbar':
        return run ? 0.52 : 0.83;
      case 'bramble':
        return run ? 0.68 : 0.89;
      case 'cowl':
        return run ? 0.68 : 1;
      default:
        return 1;
    }
  }

  private sweep(p: Vector3, x: number, y: number, z: number, margin: number) {
    const { radius, low } = this.fit;
    const half = (low - 0.1) * 0.5;
    const r = Math.min(half, radius + margin);
    this.start.set(p.x, p.y + 0.1 + half, p.z);
    this.delta.set(x - p.x, y - p.y, z - p.z);
    let first: Box | undefined;
    this.hit.reset();
    for (const box of this.deck.obstacles) {
      const before = this.hit.time;
      sweepCapsule(this.start, this.delta, r, half - r, box, this.hit);
      if (this.hit.time < before) first = box;
    }
    return first;
  }

  private obstruction(p: Vector3, to: Vector3, margin = 0.045) {
    const floor = supportAt(this.deck, to.x, to.z, p.y);
    const y = floor ? treadHeight(floor, to.z, to.x) : p.y;
    const wall = this.sweep(p, to.x, y, to.z, margin);
    if (!wall || !this.deck.floor.length) return wall;
    // A straight chord cuts through the front face of a raised deck. Only
    // retry along the treads when the approach has an elevation change.
    if (Math.abs(y - p.y) < 0.1) {
      let ramp = false;
      for (const t of this.deck.floor) {
        if (!t.grade && !t.crossGrade) continue;
        if (
          Math.abs(2 * t.x - p.x - to.x) <= t.width + Math.abs(to.x - p.x) &&
          Math.abs(2 * t.z - p.z - to.z) <= t.depth + Math.abs(to.z - p.z)
        ) {
          ramp = true;
          break;
        }
      }
      if (!ramp) return wall;
    }
    const count = Math.ceil(Math.hypot(to.x - p.x, to.z - p.z) / 0.2);
    if (count > 200) return wall;
    const foot = this.tread.copy(p);
    for (let i = 1; i <= count; i++) {
      const x = p.x + ((to.x - p.x) * i) / count,
        z = p.z + ((to.z - p.z) * i) / count;
      const patch = supportAt(this.deck, x, z, foot.y);
      if (!patch) return wall;
      const h = treadHeight(patch, z, x);
      if (Math.abs(h - foot.y) > 0.13) return wall;
      const block = this.sweep(foot, x, h, z, margin);
      if (block) return block;
      foot.set(x, h, z);
    }
    return undefined;
  }

  steer(p: Vector3, goal: Vector3, route: Vector3) {
    route.copy(goal);
    if (Math.hypot(goal.x - p.x, goal.z - p.z) < 0.35) return;
    const wall = this.obstruction(p, goal);
    if (!wall) return;
    const { center, half, axis } = wall;
    const c = axis?.x ?? 1,
      s = axis?.z ?? 0;
    let best = Infinity;
    // Near and far corners form a dogleg around the jamb. Keep a little
    // extra turning room for long muzzles and the crocodile's snout.
    const inset = Math.max(this.fit.radius + 0.19, this.fit.front + 0.08);
    for (const i of [-1, 1])
      for (const j of [-1, 1]) {
        const x = i * (half.x + inset),
          z = j * (half.z + inset);
        const point = this.corner.set(center.x + c * x - s * z, p.y, center.z + s * x + c * z);
        const distance = point.distanceTo(p);
        const cost = distance + point.distanceTo(goal);
        if (
          cost >= best ||
          distance < 0.11 ||
          !supportAt(this.deck, point.x, point.z, p.y) ||
          this.obstruction(p, point, -0.015)
        )
          continue;
        route.copy(point);
        best = cost;
      }
  }

  prepare(walker: CharacterController, dx: number, dz: number, dt: number) {
    const { pose, body } = walker;
    const { position: p } = pose;
    const f = this.fit;
    if (pose.time >= this.nextCheck) {
      this.nextCheck = pose.time + 0.05;
      const len = Math.hypot(dx, dz);
      const lead = len > 0.35 ? Math.min(len, f.front + 0.54 + pose.speed * 0.36) / len : 0;
      this.delta.set(dx * lead, 0, dz * lead);
      this.start.copy(p);
      this.hit.reset();
      const span = Math.max(f.radius, f.rear) + 0.12;
      for (const box of this.deck.obstacles) {
        const bottom = box.center.y - box.half.y - p.y;
        if (bottom < f.low - 0.01 || bottom > f.tall + 0.08) continue;
        // Test in plan view once the underside is known to be in reach.
        this.start.y = box.center.y;
        sweepCapsule(this.start, this.delta, span, 0, box, this.hit);
        if (this.hit.time < 1) break;
      }
      this.duck = this.hit.time < 1;
    }
    const change = dt * (this.duck ? 4 : -3);
    const crouch = MathUtils.clamp(pose.crouch + change, 0, 1);
    if (crouch !== pose.crouch) {
      shape(body, f, crouch);
      // A turn or an interrupted approach may leave the head beneath the
      // trailing edge even after the centre has cleared it.
      if (crouch < pose.crouch && !walker.canStand()) shape(body, f, pose.crouch);
      else pose.crouch = crouch;
    }
  }
}
