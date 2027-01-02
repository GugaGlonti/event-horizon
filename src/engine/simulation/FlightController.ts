import { MathUtils, Quaternion, Vector3 } from '@/engine/math/linear';
import { descentSpeedLimit } from '@/engine/planetary/approach';
import {
  PLANETARY_FLIGHT_CONFIG,
  type PlanetaryFlightConfig,
  SURFACE_FLIGHT_CONFIG,
} from '@/engine/planetary/config';
import { tangentFrame } from '@/engine/planetary/coordinates';
import {
  LaunchCurve,
  landingSurface,
  safeTouchdown,
  settlingBlend,
} from '@/engine/planetary/landing';
import { type PlanetaryEnvironment, SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import { createSurfaceState } from '@/engine/planetary/planetTypes';
import { terrainHeight } from '@/engine/planetary/terrain';
import {
  CONTINUOUS_DRIVE,
  FLIGHT_MODE_CONFIG,
  FLIGHT_RESPONSE,
  fuelBurnRate,
  MAX_SUBLIGHT_THROTTLE,
  MIN_FLIGHT_SPEED,
  responseBlend,
  SUBLIGHT_CONFIG,
  sublightBoostFraction,
  travelLimit,
} from './config';
import { continuousStop, driveRate } from './continuousDrive';
import type {
  FlightConfig,
  FlightInput,
  FlightManeuvering,
  FlightMode,
  FlightTelemetry,
  TravelMode,
} from './flightTypes';

const ORIENTATION_DRIFT_TOLERANCE = 1e-10;
const MIN_ARRIVAL_ORIENTATION_LENGTH_SQUARED = 0.001;
const VELOCITY_SETTLE_TOLERANCE = Math.sqrt(FLIGHT_RESPONSE.velocitySettleToleranceSquared);

// Only the matching pilot command can increase a rate. Guidance can still
// slow the ship for a turn while W is held, using the normal braking curve.
function pilotRate(input: Readonly<FlightInput> | undefined, direction: 1 | -1) {
  if (!input?.boost || input.reverse || input.brake) return 1;
  const command = input.throttlePreset === 'min' ? -1 : (input.throttleAdjust ?? 0);
  return command * direction > 0 ? CONTINUOUS_DRIVE.shiftMultiplier : 1;
}

function jetPower(input: Readonly<FlightInput>) {
  return Math.min(1, Math.hypot(input.strafe, input.lift));
}

function approach(current: number, target: number, amount: number) {
  return current + MathUtils.clamp(target - current, -amount, amount);
}

function angularRate(
  current: number,
  input: number,
  limit: number,
  acceleration: number,
  damping: number,
  dt: number,
) {
  if (Math.abs(input) <= FLIGHT_RESPONSE.steeringDeadzone) return current * Math.exp(-damping * dt);
  const target = MathUtils.clamp(input, -1, 1) * limit;
  const change = (target - current) * responseBlend(dt, FLIGHT_RESPONSE.steering);
  return current + MathUtils.clamp(change, -acceleration * dt, acceleration * dt);
}

/** No React, browser, rendering, global store, clock, or randomness dependency. */
export class FlightController {
  environment: PlanetaryEnvironment | null = null;
  readonly surface = createSurfaceState();
  travelMode: TravelMode = 'normal';
  flightMode: FlightMode = 'combat';
  flightLocked = false;
  impactSpeed = 0;
  landingClearance = true;
  private readonly surfaceSample = new SurfaceSample();
  private readonly motionStart = new Vector3();
  private config: FlightConfig;
  private planetary: Readonly<PlanetaryFlightConfig>;
  private readonly position = new Vector3();
  private readonly velocity = new Vector3();
  private readonly orientation = new Quaternion();
  private readonly angularVelocity = new Vector3();
  private readonly forward = new Vector3();
  private readonly lateral = new Vector3();
  private readonly normalInHull = new Vector3();
  private readonly translation = new Vector3();
  private readonly driveAcceleration = new Vector3();
  private readonly requestedAcceleration = new Vector3();
  private readonly rotationAxis = new Vector3();
  private readonly rotation = new Quaternion();
  private readonly landingTarget = new Quaternion();
  private readonly launch = new LaunchCurve();
  private throttle = 0;
  private fuel = 1;
  private lastFuelBurnRate = 0;
  private boosting = false;
  private assistance = true;
  private distance = 0;
  private selectedThrottle = 0;

  constructor(
    config: FlightConfig,
    planetaryConfig: Readonly<PlanetaryFlightConfig> = PLANETARY_FLIGHT_CONFIG,
  ) {
    this.config = config;
    this.planetary = planetaryConfig;
  }

  get travelMaxSpeed() {
    return travelLimit(this.config);
  }

  get orbitalSpeed() {
    return this.travelMaxSpeed * CONTINUOUS_DRIVE.orbitalFraction;
  }

  // Keep the existing throttle representation for engine power, fuel and effects.
  get throttleSpeed() {
    return this.travelMaxSpeed / MAX_SUBLIGHT_THROTTLE;
  }

  get brakingScale() {
    return this.config.travelBrakingScale ?? 1;
  }

  get accelerationScale() {
    return this.config.travelAccelerationScale ?? 1;
  }

  private steeringScale(speed: number) {
    return 0.18 + 1.12 / (1 + speed / CONTINUOUS_DRIVE.steeringFalloff);
  }

  private maneuverWeight(speed: number) {
    const jets = this.config.combatManeuvering;
    if (!jets || jets.strafeMaxSpeed <= 0) return 0;
    const t = MathUtils.clamp(
      (speed / jets.strafeMaxSpeed - 1) / (CONTINUOUS_DRIVE.maneuverFalloff - 1),
      0,
      1,
    );
    return 1 - t * t * (3 - 2 * t);
  }

  private strafeLimit(weight: number) {
    const jets = this.config.combatManeuvering ?? this.config;
    return this.config.strafeMaxSpeed + weight * (jets.strafeMaxSpeed - this.config.strafeMaxSpeed);
  }

  get strafeSpeed() {
    const speed = this.speed;
    return (
      this.strafeLimit(this.maneuverWeight(speed)) / (1 + speed / CONTINUOUS_DRIVE.strafeFalloff)
    );
  }

  get cruiseTurnBase() {
    return this.config.strafeAcceleration * this.brakingScale;
  }

  /** Fitted lateral acceleration in m/s². Jets already account for mass and agility. */
  turnAcceleration(speed: number) {
    const jets = this.config.combatManeuvering?.strafeAcceleration ?? 0;
    return Math.max(
      jets * CONTINUOUS_DRIVE.vectoring,
      this.cruiseTurnBase + CONTINUOUS_DRIVE.turnSlope * this.brakingScale * speed,
    );
  }

  get steeringRate() {
    return this.steeringRateAt(this.speed);
  }

  steeringRateAt(speed: number) {
    const [pitch, yaw] = this.config.maxAngularSpeed;
    return Math.min(pitch, yaw) * this.steeringScale(speed);
  }

  get planetaryConfig() {
    return this.planetary;
  }

  configure(config: FlightConfig, planetary = PLANETARY_FLIGHT_CONFIG) {
    const selectedSpeed = this.selectedThrottle * this.throttleSpeed;
    this.config = config;
    this.planetary = planetary;
    this.selectedThrottle =
      MathUtils.clamp(selectedSpeed, -config.reverseMaxSpeed, this.travelMaxSpeed) /
      this.throttleSpeed;
  }

  get landingClearanceMetres() {
    return this.config.groundFootprint?.[1] ?? SURFACE_FLIGHT_CONFIG.contactClearance;
  }

  terrainClearance(normal: Readonly<Vector3>) {
    const footprint = this.config.groundFootprint;
    if (!footprint || normal.lengthSq() < 0.5) return SURFACE_FLIGHT_CONFIG.contactClearance;
    this.normalInHull.copy(normal).applyQuaternion(this.rotation.copy(this.orientation).invert());
    const { x, y, z } = this.normalInHull;
    return Math.min(
      SURFACE_FLIGHT_CONFIG.contactClearance,
      Math.abs(y) * footprint[1] +
        (Math.abs(x) * footprint[0]) / 2 +
        (Math.abs(z) * footprint[2]) / 2,
    );
  }

  /** Snapshot the same support point and touchdown limits for all projected paths. */
  terrainApproach(normal: Readonly<Vector3>) {
    return {
      hull: this.terrainClearance(normal),
      up: new Vector3(0, 1, 0).applyQuaternion(this.orientation),
      config: this.planetaryConfig,
      cleared: this.landingClearance,
    };
  }

  get fuelFraction() {
    return this.fuel;
  }

  setFuel(fraction: number) {
    this.fuel = MathUtils.clamp(fraction, 0, 1);
    this.lastFuelBurnRate = 0;
  }

  get speed() {
    return this.velocity.length();
  }
  get enginePower() {
    return this.throttle;
  }
  get isBoosting() {
    return this.boosting;
  }

  private get longitudinalAcceleration() {
    const speed = this.speed;
    return speed > 0 ? this.driveAcceleration.dot(this.velocity) / speed : 0;
  }

  /** Fraction of available thrust adding speed, independent of drag and gravity. */
  get driveEffort() {
    if (this.flightLocked || this.fuel <= 0) return 0;
    const limit = driveRate(this.speed, false) * this.accelerationScale;
    return MathUtils.clamp(this.longitudinalAcceleration / limit, 0, 1);
  }

  /** Drive effort opposing motion, excluding gravity, drag and collision impulses. */
  get brakingEffort() {
    const speed = this.speed;
    if (speed === 0 || this.flightLocked || this.fuel <= 0) return 0;
    const limit =
      this.flightMode === 'travel' || this.brakingForCombat
        ? driveRate(speed, true) * this.brakingScale
        : this.config.brakeDeceleration;
    return MathUtils.clamp(-this.driveAcceleration.dot(this.velocity) / (speed * limit), 0, 1);
  }

  private get sublightSpeedLimit() {
    if (this.fuel <= 0) return MIN_FLIGHT_SPEED;
    return this.travelMaxSpeed;
  }

  get transit() {
    return this.travelMode === 'transit';
  }

  setFlightMode(mode: FlightMode) {
    if (mode !== this.flightMode) {
      const enginePower = this.throttle;
      this.flightMode = mode;
      this.forward.set(0, 0, -1).applyQuaternion(this.orientation);
      this.matchThrottle(this.velocity.dot(this.forward));
      this.throttle = enginePower;
      this.boosting = false;
    }
    this.assistance = true;
    if (this.travelMode !== 'surface') this.travelMode = mode === 'travel' ? 'transit' : 'normal';
  }

  private matchThrottle(forwardSpeed: number) {
    this.selectedThrottle =
      this.flightMode === 'travel'
        ? MathUtils.clamp(forwardSpeed / this.throttleSpeed, 0, MAX_SUBLIGHT_THROTTLE)
        : 0;
    this.throttle = this.fuel > 0 ? Math.min(1, this.selectedThrottle) : 0;
  }

  get throttleSetting() {
    return this.selectedThrottle;
  }

  clearThrottle() {
    this.selectedThrottle = 0;
  }

  get brakingForCombat() {
    return (
      this.flightMode === 'combat' &&
      this.speed > this.config.boostMaxSpeed + FLIGHT_MODE_CONFIG.combatEntrySpeedTolerance
    );
  }

  refuel() {
    this.fuel = 1;
    this.lastFuelBurnRate = 0;
  }

  get shieldsEnabled() {
    return !this.brakingForCombat;
  }

  get weaponsEnabled() {
    return this.shieldsEnabled && this.surface.phase === 'flying';
  }

  setAssistance(enabled: boolean) {
    this.assistance = enabled;
  }

  reset() {
    Object.assign(this.surface, createSurfaceState());
    this.travelMode = this.flightMode === 'travel' ? 'transit' : 'normal';
    this.flightLocked = false;
    this.position.set(0, 0, 0);
    this.velocity.set(0, 0, 0);
    this.driveAcceleration.set(0, 0, 0);
    this.orientation.identity();
    this.angularVelocity.set(0, 0, 0);
    this.throttle = 0;
    this.refuel();
    this.boosting = false;
    this.distance = 0;
    this.clearThrottle();
  }

  copyTransform(
    position: { set(x: number, y: number, z: number): unknown },
    orientation: { set(x: number, y: number, z: number, w: number): unknown },
  ) {
    position.set(this.position.x, this.position.y, this.position.z);
    orientation.set(this.orientation.x, this.orientation.y, this.orientation.z, this.orientation.w);
  }

  copyVelocity(out: Vector3) {
    return out.copy(this.velocity);
  }

  /** Body angular rate and world drive force per unit mass, excluding environmental forces. */
  copyManeuver(rate: Vector3, acceleration: Vector3, orientation: Quaternion) {
    orientation.copy(this.orientation);
    rate.copy(this.angularVelocity);
    acceleration.copy(this.driveAcceleration);
  }

  createMotionPreview() {
    return new FlightController(this.config, this.planetaryConfig);
  }

  copyTuningTo(preview: FlightController) {
    preview.configure(this.config, this.planetaryConfig);
  }

  /** Detached authoritative state for transport/debugging; never sampled at render frequency. */
  snapshot() {
    return {
      position: this.position.toArray(),
      velocity: this.velocity.toArray(),
      driveAcceleration: this.driveAcceleration.toArray(),
      orientation: this.orientation.toArray(),
      angularVelocity: this.angularVelocity.toArray(),
      throttle: this.throttle,
      fuel: this.fuel,
      boosting: this.boosting,
      assistance: this.assistance,
      flightMode: this.flightMode,
      selectedThrottle: this.selectedThrottle,
      distance: this.distance,
      surface: {
        ...this.surface,
        anchor: this.surface.anchor ? ([...this.surface.anchor] as [number, number, number]) : null,
      },
      travelMode: this.travelMode,
      flightLocked: this.flightLocked,
    };
  }

  restore(state: ReturnType<FlightController['snapshot']>) {
    this.position.fromArray(state.position);
    this.velocity.fromArray(state.velocity);
    this.driveAcceleration.fromArray(state.driveAcceleration);
    this.orientation.fromArray(state.orientation);
    if (Math.abs(this.orientation.lengthSq() - 1) > ORIENTATION_DRIFT_TOLERANCE)
      this.orientation.normalize();
    this.angularVelocity.fromArray(state.angularVelocity);
    this.throttle = state.throttle;
    this.fuel = state.fuel;
    this.lastFuelBurnRate = 0;
    this.boosting = state.boosting;
    this.assistance = state.assistance;
    this.flightMode = state.flightMode;
    this.selectedThrottle = state.flightMode === 'travel' ? state.selectedThrottle : 0;
    this.distance = state.distance;
    Object.assign(this.surface, state.surface);
    this.travelMode = state.travelMode;
    this.flightLocked = state.flightLocked;
  }

  /** Collision solver handoff; preserves fuel and orientation. */
  resolveMotion(position: Readonly<Vector3>, velocity: Readonly<Vector3>) {
    this.position.copy(position);
    this.velocity.copy(velocity);
  }

  /** Preserve fuel, assistance and distance, optionally retaining bounded forward cruise. */
  relocate(
    position: Readonly<Vector3>,
    orientation: Readonly<Quaternion>,
    forwardSpeed = MIN_FLIGHT_SPEED,
    flightMode = this.flightMode,
  ) {
    const maxSpeed = flightMode === 'travel' ? this.travelMaxSpeed : this.config.boostMaxSpeed;
    if (
      ![
        position.x,
        position.y,
        position.z,
        orientation.x,
        orientation.y,
        orientation.z,
        orientation.w,
      ].every(Number.isFinite) ||
      orientation.lengthSq() < MIN_ARRIVAL_ORIENTATION_LENGTH_SQUARED ||
      !Number.isFinite(forwardSpeed) ||
      forwardSpeed < MIN_FLIGHT_SPEED ||
      forwardSpeed > maxSpeed
    ) {
      throw new RangeError('Arrival pose must be finite with a nonzero quaternion.');
    }
    this.position.copy(position);
    this.orientation.copy(orientation).normalize();
    this.velocity.set(0, 0, -forwardSpeed).applyQuaternion(this.orientation);
    this.driveAcceleration.set(0, 0, 0);
    this.angularVelocity.set(0, 0, 0);
    this.flightMode = flightMode;
    this.matchThrottle(forwardSpeed);
    this.boosting = false;
    this.lastFuelBurnRate = 0;
    Object.assign(this.surface, createSurfaceState());
    this.travelMode = flightMode === 'travel' ? 'transit' : 'normal';
    this.flightLocked = false;
  }

  lockPose(
    position: Readonly<Vector3>,
    orientation: Readonly<Quaternion>,
    velocity?: Readonly<Vector3>,
    enginePower = 0,
  ) {
    this.flightLocked = true;
    this.clearThrottle();
    this.travelMode = 'normal';
    this.position.copy(position);
    this.orientation.copy(orientation);
    if (velocity) this.velocity.copy(velocity);
    else this.velocity.set(0, 0, 0);
    this.driveAcceleration.set(0, 0, 0);
    this.angularVelocity.set(0, 0, 0);
    this.throttle = Number.isFinite(enginePower) ? Math.max(0, Math.min(1, enginePower)) : 0;
    this.boosting = false;
    this.lastFuelBurnRate = 0;
  }

  /** A pad supplies its frame through its lease. Terrain retains a body-local anchor. */
  touchDown(bodyId: string | null, vertical: number, drift: number, alignment: number) {
    if (!this.landingClearance || !safeTouchdown(this.planetaryConfig, vertical, drift, alignment))
      return false;
    Object.assign(this.surface, createSurfaceState(), { phase: 'landing', bodyId });
    this.clearThrottle();
    return true;
  }

  releaseSurface() {
    Object.assign(this.surface, createSurfaceState());
    this.flightLocked = false;
  }

  requestTakeoff() {
    if (this.surface.phase !== 'landed') return false;
    this.surface.phase = 'taking-off';
    this.surface.timer = 0;
    return true;
  }

  private grounded(dt: number) {
    const sample = this.surfaceSample;
    if (!sample.body || !this.surface.anchor) return false;
    if (!['landing', 'landed', 'taking-off'].includes(this.surface.phase)) return false;
    this.travelMode = 'normal';
    sample.local.fromArray(this.surface.anchor);
    sample.up.copy(sample.local).applyQuaternion(sample.rotation);
    const settling = this.surface.phase === 'landing';
    if (this.surface.orientation) {
      const target = this.landingTarget
        .copy(sample.rotation)
        .multiply(this.rotation.fromArray(this.surface.orientation));
      if (settling) this.orientation.slerp(target, settlingBlend(this.surface.timer, dt));
      else this.orientation.copy(target);
    }
    // With a tilted hull one foot touches first. Lower the centre as the other
    // feet come down, keeping the support point on the moving terrain.
    const clearance = settling ? this.terrainClearance(sample.normal) : this.landingClearanceMetres;
    this.position
      .copy(sample.center)
      .addScaledVector(
        sample.up,
        sample.body.radius + terrainHeight(sample.body, sample.local) + clearance,
      );
    this.throttle = 0;
    this.driveAcceleration.set(0, 0, 0);
    this.boosting = false;
    this.angularVelocity.set(0, 0, 0);
    this.velocity.copy(sample.velocity);
    this.advanceLanding(dt, sample.up);
    return true;
  }

  /** Start from the current moving support pose. A corridor can constrain the launch
   * axis, release speed and duration, or hold the ship until the next segment clears. */
  advanceLanding(
    dt: number,
    axis: Vector3,
    corridor?: {
      length: number;
      seconds: number;
      endSpeed: number;
      angularVelocity: Vector3;
      clear: (next: Vector3) => boolean;
    },
  ) {
    const config = SURFACE_FLIGHT_CONFIG;
    const state = this.surface;
    if (state.phase === 'landed') return;
    if (state.phase === 'landing') {
      state.timer += dt;
      if (state.timer >= config.landingSettleSeconds) {
        state.phase = 'landed';
        state.timer = 0;
      }
      return;
    }
    if (state.phase !== 'taking-off') return;
    const length = corridor?.length ?? config.takeoffReleaseAltitude;
    const complete = this.launch.sample(state.timer + dt, length, corridor);
    const { distance, speed } = this.launch;
    const point = this.translation.copy(this.position).addScaledVector(axis, distance);
    if (corridor && !corridor.clear(point)) {
      // Hold at the last clear distance in the moving frame. Do not consume time.
      this.launch.sample(state.timer, length, corridor);
      const held = this.launch.distance;
      this.position.addScaledVector(axis, held);
      this.velocity.addScaledVector(
        this.lateral.crossVectors(corridor.angularVelocity, axis),
        held,
      );
      return;
    }
    state.timer += dt;
    this.position.copy(point);
    this.velocity.addScaledVector(axis, speed);
    if (corridor)
      this.velocity.addScaledVector(
        this.lateral.crossVectors(corridor.angularVelocity, axis),
        distance,
      );
    if (complete) this.releaseSurface();
  }

  step(input: Readonly<FlightInput>, dt: number, time?: number) {
    this.integrate(input, dt, this.environment ? this.surfaceSample : null, this.environment, time);
  }

  /** Advance a detached controller using sampled conditions. The caller sweeps the resulting path. */
  previewMotion(input: Readonly<FlightInput>, dt: number, conditions: SurfaceSample) {
    this.integrate(input, dt, conditions, null);
  }

  private integrate(
    input: Readonly<FlightInput>,
    dt: number,
    sample: SurfaceSample | null,
    field: PlanetaryEnvironment | null,
    time?: number,
  ) {
    if (!Number.isFinite(dt) || dt < 0)
      throw new RangeError('Flight dt must be finite and nonnegative.');
    if (dt === 0) return;
    this.lastFuelBurnRate = 0;
    this.impactSpeed = 0;
    if (this.flightLocked) return;
    if (sample) field?.sample(this.position, sample, time);
    if (field && this.grounded(dt)) return;
    const travel = this.flightMode === 'travel';
    const hasFuel = this.fuel > 0;
    const wasCoasting = this.travelMode === 'surface';
    const nearSurface = Boolean(
      sample?.body?.landable && sample.altitude < SURFACE_FLIGHT_CONFIG.liftMaxAltitude,
    );
    // Surface coasting is automatic handling inside either stabilized flight mode.
    if (
      input.guidedVelocity ||
      !nearSurface ||
      !hasFuel ||
      input.throttle > 0 ||
      input.throttleAdjust ||
      (travel && input.throttlePreset !== null) ||
      input.brake ||
      input.reverse
    ) {
      if (this.travelMode === 'surface') this.travelMode = 'normal';
    } else if (input.lift) this.travelMode = 'surface';
    if (this.travelMode !== 'surface') this.travelMode = travel ? 'transit' : 'normal';
    const surfaceTravel = this.travelMode === 'surface';
    if (surfaceTravel !== wasCoasting) this.driveAcceleration.set(0, 0, 0);
    const combatBrake = !travel && (input.throttleAdjust ?? 0) < 0;
    const brake = input.brake || combatBrake;
    // Unassisted gravity is not erased by the space controller's automatic engine braking.
    const fallingSpeed =
      sample?.body && !travel && sample.gravity > 0 && !this.assistance && !brake && !surfaceTravel
        ? this.velocity.dot(sample.up)
        : 0;
    if (sample && fallingSpeed) this.velocity.addScaledVector(sample.up, -fallingSpeed);
    this.motionStart.copy(this.position);
    const density = sample?.density ?? 0;
    let surfaceJetSpeed = MIN_FLIGHT_SPEED;
    if (surfaceTravel && sample) {
      surfaceJetSpeed = descentSpeedLimit(
        sample.altitude - this.terrainClearance(sample.normal),
        this.planetaryConfig,
      );
      if (!travel) surfaceJetSpeed = Math.min(surfaceJetSpeed, this.config.boostMaxSpeed);
    }
    const config = this.config;
    const previousSpeed = this.speed;
    const brakingForCombat = this.brakingForCombat;
    const maneuvering =
      !travel && !brakingForCombat && !surfaceTravel
        ? (config.combatManeuvering ?? config)
        : config;
    const weight = travel && !surfaceTravel ? this.maneuverWeight(previousSpeed) : 0;
    const jets = config.combatManeuvering ?? maneuvering;
    const damping = this.assistance
      ? maneuvering.assistedAngularDamping +
        weight * (jets.assistedAngularDamping - maneuvering.assistedAngularDamping)
      : config.unassistedAngularDamping;
    const acceleration = maneuvering.angularAcceleration;
    const sublight = (travel || brakingForCombat) && !surfaceTravel;
    const handlingSpeed =
      this.planetaryConfig.handlingSpeed *
      (sublight ? SUBLIGHT_CONFIG.atmosphericHandlingScale : 1);
    const handling = 1 / (1 + (density * previousSpeed) / handlingSpeed);
    const steering = sublight
      ? this.steeringScale(previousSpeed)
      : travel || brakingForCombat
        ? SURFACE_FLIGHT_CONFIG.cruiseSteeringScale
        : 1;
    const limit = maneuvering.maxAngularSpeed;
    this.angularVelocity.set(
      angularRate(
        this.angularVelocity.x,
        input.pitch,
        limit[0] * handling * steering,
        (acceleration[0] + weight * (jets.angularAcceleration[0] - acceleration[0])) * steering,
        damping,
        dt,
      ),
      angularRate(
        this.angularVelocity.y,
        -input.yaw,
        limit[1] * handling * steering,
        (acceleration[1] + weight * (jets.angularAcceleration[1] - acceleration[1])) * steering,
        damping,
        dt,
      ),
      angularRate(
        this.angularVelocity.z,
        -input.roll,
        limit[2] * handling * steering,
        (acceleration[2] + weight * (jets.angularAcceleration[2] - acceleration[2])) * steering,
        damping,
        dt,
      ),
    );
    const angularSpeed = this.angularVelocity.length();
    if (angularSpeed > 0) {
      this.rotationAxis.copy(this.angularVelocity).divideScalar(angularSpeed);
      this.rotation.setFromAxisAngle(this.rotationAxis, angularSpeed * dt);
      this.orientation.multiply(this.rotation).normalize();
    }
    if (surfaceTravel && sample) {
      this.clearThrottle();
      this.coastSurface(input, sample, surfaceJetSpeed, dt);
      this.finishMotion(field, dt, time);
      return;
    }

    this.forward.set(0, 0, -1).applyQuaternion(this.orientation);
    if (travel) {
      this.stepSublight(input, dt, weight);
      if (sample && density > 0) {
        this.lateral.copy(this.velocity).sub(sample.velocity).sub(sample.wind);
        const drag = CONTINUOUS_DRIVE.airResistance * density * this.lateral.length() * dt;
        this.velocity.addScaledVector(this.lateral, -drag / (1 + drag));
      }
    } else if (!hasFuel) {
      this.coastWithoutFuel(
        brakingForCombat
          ? FLIGHT_RESPONSE.sublightCoastBraking
          : FLIGHT_RESPONSE.combatCoastBraking,
        brakingForCombat ? FLIGHT_RESPONSE.sublightSpool : FLIGHT_RESPONSE.combatSpool,
        dt,
      );
    } else if (brakingForCombat) {
      this.updateEnginePower(0, FLIGHT_RESPONSE.sublightSpool, dt);
      this.boosting = false;
      this.translation.copy(this.velocity).multiplyScalar(config.maxSpeed / previousSpeed);
      this.followVelocity(
        driveRate(previousSpeed, true) * this.brakingScale,
        FLIGHT_RESPONSE.sublightVelocity,
        FLIGHT_RESPONSE.sublightSpool,
        dt,
      );
      this.velocity.clampLength(0, previousSpeed);
    } else this.stepCombat(input, maneuvering, combatBrake, dt);

    if (sample?.body) {
      if (fallingSpeed) this.velocity.addScaledVector(sample.up, fallingSpeed);
      this.applyGravity(sample, dt);
    }
    this.finishMotion(field, dt, time);
  }

  private stepCombat(
    input: Readonly<FlightInput>,
    maneuvering: FlightManeuvering,
    combatBrake: boolean,
    dt: number,
  ) {
    const config = this.config;
    const response = FLIGHT_RESPONSE.combatVelocity;
    const spool = FLIGHT_RESPONSE.combatSpool;
    const brake = input.brake || combatBrake;
    const throttleTarget = brake
      ? 0
      : MathUtils.clamp(input.throttleAdjust ?? input.throttle, 0, 1);
    this.boosting = input.boost && throttleTarget > 0;
    const speed = this.speed;
    const forwardSpeed = this.velocity.dot(this.forward);
    const reversing =
      (input.reverse || combatBrake) &&
      throttleTarget === 0 &&
      (brake || this.throttle === 0) &&
      (forwardSpeed < 0 || speed <= config.brakeDeceleration * dt);
    const braking = brake && !reversing;
    const translating = input.strafe !== 0 || input.lift !== 0 || reversing;
    const speedLimit = this.boosting ? config.boostMaxSpeed : config.maxSpeed;
    const deceleration = speed > speedLimit ? config.boostDeceleration : config.deceleration;
    const forwardTarget = reversing ? -config.reverseMaxSpeed : throttleTarget * speedLimit;
    const forwardPower =
      forwardSpeed > forwardTarget + VELOCITY_SETTLE_TOLERANCE ? 0 : throttleTarget;
    const translationPower = braking ? 0 : Math.max(jetPower(input), Number(reversing));
    const burn = fuelBurnRate(
      'combat',
      forwardPower,
      translationPower,
      Number(this.boosting),
      forwardSpeed,
    );
    const poweredDt = this.poweredTime(burn, dt);
    this.updateEnginePower(throttleTarget, spool, poweredDt);

    this.lateral.copy(this.velocity).addScaledVector(this.forward, -forwardSpeed);
    if (this.assistance && !translating) {
      this.velocity.addScaledVector(this.lateral, Math.expm1(-maneuvering.lateralDamping * dt));
    }
    if (braking || (!translating && throttleTarget === 0)) {
      this.translation.set(0, 0, 0);
      this.followVelocity(braking ? config.brakeDeceleration : deceleration, response, spool, dt);
      this.velocity.clampLength(0, speed);
      return;
    }

    if (!this.assistance && !translating) this.translation.copy(this.lateral);
    else
      this.translation
        .set(input.strafe, input.lift, 0)
        .clampLength(0, 1)
        .multiplyScalar(maneuvering.strafeMaxSpeed)
        .applyQuaternion(this.orientation);
    this.translation
      .addScaledVector(this.forward, forwardTarget)
      .clampLength(0, speedLimit)
      .sub(this.velocity);

    const forwardError = this.translation.dot(this.forward);
    const acceleration = this.boosting ? config.boostAcceleration : config.acceleration;
    const forwardRate = reversing
      ? maneuvering.strafeAcceleration
      : forwardError < 0 || throttleTarget === 0
        ? deceleration
        : acceleration;
    const forwardResponse = reversing ? FLIGHT_RESPONSE.translation : response;
    this.requestedAcceleration
      .copy(this.translation)
      .addScaledVector(this.forward, -forwardError)
      .multiplyScalar(1 / FLIGHT_RESPONSE.translation)
      .clampLength(0, maneuvering.strafeAcceleration)
      .addScaledVector(
        this.forward,
        MathUtils.clamp(forwardError / forwardResponse, -forwardRate, forwardRate),
      );
    this.applyDrive(poweredDt, spool);
    this.velocity.clampLength(MIN_FLIGHT_SPEED, Math.max(speed, speedLimit));
    if (poweredDt < dt)
      this.coastWithoutFuel(FLIGHT_RESPONSE.combatCoastBraking, spool, dt - poweredDt);
  }

  private stepSublight(input: Readonly<FlightInput>, dt: number, weight: number) {
    const speed = this.speed;
    const guidance = input.guidedVelocity;
    const forwardSpeed = this.velocity.dot(this.forward);
    const adjustment = input.throttleAdjust ?? 0;
    // A turn can put the velocity behind the nose. Only a deliberate reverse
    // command may start a negative setting. W can still ease out of reverse.
    const reverse = !guidance && (this.selectedThrottle < 0 || (adjustment < 0 && input.reverse));
    const accelerating =
      !guidance && adjustment !== 0 && !input.brake && input.throttlePreset !== 'min';
    // Scale both the requested velocity lead and the available thrust.
    const scale = this.accelerationScale * pilotRate(input, 1);
    const response = CONTINUOUS_DRIVE.response;
    if (input.brake || input.throttlePreset === 'min') this.clearThrottle();
    else if (accelerating) {
      // Only ask for enough lead to deliver this tick's thrust. Capture the achieved
      // speed below so releasing a key can never queue seconds of unwanted thrust.
      const lead = driveRate(speed, false) * scale * response;
      const target =
        adjustment > 0
          ? Math.min(this.travelMaxSpeed, Math.max(0, forwardSpeed + lead))
          : input.reverse
            ? Math.max(-this.config.reverseMaxSpeed, forwardSpeed - lead)
            : 0;
      this.selectedThrottle = target / this.throttleSpeed;
    }
    if (this.fuel <= 0) {
      this.coastWithoutFuel(
        FLIGHT_RESPONSE.sublightCoastBraking,
        FLIGHT_RESPONSE.sublightSpool,
        dt,
      );
      return;
    }
    const demand = guidance
      ? Math.min(
          MAX_SUBLIGHT_THROTTLE,
          this.translation.copy(guidance).length() / this.throttleSpeed,
        )
      : this.selectedThrottle;
    const boost = sublightBoostFraction(demand);
    this.boosting = false;
    const limit = this.sublightSpeedLimit;
    const throttle = Math.min(1, Math.abs(demand));
    const setSpeed = Math.min(demand * this.throttleSpeed, limit);
    const forwardPower =
      Math.abs(forwardSpeed) > Math.abs(setSpeed) + VELOCITY_SETTLE_TOLERANCE ? 0 : throttle;
    const translationScale = 1 / (1 + speed / CONTINUOUS_DRIVE.strafeFalloff);
    const translationPower = input.brake ? 0 : jetPower(input) * translationScale;
    const burn = fuelBurnRate(
      'travel',
      forwardPower,
      translationPower,
      boost,
      forwardSpeed,
      this.travelMaxSpeed,
    );
    const poweredDt = this.poweredTime(burn, dt);
    this.updateEnginePower(throttle, FLIGHT_RESPONSE.sublightSpool, poweredDt);
    if (!guidance)
      this.translation
        .set(input.brake ? 0 : input.strafe, input.brake ? 0 : input.lift, 0)
        .clampLength(0, 1)
        .multiplyScalar(this.strafeLimit(weight) * translationScale)
        .applyQuaternion(this.orientation)
        .addScaledVector(this.forward, setSpeed)
        .clampLength(0, limit);
    else this.translation.clampLength(0, limit);
    const targetSpeed = this.translation.length();
    const brakes = this.brakingScale;
    const braking =
      speed > targetSpeed ||
      (guidance ? this.velocity.dot(this.translation) < 0 : forwardSpeed * setSpeed < 0);
    let rate = driveRate(speed, braking) * (braking ? brakes * pilotRate(input, -1) : scale);
    if (braking && speed > 0) {
      // Cut positive longitudinal thrust immediately when braking, preserving steering.
      const thrust = this.driveAcceleration.dot(this.velocity) / speed;
      if (thrust > 0) this.driveAcceleration.addScaledVector(this.velocity, -thrust / speed);
    }
    let spool: number = CONTINUOUS_DRIVE.spool;
    this.translation.sub(this.velocity);
    this.requestedAcceleration.copy(this.translation).multiplyScalar(1 / response);
    const correction = this.translation.length();
    if (correction > 0) {
      // Use the hull axes for a strafe, even from rest. Blend toward the
      // velocity frame for fast passes, where the nose can turn before the ship.
      const along = speed > 0 ? this.translation.dot(this.velocity) / speed : 0;
      const axial = this.translation.dot(this.forward);
      const side = Math.max(0, 1 - (axial / correction) ** 2);
      const cross = speed > 0 ? Math.max(0, 1 - (along / correction) ** 2) : 0;
      const lateralShare = cross + weight * (side - cross);
      this.lateral.copy(this.translation).addScaledVector(this.forward, -axial);
      this.requestedAcceleration.addScaledVector(
        this.lateral,
        weight * (1 / CONTINUOUS_DRIVE.lateralResponse - 1 / response),
      );
      if (speed > 0 && weight < 1) {
        this.lateral.copy(this.translation).addScaledVector(this.velocity, -along / speed);
        this.requestedAcceleration.addScaledVector(
          this.lateral,
          (1 - weight) * (1 / FLIGHT_RESPONSE.translation - 1 / response),
        );
      }
      rate += (this.turnAcceleration(speed) - rate) * lateralShare;
      spool += (FLIGHT_RESPONSE.steering - spool) * lateralShare;
    }
    this.requestedAcceleration.clampLength(0, rate);
    this.applyDrive(poweredDt, spool);
    this.velocity.clampLength(MIN_FLIGHT_SPEED, Math.max(speed, targetSpeed));
    // Keep an immediate manual handoff at the achieved forward speed, even when
    // the planner has a much faster cruise limit queued beyond the next turn.
    if (accelerating || (guidance && input.throttlePreset !== 'min')) {
      this.selectedThrottle =
        MathUtils.clamp(
          this.velocity.dot(this.forward),
          reverse ? -this.config.reverseMaxSpeed : 0,
          this.travelMaxSpeed,
        ) / this.throttleSpeed;
    }
    if (poweredDt < dt)
      this.coastWithoutFuel(
        FLIGHT_RESPONSE.sublightCoastBraking,
        FLIGHT_RESPONSE.sublightSpool,
        dt - poweredDt,
      );
  }

  private poweredTime(burn: number, dt: number) {
    const cost = burn * dt;
    if (cost <= this.fuel) {
      this.fuel -= cost;
      this.lastFuelBurnRate = burn;
      return dt;
    }
    // Spend the final fuel on part of the tick and coast for the rest.
    const duration = this.fuel / burn;
    this.lastFuelBurnRate = this.fuel / dt;
    this.fuel = 0;
    return duration;
  }

  private updateEnginePower(target: number, spool: number, dt: number) {
    this.throttle += (target - this.throttle) * responseBlend(dt, spool);
    if (Math.abs(target - this.throttle) < FLIGHT_RESPONSE.throttleSettleTolerance)
      this.throttle = target;
  }

  private followVelocity(rate: number, response: number, spool: number, dt: number) {
    this.translation.sub(this.velocity);
    this.requestedAcceleration
      .copy(this.translation)
      .multiplyScalar(1 / response)
      .clampLength(0, rate);
    this.applyDrive(dt, spool);
  }

  private applyDrive(dt: number, spool: number) {
    this.driveAcceleration.lerp(this.requestedAcceleration, responseBlend(dt, spool));
    const errorSquared = this.translation.lengthSq();
    if (
      errorSquared < FLIGHT_RESPONSE.velocitySettleToleranceSquared ||
      this.driveAcceleration.dot(this.translation) * dt >= errorSquared
    ) {
      this.velocity.add(this.translation);
      this.driveAcceleration.set(0, 0, 0);
    } else this.velocity.addScaledVector(this.driveAcceleration, dt);
  }

  private coastWithoutFuel(rate: number, spool: number, dt: number) {
    this.boosting = false;
    this.updateEnginePower(0, spool, dt);
    const speed = this.speed;
    if (speed > 0) {
      // Only carry forward braking already acting along the coasting direction.
      const braking = MathUtils.clamp(this.driveAcceleration.dot(this.velocity) / speed, -rate, 0);
      this.driveAcceleration.copy(this.velocity).multiplyScalar(braking / speed);
    } else this.driveAcceleration.set(0, 0, 0);
    this.translation.set(0, 0, 0);
    this.followVelocity(rate, FLIGHT_RESPONSE.sublightVelocity, spool, dt);
  }

  private applyGravity(sample: SurfaceSample, dt: number) {
    const compensation = this.assistance ? this.planetaryConfig.gravityCompensation : 0;
    this.velocity.addScaledVector(sample.acceleration, (1 - compensation) * dt);
  }

  /** Planet-relative coasting retains radial momentum; stabilization only damps tangent drift. */
  private coastSurface(
    input: Readonly<FlightInput>,
    sample: SurfaceSample,
    limit: number,
    dt: number,
  ) {
    this.throttle = 0;
    this.boosting = false;
    const poweredDt = this.poweredTime(fuelBurnRate(this.flightMode, 0, jetPower(input)), dt);
    this.requestedAcceleration.set(0, 0, 0);
    this.lateral.copy(this.velocity).sub(sample.velocity);
    const radial = this.lateral.dot(sample.up);
    this.lateral.addScaledVector(sample.up, -radial);
    if (input.strafe) {
      this.requestedAcceleration
        .set(input.strafe * this.config.strafeMaxSpeed, 0, 0)
        .applyQuaternion(this.orientation)
        .sub(this.lateral)
        .multiplyScalar(1 / FLIGHT_RESPONSE.translation)
        .clampLength(0, this.config.strafeAcceleration);
    } else if (this.assistance) {
      this.velocity.addScaledVector(this.lateral, Math.expm1(-this.config.lateralDamping * dt));
    }
    // The descent flare must never reduce the pilot's ability to climb away.
    const climbLimit = Math.max(limit, this.planetaryConfig.touchdownDescentSpeed);
    if (input.lift)
      this.requestedAcceleration.addScaledVector(
        sample.up,
        MathUtils.clamp(
          (input.lift * (input.lift > 0 ? climbLimit : limit) - radial) /
            FLIGHT_RESPONSE.translation,
          -this.planetaryConfig.descentAcceleration,
          this.planetaryConfig.descentAcceleration,
        ),
      );
    this.driveAcceleration.lerp(
      this.requestedAcceleration,
      responseBlend(poweredDt, FLIGHT_RESPONSE.combatSpool),
    );
    this.velocity.addScaledVector(this.driveAcceleration, poweredDt);
    this.applyGravity(sample, dt);
    this.applySurfaceDrag(this.velocity, sample, dt);
    const current = this.velocity.dot(sample.up) - sample.velocity.dot(sample.up);
    const governed = approach(
      current,
      MathUtils.clamp(current, -limit, climbLimit),
      this.planetaryConfig.descentBraking * dt,
    );
    this.velocity.addScaledVector(sample.up, governed - current);
    this.lateral.copy(this.velocity).sub(sample.velocity).addScaledVector(sample.up, -governed);
    const ground = this.lateral.length();
    const groundLimit = this.config.maxSpeed;
    if (ground > groundLimit)
      this.velocity.addScaledVector(
        this.lateral,
        -Math.min(ground - groundLimit, this.config.boostDeceleration * dt) / ground,
      );
  }

  /** One air-relative impulse, shared with the pad controller while it owns motion. */
  applySurfaceDrag(velocity: Vector3, sample: SurfaceSample, dt: number) {
    this.lateral.copy(velocity).sub(sample.velocity).sub(sample.wind);
    velocity.addScaledVector(
      this.lateral,
      Math.expm1(-sample.density * this.planetaryConfig.drag * dt),
    );
  }

  private finishMotion(field: PlanetaryEnvironment | null, dt: number, time?: number) {
    this.position.addScaledVector(this.velocity, dt);
    if (field) {
      const sample = this.surfaceSample;
      const surface = SURFACE_FLIGHT_CONFIG;
      const hit = field.trace(
        this.motionStart,
        this.position,
        this.terrainClearance(sample.normal),
        time,
      );
      if (hit !== null) {
        this.position.lerpVectors(this.motionStart, this.position, hit);
        field.sample(this.position, sample, time);
        this.lateral.copy(this.velocity).sub(sample.velocity);
        const vertical = this.lateral.dot(sample.normal);
        const horizontal = this.lateral.clone().addScaledVector(sample.normal, -vertical).length();
        const up = new Vector3(0, 1, 0).applyQuaternion(this.orientation);
        const safe = landingSurface(
          sample.body?.landable,
          sample.liquid,
          sample.up.dot(sample.normal),
        );
        if (
          safe &&
          this.touchDown(sample.body?.id ?? null, vertical, horizontal, up.dot(sample.normal))
        ) {
          this.surface.anchor = sample.local.toArray();
          const target = tangentFrame(sample.normal);
          // Preserve heading as the hull settles onto the local tangent.
          const forward = new Vector3(0, 0, -1)
            .applyQuaternion(this.orientation)
            .applyQuaternion(target.clone().invert());
          tangentFrame(sample.normal, Math.atan2(-forward.x, -forward.z), target);
          this.surface.orientation = sample.rotation.clone().invert().multiply(target).toArray();
          this.grounded(0);
        } else {
          const impact = Math.abs(vertical);
          this.impactSpeed =
            impact > surface.impactSpeedThreshold
              ? Math.max(surface.minimumReportedImpactSpeed, impact)
              : 0;
          if (vertical < 0)
            this.velocity.addScaledVector(
              sample.normal,
              -vertical * (1 + surface.surfaceRestitution),
            );
          this.position.addScaledVector(sample.normal, surface.contactSeparation);
        }
      } else {
        this.surface.bodyId = sample.body?.id ?? null;
        this.surface.phase = 'flying';
      }
    }
    this.distance += this.speed * dt;
  }

  /** Same fitted braking curve for inertial instruments and surface-relative forecasts. */
  estimateStop(speed: number, input?: Readonly<FlightInput>) {
    return this.flightMode === 'travel'
      ? continuousStop(
          speed,
          this.brakingScale * pilotRate(input, -1),
          this.longitudinalAcceleration,
        )
      : {
          seconds: speed / this.config.brakeDeceleration,
          distance: speed ** 2 / (2 * this.config.brakeDeceleration),
        };
  }

  getTelemetry(input?: Readonly<FlightInput>): FlightTelemetry {
    this.forward.set(0, 0, -1).applyQuaternion(this.orientation);
    const acceleration = this.flightMode === 'travel' ? this.longitudinalAcceleration : 0;
    const stop = this.estimateStop(this.speed, input);
    return {
      speed: this.speed,
      throttle: this.throttle,
      fuel: this.fuel,
      fuelBurnRate: this.lastFuelBurnRate,
      boostReady: this.flightMode === 'combat' && this.fuel > 0 && !this.brakingForCombat,
      boosting: this.boosting,
      assistance: this.assistance,
      distance: this.distance,
      heading: (Math.atan2(this.forward.x, -this.forward.z) * MathUtils.RAD2DEG + 360) % 360,
      pitch: Math.asin(MathUtils.clamp(this.forward.y, -1, 1)) * MathUtils.RAD2DEG,
      selectedThrottle: this.selectedThrottle,
      sublightLimit: this.sublightSpeedLimit,
      brakingForCombat: this.brakingForCombat,
      combatActive: this.shieldsEnabled,
      brakingDistance: stop.distance,
      ...(this.flightMode === 'travel' && {
        continuousDrive: {
          stopSeconds: stop.seconds,
          acceleration,
          reversing: this.velocity.dot(this.forward) < -0.05,
        },
      }),
    };
  }
}
