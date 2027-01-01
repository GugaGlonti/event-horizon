import { Quaternion, type QuaternionLike, Vector3 } from '@/engine/math/linear';
import { manualSteering } from '@/engine/navigation/Autopilot';
import type { HyperspaceController } from '@/engine/navigation/HyperspaceController';
import type { FlightController } from '@/engine/simulation/FlightController';
import type { FlightInput } from '@/engine/simulation/flightTypes';

function effort(value: number, threshold: number, full: number) {
  return (
    Math.sign(value) * Math.sqrt(Math.min(1, Math.max(0, (Math.abs(value) - threshold) / full)))
  );
}

/** Presentation only. Angular acceleration reverses when stabilization arrests a turn. */
export class ManeuverEffects {
  revision = 0;
  inactive = true;
  commanded = false;
  readonly torque = new Vector3();
  readonly force = new Vector3();
  private readonly rate = new Vector3();
  private readonly previousRate = new Vector3();
  private readonly velocity = new Vector3();
  private readonly previousVelocity = new Vector3();
  private readonly previousPose = new Quaternion();
  private readonly inverse = new Quaternion();
  private controller?: FlightController;
  private version = -1;
  private mode = '';
  private time = 0;

  sample(
    controller: FlightController,
    pose: QuaternionLike,
    worldTime: number,
    version: number,
    inactive: boolean,
    jump?: HyperspaceController,
    input?: Readonly<FlightInput>,
  ) {
    const { phase } = controller.surface;
    const aligning = jump?.busy && jump.alignmentProgress < 1;
    const off = inactive || phase === 'landed' || phase === 'landing' || (jump?.busy && !aligning);
    const scripted = controller.flightLocked || phase === 'taking-off';
    const mode = off ? 'off' : aligning ? 'alignment' : scripted ? 'guided' : 'flight';
    const time = jump?.busy ? jump.journeyElapsed : worldTime;
    const dt = time - this.time;
    const reset =
      this.controller !== controller ||
      this.version !== version ||
      this.mode !== mode ||
      dt < 0 ||
      dt > 0.2;
    if (!reset && dt === 0) return;
    if (reset) this.revision++;
    this.inactive = Boolean(off);
    this.commanded = Boolean(
      !off &&
        !scripted &&
        !aligning &&
        input &&
        (manualSteering(input) ||
          input.reverse ||
          input.brake ||
          (input.throttleAdjust ?? 0) < 0 ||
          input.throttlePreset === 'min'),
    );
    this.controller = controller;
    this.version = version;
    this.mode = mode;
    this.time = time;
    const { rate, torque, force, inverse } = this;
    torque.set(0, 0, 0);
    force.set(0, 0, 0);
    if (off) return;

    if (aligning || scripted) {
      // Alignment and station locks bypass the integrator. Difference the actual
      // poses before camera shake and use the short quaternion arc across ±q.
      controller.copyVelocity(this.velocity);
      if (reset) rate.set(0, 0, 0);
      else {
        const delta = inverse.copy(this.previousPose).invert().multiply(pose);
        rate.set(delta.x, delta.y, delta.z).multiplyScalar((delta.w < 0 ? -2 : 2) / dt);
        if (!aligning) force.subVectors(this.velocity, this.previousVelocity).divideScalar(dt);
      }
      this.previousPose.copy(pose);
      this.previousVelocity.copy(this.velocity);
      inverse.copy(pose).invert();
    } else {
      // Match the exact physics tick, not an interpolated orientation at high boost.
      controller.copyManeuver(rate, force, inverse);
      inverse.invert();
      if (controller.fuelFraction <= 0) force.set(0, 0, 0);
    }
    if (!reset) {
      torque.subVectors(rate, this.previousRate).divideScalar(dt);
      torque.set(
        effort(torque.x, 0.025, 4),
        effort(torque.y, 0.025, 4),
        effort(torque.z, 0.025, 5),
      );
    }
    this.previousRate.copy(rate);
    force.applyQuaternion(inverse);
    force.set(effort(force.x, 0.5, 95), effort(force.y, 0.5, 95), effort(force.z, 1, 180));
  }
}
