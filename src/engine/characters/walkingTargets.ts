import { Vector3 } from '@/engine/math/linear';
import { type Box, Contact, sweepCapsule } from '@/engine/physics/capsule';
import type { WalkingPose } from './CharacterController';
import type { ResidentContact } from './residentTraffic';

export const crewProfiles = {
  pip: { label: 'Talk to Pip', range: 1.88, height: 0.43, size: [0.68, 0.6, 0.51] },
  socket: { label: 'Talk to Socket', range: 1.94, height: 0.54, size: [0.91, 0.71, 0.66] },
  juniper: { label: 'Talk to Juniper', range: 1.94, height: 0.56, size: [0.48, 0.69, 0.68] },
} as const;
export type CrewId = keyof typeof crewProfiles;

export function crewContact<T extends CrewId>(id: T, body: Box, lift = 0) {
  const { label, range, height } = crewProfiles[id];
  return { id, verb: 'talk', label, range, height: height + lift, body } as const;
}

export type WingTerminal = {
  id:
    | 'gun-shop'
    | 'clinic'
    | 'supply'
    | 'relay'
    | 'antenna'
    | 'power'
    | 'log'
    | 'receiver'
    | 'night-shift';
  verb: 'read';
  label: string;
  range: number;
  height: number;
  body: Box;
};
export type StationTarget = ReturnType<typeof crewContact> | WingTerminal;
export function freightCrate(body: Box) {
  return {
    id: 'freight-crate',
    verb: 'examine',
    label: 'Inspect freight crate',
    title: 'Freight crate',
    description: 'The cargo straps are tight. Beneath the lid, dozens of clocks tick a beat apart.',
    range: 1.9,
    height: 0.56,
    body,
  } as const;
}
export type VisitTarget = StationTarget | ResidentContact | ReturnType<typeof freightCrate>;
/** Check from pilot eye height to the subject, ignoring only its own volume. */
export class TargetSelection {
  private readonly origin = new Vector3();
  private readonly ray = new Vector3();
  private readonly hit = new Contact();

  private readonly eyeHeight: number;
  constructor(scale = 1) {
    this.eyeHeight = 0.61 * scale;
  }

  visible(
    pose: WalkingPose,
    target: Pick<VisitTarget, 'body' | 'height' | 'range'> & { verb: VisitTarget['verb'] | 'open' },
    obstacles: readonly Box[],
    ownVolume = target.body,
  ) {
    const { x, z } = target.body.center;
    this.origin.copy(pose.position);
    this.origin.y += this.eyeHeight;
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
    candidates: readonly VisitTarget[],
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
