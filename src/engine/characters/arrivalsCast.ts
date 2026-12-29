import { Vector3, type VectorLike } from '@/engine/math/linear';
import { type Box, Contact, sweepCapsule } from '@/engine/physics/capsule';
import { heliosCrew } from '@/engine/stations/helios';
import { type Installation, installation } from '@/engine/stations/portModules';
import { box } from './boardingLayout';
import { surveyDeckY as floor } from './deck';
import { type CrewId, crewContact, crewProfiles } from './walkingTargets';

export type CastLayout = 'arrivals' | 'rehearsal';
export type Speaker = ReturnType<typeof crewContact>;
export const perchHeight = 0.855;
const shoulders = [1, -1] as const;
const marks = [
  [0, 1.5],
  [1.54, 0.64],
  [-1.54, 0.64],
] as const;

/** All actor, prop and interaction geometry shares the terminal's berth transform. */
export class ArrivalsCast {
  readonly speakers: Speaker[] = [];
  readonly props: Installation[] = [];
  readonly solids: Box[] = [];
  private readonly obstacles: readonly Box[];
  private readonly origin = new Vector3();
  private readonly delta = new Vector3();
  private readonly hit = new Contact();
  private held: Speaker | null = null;
  get reserved() {
    return this.held?.id;
  }
  constructor(layout: CastLayout, padX: number, obstacles: readonly Box[]) {
    this.obstacles = obstacles;
    for (const id of ['pip', 'socket', 'juniper'] as const) {
      const post = heliosCrew[id];
      const x = post.x - padX + (id === 'socket' && layout === 'rehearsal' ? 8 : 0);
      const z = post.z;
      const [width, height, depth] = crewProfiles[id].size;
      const lift = id === 'juniper' ? perchHeight : 0;
      const body = box(
        x,
        floor + (height + lift) / 2,
        z,
        lift ? 1 : width,
        height + lift,
        lift ? 1.1 : depth,
      );
      this.speakers.push(crewContact(id, body, lift));
      if (lift) this.props.push(installation('Parts case', 'relay', x, z, 0, floor));
      if (layout === 'rehearsal' && id === 'pip') {
        this.props.push(installation('Parts case', 'delivery', x, z + 1.5, 0, floor));
        this.solids.push(box(x, floor + 0.39, z + 1.5, 1, 0.78, 1.1));
      }
    }
  }
  // An occupied mark is never cleared by moving an occupant. Check a full
  // turning footprint and the sight line to the live actor at each candidate.
  approach(id: CrewId) {
    const actor = this.speakers.find((a) => a.id === id);
    if (!actor) return null;
    for (const [dx, dz] of marks) {
      const { x, z } = actor.body.center;
      this.origin.set(x + dx, floor + 0.44, z + dz);
      this.hit.reset();
      this.delta.set(0, 0, 0);
      for (const solid of this.obstacles)
        sweepCapsule(this.origin, this.delta, 0.56, 0, solid, this.hit);
      if (this.hit.time < 1) continue;
      this.delta.set(-dx, actor.height - 0.44, -dz);
      for (const solid of this.obstacles)
        if (solid !== actor.body) sweepCapsule(this.origin, this.delta, 0.035, 0, solid, this.hit);
      if (this.hit.time === 1) return { x: x + dx, z: z + dz };
    }
    return null;
  }
  reserve(actor: Speaker) {
    if (this.held || !this.speakers.includes(actor)) return false;
    this.held = actor;
    return true;
  }
  release(actor: Speaker) {
    if (this.held === actor) this.held = null;
  }
  start(id: CrewId) {
    const actor = this.speakers.find((a) => a.id === id);
    const mark = this.approach(id);
    if (!actor || !mark) throw Error(`No clear meeting point for ${id}`);
    const yaw = Math.atan2(mark.x - actor.body.center.x, mark.z - actor.body.center.z);
    return { ...mark, orbit: yaw, yaw, pitch: 0.16 };
  }
  /** Frame from the listener's shoulder. Try both sides before shortening the shot. */
  frame(actor: Speaker, listener: VectorLike, scale: number, eye: Vector3, target: Vector3) {
    const { x, z } = actor.body.center;
    const yaw = Math.atan2(listener.x - x, listener.z - z);
    const extent = actor.id === 'pip' ? 0.88 : 0.98;
    this.origin.set(x, floor + actor.height, z);
    const lift = Math.max(
      -0.19,
      Math.min(0.18, (listener.y + 0.66 * scale - this.origin.y) * 0.46),
    );
    const dx = Math.sin(yaw),
      dz = Math.cos(yaw);
    const muzzle = actor.id === 'socket' ? 0.32 : 0.235;
    this.origin.x += dx * muzzle;
    this.origin.z += dz * muzzle;
    for (const sign of shoulders) {
      this.delta.set(
        Math.sin(yaw + sign * 0.52) * extent,
        lift + 0.08,
        Math.cos(yaw + sign * 0.52) * extent,
      );
      this.hit.reset();
      for (const solid of this.obstacles)
        if (solid !== actor.body) sweepCapsule(this.origin, this.delta, 0.09, 0, solid, this.hit);
      if (this.hit.time === 1) break;
    }
    eye.copy(this.origin).addScaledVector(this.delta, this.hit.time);
    target.copy(this.origin);
    target.y -= extent * (actor.id === 'pip' ? 0.245 : 0.27);
  }
}
