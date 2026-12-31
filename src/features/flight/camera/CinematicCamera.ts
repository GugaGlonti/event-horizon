import { MathUtils, Matrix4, Quaternion, Vector3 } from 'three';
import { arrivalTarget } from '@/engine/navigation/contacts';
import {
  HYPERSPACE_ENTRY,
  HYPERSPACE_EXIT,
  HYPERSPACE_TIMING,
  type HyperspaceController,
  smoothRamp,
} from '@/engine/navigation/HyperspaceController';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import type { FlightSession } from '@/features/flight/FlightSession';
import { CinematicDirector } from './CinematicDirector';

// Ship-local azimuth starts at the engines. Distance and forward lead scale with the hull.
const shots = [
  // Open on the engines and arc out over the starboard wing.
  {
    kind: 'arc',
    name: 'engines',
    seconds: 8,
    azimuth: [0.35, 1.15],
    elevation: [0.16, 0.32],
    distance: [0.9, 1.4],
    lead: 0.13,
    fov: 44,
  },
  // Track the nose from ahead, crossing the centreline.
  {
    kind: 'arc',
    name: 'nose',
    seconds: 6,
    azimuth: [2.67, 3.64],
    elevation: [0.24, 0.09],
    distance: [1.32, 0.96],
    lead: 0,
    fov: 40,
  },
  { kind: 'wide', seconds: 11, distance: [8, 13], fov: 56 },
  // Let the ship overtake the camera on the port side.
  {
    kind: 'arc',
    name: 'overtake',
    seconds: 7,
    azimuth: [-2.32, -0.66],
    elevation: [0.1, 0.17],
    distance: [1.5, 1.03],
    lead: 0.15,
    fov: 38,
  },
  // Drift alongside the ship while it crosses the frame.
  { kind: 'side', seconds: 10, distance: [5.4, 4.2], fov: 42 },
  // Pull up to reveal the landscape and the flight path.
  {
    kind: 'arc',
    name: 'overhead',
    seconds: 9,
    azimuth: [-0.87, -0.15],
    elevation: [0.52, 1.12],
    distance: [1.55, 2.65],
    lead: 0.24,
    fov: 50,
  },
  { kind: 'flyby', seconds: 8, fov: 36 },
  { kind: 'panorama', seconds: 13, distance: [5, 8], fov: 64 },
] as const;

const horizons = {
  approach: { kind: 'approach', distance: [3, 10], fov: 58 },
  limb: { kind: 'limb', distance: [15, 15], fov: 10 },
} as const;

function interpolate([start, end]: readonly [number, number], t: number) {
  return MathUtils.lerp(start, end, t);
}

const origin = new Vector3();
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
  private readonly radial = new Vector3();
  private readonly tangent = new Vector3();
  private readonly frameUp = new Vector3();
  private readonly passAnchor = new Vector3();
  private readonly passFrame = new Quaternion();
  private passSpeed = 0;
  private horizonBody: CelestialDefinition | null = null;
  private horizonAngle = Math.PI / 2;
  private readonly director = new CinematicDirector();
  private alternate = false;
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
      this.alternate = false;
      this.director.reset(session);
    } else {
      this.elapsed += dt;
    }
    const event = changed ? null : this.director.event(session, dt);
    const scheduled = this.elapsed >= this.shot.seconds;
    if (scheduled || event) {
      this.elapsed = event ? 0 : this.elapsed - this.shot.seconds;
      this.index = (this.index + 1) % shots.length;
      if (!this.index) this.alternate = !this.alternate;
    }
    const base = this.shot;
    let cut = changed || scheduled || !!event;
    if (cut) {
      const slot = base.kind === 'arc' ? base.name : base.kind;
      this.director.select(session, slot, this.alternate, base.seconds, event);
    }
    if (reduced && !cut) return false;
    // Reduced motion keeps the cuts but holds each composition still.
    const t = reduced ? 0.5 : this.elapsed / base.seconds;
    const size = scale * Math.max(1, 1.25 / aspect);
    const context = this.director.shot;
    const horizon = context === 'approach' || context === 'limb';
    if (context && !horizon) {
      const lens = this.director.sample(session, t, size, aspect, this.offset, this.rotation);
      if (lens !== null) {
        this.fov = lens;
        return cut;
      }
      // A departing partner or an observer left behind cuts back to the scheduled view.
      this.director.shot = null;
      cut = true;
    }
    const shot = horizon ? horizons[context] : base;
    this.fov = shot.fov;
    if (shot.kind === 'arc') {
      this.offset.setFromSphericalCoords(
        size * interpolate(shot.distance, t),
        Math.PI / 2 - interpolate(shot.elevation, t),
        interpolate(shot.azimuth, t),
      );
      this.focus.set(0, 0, -shot.lead * scale);
      this.rotation.setFromRotationMatrix(this.view.lookAt(this.offset, this.focus, up));
    } else if (shot.kind === 'side') {
      const along = (0.5 - t) * Math.min(3.2, 1.8 * aspect);
      this.offset.set(interpolate(shot.distance, t), 0.8, -along).multiplyScalar(size);
      this.focus.set(0, 0, -along * size);
      this.rotation.setFromRotationMatrix(this.view.lookAt(this.offset, this.focus, up));
    } else {
      if (shot.kind === 'flyby') {
        this.flyby(session, size, shot.seconds, t, cut, reduced);
      } else {
        if (cut) this.frameHorizon(session);
        else this.followHorizon(session);
        this.landscape(size * interpolate(shot.distance, t), t, shot.kind);
      }
      // These views keep their own horizon even when the pilot rolls. Return the same
      // ship-local pose as the arcs so FlightCamera can apply its usual clearance checks.
      this.pan.copy(session.orientation).invert();
      this.offset.applyQuaternion(this.pan);
      this.rotation.premultiply(this.pan);
    }
    return cut;
  }

  private get shot() {
    return shots[this.index] ?? shots[0];
  }

  // Choose the largest apparent disc once per cut. Keep the horizon stable through banks.
  private frameHorizon(session: FlightSession) {
    const world = session.renderWorld;
    let largest = 0;
    this.horizonBody = null;
    this.radial.copy(up).applyQuaternion(session.orientation);
    for (const body of world.definition.bodies) {
      if (body.kind === 'star') continue;
      const center = world.positions.get(body.id);
      if (!center) continue;
      this.focus.copy(session.position).sub(center);
      const distance = this.focus.length();
      if (distance > 0 && body.radius / distance > largest) {
        largest = body.radius / distance;
        this.horizonBody = body;
        this.radial.copy(this.focus).normalize();
      }
    }
    this.horizonAngle = largest ? Math.asin(Math.min(1, largest)) : Math.PI / 2;
    // Start from the projected flight heading so the wide view sees the hull broadside.
    this.tangent.set(0, 0, -1).applyQuaternion(session.orientation).projectOnPlane(this.radial);
    if (this.tangent.lengthSq() < 0.01)
      this.tangent.set(1, 0, 0).applyQuaternion(session.orientation).projectOnPlane(this.radial);
    this.tangent.normalize();
  }

  private followHorizon(session: FlightSession) {
    const body = this.horizonBody;
    const center = body && session.renderWorld.positions.get(body.id);
    if (!body || !center) return;
    this.focus.copy(session.position).sub(center);
    this.horizonAngle = Math.asin(Math.min(1, body.radius / this.focus.length()));
    this.focus.normalize();
    this.tangent.applyQuaternion(this.pan.setFromUnitVectors(this.radial, this.focus));
    this.radial.copy(this.focus);
  }

  private landscape(radius: number, t: number, kind: 'approach' | 'limb' | 'wide' | 'panorama') {
    const panorama = kind === 'panorama' || kind === 'approach';
    const telephoto = kind === 'limb';
    const sweep = panorama ? MathUtils.lerp(2.85, 1.35, t) : 1.12 + 0.31 * t;
    const angle = Math.max(
      0,
      this.horizonAngle - (telephoto ? 0.012 : panorama ? 0.24 * (1 - t) : 0.05),
    );
    this.focus.copy(this.tangent).applyAxisAngle(this.radial, sweep);
    this.offset
      .copy(this.radial)
      .multiplyScalar(Math.cos(angle))
      .addScaledVector(this.focus, -Math.sin(angle))
      .multiplyScalar(radius);
    this.frameUp
      .copy(this.radial)
      .multiplyScalar(Math.sin(angle))
      .addScaledVector(this.focus, Math.cos(angle));
    this.rotation.setFromRotationMatrix(this.view.lookAt(this.offset, origin, this.frameUp));
    this.rotation.multiply(
      this.pan.setFromAxisAngle(up, telephoto ? 0.034 : panorama ? -0.22 : 0.19),
    );
  }

  private flyby(
    session: FlightSession,
    size: number,
    seconds: number,
    t: number,
    cut: boolean,
    reduced: boolean,
  ) {
    if (cut) {
      this.focus.copy(session.combat.simulation.player.velocity);
      this.passSpeed = this.focus.length();
      if (this.passSpeed < 1) this.focus.set(0, 0, -1).applyQuaternion(session.orientation);
      this.frameUp.copy(up).applyQuaternion(session.orientation);
      this.passFrame.setFromRotationMatrix(this.view.lookAt(origin, this.focus, this.frameUp));
      // Anchor beside the projected midpoint in logical coordinates, across origin shifts.
      this.passAnchor
        .copy(session.position)
        .addScaledVector(this.focus, seconds / 2 - this.elapsed);
    }
    this.offset.set(1.9, 0.45, 0).multiplyScalar(size);
    if (!reduced && this.passSpeed >= 12 && this.passSpeed <= 150) {
      this.focus
        .subVectors(this.passAnchor, session.position)
        .applyQuaternion(this.pan.copy(this.passFrame).invert());
      this.offset.add(this.focus);
      // A hard turn must never take the hull through the lens or leave it kilometres away.
      this.offset.x = Math.max(size, this.offset.x);
      this.offset.clampLength(0, 620);
    } else if (!reduced) {
      // At rest or extreme cruise, move the camera to keep the crossing legible.
      this.offset.z = (t - 0.5) * seconds * MathUtils.clamp(this.passSpeed, 40, 150);
    }
    this.rotation.setFromRotationMatrix(this.view.lookAt(this.offset, origin, up));
    this.offset.applyQuaternion(this.passFrame);
    this.rotation.premultiply(this.passFrame);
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

  /** All four jump shots use journey progress. Neither pauses nor readiness holds advance a cut. */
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
