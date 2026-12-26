import { Quaternion, Vector3 } from 'three';
import { Vector3 as LogicalVector } from '@/engine/math/linear';
import { AlignmentPath } from '@/engine/navigation/alignmentPath';
import {
  HYPERSPACE_TIMING,
  type HyperspaceController,
  type HyperspaceMotion,
  hyperspaceArrivalRemainingDistance,
  hyperspaceDepartureDistance,
  smoothRamp,
} from '@/engine/navigation/HyperspaceController';
import { routeArrival, routeOrientation } from '@/engine/navigation/hyperspaceRoute';
import type { SystemRuntime } from '@/engine/world/SystemRuntime';
import type { ChartCourseSample, ChartRoute } from '@/features/exploration/hyperspaceLane';
import { tunnelSteering } from '@/features/exploration/hyperspaceTunnelMotion';
import {
  createJumpTurbulenceSample,
  sampleJumpTurbulence,
} from '@/features/exploration/hyperspaceVisuals';
import { GAME_CONFIG } from '@/features/flight/config';

export const JUMP_MOTION = GAME_CONFIG.hyperspace;

/** Bounded analytical cinematic poses. Hyperspeed never enters normal flight integration. */
export class HyperspaceFlight {
  active = false;
  readonly direction = new Vector3();
  readonly shipRotation = new Quaternion();
  readonly viewRotation = new Quaternion();
  readonly turbulence = createJumpTurbulenceSample();
  private course: ChartRoute | null = null;
  private readonly routeSample: ChartCourseSample = {
    x: 0,
    y: 0,
    heading: 0,
    segmentIndex: 0,
    parameter: 0,
  };
  private readonly routeDirection = new Vector3();
  private alignment: AlignmentPath | null = null;
  private readonly turnPosition = new LogicalVector();
  private readonly turnVelocity = new LogicalVector();
  private readonly spinAxis = new Vector3();
  private spinRate = 0;
  private entryMotion: HyperspaceMotion = JUMP_MOTION;
  get departureSpeed() {
    return this.turnVelocity.length();
  }
  private readonly arrival = new Vector3();
  private readonly initialOrientation = new Quaternion();
  private readonly alignedOrientation = new Quaternion();
  private readonly arrivalOrientation = new Quaternion();
  private readonly bank = new Quaternion();
  private readonly pitchAxis = new Vector3(1, 0, 0);
  private readonly yawAxis = new Vector3(0, 1, 0);
  private readonly rollAxis = new Vector3(0, 0, 1);
  private bankAngle = 0;

  get chartRoute() {
    return this.active ? this.course : null;
  }

  begin(
    position: Readonly<Vector3>,
    orientation: Readonly<Quaternion>,
    direction: { readonly x: number; readonly y: number; readonly z: number },
    launchDirection = direction,
    course: ChartRoute | null = null,
    alignment = new AlignmentPath(position, orientation, new LogicalVector(), launchDirection),
    angularVelocity: readonly number[] = [0, 0, 0],
  ) {
    this.active = true;
    this.course = course;
    this.alignment = alignment;
    this.entryMotion = { ...JUMP_MOTION, entryDistanceM: alignment.entryDistance };
    alignment.sample(0, this.turnPosition, this.turnVelocity);
    this.spinAxis.fromArray(angularVelocity);
    this.spinRate = this.spinAxis.length();
    this.spinAxis.normalize();
    this.initialOrientation.copy(orientation);
    this.routeDirection.copy(direction);
    this.direction.copy(launchDirection);
    routeOrientation(launchDirection, this.alignedOrientation);
    routeOrientation(direction, this.arrivalOrientation);
    const forward = new Vector3(0, 0, -1).applyQuaternion(orientation);
    this.bankAngle = Math.max(-0.22, Math.min(0.22, forward.cross(launchDirection).y * 0.25));
  }

  arrive(world: SystemRuntime) {
    this.direction.copy(this.routeDirection);
    routeOrientation(this.direction, this.arrivalOrientation);
    const pose = routeArrival(world, this.direction, JUMP_MOTION.exitDistanceM);
    this.arrival.copy(pose.position);
  }

  setArrival(position: readonly number[], orientation: readonly number[]) {
    this.direction.copy(this.routeDirection);
    this.arrival.fromArray(position);
    this.arrivalOrientation.fromArray(orientation);
  }

  sample(jump: HyperspaceController, position: Vector3, orientation: Quaternion, reduced = false) {
    const alignment = this.alignment;
    if (!alignment) return;
    const p = jump.progress;
    this.sampleAttitude(jump, reduced);
    orientation.copy(this.alignedOrientation);
    const turn = jump.alignmentProgress;
    if (turn < 1) {
      alignment.sample(turn, this.turnPosition, this.turnVelocity);
      position.copy(this.turnPosition);
      orientation.slerpQuaternions(
        this.initialOrientation,
        this.alignedOrientation,
        smoothRamp(0, 1, turn),
      );
      // Preserve the local angular velocity at engagement and ease it out under guidance.
      const seconds = turn * HYPERSPACE_TIMING.turnSeconds;
      const spinTime = seconds * Math.exp(-seconds / 0.34) * (1 - turn) ** 2;
      orientation.multiply(this.bank.setFromAxisAngle(this.spinAxis, this.spinRate * spinTime));
      if (!reduced) {
        this.bank.setFromAxisAngle(this.rollAxis, Math.sin(Math.PI * turn) ** 2 * this.bankAngle);
        orientation.multiply(this.bank);
      }
    } else if (jump.phase === 'EXITING') {
      orientation.copy(this.arrivalOrientation);
      position
        .copy(this.arrival)
        .addScaledVector(this.direction, -hyperspaceArrivalRemainingDistance(p));
    } else {
      // Settle onto the galactic arrival bearing while the world is fully masked.
      if (jump.phase === 'HYPERSPACE')
        orientation.slerpQuaternions(
          this.alignedOrientation,
          this.arrivalOrientation,
          smoothRamp(0, 0.1, p),
        );
      const distance =
        jump.phase === 'ACCELERATING'
          ? hyperspaceDepartureDistance(
              jump.straightProgress,
              this.entryMotion,
              alignment.entrySpeed,
            )
          : alignment.entryDistance;
      this.turnVelocity.copy(this.direction).multiplyScalar(alignment.entrySpeed);
      position.copy(alignment.end).addScaledVector(this.direction, distance);
    }
  }

  private sampleAttitude(jump: HyperspaceController, reduced: boolean) {
    sampleJumpTurbulence(jump, this.turbulence, reduced);
    this.shipRotation.identity();
    this.viewRotation.identity();
    if (reduced || jump.phase !== 'HYPERSPACE') return;

    const p = jump.progress;
    // Bank into the lane quickly and level off before the exit flash.
    const turn = this.course
      ? tunnelSteering(this.course, p, this.routeSample) *
        smoothRamp(0, 0.06, p) *
        (1 - smoothRamp(0.84, 0.91, p))
      : 0;
    const { sway, heave, bank, rattle } = this.turbulence;
    this.shipRotation
      .setFromAxisAngle(this.yawAxis, -turn * 0.26 - sway * 0.18)
      .multiply(this.bank.setFromAxisAngle(this.pitchAxis, heave * 0.13 + rattle * 0.042))
      .multiply(this.bank.setFromAxisAngle(this.rollAxis, -turn * 0.34 - bank * 0.27));
    // Keep the view level enough to show the hull banking and correcting around it.
    this.viewRotation.setFromAxisAngle(this.yawAxis, -turn * 0.14);
  }

  finish(position: Vector3, orientation: Quaternion) {
    position.copy(this.arrival);
    orientation.copy(this.arrivalOrientation);
    this.cancel();
  }

  cancel() {
    this.active = false;
    this.course = null;
    this.alignment = null;
  }
}
