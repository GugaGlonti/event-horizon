import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { arrivalTarget } from '@/engine/navigation/contacts';
import {
  HYPERSPACE_ENTRY,
  HYPERSPACE_EXIT,
  HYPERSPACE_TIMING,
  type HyperspaceController,
  smoothRamp,
} from '@/engine/navigation/HyperspaceController';
import type { FlightSession } from '@/features/flight/FlightSession';

// Ship-local azimuth starts at the engines. Distance and forward lead scale with the hull.
const shots = [
  // Open on the engines and arc out over the starboard wing.
  {
    seconds: 8,
    azimuth: [0.35, 1.15],
    elevation: [0.16, 0.32],
    distance: [0.9, 1.4],
    lead: 0.13,
    fov: 44,
  },
  // Track the nose from ahead, crossing the centreline.
  {
    seconds: 6,
    azimuth: [2.67, 3.64],
    elevation: [0.24, 0.09],
    distance: [1.32, 0.96],
    lead: 0,
    fov: 40,
  },
  // Pull up to reveal the landscape and the flight path.
  {
    seconds: 9,
    azimuth: [-0.87, -0.15],
    elevation: [0.52, 1.12],
    distance: [1.55, 2.65],
    lead: 0.24,
    fov: 50,
  },
  // Let the ship overtake the camera on the port side.
  {
    seconds: 7,
    azimuth: [-2.32, -0.66],
    elevation: [0.1, 0.17],
    distance: [1.5, 1.03],
    lead: 0.15,
    fov: 38,
  },
] as const;

function interpolate([start, end]: readonly [number, number], t: number) {
  return MathUtils.lerp(start, end, t);
}

const up = new Vector3(0, 1, 0);
const sideCut = (HYPERSPACE_ENTRY.impactStart + HYPERSPACE_ENTRY.surgeEnd) / 2;

function jumpShot(jump: HyperspaceController) {
  switch (jump.phase) {
    case 'IDLE':
      return null;
    case 'ALIGNMENT':
      return 'engines';
    case 'ACCELERATING':
      return jump.progress < sideCut ? 'engines' : 'side';
    case 'HYPERSPACE':
      return 'front';
    case 'EXITING':
      return jump.progress < HYPERSPACE_EXIT.revealStart ? 'front' : 'arrival';
    case 'COOLDOWN':
      return 'arrival';
  }
}

/** Sample a continuous arc within each shot and cut directly between shots. */
export class CinematicCamera {
  readonly offset = new Vector3();
  readonly rotation = new Quaternion();
  fov: number = shots[0].fov;
  private readonly focus = new Vector3();
  private readonly view = new Matrix4();
  private readonly pan = new Quaternion();
  private index = 0;
  private elapsed = 0;
  private jumpView: ReturnType<typeof jumpShot> = null;
  private arrivalYaw = 0;

  sample(
    session: FlightSession,
    dt: number,
    reset: boolean,
    reduced: boolean,
    scale: number,
    aspect: number,
  ) {
    const jump = session.exploration.jump;
    const view = jumpShot(jump);
    const changed = reset || this.jumpView !== view;
    this.jumpView = view;
    if (view) {
      // Hold the final bearing through cooldown even if the pilot changes the lock.
      if (changed && view === 'arrival') this.frameArrival(session);
      this.sampleJump(jump, reduced, scale * Math.max(1, 1.25 / aspect));
      return changed;
    }
    if (changed) {
      this.index = 0;
      this.elapsed = 0;
    } else {
      this.elapsed += dt;
    }
    const cut = this.elapsed >= this.shot.seconds;
    if (cut) {
      this.elapsed -= this.shot.seconds;
      this.index = (this.index + 1) % shots.length;
    }
    const shot = this.shot;
    this.fov = shot.fov;
    // Reduced motion keeps the cuts but holds each composition still.
    const t = reduced ? 0.5 : this.elapsed / shot.seconds;
    const radius = scale * interpolate(shot.distance, t) * Math.max(1, 1.25 / aspect);
    this.offset.setFromSphericalCoords(
      radius,
      Math.PI / 2 - interpolate(shot.elevation, t),
      interpolate(shot.azimuth, t),
    );
    this.focus.set(0, 0, -shot.lead * scale);
    this.rotation.setFromRotationMatrix(this.view.lookAt(this.offset, this.focus, up));
    return changed || cut;
  }

  private get shot() {
    return shots[this.index] ?? shots[0];
  }

  private frameArrival(session: FlightSession) {
    const { world, navigation } = session.exploration;
    const id = navigation.targetId ?? world.definition.defaultTargetId;
    this.arrivalYaw = 0;
    if (!id) return;
    const body = arrivalTarget(world.definition, id)?.body;
    const center = world.positions.get(body?.id ?? id);
    if (!center) return;
    this.focus
      .copy(center)
      .sub(session.journey.arrivalPosition)
      .applyQuaternion(this.pan.copy(session.orientation).invert());
    this.arrivalYaw = Math.atan2(-this.focus.x, -this.focus.z);
  }

  /** All four shots use journey progress. Neither pauses nor readiness holds advance a cut. */
  private sampleJump(jump: HyperspaceController, reduced: boolean, scale: number) {
    const { phase, progress } = jump;
    const side = (jump.variation & 1) === 0 ? 1 : -1;
    this.focus.set(0, 0, 0);
    if (this.jumpView === 'engines') {
      // Push in on the nozzles, above the wake, until the ignition strike.
      const end = jump.duration('ALIGNMENT') + sideCut * HYPERSPACE_TIMING.ACCELERATING;
      const t = reduced ? 0.8 : smoothRamp(0, end, jump.journeyElapsed);
      this.offset.set(side * (0.4 - 0.28 * t), 0.3 - 0.1 * t, 1.05 - 0.38 * t);
      this.focus.z = 0.14;
      this.fov = 46;
    } else if (this.jumpView === 'side') {
      // Let the ship pull ahead as the trails lengthen across the frame.
      const t = reduced ? 0.5 : smoothRamp(sideCut, 1, progress);
      this.offset.set(side * (1.08 + 0.38 * t), 0.12 + 0.1 * t, 0.12 + 0.63 * t);
      this.focus.z = -0.15 + 0.33 * t;
      this.fov = 48;
    } else if (this.jumpView === 'front') {
      // Look aft through the whole masked handoff. Cut wide only at the exit flash.
      const t = reduced ? 0.5 : phase === 'EXITING' ? 1 : smoothRamp(0, 0.94, progress);
      this.offset.set(side * (0.34 - 0.68 * t), 0.22 - 0.15 * t, -1.32 + 0.29 * t);
      this.fov = 48;
    } else {
      const t = reduced
        ? 1
        : phase === 'COOLDOWN'
          ? 1
          : smoothRamp(HYPERSPACE_EXIT.revealStart, 1, progress);
      const yaw = this.arrivalYaw;
      this.offset.setFromSphericalCoords(
        1.48 + 0.97 * t,
        Math.PI / 2 - 0.14,
        yaw * (0.18 + 0.27 * t),
      );
      this.fov = 62;
    }
    // Leave the entire hull in front of the 80 m mask on narrow windows.
    this.offset.multiplyScalar(scale).clampLength(0, 60);
    this.focus.multiplyScalar(scale);
    this.rotation.setFromRotationMatrix(this.view.lookAt(this.offset, this.focus, up));
    if (this.jumpView === 'arrival') {
      this.rotation.multiply(this.pan.setFromAxisAngle(up, this.arrivalYaw < 0 ? -0.23 : 0.23));
    }
  }
}
