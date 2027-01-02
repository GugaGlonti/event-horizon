import type { CombatShip } from '@/engine/combat/combatTypes';
import { MathUtils, Vector3 } from '@/engine/math/linear';
import { landingVelocity, safeTouchdown } from '@/engine/planetary/landing';
import { driveRate } from '@/engine/simulation/continuousDrive';
import type { FlightInput } from '@/engine/simulation/flightTypes';
import type { Position3 } from '@/engine/world/worldTypes';
import { DOCKING_CONFIG as limits } from './config';
import type { portPose } from './stationGeometry';
import type { PadLease } from './stationTypes';

type Pose = ReturnType<typeof portPose>;

export function padPoint(pose: Pose, offset: Position3) {
  return new Vector3().fromArray(offset).applyQuaternion(pose.orientation).add(pose.position);
}

export function padOffset(point: Vector3, pose: Pose) {
  return point
    .clone()
    .sub(pose.position)
    .applyQuaternion(pose.orientation.clone().invert())
    .toArray();
}

/** Resolve the authored lane in the moving frame. Positive errors are right and high. */
export function corridor(pose: Pose, position: Vector3) {
  const offset = position.clone().sub(pose.position);
  const height = offset.dot(pose.up);
  const horizontal = offset.addScaledVector(pose.up, -height);
  const lane = pose.approach.clone().sub(pose.overhead);
  const rise = lane.dot(pose.up);
  lane.addScaledVector(pose.up, -rise);
  const length = lane.length();
  if (length < 0.001) lane.set(0, 0, 1).applyQuaternion(pose.orientation);
  else lane.divideScalar(length);
  const along = horizontal.dot(lane);
  const right = new Vector3().crossVectors(pose.up, lane);
  const lateral = horizontal.dot(right);
  const vertical =
    height - limits.overheadHeight - rise * MathUtils.clamp(along / Math.max(1, length), 0, 1);
  const radial = horizontal.length();
  // Never infer entry from range alone. A ship behind the deck must go round.
  const inside =
    (radial <= 3 && height > 0 && height <= limits.overheadHeight + 4) ||
    (along >= 0 && along <= length + 110 && Math.abs(lateral) <= 12 && Math.abs(vertical) <= 12);
  return { lateral, vertical, along, radial, height, inside, right, lane };
}

export function relativeMotion(ship: CombatShip, pose: Pose) {
  const frame = new Vector3()
    .crossVectors(pose.angularVelocity, ship.position.clone().sub(pose.position))
    .add(pose.velocity);
  const relative = ship.velocity.clone().sub(frame);
  const sink = -relative.dot(pose.up);
  const drift = Math.sqrt(Math.max(0, relative.lengthSq() - sink * sink));
  return { frame, relative, sink, drift };
}

export function approachPoint(pose: Pose, lease: PadLease) {
  const first = lease.turns?.[0];
  if (first) return padPoint(pose, first);
  if (lease.approach === 'aligning') return pose.overhead.clone().addScaledVector(pose.up, -0.5);
  if (lease.approach === 'final' || !lease.approach) return pose.position;
  return pose.approach;
}

/** One speed envelope for the director, automatic control and precision keys. */
export function approachCommand(ship: CombatShip, pose: Pose, target: Vector3, final: boolean) {
  const { relative, frame, sink, drift } = relativeMotion(ship, pose);
  const delta = target.clone().sub(ship.position);
  const distance = delta.length();
  const alignment = ship.orientation.angleTo(pose.orientation);
  const turnRate = Math.min(limits.maxTurnRate, ship.controller.steeringRate);
  const acceleration = Math.min(
    limits.approachAcceleration,
    ship.controller.turnAcceleration(relative.length()),
    driveRate(relative.length(), true) * ship.controller.brakingScale,
  );
  const closing = distance > 0 ? relative.dot(delta) / distance : 0;
  const lateral = Math.max(0, relative.lengthSq() - Math.max(0, closing) ** 2);
  const length = Math.max(0, distance - lateral / (2 * acceleration));
  const blend = acceleration / limits.speedPerMetre;
  const speed = Math.min(
    limits.requestMaxSpeed,
    Math.sqrt(blend * blend + 2 * acceleration * length) - blend,
    (length * turnRate) / Math.max(0.01, alignment),
  );
  const height = ship.position.clone().sub(pose.position).dot(pose.up);
  const tangent = pose.position.clone().sub(ship.position).addScaledVector(pose.up, height);
  const ready =
    tangent.length() <= 1 &&
    alignment <= limits.captureMaxAngle &&
    safeTouchdown(ship.controller.planetaryConfig, sink, drift, Math.cos(alignment));
  const desired = final
    ? landingVelocity(
        new Vector3(),
        tangent,
        pose.up,
        Math.max(0, height),
        alignment <= limits.captureMaxAngle,
        ship.controller.planetaryConfig,
      )
    : delta.normalize().multiplyScalar(speed);
  return {
    relative,
    frame,
    desired,
    acceleration,
    turnRate,
    closing,
    drift,
    sink,
    height,
    ready,
    distance,
    alignment,
  };
}

/**
 * The constant-motion forecast ends at the planned turn, or at the pad plane
 * on a settled final. During a course change scan through the braking window.
 * Keep the full warning range if the ship cannot stop or is leaving the lane.
 */
export function legHorizon(command: ReturnType<typeof approachCommand>, final: boolean) {
  const { relative, closing, acceleration, height, distance, sink, drift, desired } = command;
  const speed = relative.length();
  if (final) {
    if (sink <= 0 || drift > limits.captureMaxSpeed || sink > desired.length() + 2) return Infinity;
    return Math.max(0.01, height / Math.max(sink, desired.length()));
  }
  if (speed < 0.05 || closing <= 0 || speed * speed > 2 * acceleration * distance) return Infinity;
  const toFix = distance / Math.max(speed, desired.length());
  const turning = closing < speed * 0.995;
  return Math.max(0.01, turning ? Math.min(toFix, 2 + speed / acceleration) : toFix);
}

/** The pilot commands translation in berth axes, including every metre of descent.
 * Releasing the keys matches the frame velocity, without correcting position or attitude. */
export function precisionInput(
  ship: CombatShip,
  pose: Pose,
  target: Vector3,
  final: boolean,
  input: Readonly<FlightInput>,
) {
  const command = approachCommand(ship, pose, target, final);
  // Meter each pressed axis to its share of the velocity profile. Opposite
  // inputs still move away, and an unpressed axis never steers toward the fix.
  const rate = command.desired.applyQuaternion(pose.orientation.clone().invert());
  const guidedVelocity = new Vector3(
    input.strafe * Math.max(final ? 1 : 2, Math.abs(rate.x)),
    input.lift * Math.max(final && input.lift < 0 ? 0.25 : 2, Math.abs(rate.y)),
    -(input.throttleAdjust ?? 0) * Math.max(final ? 1 : 2, Math.abs(rate.z)),
  );
  guidedVelocity.applyQuaternion(pose.orientation).add(command.frame);
  return { ...input, guidedVelocity, brake: false, throttleAdjust: 0 };
}
