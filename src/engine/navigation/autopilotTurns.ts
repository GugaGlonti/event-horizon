import { MathUtils, Vector3 } from '@/engine/math/linear';
import { FLIGHT_RESPONSE } from '@/engine/simulation/config';

export const AUTOPILOT_MAX_POINTS = 18;

type Clear = (from: Vector3, to: Vector3, padding: number) => boolean;

/** A quadratic with equal tangent lengths. Projection on its chord gives the
 * curve parameter without a nearest-point search or a time-dependent cursor. */
export class RouteTurn {
  readonly entry: Vector3;
  readonly exit: Vector3;
  readonly radius: number;
  readonly gate: Vector3;
  readonly trim: number;
  private readonly chord: Vector3;
  private readonly bend: Vector3;
  private readonly axis: Vector3;

  constructor(from: Vector3, gate: Vector3, to: Vector3, trim: number) {
    this.gate = gate;
    this.trim = trim;
    const incoming = gate.clone().sub(from).normalize();
    const outgoing = to.clone().sub(gate).normalize();
    this.entry = gate.clone().addScaledVector(incoming, -trim);
    this.exit = gate.clone().addScaledVector(outgoing, trim);
    this.chord = this.exit.clone().sub(this.entry);
    this.axis = this.chord.clone().divideScalar(Math.max(1e-8, this.chord.lengthSq()));
    this.bend = incoming.sub(outgoing).multiplyScalar(trim);
    // Minimum radius of curvature occurs halfway around the bend.
    this.radius = this.chord.lengthSq() / Math.max(1e-8, 2 * this.bend.length());
  }

  progress(position: Vector3) {
    return this.axis.dot(position) - this.axis.dot(this.entry);
  }

  private point(t: number, out: Vector3) {
    return out
      .copy(this.entry)
      .addScaledVector(this.chord, t)
      .addScaledVector(this.bend, t * (1 - t));
  }

  /** Look into the bend before entry without moving the velocity off the approved leg. */
  preview(position: Vector3, distance: number, out: Vector3) {
    const t = this.progress(position);
    const remaining = distance - (t < 0 ? position.distanceTo(this.entry) : 0);
    const future = MathUtils.clamp(Math.max(0, t) + remaining / this.chord.length(), 0, 1);
    return out
      .copy(this.chord)
      .addScaledVector(this.bend, 1 - 2 * future)
      .normalize();
  }

  /** Lead the tangent by the steering response time and correct lateral drift. */
  steer(position: Vector3, speed: number, direction: Vector3, offset: Vector3) {
    const t = this.progress(position);
    if (t <= 0) return;
    if (t >= 1) {
      direction.subVectors(this.exit, this.gate);
      return;
    }
    this.point(t, offset).sub(position);
    const advance = (speed * FLIGHT_RESPONSE.translation) / this.chord.length();
    const lead = Math.min(1, t + Math.min(t, advance));
    direction.copy(this.chord).addScaledVector(this.bend, 1 - 2 * lead);
    direction.addScaledVector(offset, direction.length() / Math.max(10, speed * 0.8));
  }

  sample(start: Vector3, steps: number, clear: Clear) {
    const progress = this.progress(start);
    const t = MathUtils.clamp(progress, 0, 1);
    const points: Vector3[] = [];
    let previous = start;
    if (progress < 0) {
      if (!clear(start, this.entry, 0)) return null;
      points.push(this.entry);
      previous = this.entry;
    }
    // Maximum deviation from a chord of a quadratic is |bend| * dt² / 4.
    const dt = (1 - t) / steps;
    const padding = (this.bend.length() * dt * dt) / 4;
    for (let i = 1; i <= steps; i++) {
      const next = this.point(t + i * dt, new Vector3());
      if (!clear(previous, next, padding)) return null;
      points.push(next);
      previous = next;
    }
    return points;
  }
}

/** Keep the same curve as the ship enters it. Refitting from the current
 * position on every replan would shrink the bend back into a sharp corner. */
export function roundedRoute(
  start: Vector3,
  gates: Vector3[],
  goal: Vector3,
  clear: Clear,
  previous: RouteTurn | null,
) {
  const points: Vector3[] = [];
  let turn: RouteTurn | null = null;
  let from = start;
  for (const [i, gate] of gates.entries()) {
    const after = gates[i + 1] ?? goal;
    // Reserve a point for every later gate and the destination, then favour
    // the active turn on long planet-to-moon routes.
    const remaining = gates.length - i;
    const spare = AUTOPILOT_MAX_POINTS - 1 - points.length - remaining;
    const steps = Math.min(spare, Math.max(i === 0 ? 6 : 2, Math.floor(spare / remaining)));
    const retained = !i && previous?.gate === gate ? previous : null;
    let trim = Math.min(12_000, from.distanceTo(gate) * 0.45, after.distanceTo(gate) * 0.45);
    let samples = null;
    for (let attempt = 0; (steps >= 2 || !i) && attempt < 6; attempt++) {
      const curve = !attempt && retained ? retained : new RouteTurn(from, gate, after, trim);
      if (curve.radius < 1 || curve.trim < 1) break;
      samples = curve.sample(from, Math.max(steps, 2), clear);
      if (samples && clear(curve.exit, after, 0)) {
        if (!i) turn = curve;
        break;
      }
      samples = null;
      trim *= 0.5;
    }
    if (samples && steps >= 2) points.push(...samples);
    else points.push(gate);
    from = gate;
  }
  points.push(goal);
  return { points, turn };
}
