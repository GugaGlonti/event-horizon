import { Vector3, type VectorLike } from '@/engine/math/linear';
import { PLAN_INTERVAL } from '@/engine/navigation/autopilotRoute';
import { AUTOPILOT_MAX_POINTS } from '@/engine/navigation/autopilotTurns';
import { RouteSpan } from '@/engine/navigation/planetaryArc';
import type { Position3 } from '@/engine/world/worldTypes';

const SUBDIVISIONS = 12;
const MAX_SAMPLES = AUTOPILOT_MAX_POINTS * SUBDIVISIONS;
// A transition can retain every bend from both polylines.
export const MAX_ROUTE_SEGMENTS = 2 * MAX_SAMPLES;

class RouteSamples {
  route: readonly Position3[] = [];
  curved = false;
  private readonly current = new Vector3();
  private readonly direction = new Vector3();
  private readonly offset = new Vector3();
  private readonly fractions = new Float64Array(MAX_SAMPLES + 1);
  private readonly knots = Array.from({ length: AUTOPILOT_MAX_POINTS + 1 }, () => new Vector3());
  private readonly span = new RouteSpan();
  readonly points = Array.from({ length: MAX_SAMPLES + 1 }, () => new Vector3());

  matches(route: readonly Position3[], curved: boolean) {
    if (this.curved !== curved || this.route.length !== route.length) return false;
    if (this.route === route) return true;
    // Network snapshots may repeat a plan in fresh arrays.
    for (let i = 0; i < route.length; i++) {
      const a = this.route[i],
        b = route[i];
      if (!a || !b || a[0] !== b[0] || a[1] !== b[1] || a[2] !== b[2]) return false;
    }
    return true;
  }

  sample(ship: VectorLike, origin: VectorLike, reach: number) {
    const { knots, points, span, route, curved, offset, direction } = this;
    // Both plans start at the live ship. It may have passed several knots of
    // the older plan by the time the transition finishes.
    let start = 0;
    while (start + 1 < route.length) {
      const current = route[start],
        next = route[start + 1];
      if (!current || !next) break;
      offset.copy(ship).add(origin).sub(this.current.fromArray(current));
      if (offset.lengthSq() > reach * reach) break;
      direction.fromArray(next).sub(this.current);
      if (offset.dot(direction) < 0) break;
      start++;
    }
    knots[0]?.copy(ship);
    points[0]?.copy(ship);
    const count = route.length - start;
    for (let i = 1; i <= count; i++) {
      const point = route[start + i - 1];
      if (point) knots[i]?.fromArray(point).sub(origin);
    }
    let used = 0;
    for (let i = 0; i < count; i++) {
      const from = knots[i],
        to = knots[i + 1];
      if (!from || !to) continue;
      if (curved) {
        span.fit(knots[i - 1] ?? null, from, to, i + 2 <= count ? (knots[i + 2] ?? null) : null);
        for (let j = 1; j < SUBDIVISIONS; j++) {
          const sample = points[++used];
          // The nearest metres occupy more pixels than the distant cruise.
          const t = j / SUBDIVISIONS;
          if (sample) span.point(i === 0 ? t * t : t, sample);
        }
      }
      points[++used]?.copy(to);
    }
    return used;
  }

  measure(count: number) {
    let length = 0;
    for (let i = 1; i <= count; i++) {
      const a = this.points[i - 1],
        b = this.points[i];
      if (a && b) length += a.distanceTo(b);
      this.fractions[i] = length;
    }
    for (let i = 1; i <= count; i++)
      this.fractions[i] = length ? (this.fractions[i] ?? 0) / length : i / count;
  }

  fraction(i: number) {
    return this.fractions[i] ?? 1;
  }

  at(i: number, fraction: number, out: Vector3) {
    const a = this.points[i - 1],
      b = this.points[i];
    const start = this.fraction(i - 1),
      end = this.fraction(i);
    if (a && b) out.lerpVectors(a, b, end > start ? (fraction - start) / (end - start) : 1);
    return out;
  }
}

/** Blend successive plans in presentation only. Sample both in the current
 * render origin so a grid crossing never becomes part of the animation. */
export class RouteLine {
  private previous = new RouteSamples();
  private target = new RouteSamples();
  private readonly blended = Array.from({ length: MAX_ROUTE_SEGMENTS + 1 }, () => new Vector3());
  private readonly samplePoint = new Vector3();
  private revision: number | null = null;
  private elapsed = PLAN_INTERVAL;
  points = this.target.points;

  reset() {
    this.revision = null;
  }

  sample(
    route: readonly Position3[],
    revision: number,
    ship: VectorLike,
    origin: VectorLike,
    curved: boolean,
    speed: number,
    delta: number,
  ) {
    if (!route.length) {
      this.reset();
      return 0;
    }
    const blending = this.elapsed < PLAN_INTERVAL;
    if (blending) this.elapsed += delta;
    if (this.revision !== revision || delta >= PLAN_INTERVAL) {
      this.revision = revision;
      this.elapsed = PLAN_INTERVAL;
      this.target.route = route;
      this.target.curved = curved;
    } else if (this.elapsed >= PLAN_INTERVAL && !this.target.matches(route, curved)) {
      // Finish the in-flight blend first if snapshots arrive slightly early.
      const spare = this.previous;
      this.previous = this.target;
      this.target = spare;
      this.target.route = route;
      this.target.curved = curved;
      // Carry fractional frames across consecutive updates at non-integral frame rates.
      this.elapsed = blending ? this.elapsed - PLAN_INTERVAL : 0;
    }

    const reach = speed * PLAN_INTERVAL * 3;
    const count = this.target.sample(ship, origin, reach);
    if (this.elapsed >= PLAN_INTERVAL) {
      this.points = this.target.points;
      return count;
    }

    const oldCount = this.previous.sample(ship, origin, reach);
    const t = this.elapsed / PLAN_INTERVAL;
    this.points = this.blended;
    this.points[0]?.copy(ship);
    // Merge the two sets of distances. Matching by array index would move a
    // bend whenever a replan adds or removes a waypoint.
    this.previous.measure(oldCount);
    this.target.measure(count);
    let a = 1,
      b = 1,
      used = 0;
    while (a <= oldCount && b <= count) {
      const left = this.previous.fraction(a),
        right = this.target.fraction(b);
      const fraction = Math.min(left, right);
      const point = this.points[++used];
      if (point)
        this.previous.at(a, fraction, point).lerp(this.target.at(b, fraction, this.samplePoint), t);
      if (left <= right) a++;
      if (right <= left) b++;
    }
    return used;
  }
}
