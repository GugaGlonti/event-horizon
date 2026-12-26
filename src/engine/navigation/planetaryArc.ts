import { MathUtils, Quaternion, Vector3 } from '@/engine/math/linear';
import { AUTOPILOT_HANDLING, FLIGHT_RESPONSE, SUBLIGHT_CONFIG } from '@/engine/simulation/config';
import type { FlightController } from '@/engine/simulation/FlightController';
import { safeSpeed } from '@/engine/simulation/sublightBraking';
import { APPROACH_MARGIN, turnSpeed } from './autopilotSpeed';
import { AUTOPILOT_MAX_POINTS } from './autopilotTurns';

/** Cubic Hermite span with shared unit tangents, even when adjacent samples differ
 * in length. Extrapolate the tangent at each end from the first two chords. */
export class RouteSpan {
  private readonly origin = new Vector3();
  private readonly linear = new Vector3();
  private readonly quadratic = new Vector3();
  private readonly cubic = new Vector3();
  private readonly chord = new Vector3();
  private readonly end = new Vector3();
  length = 0;
  deviation = 0;

  fit(before: Vector3 | null, from: Vector3, to: Vector3, after: Vector3 | null) {
    const { origin, linear, quadratic, cubic, chord, end } = this;
    origin.copy(from);
    this.length = chord.subVectors(to, from).length();
    chord.normalize();
    if (before) {
      const length = linear.subVectors(from, before).length();
      linear.normalize().multiplyScalar(this.length).addScaledVector(chord, length).normalize();
    }
    if (after) {
      const length = end.subVectors(after, to).length();
      end.normalize().multiplyScalar(this.length).addScaledVector(chord, length).normalize();
    }
    if (!before)
      linear
        .copy(chord)
        .multiplyScalar(2)
        .sub(after ? end : chord)
        .normalize();
    if (!after) end.copy(chord).multiplyScalar(2).sub(linear).normalize();
    linear.multiplyScalar(this.length);
    end.multiplyScalar(this.length);
    chord.multiplyScalar(this.length);
    quadratic.copy(chord).multiplyScalar(3).addScaledVector(linear, -2).sub(end);
    cubic.copy(linear).add(end).addScaledVector(chord, -2);
    // The second derivative is linear. Its maximum magnitude bounds both
    // curvature and the distance between the curve and a swept chord.
    this.deviation =
      Math.max(quadratic.length(), end.copy(quadratic).addScaledVector(cubic, 3).length()) / 4;
    return this;
  }

  point(t: number, out: Vector3) {
    return out
      .copy(this.origin)
      .addScaledVector(this.linear, t)
      .addScaledVector(this.quadratic, t * t)
      .addScaledVector(this.cubic, t * t * t);
  }

  tangent(t: number, out: Vector3) {
    return out
      .copy(this.linear)
      .addScaledVector(this.quadratic, 2 * t)
      .addScaledVector(this.cubic, 3 * t * t)
      .normalize();
  }
}

const ENTRY_BEND = 27_000;
const CRUISE_CLEARANCE = 5500;

type Clear = (from: Vector3, to: Vector3, padding: number) => boolean;
// Match height, grade and curvature at the join with level cruise.
function taper(distance: number, extent: number) {
  const x = Math.min(1, distance / extent);
  return (1 - x) ** 3 * (1 + x);
}

/** A spherical cruise with a radial climb/entry and descent. The descent is
 * anchored to the moving goal, so replanning cannot continually postpone it. */
export class PlanetaryArc {
  readonly points: Vector3[] = [];
  private readonly spans: RouteSpan[] = [];
  length = 0;
  speedLimit = Infinity;
  private entry: { run: number; join: number; excess: number } | null = null;
  // Null for a local approach, zero once the inbound straight has ended.
  radialDistance: number | null = null;
  private offset = 0;
  private trackRadius = 0;

  readonly center: Vector3;
  readonly overhead: boolean;
  constructor(center: Vector3, overhead: boolean) {
    this.center = center;
    this.overhead = overhead;
  }

  build(
    start: Vector3,
    goal: Vector3,
    shell: number,
    clear: Clear,
    ship: FlightController,
    previousArc: PlanetaryArc | null,
  ) {
    const up = start.clone().sub(this.center);
    const target = goal.clone().sub(this.center);
    const initial = up.length();
    const final = target.length();
    up.normalize();
    target.normalize();
    const angle = up.angleTo(target);
    const cruise = shell + Math.min(CRUISE_CLEARANCE, shell * 0.055);
    // Never introduce an overhead arrival during the handoff to the final leg.
    const handoff = previousArc?.overhead ? 120 : 1800;
    if (!initial || !final || cruise * angle < handoff) return false;
    if (this.overhead && !previousArc?.overhead && cruise * angle < 8000) return false;

    // Planes through both endpoints cut circles on the unit sphere. Tilt the
    // great-circle plane toward the incoming course, limiting the extra travel.
    // Keep its signed distance from the centre so the bank survives replans.
    const normal = new Vector3().crossVectors(up, target);
    if (normal.lengthSq() < 1e-10)
      normal.crossVectors(up, Math.abs(up.y) > 0.9 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0));
    normal.normalize();
    const half = Math.cos(angle / 2);
    const mid = target.clone().add(up).normalize();
    if (previousArc) this.offset = previousArc.offset;
    else if (half > 0.001) {
      const course = new Vector3();
      if (ship.speed > 20) ship.copyVelocity(course);
      else {
        const attitude = new Quaternion();
        ship.copyTransform(course, attitude);
        course.set(0, 0, -1).applyQuaternion(attitude);
        if (Math.abs(course.dot(up)) > 0.995) course.set(0, 1, 0).applyQuaternion(attitude);
      }
      const along = new Vector3().crossVectors(normal, up);
      const turn = Math.atan2(-course.dot(normal), course.dot(along) * Math.sin(angle / 2));
      const tilt = MathUtils.clamp(turn, -0.55, 0.55) * Math.min(1, (cruise * angle) / 120000);
      this.offset = half * Math.sin(tilt);
    }
    const sine = MathUtils.clamp(this.offset / Math.max(half, 1e-8), -1, 1);
    const axis = normal.multiplyScalar(Math.sqrt(1 - sine * sine)).addScaledVector(mid, sine);
    const pole = axis.clone().multiplyScalar(this.offset);
    const startRadius = up.clone().sub(pole);
    const along = new Vector3().crossVectors(axis, startRadius);
    this.trackRadius = cruise * startRadius.length();
    const run = this.trackRadius * startRadius.angleTo(target.sub(pole));
    const descent = Math.min(90000, cruise * 0.7);
    // If terrain blocks a shallow final, round onto the local vertical above
    // the site. The quarter circle is tangent to the descent at its upper end.
    const lift = this.overhead ? 2200 : 0;
    const arrival = (remaining: number) => {
      const x = Math.max(0, lift - remaining);
      return (
        cruise +
        (final + lift - cruise) * taper(remaining, descent) +
        Math.sqrt(lift * lift - x * x) -
        lift
      );
    };
    // From space, descend on the near side and round onto the local horizon.
    // Keep a shallow entry for local departures and short, obstructed final legs.
    const radialEntry = previousArc
      ? previousArc.radialDistance !== null
      : initial >= cruise + ENTRY_BEND && run > descent + ENTRY_BEND;
    // Keep the entry fixed across replans. Blend only the tracking error
    // away from the ship, independently of the remaining descent.
    const entry = previousArc?.entry ?? {
      run,
      excess: radialEntry ? 0 : initial - arrival(run),
      join: Math.min(
        run,
        Math.max(
          Math.min(60000, cruise * 0.5),
          1.55 * cruise * Math.acos(Math.min(1, cruise / initial)),
        ),
      ),
    };
    this.entry = entry;
    const profile = (remaining: number) =>
      arrival(remaining) + entry.excess * taper(Math.max(0, entry.run - remaining), entry.join);
    const add = (remaining: number, radius: number) => {
      const distance = run - remaining;
      const theta = distance / this.trackRadius;
      this.points.push(
        this.center
          .clone()
          .addScaledVector(pole, radius)
          .addScaledVector(startRadius, radius * Math.cos(theta))
          .addScaledVector(along, radius * Math.sin(theta)),
      );
    };
    const levelRun = radialEntry
      ? this.addRadialEntry(initial - cruise, cruise, run, lift, add)
      : run;
    // The bend already absorbs the height error. Otherwise blend back onto
    // the profile over the next 16 km, including the last part of the pull-out.
    const error = levelRun < run ? 0 : initial - profile(run);
    const follow = (remaining: number) =>
      add(remaining, profile(remaining) + error * taper(run - remaining, Math.min(run, 16000)));
    const count = Math.min(
      AUTOPILOT_MAX_POINTS - this.points.length - (lift ? 3 : 0),
      Math.max(6, Math.ceil(run / 12000)),
    );
    if (run > lift) {
      for (let i = 1; i < count; i++) {
        const fraction = (1 - Math.cos((Math.PI * i) / count)) / 2;
        follow(levelRun - (levelRun - lift) * fraction);
      }
      if (lift) follow(lift);
    }
    if (lift) {
      const extent = Math.acos(1 - Math.min(1, run / lift));
      for (let i = 2; i > 0; i--) follow(lift * (1 - Math.cos((extent * i) / 3)));
    }
    this.points.push(goal);

    let previous = start;
    for (const [i, point] of this.points.entries()) {
      const span = new RouteSpan().fit(
        i ? (this.points[i - 2] ?? start) : null,
        this.points[i - 1] ?? start,
        point,
        this.points[i + 1] ?? null,
      );
      if (span.deviation > 0.001) {
        const radius = span.length ** 2 / (8 * span.deviation);
        const limit = turnSpeed(radius, ship);
        this.speedLimit = Math.min(
          this.speedLimit,
          safeSpeed(this.length * APPROACH_MARGIN, ship.brakingScale, limit),
        );
      }
      const steps = Math.min(12, Math.max(1, Math.ceil(Math.sqrt(span.deviation / 60))));
      const padding = span.deviation / (steps * steps);
      for (let j = 1; j <= steps; j++) {
        const sample = j === steps ? point : span.point(j / steps, new Vector3());
        if (!clear(previous, sample, padding)) return false;
        this.length += previous.distanceTo(sample);
        previous = sample;
      }
      this.spans.push(span);
    }
    return true;
  }

  private addRadialEntry(
    height: number,
    cruise: number,
    run: number,
    lift: number,
    add: (remaining: number, radius: number) => void,
  ) {
    const straight = Math.max(0, height - ENTRY_BEND);
    this.radialDistance = straight;
    if (!straight) this.speedLimit = SUBLIGHT_CONFIG.maxSpeed;
    if (height <= 500 || run <= ENTRY_BEND + lift) return run;
    // Two collinear samples keep the long inbound Hermite span straight.
    if (straight > 6000) add(run, cruise + ENTRY_BEND + 5000);
    if (straight > 100) add(run, cruise + ENTRY_BEND);
    // Parameterize the remaining quarter circle by measured altitude so
    // replanning during the radial leg cannot advance the turn early.
    const start = Math.asin(Math.max(0, 1 - height / ENTRY_BEND));
    const steps = Math.ceil(4 * (1 - (2 * start) / Math.PI));
    const levelRun = run - ENTRY_BEND * Math.cos(start);
    for (let i = 1; i <= steps; i++) {
      const t = start + (Math.PI / 2 - start) * (i / steps);
      add(levelRun + ENTRY_BEND * Math.cos(t), cruise + ENTRY_BEND * (1 - Math.sin(t)));
    }
    return levelRun;
  }

  bank(speed: number) {
    // Scale bank with normal acceleration, unwinding before berth alignment.
    const blend = Math.min(1, Math.max(0, (this.length - 8000) / 65000));
    const lateral = (-this.offset * speed * speed) / this.trackRadius;
    return (
      MathUtils.clamp(
        Math.atan(lateral / 12),
        -AUTOPILOT_HANDLING.bankLimit,
        AUTOPILOT_HANDLING.bankLimit,
      ) * blend
    );
  }

  steer(distance: number, speed: number, direction: Vector3) {
    let lead = distance + speed * FLIGHT_RESPONSE.translation;
    for (const span of this.spans) {
      if (lead <= span.length) return span.tangent(lead / Math.max(1, span.length), direction);
      lead -= span.length;
    }
    return this.spans.at(-1)?.tangent(1, direction);
  }
}
