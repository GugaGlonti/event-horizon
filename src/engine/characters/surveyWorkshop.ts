import { Vector3 } from '@/engine/math/linear';
import { type Box, Contact, sweepCapsule } from '@/engine/physics/capsule';
import type { WalkingPose } from './CharacterController';
import type { ResidentContact } from './residentTraffic';

// All measurements are in the locked ship frame. Furniture is outboard of
// the right wing and the 5 m flight envelope. The aisle runs along +Z.
export const surveyDeckY = -1.397;

function fixture(x: number, z: number, width: number, height: number, depth: number): Box {
  return {
    center: new Vector3(x, surveyDeckY + height / 2, z),
    half: new Vector3(width / 2, height / 2, depth / 2),
  };
}

export const furniture = {
  end: fixture(6.6, 6.72, 3.02, 2.4, 0.2),
  wall: fixture(7.97, 2.38, 0.28, 2.42, 8.48),
  crate: fixture(6.66, -0.87, 0.98, 0.78, 1.02),
  bench: fixture(7.44, 2.93, 0.76, 0.39, 2.38),
};

export const contacts = [
  {
    id: 'pip',
    verb: 'talk',
    label: 'Talk to Pip',
    range: 1.88,
    height: 0.43,
    body: fixture(6.36, 0.44, 0.68, 0.6, 0.51),
  },
  {
    id: 'socket',
    verb: 'talk',
    label: 'Talk to Socket',
    range: 1.94,
    height: 0.54,
    body: fixture(6.36, 3.05, 0.91, 0.71, 0.66),
  },
  {
    id: 'maintenance',
    verb: 'inspect',
    label: 'Maintenance terminal',
    range: 1.82,
    height: 0.79,
    body: fixture(6.81, 5.48, 0.86, 1.37, 1.48),
  },
] as const;
// The lounge uses the same visibility and activation checks as the workshop.
// It is a separate fixture so the bare service deck never acquires a remote counter.
export const directory = {
  id: 'directory',
  verb: 'browse',
  label: 'Port directory',
  range: 2.25,
  height: 0.77,
  body: fixture(15.7, -8.49, 3.8, 0.54, 0.99),
} as const;
export type WingTerminal = {
  id: 'clinic' | 'supply' | 'relay' | 'power' | 'log' | 'receiver' | 'night-shift';
  verb: 'read';
  label: string;
  range: number;
  height: number;
  body: Box;
};
export type WorkshopTarget =
  | (typeof contacts)[number]
  | typeof directory
  | WingTerminal
  | {
      id: 'juniper';
      verb: 'talk';
      label: string;
      range: number;
      height: number;
      body: Box;
    };
// The crate is part of the workshop, but isn't a directory destination.
export const freightCrate = {
  id: 'freight-crate',
  verb: 'examine',
  label: 'Inspect freight crate',
  title: 'Freight crate',
  description: 'The cargo straps are tight. Beneath the lid, dozens of clocks tick a beat apart.',
  range: 1.9,
  height: 0.56,
  body: furniture.crate,
} as const;
export type VisitTarget = WorkshopTarget | ResidentContact | typeof freightCrate;
export type CrewId = Exclude<Extract<WorkshopTarget, { verb: 'talk' }>['id'], 'juniper'>;
export const workshopObstacles = [
  ...Object.values(furniture),
  ...contacts.map((contact) => contact.body),
];

/** Check from pilot eye height to the subject, ignoring only its own volume. */
export class WorkshopSelection {
  private readonly origin = new Vector3();
  private readonly ray = new Vector3();
  private readonly hit = new Contact();

  visible(
    pose: WalkingPose,
    target: Pick<VisitTarget, 'body' | 'height' | 'range'> & { verb: VisitTarget['verb'] | 'open' },
    obstacles: readonly Box[],
    ownVolume = target.body,
  ) {
    const { x, z } = target.body.center;
    this.origin.copy(pose.position);
    this.origin.y += 0.61;
    const level = target.body.center.y - target.body.half.y;
    if (Math.abs(level - pose.position.y) > (target.verb === 'chat' ? 0.55 : 0.3)) return false;
    this.ray.set(x, level + target.height, z).sub(this.origin);
    if (Math.hypot(this.ray.x, this.ray.z) > target.range) return false;
    this.hit.reset();
    for (const box of obstacles) {
      if (box !== ownVolume) sweepCapsule(this.origin, this.ray, 0.015, 0, box, this.hit);
    }
    return this.hit.time === 1;
  }

  select(
    pose: WalkingPose,
    obstacles: readonly Box[],
    previous: VisitTarget | null,
    candidates: readonly VisitTarget[] = contacts,
  ) {
    let best: VisitTarget | null = null;
    let score = Infinity;
    for (const target of candidates) {
      const dx = target.body.center.x - pose.position.x;
      const dz = target.body.center.z - pose.position.z;
      const distance = Math.hypot(dx, dz);
      if (distance > target.range || distance < 0.001) continue;
      const facing = -(dx * Math.sin(pose.orbit) + dz * Math.cos(pose.orbit)) / distance;
      if (facing < (previous === target ? -0.38 : -0.18)) continue;
      const rank = distance - 0.65 * facing - (previous === target ? 0.17 : 0);
      if (rank > score || (rank === score && best && best.id < target.id)) continue;
      if (!this.visible(pose, target, obstacles)) continue;
      best = target;
      score = rank;
    }
    return best;
  }
}
