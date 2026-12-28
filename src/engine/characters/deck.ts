import { Quaternion, Vector3, type VectorLike } from '@/engine/math/linear';
import { type Box, Contact, sweepCapsule } from '@/engine/physics/capsule';
import type { SurfaceConditions } from '@/engine/planetary/surfaceConditions';
import type { BoardingLayout } from './boardingLayout';
import type { SurfacePilot } from './surfacePilot';

// Nominal support height relative to the parked ship origin.
export const surveyDeckY = -1.397;

/** Support patches are solid from below. Positive grade rises toward local -Z. */
export interface Tread {
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  grade: number;
  crossGrade?: number;
  /** Local X direction for a level slab in a rotated berth frame. */
  axis?: Box['axis'];
  /** Lower passage remains walkable under a raised gallery. */
  overhead?: boolean;
}

export interface Deck {
  readonly layout?: BoardingLayout;
  readonly pilot?: SurfacePilot;
  readonly conditions?: SurfaceConditions | undefined;
  readonly id: string;
  /** Last paw elevation disambiguates overlapping streets and overhead transit. */
  sample?(x: number, z: number, referenceY?: number): Tread | undefined;
  readonly floor: readonly Tread[];
  readonly obstacles: readonly Box[];
}

export function supportAt(deck: Deck, x: number, z: number, referenceY?: number) {
  if (deck.sample) return deck.sample(x, z, referenceY);
  let top: Tread | undefined;
  let height = -Infinity;
  for (const patch of deck.floor) {
    const dx = x - patch.x,
      dz = z - patch.z;
    const axis = patch.axis;
    const u = axis ? dx * axis.x + dz * axis.z : dx;
    const v = axis ? dz * axis.x - dx * axis.z : dz;
    if (Math.abs(u) > patch.width / 2 || Math.abs(v) > patch.depth / 2) continue;
    const y = treadHeight(patch, z, x);
    if (patch.overhead && referenceY !== undefined && referenceY < y - 0.5) continue;
    if (y > height) {
      top = patch;
      height = y;
    }
  }
  return top;
}

export function treadHeight(patch: Tread, z: number, x = patch.x) {
  return patch.height + (patch.crossGrade ?? 0) * (x - patch.x) - patch.grade * (z - patch.z);
}

export class DeckFrame {
  readonly position = new Vector3();
  readonly orientation = new Quaternion();
  readonly velocity = new Vector3();
  readonly angularVelocity = new Vector3();

  resolve(local: VectorLike, relative: VectorLike, position: Vector3, velocity: Vector3) {
    position.copy(local).applyQuaternion(this.orientation);
    velocity.crossVectors(this.angularVelocity, position).add(this.velocity);
    position.add(this.position);
    velocity.add(this.rotated.copy(relative).applyQuaternion(this.orientation));
  }

  private readonly rotated = new Vector3();
}

const crossAxis = new Vector3(0, 0, 1);
const axis = new Vector3(1, 0, 0);
export const deckThickness = 0.18;

/** Camera collision uses the same tilted slabs as the visible deck. */
export class DeckCamera {
  private readonly start = new Vector3();
  private readonly motion = new Vector3();
  private readonly hit = new Contact();
  private readonly slabs;
  private readonly deck: Deck;
  private distance = 10;
  private deflection = 0;

  constructor(deck: Deck) {
    this.deck = deck;
    this.slabs = deck.floor.map((patch) => {
      const { x, z, height, width, depth, grade, crossGrade = 0 } = patch;
      return {
        patch,
        pivot: new Vector3(x, height, z),
        inverse: patch.axis
          ? new Quaternion().setFromAxisAngle(
              new Vector3(0, 1, 0),
              Math.atan2(patch.axis.z, patch.axis.x),
            )
          : new Quaternion().setFromAxisAngle(
              crossGrade ? crossAxis : axis,
              -Math.atan(crossGrade || grade),
            ),
        center: new Vector3(0, -deckThickness / 2, 0),
        half: new Vector3(
          (width * Math.hypot(1, crossGrade)) / 2,
          deckThickness / 2,
          (depth * Math.hypot(1, grade)) / 2,
        ),
      };
    });
  }

  private clearance(target: VectorLike, offset: Vector3) {
    this.hit.reset();
    for (const box of this.deck.obstacles) sweepCapsule(target, offset, 0.085, 0, box, this.hit);
    if (this.deck.floor.length)
      for (const slab of this.slabs) {
        slab.pivot.y = slab.patch.height;
        this.start.subVectors(target, slab.pivot).applyQuaternion(slab.inverse);
        this.motion.copy(offset).applyQuaternion(slab.inverse);
        sweepCapsule(this.start, this.motion, 0.085, 0, slab, this.hit);
      }
    if (this.deck.sample) {
      for (let i = 1; i <= 16; i++) {
        const f = i / 16;
        const slab = this.deck.sample(target.x + offset.x * f, target.z + offset.z * f);
        if (slab && target.y + offset.y * f < treadHeight(slab, target.z + offset.z * f) + 0.085)
          return Math.min(this.hit.time, (i - 1) / 16);
      }
    }
    return this.hit.time;
  }

  follow(target: VectorLike, offset: Vector3, dt: number, enclosed = false) {
    const length = offset.length();
    const yaw = Math.atan2(offset.x, offset.z);
    const pitch = Math.atan2(offset.y, Math.hypot(offset.x, offset.z));
    const decay = Math.exp(-7 * dt);
    // Keep the same compass bearing for camera-relative input. Pitch over a
    // crate or below a lintel before shortening into the animal's silhouette.
    const relaxed = enclosed
      ? 0
      : Math.min(1.54 - pitch, Math.max(-0.12 - pitch, this.deflection * decay));
    this.point(offset, length, yaw, pitch + relaxed);
    let room = this.clearance(target, offset);
    let bend = relaxed;
    // A closing cabin door spans the entire floor-to-ceiling height. Keep
    // the requested angle and shorten the arm instead of orbiting up the wall.
    if (!enclosed && room < 0.58) {
      const sign = this.hit.normal.y < -0.5 ? -1 : 1;
      for (let i = 1; i <= 26; i++) {
        const angle = pitch + relaxed + sign * i * 0.06;
        if (angle < 0 || angle > 1.55) break;
        this.point(offset, length, yaw, angle);
        const available = this.clearance(target, offset);
        if (available > room) {
          bend = angle - pitch;
          room = available;
        }
        if (room >= 0.58) {
          // Refine the safe angle so a stationary camera does not oscillate
          // between adjacent samples while damping back to the requested pitch.
          let step = sign * 0.06;
          for (let j = 0; j < 7; j++) {
            step *= 0.5;
            this.point(offset, length, yaw, pitch + bend - step);
            const test = this.clearance(target, offset);
            if (test >= 0.58) {
              bend -= step;
              room = test;
            }
          }
          break;
        }
      }
    }
    this.deflection = bend;
    this.point(offset, length, yaw, pitch + bend);
    const limit = length * room;
    this.distance = Math.min(limit, this.distance + (limit - this.distance) * (1 - decay));
    return offset.multiplyScalar(this.distance / (length || 1)).add(target);
  }

  private point(offset: Vector3, length: number, yaw: number, pitch: number) {
    offset
      .set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
      .multiplyScalar(length);
  }
}
