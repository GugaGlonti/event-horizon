import { MathUtils, Quaternion, Vector3, type Vector3Like } from 'three';
import { type EngineAppearance, exhaustSpeedFactor, visualEnginePower } from './shipEffects';
import type { EngineMount } from './spacecraftLighting';

export const TRAIL_LIFETIME = 3;
const sampleInterval = 1 / 24;
const trailSampleSpacing = 36;
const trailRange = 5_000;
const maxSegmentsPerSample = Math.ceil(trailRange / trailSampleSpacing);
const nozzleOffset = 0.35;
const driftDuration = 0.1;
const historyLimit = 12_288;
const tipLimit = 42 * 6;
// Each endpoint packs position, launch offset, velocity, local air velocity, time and density.
const pointSize = 14;
const metadata = pointSize * 2;
// Segment metadata stores radius, power, lifetime, tint, insertion time, phase, span and opacity.
const valuesPerSegment = metadata + 8;
const phasePerMetre = 0.21;

interface TrailAir {
  density: number;
  airVelocity: Vector3Like;
}

function createExhaustPoint() {
  return {
    position: new Vector3(),
    drift: new Vector3(),
    velocity: new Vector3(),
    air: new Vector3(),
    time: 0,
    density: 0,
  };
}

type ExhaustPoint = ReturnType<typeof createExhaustPoint>;

/** Integrate drag analytically so pauses and varying frame rates leave the same path. */
function advect(out: Vector3, point: ExhaustPoint, elapsed: number) {
  const remaining = Math.max(0, 1 - elapsed / driftDuration);
  const drag = point.density * 3.5;
  const carry = drag > 0 ? -Math.expm1(-drag * elapsed) / drag : elapsed;
  return out
    .copy(point.position)
    .addScaledVector(point.drift, 1 - remaining ** 3)
    .addScaledVector(point.velocity, carry)
    .addScaledVector(point.air, elapsed - carry);
}

/** One scene-wide particle pool. Positions stay in logical metres until uploaded. */
export class EngineTrail {
  readonly starts = new Float32Array((historyLimit + tipLimit) * 4);
  readonly ends = new Float32Array(this.starts.length);
  readonly flow = new Float32Array(this.starts.length);
  readonly tints = new Float32Array(historyLimit + tipLimit);
  readonly airVelocity = new Vector3();
  density = 0;
  // The spare slot lets a live nozzle tip use the same path without entering the ring.
  private readonly history = new Float64Array((historyLimit + 1) * valuesPerSegment);
  private readonly origin = new Vector3();
  private readonly start = new Vector3();
  private readonly end = new Vector3();
  private readonly point = createExhaustPoint();
  private next = 0;
  private retained = 0;
  private visible = 0;
  private world: object | null = null;
  private resetVersion = -1;
  generation = 0;
  time = 0;
  enabled = false;

  normalSpeed: number;
  maxSpeed: number;

  constructor(normalSpeed: number, maxSpeed: number) {
    this.normalSpeed = normalSpeed;
    this.maxSpeed = maxSpeed;
  }

  beginFrame(
    time: number,
    origin: Readonly<Vector3>,
    world: object,
    resetVersion: number,
    enabled: boolean,
    air?: TrailAir,
  ) {
    if (
      (this.enabled && !enabled) ||
      time < this.time ||
      world !== this.world ||
      resetVersion !== this.resetVersion
    ) {
      this.next = this.retained = 0;
      this.generation++;
    }
    this.world = world;
    this.resetVersion = resetVersion;
    this.time = time;
    this.origin.copy(origin);
    this.enabled = enabled;
    // Nearby emitters share the flight readout, avoiding a terrain query per ship per frame.
    this.density = MathUtils.clamp(air?.density ?? 0, 0, 1);
    if (air && this.density > 0) this.airVelocity.copy(air.airVelocity);
    else this.airVelocity.set(0, 0, 0);
    this.visible = 0;
  }

  private storePoint(offset: number, start: ExhaustPoint, end: ExhaustPoint, t: number) {
    const v = this.point.position;
    v.lerpVectors(start.position, end.position, t).toArray(this.history, offset);
    v.lerpVectors(start.drift, end.drift, t).toArray(this.history, offset + 3);
    v.lerpVectors(start.velocity, end.velocity, t).toArray(this.history, offset + 6);
    v.lerpVectors(start.air, end.air, t).toArray(this.history, offset + 9);
    this.history[offset + 12] = MathUtils.lerp(start.time, end.time, t);
    this.history[offset + 13] = MathUtils.lerp(start.density, end.density, t);
  }

  private projectPoint(offset: number, out: Vector3, elapsed: number) {
    const point = this.point;
    point.position.fromArray(this.history, offset);
    point.drift.fromArray(this.history, offset + 3);
    point.velocity.fromArray(this.history, offset + 6);
    point.air.fromArray(this.history, offset + 9);
    point.density = this.history[offset + 13] ?? 0;
    advect(out, point, elapsed);
  }

  emit(
    start: ExhaustPoint,
    end: ExhaustPoint,
    radius: number,
    power: number,
    lifetime: number,
    tint: number,
    phase: number,
    span: number,
    strength: number,
  ) {
    const distance = start.position.distanceTo(end.position);
    const tip = lifetime === 0;
    if (distance < 0.2 || (tip && this.visible >= tipLimit)) return;
    // A slow frame can still cover several sample lengths at boost speed.
    const segments = tip
      ? 1
      : Math.min(maxSegmentsPerSample, Math.ceil(distance / trailSampleSpacing));
    for (let segment = 0; segment < segments; segment++) {
      const from = segment / segments;
      const to = (segment + 1) / segments;
      const offset = (tip ? historyLimit : this.next) * valuesPerSegment;
      this.storePoint(offset, start, end, from);
      this.storePoint(offset + pointSize, start, end, to);
      const data = offset + metadata;
      this.history[data] = radius;
      this.history[data + 1] = power;
      this.history[data + 2] = lifetime;
      this.history[data + 3] = tint;
      this.history[data + 4] = this.time;
      this.history[data + 5] = phase + span * from;
      this.history[data + 6] = span / segments;
      this.history[data + 7] = Math.min(0.55, power * 0.35) * strength;
      if (tip) {
        this.project(offset);
        return;
      }
      this.next = (this.next + 1) % historyLimit;
      this.retained = Math.min(historyLimit, this.retained + 1);
    }
  }

  projectHistory() {
    if (!this.enabled) return 0;
    const history = this.history;
    for (let i = 1; i <= this.retained; i++) {
      const offset = ((this.next + historyLimit - i) % historyLimit) * valuesPerSegment;
      const data = offset + metadata;
      // Interpolated emission times can interleave between ships in the same frame.
      if (this.time - (history[data + 4] ?? this.time) >= TRAIL_LIFETIME) {
        this.retained = i - 1;
        break;
      }
      this.project(offset);
    }
    return this.visible;
  }

  private project(offset: number) {
    const history = this.history;
    const data = offset + metadata;
    const endOffset = offset + pointSize;
    const endElapsed = this.time - (history[endOffset + 12] ?? this.time);
    const lifetime = history[data + 2] ?? 0;
    const age = lifetime > 0 ? endElapsed / lifetime : 0;
    if (age >= 1) return;
    const startElapsed = this.time - (history[offset + 12] ?? this.time);
    const start = this.start;
    const end = this.end;
    this.projectPoint(endOffset, end, endElapsed);
    if (end.distanceToSquared(this.origin) > trailRange ** 2) return;
    this.projectPoint(offset, start, startElapsed);
    if (start.distanceToSquared(end) < 0.04) return;
    const radius = history[data] ?? 0;
    const power = history[data + 1] ?? 0;
    const density = history[endOffset + 13] ?? 0;
    this.tints[this.visible] = history[data + 3] ?? 0;
    const index = this.visible++ * 4;
    this.flow[index] = history[data + 5] ?? 0;
    this.flow[index + 1] = history[data + 6] ?? 0;
    this.flow[index + 2] = startElapsed;
    this.flow[index + 3] = endElapsed;
    const origin = this.origin;
    this.starts[index] = start.x - origin.x;
    this.starts[index + 1] = start.y - origin.y;
    this.starts[index + 2] = start.z - origin.z;
    this.starts[index + 3] =
      radius * (0.9 + power * 0.21 + density * 0.15 + age * (3.4 + density * 2.4));
    this.ends[index] = end.x - origin.x;
    this.ends[index + 1] = end.y - origin.y;
    this.ends[index + 2] = end.z - origin.z;
    this.ends[index + 3] =
      (history[data + 7] ?? 0) * (1 - density * 0.12) * (1 - age) ** (1.55 + density * 0.6);
  }
}

/** Samples the path of one hull, dropping continuity on slot changes and relocations. */
export class EngineTrailEmitter {
  private readonly position = new Vector3();
  private readonly orientation = new Quaternion();
  private readonly start = createExhaustPoint();
  private readonly end = createExhaustPoint();
  private source: object | null = null;
  private generation = -1;
  private phase = 0;
  private tipTint: number | null = null;

  stop() {
    this.source = null;
    this.tipTint = null;
  }

  sample(
    trail: EngineTrail,
    source: object | null,
    engines: readonly EngineMount[],
    position: Readonly<Vector3>,
    orientation: Readonly<Quaternion>,
    appearance: Readonly<EngineAppearance>,
    velocity: Vector3Like | undefined,
    strength = 1,
  ) {
    const power = visualEnginePower(appearance.power);
    if (!trail.enabled || !source || power < 0.025 || strength <= 0) {
      this.stop();
      return;
    }
    this.end.time = trail.time;
    const speed = Number.isFinite(appearance.speed) ? appearance.speed : 0;
    const fastFlight = MathUtils.smoothstep(speed, trail.normalSpeed * 0.25, trail.normalSpeed);
    const drift = (0.9 + exhaustSpeedFactor(speed) * 2.7 + 8 * fastFlight) * Math.min(power, 1.65);
    this.end.drift.set(0, 0, drift).applyQuaternion(orientation);
    // Retain lateral momentum without letting a boosted ship pull its entire wake along.
    if (velocity) this.end.velocity.copy(velocity);
    else this.end.velocity.set(0, 0, -speed).applyQuaternion(orientation);
    this.end.velocity.multiplyScalar(0.12).clampLength(0, 40).addScaledVector(this.end.drift, 1.2);
    this.end.air.copy(trail.airVelocity);
    this.end.density = trail.density;
    const elapsed = trail.time - this.start.time;
    const distance = this.position.distanceToSquared(position);
    // Slow hulls can still relocate by less than a single frame of full boost.
    const speedLimit = Math.min(trail.maxSpeed, Math.max(trail.normalSpeed, speed));
    const continuous =
      this.source === source &&
      trail.generation === this.generation &&
      elapsed >= 0 &&
      elapsed <= 0.2 &&
      distance <= (8 + speedLimit * 1.15 * elapsed) ** 2;
    const keep = elapsed >= sampleInterval || distance >= trailSampleSpacing ** 2;
    if (continuous && distance >= 0.04) {
      const length = Math.sqrt(distance);
      const cruise = Math.min(1, length / (Math.max(0.001, elapsed) * trail.normalSpeed));
      const lifetime = keep
        ? Math.min(TRAIL_LIFETIME, 0.35 + power * 0.4 + cruise * 1.25 + trail.density * 0.7)
        : 0;
      const span = length * phasePerMetre;
      // The tip keeps its first visible tint as it grows and when it enters history.
      this.tipTint ??= appearance.tint;
      for (const mount of engines) {
        this.start.position
          .set(mount.x, mount.y, mount.z + nozzleOffset)
          .applyQuaternion(this.orientation)
          .add(this.position);
        this.end.position
          .set(mount.x, mount.y, mount.z + nozzleOffset)
          .applyQuaternion(orientation)
          .add(position);
        // Fade only new emissions. Existing particles keep their original tint and lifetime.
        const seed = mount.x * 2.3 + mount.y * 3.7 + mount.z;
        trail.emit(
          this.start,
          this.end,
          mount.radius,
          power,
          lifetime,
          this.tipTint,
          this.phase + seed,
          span,
          strength,
        );
      }
      // The slowest wave in the trail shader runs at 1/16 of the base frequency.
      if (keep) this.phase = (this.phase + span) % (32 * Math.PI);
    } else if (!continuous) this.phase = 0;
    if (!continuous || keep) {
      this.source = source;
      this.generation = trail.generation;
      this.start.time = this.end.time;
      this.start.drift.copy(this.end.drift);
      this.start.velocity.copy(this.end.velocity);
      this.start.air.copy(this.end.air);
      this.start.density = this.end.density;
      this.tipTint = null;
      this.position.copy(position);
      this.orientation.copy(orientation);
    }
  }
}
