import { MathUtils, Quaternion, quaternionFromBasis, Vector3 } from '@/engine/math/linear';
import { FLIGHT_STEP_CONFIG, AUTOPILOT_HANDLING as handling } from '@/engine/simulation/config';
import type { FlightInput } from '@/engine/simulation/flightTypes';

/** Attitude only. The drive follows the clearance-checked velocity independently. */
export class CruiseSteering {
  private readonly up = new Vector3();
  private readonly right = new Vector3();
  private readonly vertical = new Vector3();
  private readonly backward = new Vector3();
  private readonly error = new Quaternion();
  private readonly command = new Vector3();
  private lastTime = -Infinity;

  reset() {
    this.up.set(0, 0, 0);
    this.command.set(0, 0, 0);
    this.lastTime = -Infinity;
  }

  // Treat heading and wings-level as one rotation. A ship looking straight
  // down cannot determine roll reliably from the current horizon alone.
  planetTurn(controls: FlightInput, direction: Vector3, up: Vector3, bank: number, gain: number) {
    const right = this.right.crossVectors(direction, up);
    if (right.lengthSq() < 1e-6) return;
    right.normalize();
    const backward = this.backward.copy(direction).negate();
    const vertical = this.vertical.crossVectors(backward, right);
    const error = quaternionFromBasis(this.error, right, vertical, backward);
    const scale = error.w < 0 ? -2 : 2;
    // Give the hull time to roll into the intended plane on a steep departure.
    const blend = 1 / (1 + 11 * error.z ** 2);
    controls.pitch = error.x * scale * gain * blend;
    controls.yaw = -error.y * scale * gain * blend;
    controls.roll = (bank - error.z * scale) * 1.2;
  }

  // Transport the original wings-level reference with the nose in free space.
  // Measuring against a fixed world axis would flip the bank at the poles.
  spaceRoll(orientation: Quaternion, inverse: Quaternion, yaw: number) {
    const up = this.up;
    if (!up.lengthSq()) up.set(0, 1, 0);
    else up.applyQuaternion(inverse);
    const error = Math.atan2(up.x, up.y);
    up.set(Math.sin(error), Math.cos(error), 0).applyQuaternion(orientation);
    const bank = MathUtils.clamp(yaw * 0.34, -handling.bankLimit, handling.bankLimit);
    return (error + bank) * 1.2;
  }

  apply(controls: FlightInput, time: number, emergency: boolean) {
    if (emergency) {
      this.reset();
      return;
    }
    const dt = Number.isFinite(this.lastTime)
      ? MathUtils.clamp(time - this.lastTime, 0, FLIGHT_STEP_CONFIG.maxFrameTime)
      : FLIGHT_STEP_CONFIG.fixedStep;
    this.lastTime = time;
    const weight = 1 - Math.exp(-dt / handling.responseSeconds);
    const scale =
      handling.steering / Math.max(handling.steering, Math.hypot(controls.pitch, controls.yaw));
    const roll = MathUtils.clamp(controls.roll, -handling.roll, handling.roll);
    const command = this.command;
    command.x += (controls.pitch * scale - command.x) * weight;
    command.y += (controls.yaw * scale - command.y) * weight;
    command.z += (roll - command.z) * weight;
    controls.pitch = command.x;
    controls.yaw = command.y;
    controls.roll = command.z;
  }
}
