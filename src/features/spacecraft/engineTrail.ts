import { MathUtils, Quaternion, Vector3 } from 'three';
import { type EngineAppearance, exhaustSpeedFactor, visualEnginePower } from './shipEffects';
import type { EngineMount } from './spacecraftLighting';

export const TRAIL_LIFETIME = 3;
const sampleInterval = 1 / 24;
const trailSampleSpacing = 36;
const maxSegmentsPerSample = 24;
const nozzleOffset = 0.35;
const driftDuration = 0.1;
const historyLimit = 12_288;
const tipLimit = 42 * 6;
const valuesPerSegment = 19;

function createExhaustPoint() {
  return { position: new Vector3(), drift: new Vector3(), time: 0 };
}

type ExhaustPoint = ReturnType<typeof createExhaustPoint>;

/** Exhaust travels fastest off the nozzle and settles at a fixed offset. */
function driftProgress(elapsed: number) {
  const remaining = Math.max(0, 1 - elapsed / driftDuration);
  return 1 - remaining ** 3;
}

/** One scene-wide particle pool. Positions stay in logical metres until uploaded. */
export class EngineTrail {
  readonly starts = new Float32Array((historyLimit + tipLimit) * 4);
  readonly ends = new Float32Array(this.starts.length);
  readonly tints = new Float32Array(historyLimit + tipLimit);
  private readonly history = new Float64Array(historyLimit * valuesPerSegment);
  private readonly origin = new Vector3();
  private readonly start = new Vector3();
  private readonly end = new Vector3();
  private readonly drift = new Vector3();
  private next = 0;
  private retained = 0;
  private visible = 0;
  private world: object | null = null;
  private resetVersion = -1;
  generation = 0;
  time = 0;
  enabled = false;

  readonly normalSpeed: number;
  readonly maxSpeed: number;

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
    this.visible = 0;
  }

  emit(
    start: ExhaustPoint,
    end: ExhaustPoint,
    radius: number,
    power: number,
    lifetime: number,
    tint: number,
  ) {
    if (start.position.distanceToSquared(end.position) < 0.04) return;
    if (lifetime === 0) {
      // The uncommitted tip follows the nozzle between samples and is rebuilt each frame.
      if (this.visible < tipLimit) {
        this.project(
          this.start
            .copy(start.position)
            .addScaledVector(start.drift, driftProgress(this.time - start.time)),
          end.position,
          radius,
          power,
          0,
          tint,
        );
      }
      return;
    }
    // A slow frame can still cover several sample lengths at boost speed.
    const segments = Math.min(
      maxSegmentsPerSample,
      Math.ceil(start.position.distanceTo(end.position) / trailSampleSpacing),
    );
    for (let segment = 0; segment < segments; segment++) {
      const from = segment / segments;
      const to = (segment + 1) / segments;
      const offset = this.next * valuesPerSegment;
      this.start.lerpVectors(start.position, end.position, from).toArray(this.history, offset);
      this.end.lerpVectors(start.position, end.position, to).toArray(this.history, offset + 3);
      this.drift.lerpVectors(start.drift, end.drift, from).toArray(this.history, offset + 6);
      this.drift.lerpVectors(start.drift, end.drift, to).toArray(this.history, offset + 9);
      this.history[offset + 12] = MathUtils.lerp(start.time, end.time, from);
      this.history[offset + 13] = MathUtils.lerp(start.time, end.time, to);
      this.history[offset + 14] = radius;
      this.history[offset + 15] = power;
      this.history[offset + 16] = lifetime;
      this.history[offset + 17] = tint;
      this.history[offset + 18] = this.time;
      this.next = (this.next + 1) % historyLimit;
      this.retained = Math.min(historyLimit, this.retained + 1);
    }
  }

  projectHistory() {
    if (!this.enabled) return 0;
    const history = this.history;
    for (let i = 1; i <= this.retained; i++) {
      const offset = ((this.next + historyLimit - i) % historyLimit) * valuesPerSegment;
      // Interpolated emission times can interleave between ships in the same frame.
      if (this.time - (history[offset + 18] ?? this.time) >= TRAIL_LIFETIME) {
        this.retained = i - 1;
        break;
      }
      const elapsed = this.time - (history[offset + 13] ?? this.time);
      const age = elapsed / (history[offset + 16] ?? TRAIL_LIFETIME);
      if (age >= 1) continue;
      this.start
        .fromArray(history, offset)
        .addScaledVector(
          this.drift.fromArray(history, offset + 6),
          driftProgress(this.time - (history[offset + 12] ?? this.time)),
        );
      this.end
        .fromArray(history, offset + 3)
        .addScaledVector(this.drift.fromArray(history, offset + 9), driftProgress(elapsed));
      this.project(
        this.start,
        this.end,
        history[offset + 14] ?? 0,
        history[offset + 15] ?? 0,
        age,
        history[offset + 17] ?? 0,
      );
    }
    return this.visible;
  }

  private project(
    start: Vector3,
    end: Vector3,
    radius: number,
    power: number,
    age: number,
    tint: number,
  ) {
    if (end.distanceToSquared(this.origin) > 5_000 ** 2) return;
    if (start.distanceToSquared(end) < 0.04) return;
    this.tints[this.visible] = tint;
    const index = this.visible++ * 4;
    const origin = this.origin;
    this.starts[index] = start.x - origin.x;
    this.starts[index + 1] = start.y - origin.y;
    this.starts[index + 2] = start.z - origin.z;
    this.starts[index + 3] = radius * (0.95 + Math.min(power, 2.4) * 0.16 + age * 4);
    this.ends[index] = end.x - origin.x;
    this.ends[index + 1] = end.y - origin.y;
    this.ends[index + 2] = end.z - origin.z;
    this.ends[index + 3] = Math.min(0.55, power * 0.35) * (1 - age) ** 1.65;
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
  ) {
    const power = visualEnginePower(appearance.power);
    if (!trail.enabled || !source || power < 0.025) {
      this.stop();
      return;
    }
    this.end.time = trail.time;
    const speed = Number.isFinite(appearance.speed) ? appearance.speed : 0;
    const fastFlight = MathUtils.smoothstep(speed, trail.normalSpeed * 0.25, trail.normalSpeed);
    const drift = (0.9 + exhaustSpeedFactor(speed) * 2.7 + 8 * fastFlight) * Math.min(power, 1.65);
    this.end.drift.set(0, 0, drift).applyQuaternion(orientation);
    const elapsed = trail.time - this.start.time;
    const distance = this.position.distanceToSquared(position);
    const continuous =
      this.source === source &&
      trail.generation === this.generation &&
      elapsed >= 0 &&
      elapsed <= 0.2 &&
      distance <= (8 + trail.maxSpeed * 1.15 * elapsed) ** 2;
    const keep = elapsed >= sampleInterval || distance >= trailSampleSpacing ** 2;
    if (continuous && distance >= 0.04) {
      const lifetime = keep
        ? 0.75 +
          (TRAIL_LIFETIME - 0.75) * Math.min(1, Math.sqrt(distance) / (elapsed * trail.normalSpeed))
        : 0;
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
        trail.emit(this.start, this.end, mount.radius, power, lifetime, this.tipTint);
      }
    }
    if (!continuous || keep) {
      this.source = source;
      this.generation = trail.generation;
      this.start.time = this.end.time;
      this.start.drift.copy(this.end.drift);
      this.tipTint = null;
      this.position.copy(position);
      this.orientation.copy(orientation);
    }
  }
}
