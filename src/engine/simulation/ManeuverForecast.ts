import { MathUtils, Quaternion, Vector3 } from '@/engine/math/linear';
import { type PlanetaryEnvironment, SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import {
  COLLISION_IMMINENT_SECONDS,
  COLLISION_WARNING_SECONDS,
  type CollisionContact,
  type CollisionForecast,
} from './collisionForecast';
import { FLIGHT_STEP_CONFIG } from './config';
import type { FlightController } from './FlightController';
import { createFlightInput, type FlightInput } from './flightTypes';
import { ManeuverClearance, type ManeuverPoint, type PathClearance } from './maneuverClearance';

const PATH_STEP_SECONDS = 1 / 8;
const INTEGRATION_STEP_SECONDS = 1 / 32;
const RATE_WINDOW_SECONDS = 0.5;
const FULL_TURN_SECONDS = 0.8;
const MIN_COURSE_SPEED_SQUARED = 5 ** 2;
const MANEUVER_MARGIN_M = 8;

const turns = [
  { yaw: -1, strafe: -1 },
  { yaw: 1, strafe: 1 },
  { pitch: -1, lift: -1 },
  { pitch: 1, lift: 1 },
] as const;

function courseRate(before: Readonly<Vector3>, after: Readonly<Vector3>, seconds: number) {
  if (
    seconds <= 0 ||
    before.lengthSq() < MIN_COURSE_SPEED_SQUARED ||
    after.lengthSq() < MIN_COURSE_SPEED_SQUARED
  )
    return 0;
  return (before.angleTo(after) * MathUtils.RAD2DEG) / seconds;
}

export function maneuverPointAt(path: readonly ManeuverPoint[], seconds: number, out: Vector3) {
  for (let index = 1; index < path.length; index++) {
    const previous = path[index - 1];
    const next = path[index];
    if (previous && next && seconds <= next.seconds)
      return out.lerpVectors(
        previous.position,
        next.position,
        Math.max(0, (seconds - previous.seconds) / (next.seconds - previous.seconds)),
      );
  }
  const end = path.at(-1);
  return end ? out.copy(end.position) : out;
}

interface ManeuverPath extends PathClearance {
  readonly points: readonly ManeuverPoint[];
  readonly comparisonPoint: Readonly<Vector3> | null;
  readonly peakCourseRate: number;
}

export interface ManeuverPreview {
  readonly held: ManeuverPath;
  readonly best: ManeuverPath;
  readonly comparisonSeconds: number;
  readonly courseRate: number;
  readonly availableCourseRate: number;
  readonly action: 'brake' | 'climb' | null;
  readonly critical: boolean;
}

function comparePaths(a: ManeuverPath, b: ManeuverPath) {
  const impactA = a.obstruction?.seconds ?? Infinity;
  const impactB = b.obstruction?.seconds ?? Infinity;
  if (impactA !== impactB) return impactA - impactB;
  return a.clearance - b.clearance;
}

/** Local estimates using a detached copy of flight state. No commands or effects are emitted. */
export class ManeuverForecast {
  private readonly ship: FlightController;
  private readonly preview: FlightController;
  private readonly conditions = new SurfaceSample();
  private readonly position = new Vector3();
  private readonly orientation = new Quaternion();
  private readonly velocity = new Vector3();
  private readonly lastVelocity = new Vector3();
  private readonly recentVelocity = new Vector3();
  private readonly sampledVelocity = new Vector3();

  constructor(ship: FlightController) {
    this.ship = ship;
    this.preview = ship.createMotionPreview();
  }

  reset() {
    this.lastVelocity.set(0, 0, 0);
  }

  update(
    forecast: CollisionForecast,
    input: Readonly<FlightInput>,
    environment: PlanetaryEnvironment,
    contacts: readonly CollisionContact[],
    hullRadius: number,
    elapsed: number,
  ): ManeuverPreview | null {
    this.ship.copyVelocity(this.velocity);
    const actualCourseRate = courseRate(this.lastVelocity, this.velocity, elapsed);
    this.lastVelocity.copy(this.velocity);
    if (forecast.encounterSeconds === null || forecast.encounterSeconds > COLLISION_WARNING_SECONDS)
      return null;

    this.ship.copyTuningTo(this.preview);
    this.preview.landingClearance = this.ship.landingClearance;
    const state = this.ship.snapshot();
    const start = new Vector3().fromArray(state.position);
    const comparisonSeconds = Math.max(PATH_STEP_SECONDS, forecast.encounterSeconds);
    // Include the space beyond the original encounter when checking for another hazard.
    const horizon = Math.min(COLLISION_WARNING_SECONDS, Math.max(4, comparisonSeconds + 2));
    const field = new ManeuverClearance(environment, hullRadius, contacts, horizon);
    const cruise = createFlightInput();
    cruise.throttleAdjust =
      state.flightMode === 'travel' ? 0 : Math.max(0, input.throttleAdjust ?? input.throttle);

    const rollOut = (
      active: Readonly<FlightInput>,
      changeAt = horizon,
      followThrough = cruise,
      step = INTEGRATION_STEP_SECONDS,
    ): ManeuverPath => {
      this.preview.restore(state);
      this.position.copy(start);
      this.recentVelocity.copy(this.velocity);
      let peakCourseRate = 0;
      let seconds = 0;
      const points: ManeuverPoint[] = [];
      while (seconds < horizon) {
        // Refresh local gravity and atmospheric handling as the path moves through the field.
        if (points.length % 8 === 0)
          environment.sample(this.position, this.conditions, environment.world.time + seconds);
        points.push({
          position: seconds ? this.position.clone() : start,
          seconds,
          approach: this.conditions.body?.terrain
            ? this.preview.terrainApproach(this.conditions.normal)
            : undefined,
        });
        const next = Math.min(horizon, seconds + PATH_STEP_SECONDS);
        while (seconds < next - 1e-10) {
          const turning = seconds < changeAt - 1e-10;
          const dt = Math.min(step, next - seconds, turning ? changeAt - seconds : Infinity);
          this.preview.previewMotion(turning ? active : followThrough, dt, this.conditions);
          seconds += dt;
          if (seconds <= RATE_WINDOW_SECONDS) {
            this.preview.copyVelocity(this.sampledVelocity);
            peakCourseRate = Math.max(
              peakCourseRate,
              courseRate(this.recentVelocity, this.sampledVelocity, dt),
            );
            this.recentVelocity.copy(this.sampledVelocity);
          }
        }
        seconds = next;
        this.preview.copyTransform(this.position, this.orientation);
      }
      points.push({ position: this.position.clone(), seconds });
      const result = field.scan(points);
      const reachesComparison =
        !result.obstruction || result.obstruction.seconds >= comparisonSeconds;
      const comparisonPoint = reachesComparison
        ? maneuverPointAt(points, comparisonSeconds, new Vector3())
        : null;
      return { ...result, points, comparisonPoint, peakCourseRate };
    };

    const held = rollOut({ ...input, throttlePreset: null });
    let best = held;
    let availableCourseRate = held.peakCourseRate;
    const turnDuration = Math.min(comparisonSeconds, FULL_TURN_SECONDS);
    for (const turn of turns) {
      const path = rollOut({ ...cruise, ...turn }, turnDuration);
      availableCourseRate = Math.max(availableCourseRate, path.peakCourseRate);
      if (comparePaths(path, best) > 0) best = path;
    }
    const brakeInput = { ...createFlightInput(), throttleAdjust: -1 };
    const braking = rollOut(brakeInput);
    // Test the actual R command separately. Pitch plus lift is a different maneuver.
    const lift =
      forecast.hazard?.kind === 'terrain' &&
      forecast.warning?.recovery &&
      this.ship.fuelFraction > 0
        ? rollOut({ ...createFlightInput(), lift: 1 })
        : null;
    if (lift && comparePaths(lift, best) > 0) best = lift;
    // The best turn includes the held controls. Braking still counts if the gap is too small
    // for a brake suggestion, and a path that buys time keeps the normal warning active.
    const latestImpact = Math.max(
      forecast.warning?.seconds ?? Infinity,
      best.obstruction?.seconds ?? Infinity,
      braking.obstruction?.seconds ?? Infinity,
    );
    let critical = latestImpact <= COLLISION_IMMINENT_SECONDS;
    if (critical) {
      for (const turn of turns) {
        // At the last chance to evade, the coarser preview can overestimate
        // how quickly the fitted jets redirect a braking ship.
        const path = rollOut(
          { ...brakeInput, ...turn },
          turnDuration,
          brakeInput,
          FLIGHT_STEP_CONFIG.fixedStep,
        );
        availableCourseRate = Math.max(availableCourseRate, path.peakCourseRate);
        if (comparePaths(path, best) > 0) best = path;
      }
      critical =
        best.obstruction !== null && best.obstruction.seconds <= COLLISION_IMMINENT_SECONDS;
    }
    // A clear preview of the next few seconds can still end in a collision
    // further along the same line. Check the full stop before suggesting S.
    const hazard = forecast.hazard;
    const fixedObstacle =
      forecast.warning &&
      (hazard?.kind === 'terrain' || hazard?.kind === 'body'
        ? !environment.world.definition.bodies.find((body) => body.id === hazard.id)?.orbit
        : hazard?.kind === 'asteroid' &&
          contacts.some(
            (contact) => contact.id === hazard.id && contact.velocity.lengthSq() === 0,
          ));
    const recovery = forecast.warning?.recovery;
    const stopMargin = recovery
      ? recovery.distance - (recovery.stopDistance ?? Infinity)
      : fixedObstacle
        ? forecast.end.distanceTo(start) - this.ship.getTelemetry().brakingDistance
        : Infinity;
    const canBrake =
      this.ship.fuelFraction > 0 &&
      stopMargin >= MANEUVER_MARGIN_M &&
      !braking.obstruction &&
      braking.clearance >= MANEUVER_MARGIN_M &&
      (held.obstruction !== null || braking.clearance - held.clearance >= MANEUVER_MARGIN_M);
    const canClimb =
      lift &&
      !lift.obstruction &&
      (!canBrake || lift.clearance >= braking.clearance) &&
      lift.clearance + MANEUVER_MARGIN_M >= best.clearance &&
      lift.clearance >= MANEUVER_MARGIN_M &&
      (held.obstruction || lift.clearance - held.clearance >= MANEUVER_MARGIN_M);
    return {
      held,
      // Prefer a simple vertical escape when it clears as well as a compound turn.
      best: canClimb ? lift : best,
      comparisonSeconds,
      courseRate: actualCourseRate,
      availableCourseRate,
      critical,
      action: canClimb ? 'climb' : canBrake ? 'brake' : null,
    };
  }
}
