import { MathUtils, Matrix4, type PerspectiveCamera, Quaternion, Vector3 } from 'three';
import type { Vector3 as LogicalVector } from '@/engine/math/linear';
import { HYPERSPACE_EXIT, smoothRamp } from '@/engine/navigation/HyperspaceController';
import { SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import { traceStation } from '@/engine/stations/stationGeometry';
import { jumpKick, jumpRattle, jumpRecoil } from '@/features/exploration/hyperspaceVisuals';
import { ChaseOrbit } from '@/features/flight/camera/ChaseOrbit';
import { CinematicCamera } from '@/features/flight/camera/CinematicCamera';
import { CockpitImpact } from '@/features/flight/cockpit/impact';
import { FLIGHT_CONFIG, GAME_CONFIG } from '@/features/flight/config';
import type { FlightSession } from '@/features/flight/FlightSession';
import type { CameraMode } from '@/stores/flightStore';

// Face aft, then tilt down about the rear camera's local right axis.
const halfTurn = new Quaternion(0, 1, 0, 0);
const rearRotation = halfTurn
  .clone()
  .multiply(
    new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -GAME_CONFIG.camera.rearPitchDown),
  );

/** Presentation-only follow controller. It never writes to the flight controller. */
export class FlightCamera {
  readonly orbit = new ChaseOrbit();
  private wasOrbiting = false;
  private readonly cinematic = new CinematicCamera();
  private reverseShot = false;
  private readonly logicalCamera = new Vector3();
  private readonly targetPosition = new Vector3();
  private readonly flightOrientation = new Quaternion();
  private readonly targetOrientation = new Quaternion();
  private readonly previousOrigin = new Vector3();
  private readonly previousShip = new Vector3();
  private readonly movement = new Vector3();
  private readonly right = new Vector3();
  private readonly up = new Vector3();
  private readonly back = new Vector3();
  private readonly seat = new CockpitImpact();
  private readonly lastImpulse = new Vector3();
  private readonly lastRotation = new Quaternion();
  private readonly wreckOffset = new Vector3();
  private readonly wreckUp = new Vector3();
  private readonly wreckSurface = new SurfaceSample();
  private readonly wreckView = new Matrix4();
  private framedWreck: FlightSession['destruction'] = null;
  private jumping = false;
  private jumpSpeedFov = 0;
  private mode: CameraMode | null = null;
  private clearance = 1;
  private resetVersion = -1;

  update(
    camera: PerspectiveCamera,
    session: FlightSession,
    mode: CameraMode,
    dt: number,
    reducedMotion: boolean,
  ) {
    const config = GAME_CONFIG.camera;
    const jump = session.exploration.jump;
    const ordinarySpeedFov =
      config.speedFov * Math.min(1, session.controller.speed / FLIGHT_CONFIG.boostMaxSpeed);
    if (jump.busy && !this.jumping) this.jumpSpeedFov = ordinarySpeedFov;
    // The controller is relocated beneath the mask. Preserve the lens through that handoff,
    // then approach normal cruise widening during the same visible braking beat.
    const speedFov = jump.busy
      ? jump.phase === 'EXITING'
        ? MathUtils.lerp(
            this.jumpSpeedFov,
            config.speedFov *
              Math.min(1, session.controller.travelMaxSpeed / FLIGHT_CONFIG.boostMaxSpeed),
            smoothRamp(HYPERSPACE_EXIT.brakingStart, 1, jump.progress),
          )
        : this.jumpSpeedFov
      : ordinarySpeedFov;
    if (jump.busy && session.exploration.isSuspended) dt = 0;
    const kick = reducedMotion ? 0 : jumpKick(jump);
    camera.position.sub(this.lastImpulse);
    camera.quaternion.multiply(this.lastRotation.invert());
    this.lastRotation.identity();
    this.lastImpulse.set(0, 0, 0);
    camera.position.add(this.previousOrigin).sub(session.origin.position);
    this.previousOrigin.copy(session.origin.position);
    const wreck = session.destruction;
    if (wreck) {
      this.orbit.reset();
      this.wasOrbiting = false;
      if (wreck !== this.framedWreck) this.frameWreck(session, wreck.position);
      this.framedWreck = wreck;
      this.mode = null;
      this.jumping = false;
      session.origin.toRender(wreck.position, this.targetPosition);
      const pullback = reducedMotion ? 1 : MathUtils.lerp(0.72, 1, smoothRamp(0, 1.7, wreck.age));
      camera.position.copy(this.targetPosition).addScaledVector(this.wreckOffset, pullback);
      this.wreckView.lookAt(camera.position, this.targetPosition, this.wreckUp);
      camera.quaternion.setFromRotationMatrix(this.wreckView);
      if (camera.fov !== config.chaseFov) {
        camera.fov = config.chaseFov;
        camera.updateProjectionMatrix();
      }
      camera.updateMatrixWorld();
      return;
    }
    this.framedWreck = null;
    // Follow translation exactly at any speed; damping applies only to the framing offset.
    if (this.mode !== null && session.resetVersion === this.resetVersion) {
      this.movement.copy(session.position).sub(this.previousShip);
      camera.position.add(this.movement);
    }
    const model = session.currentModel;
    const offset =
      mode === 'cockpit'
        ? (session.flightEye ?? model?.camera ?? config.cockpitOffset)
        : (model?.chase ?? config.chaseOffset);
    const reset = mode !== this.mode || session.resetVersion !== this.resetVersion;
    const cinematic = mode === 'cinematic';
    let cut =
      cinematic &&
      this.cinematic.sample(session, dt, reset, reducedMotion, offset[2], camera.aspect);
    if (reset || cut) this.reverseShot = false;
    if (cinematic) this.targetPosition.copy(this.cinematic.offset);
    else this.targetPosition.fromArray(offset);
    const baseFov =
      session.labFlightFov ??
      (cinematic ? this.cinematic.fov : mode === 'cockpit' ? config.cockpitFov : config.chaseFov);
    // Keep the hull at its authored screen height below the sight when zooming in.
    // Pull back along local Z before the orbit and obstruction checks. Leave wide lenses alone.
    if (mode === 'chase' && baseFov < config.chaseFov) {
      this.targetPosition.z *=
        Math.tan(MathUtils.degToRad(config.chaseFov / 2)) /
        Math.tan(MathUtils.degToRad(baseFov / 2));
    }
    if (mode === 'rear') {
      this.targetPosition.y = model
        ? Math.max(config.rearHeight, model.chase[1])
        : config.rearHeight;
      this.targetPosition.z *= -1;
    }
    this.flightOrientation.copy(session.orientation);
    if (reset || jump.busy || mode !== 'chase') this.orbit.reset();
    const orbiting = this.orbit.active;
    if (orbiting) this.orbit.apply(this.targetPosition, this.flightOrientation, dt, reducedMotion);
    const surfing = jump.phase === 'HYPERSPACE' && !reducedMotion;
    if (surfing && !cinematic) {
      this.flightOrientation.multiply(
        mode === 'cockpit' ? session.journey.cockpitRotation : session.journey.viewRotation,
      );
    }
    this.targetPosition.applyQuaternion(this.flightOrientation);
    // Track the rendered hull's displacement but let it bank independently in frame.
    if (cinematic && surfing) this.targetPosition.add(session.journey.shipOffset);
    if (this.reverseShot) this.targetPosition.negate();
    this.targetOrientation.copy(this.flightOrientation);
    if (mode === 'rear') this.targetOrientation.multiply(rearRotation);
    if (cinematic) this.targetOrientation.multiply(this.cinematic.rotation);
    let fraction = 1;
    if (
      mode !== 'cockpit' &&
      !jump.busy &&
      (this.targetPosition.lengthSq() > 250 ** 2 ||
        session.planetaryReadout.altitude < 250 ||
        session.stationReadout.distance < 1000)
    ) {
      fraction = this.traceOffset(session, 1);
      // When a wall would push the lens against the hull, try the reverse angle.
      // Stick with it until the next cut unless it too becomes obstructed.
      if (cinematic && fraction < 1 && fraction * this.targetPosition.length() < offset[2] * 0.75) {
        const opposite = this.traceOffset(session, -1);
        if (opposite > fraction + 0.15) {
          this.reverseShot = !this.reverseShot;
          this.targetPosition.negate();
          fraction = opposite;
          cut = true;
        }
      }
    }
    if (this.reverseShot) this.targetOrientation.multiply(halfTurn);
    this.targetPosition.add(session.renderPosition);
    const snap = mode === 'cockpit' || reset || cut;
    const safe = fraction < 1 ? Math.max(0, fraction - 0.02) : 1;
    const clampCamera = safe < this.clearance;
    this.clearance =
      snap || jump.busy || clampCamera ? safe : MathUtils.damp(this.clearance, safe, 9, dt);
    if (this.clearance < 0.999)
      this.targetPosition.lerpVectors(session.renderPosition, this.targetPosition, this.clearance);
    // Orbit already eases along an arc. A position lerp would cut through the hull.
    if (snap || cinematic || orbiting || this.wasOrbiting) {
      camera.position.copy(this.targetPosition);
      camera.quaternion.copy(this.targetOrientation);
    } else {
      if (safe < 1) camera.position.copy(this.targetPosition);
      else camera.position.lerp(this.targetPosition, 1 - Math.exp(-config.positionDamping * dt));
      camera.quaternion.slerp(this.targetOrientation, 1 - Math.exp(-config.rotationDamping * dt));
    }
    // Narrow slightly under load. Retain the cruise widening after the kick so the
    // world mask can close without producing a second acceleration cue.
    const accelerating = jump.phase === 'ACCELERATING';
    const driveFov = accelerating
      ? 3 * jump.ignition - 0.8 * jump.charge * (1 - jump.ignition)
      : 3 * (jump.phase === 'EXITING' ? Math.max(jump.coverage, jump.intensity) : jump.coverage);
    const targetFov =
      baseFov +
      (reducedMotion || cinematic ? 0 : speedFov + config.hyperspaceFov * kick + driveFov);
    if (!reducedMotion && jump.busy && !cinematic) {
      const strength = jumpRattle(jump) * config.hyperspaceVibration;
      this.right.set(1, 0, 0).applyQuaternion(this.flightOrientation);
      this.up.set(0, 1, 0).applyQuaternion(this.flightOrientation);
      this.back.set(0, 0, 1).applyQuaternion(this.flightOrientation);
      this.lastImpulse.addScaledVector(this.back, jumpRecoil(jump) * config.hyperspaceRecoil[mode]);
      this.lastImpulse
        .addScaledVector(this.right, strength)
        .addScaledVector(this.up, strength * 0.55);
      if (surfing && mode === 'chase') {
        // Follow the ship's earlier position while the camera sweeps out to the side.
        // Leave some lead room in the frame and keep the horizon almost level.
        const { follow } = session.journey;
        const p = MathUtils.clamp((jump.progress - 0.04) / 0.92, 0, 1);
        const arc = Math.sin(Math.PI * p) ** 2;
        const side = arc * ((jump.variation & 1) === 0 ? 1 : -1);
        const scale = offset[2];
        this.lastImpulse
          .addScaledVector(this.right, scale * 0.62 * side + follow.x * 0.82)
          .addScaledVector(this.back, scale * 0.105 * arc)
          .addScaledVector(this.up, scale * 0.09 * arc + follow.y * 0.78);
        this.lastRotation
          .set(-0.044 * arc, 0.158 * side, 0.052 * follow.roll - 0.018 * side, 1)
          .normalize();
      } else if (surfing) {
        this.lastImpulse.add(session.journey.shipOffset);
        if (mode === 'cockpit') {
          // A small head movement against the load, independent of the chase sweep.
          const { sway, heave } = session.journey.ride.gust;
          this.lastImpulse
            .addScaledVector(this.right, -0.065 * sway)
            .addScaledVector(this.up, -0.05 * heave);
        }
      }
      camera.quaternion.multiply(this.lastRotation);
      camera.position.add(this.lastImpulse);
    }
    if (!reducedMotion && !jump.busy && mode === 'cockpit') {
      const sim = session.combat.simulation;
      this.seat.sample(
        sim.events,
        sim.time,
        session.multiplayer.network.latest?.playerId ?? sim.player.id,
        session.orientation,
      );
      const { lateral, vertical } = this.seat;
      this.lastImpulse
        .set(lateral * 0.043, vertical * 0.048, 0)
        .applyQuaternion(session.orientation);
      this.lastRotation.set(vertical * 0.014, -lateral * 0.009, lateral * 0.019, 1).normalize();
      camera.position.add(this.lastImpulse);
      camera.quaternion.multiply(this.lastRotation);
    } else if (!reducedMotion && !jump.busy && session.combat.simulation.impact > 0.01) {
      const strength = session.combat.simulation.impact * 0.09;
      const time = session.combat.simulation.time;
      this.right.set(1, 0, 0).applyQuaternion(session.orientation);
      this.up.set(0, 1, 0).applyQuaternion(session.orientation);
      this.lastImpulse
        .addScaledVector(this.right, Math.sin(time * 63) * strength)
        .addScaledVector(this.up, Math.sin(time * 47) * strength * 0.7);
      camera.position.add(this.lastImpulse);
    }
    const damping = accelerating ? 16 : config.fovDamping;
    const fov = snap ? targetFov : MathUtils.damp(camera.fov, targetFov, damping, dt);
    if (Math.abs(fov - camera.fov) > 0.001) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    // Later frame callbacks project stars before Three's render-time matrix update. Publish the
    // final pose now, including this frame's origin rebase and impulses, to avoid trail jitter.
    camera.updateMatrixWorld();
    this.mode = mode;
    this.wasOrbiting = orbiting;
    this.resetVersion = session.resetVersion;
    this.previousShip.copy(session.position);
    this.jumping = jump.busy;
  }

  private traceOffset(session: FlightSession, direction: number) {
    this.logicalCamera.copy(session.position).addScaledVector(this.targetPosition, direction);
    const terrain = session.presentation.environment.trace(session.position, this.logicalCamera, 1);
    const station = traceStation(session.renderWorld, session.position, this.logicalCamera, 1);
    return Math.min(terrain ?? 1, station?.fraction ?? 1);
  }

  private frameWreck(session: FlightSession, point: Readonly<LogicalVector>) {
    const environment = session.presentation.environment;
    const surface = environment.sample(point, this.wreckSurface);
    this.wreckUp.set(0, 1, 0).applyQuaternion(session.orientation);
    if (surface && surface.altitude < 90)
      this.wreckUp.set(surface.normal.x, surface.normal.y, surface.normal.z);
    this.back.set(0, 0, 1).applyQuaternion(session.orientation).projectOnPlane(this.wreckUp);
    if (this.back.lengthSq() < 0.01)
      this.back.set(1, 0, 0).applyQuaternion(session.orientation).projectOnPlane(this.wreckUp);
    this.back.normalize();
    this.right.crossVectors(this.wreckUp, this.back);
    let bestClearance = -1;
    for (let side = 0; side < 4; side++) {
      this.movement
        .copy(this.back)
        .multiplyScalar(side < 2 ? 46 : -46)
        .addScaledVector(this.right, side % 2 === 0 ? 26 : -26)
        .addScaledVector(this.wreckUp, 26);
      this.logicalCamera.copy(point).add(this.movement);
      const terrain = environment.trace(point, this.logicalCamera, 1);
      const station = traceStation(session.renderWorld, point, this.logicalCamera, 1);
      const clearance = Math.min(terrain ?? 1, station?.fraction ?? 1);
      if (clearance > bestClearance) {
        bestClearance = clearance;
        this.wreckOffset.copy(this.movement).multiplyScalar(Math.max(0.015, clearance - 0.03));
      }
      if (clearance === 1) break;
    }
  }
}
