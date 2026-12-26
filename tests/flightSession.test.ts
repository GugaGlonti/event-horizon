import { PerspectiveCamera, Quaternion, Vector2, Vector3 } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Vector3 as FlightVector } from '@/engine/math/linear';
import { HYPERSPACE_ENTRY, HYPERSPACE_TIMING } from '@/engine/navigation/HyperspaceController';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { ManeuverForecast } from '@/engine/simulation/ManeuverForecast';
import { CollisionProjection } from '@/features/flight/camera/CollisionProjection';
import { FlightCamera } from '@/features/flight/camera/FlightCamera';
import { GAME_CONFIG } from '@/features/flight/config';
import { FlightSession } from '@/features/flight/FlightSession';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';

describe('flight presentation boundaries', () => {
  beforeEach(() => {
    useFlightStore.setState(useFlightStore.getInitialState(), true);
    useExplorationStore.setState(useExplorationStore.getInitialState(), true);
  });

  it('publishes telemetry at the configured cadence instead of every render frame', () => {
    const session = new FlightSession();
    useFlightStore.getState().setFlightActive(true);
    let publications = 0;
    const unsubscribe = useFlightStore.subscribe((state, previous) => {
      if (state.telemetry !== previous.telemetry) publications += 1;
    });
    for (let frame = 0; frame < 120; frame += 1) session.advance(1 / 120);
    unsubscribe();
    expect(publications).toBeGreaterThanOrEqual(9);
    expect(publications).toBeLessThanOrEqual(10);
  });

  it('tracks live braking progress and clears it on cancellation or Combat activation', () => {
    const session = new FlightSession();
    const position = new FlightVector(12_000_000, 10_000_000, 12_000_000);
    session.controller.relocate(position, new Quaternion(), 600);
    useFlightStore.getState().setFlightActive(true);
    session.toggleFlightMode();
    expect(useFlightStore.getState().combatEntryStartSpeed).toBe(600);
    expect(session.controller.weaponsEnabled).toBe(false);
    expect(session.controller.shieldsEnabled).toBe(false);
    for (let frame = 0; frame < 60; frame++) session.advance(1 / 120);
    const { combatEntryStartSpeed, telemetry } = useFlightStore.getState();
    expect(combatEntryStartSpeed).toBe(600);
    expect(telemetry.speed).toBeLessThan(600);

    session.toggleFlightMode();
    expect(useFlightStore.getState().combatEntryStartSpeed).toBeNull();
    const reentrySpeed = session.controller.speed;
    session.toggleFlightMode();
    expect(useFlightStore.getState().combatEntryStartSpeed).toBe(reentrySpeed);
    for (let frame = 0; frame < 600 && !useFlightStore.getState().telemetry.combatActive; frame++)
      session.advance(1 / 120);
    expect(useFlightStore.getState().telemetry.combatActive).toBe(true);
    expect(session.controller.weaponsEnabled).toBe(true);
    expect(session.controller.shieldsEnabled).toBe(true);
    expect(useFlightStore.getState().combatEntryStartSpeed).toBeNull();
  });

  it('holds the pose on pause, ignores a long pause, and resets the session without a camera flight-back', () => {
    const session = new FlightSession();
    const spawn = session.position.clone();
    const version = session.resetVersion;
    session.controller.step({ ...createFlightInput(), throttle: 1 }, 0.1);
    const position = new Vector3();
    const orientation = new Quaternion();
    session.controller.copyTransform(position, orientation);
    session.advance(60);
    const pausedPosition = new Vector3();
    session.controller.copyTransform(pausedPosition, orientation);
    expect(pausedPosition.equals(position)).toBe(true);
    session.reset();
    expect(session.position.equals(spawn)).toBe(true);
    expect(useFlightStore.getState().telemetry.speed).toBe(0);
    expect(session.resetVersion).toBe(version + 1);
  });

  it('updates the countdown at 20 Hz and searches escape paths at 10 Hz', () => {
    const session = new FlightSession();
    const origin = new FlightVector(12_000_000, 10_000_000, 12_000_000);
    const position = origin.clone().add(new FlightVector(0, 0, -1400));
    session.combat.simulation.obstacles.push({
      id: 'cadence-asteroid',
      kind: 'asteroid',
      radius: 25,
      position,
      previous: position.clone(),
      velocity: new FlightVector(),
      inverseMass: 0,
      layer: 2,
      mask: 5,
    });
    session.controller.relocate(origin, new Quaternion(), 600);
    useFlightStore.getState().setFlightActive(true);
    const search = vi.spyOn(ManeuverForecast.prototype, 'update');
    let warnings = 0;
    const unsubscribe = useFlightStore.subscribe((state, previous) => {
      if (state.collisionWarning && state.collisionWarning !== previous.collisionWarning)
        warnings++;
    });
    try {
      for (let frame = 0; frame < 6; frame++) session.advance(1 / 120);
      expect(warnings).toBe(1);
      expect(search).not.toHaveBeenCalled();
      for (let frame = 6; frame < 12; frame++) session.advance(1 / 120);
      expect(warnings).toBe(2);
      expect(search).toHaveBeenCalledTimes(1);
      const maneuver = session.collisionManeuver;
      for (let frame = 12; frame < 18; frame++) session.advance(1 / 120);
      expect(warnings).toBe(3);
      expect(session.collisionManeuver).toBe(maneuver);
      for (let frame = 18; frame < 120; frame++) session.advance(1 / 120);
      expect(warnings).toBe(20);
      expect(search).toHaveBeenCalledTimes(10);
    } finally {
      unsubscribe();
      search.mockRestore();
    }
  });

  it('tracks impact and close-pass guidance through map use until the course is clear', () => {
    const session = new FlightSession();
    const position = new FlightVector(12_000_000, 10_000_000, 12_000_000);
    const rock = position.clone().add(new FlightVector(0, 0, -500));
    session.combat.simulation.obstacles.push({
      id: 'test-asteroid',
      kind: 'asteroid',
      radius: 20,
      position: rock,
      previous: rock.clone(),
      velocity: new FlightVector(),
      inverseMass: 0,
      layer: 2,
      mask: 5,
    });
    const cruise = (axis: [number, number, number], elapsed = 0.1) => {
      session.controller.relocate(
        position,
        new Quaternion().setFromUnitVectors(new Vector3(0, 0, -1), new Vector3(...axis)),
        100,
      );
      session.advance(elapsed);
    };
    useFlightStore.getState().setFlightActive(true);
    cruise([0, 0, -1]);
    expect(useFlightStore.getState().collisionWarning?.name).toBe('Asteroid');
    expect(useFlightStore.getState().collisionAdvisory).toMatchObject({ closePass: null });
    expect(session.collisionForecast?.end.z).toBeCloseTo(rock.z + 25);
    expect(session.collisionManeuver?.held.points.length).toBeGreaterThan(2);
    const warning = useFlightStore.getState().collisionWarning;
    session.exploration.openMap();
    expect(useFlightStore.getState().collisionWarning).toBe(warning);
    session.advance(0.1);
    expect(useFlightStore.getState().collisionWarning?.name).toBe('Asteroid');
    expect(useFlightStore.getState().collisionWarning?.seconds).not.toBe(warning?.seconds);
    const length = Math.hypot(5.3, 100);
    cruise([5.3 / length, 0, -100 / length], 0.05);
    expect(useFlightStore.getState().collisionWarning).toBeNull();
    expect(useFlightStore.getState().collisionAdvisory?.closePass).toBe('Asteroid');
    expect(useFlightStore.getState().collisionAdvisory?.maneuver).toBeNull();
    expect(session.collisionForecast?.hazard?.id).toBe('test-asteroid');
    cruise([1, 0, 0]);
    expect(useFlightStore.getState().collisionWarning).toBeNull();
    expect(useFlightStore.getState().collisionAdvisory).toBeNull();
    expect(session.collisionForecast).toBeNull();
    expect(session.collisionManeuver).toBeNull();
    cruise([0, 0, -1]);
    expect(useFlightStore.getState().collisionWarning?.name).toBe('Asteroid');
    session.exploration.closeMap();
    expect(session.collisionForecast?.hazard?.id).toBe('test-asteroid');
  });

  it('projects one logical trajectory through both flight cameras across an origin rebase', () => {
    const session = new FlightSession();
    const rig = new FlightCamera();
    const camera = new PerspectiveCamera(60, 16 / 9, 0.1);
    const projection = new CollisionProjection();
    const viewport = { width: 1280, height: 720 };
    const endpoint = session.position.clone().add(new Vector3(18, 8, -400));
    for (const mode of ['chase', 'cockpit'] as const) {
      rig.update(camera, session, mode, 1 / 60, false);
      projection.begin(
        camera,
        session.origin.position,
        viewport,
        mode === 'cockpit' ? session : undefined,
      );
      expect(projection.trajectory(session.position, endpoint, 4, mode)).toBe(true);
      const impact = new Vector2();
      expect(projection.project(endpoint, impact)).toBe(true);
      expect(projection.end.distanceTo(impact)).toBeCloseTo(0);
      expect(projection.start.y).toBeGreaterThan(impact.y);
      const gates = projection.gates.slice(0, projection.gateCount);
      expect(gates.length).toBeGreaterThanOrEqual(2);
      expect(gates.at(-1)?.scale).toBeLessThan(gates[0]?.scale ?? 0);
      const firstGate = gates[0]?.point.clone();

      session.origin.position.x += 1024;
      session.origin.toRender(session.position, session.renderPosition);
      rig.update(camera, session, mode, 1 / 60, false);
      expect(projection.project(endpoint, new Vector2())).toBe(true);
      const afterRebase = new Vector2();
      projection.project(endpoint, afterRebase);
      expect(afterRebase.distanceTo(impact)).toBeCloseTo(0);
      expect(projection.trajectory(session.position, endpoint, 4, mode)).toBe(true);
      expect(projection.gates[0]?.point.distanceTo(firstGate ?? new Vector2())).toBeCloseTo(0);
    }

    const behind = session.position.clone().add(new Vector3(50, 0, 200));
    expect(projection.project(behind, new Vector2())).toBe(false);
    expect(projection.trajectory(session.position, behind, 4)).toBe(false);
    expect(projection.gateCount).toBe(0);
  });

  it('publishes the brace level only while every tested escape still hits within three seconds', () => {
    const session = new FlightSession();
    const origin = new FlightVector(12_000_000, 10_000_000, 12_000_000);
    const obstacles = session.combat.simulation.obstacles;
    const obstacleSlot = obstacles.length;
    const setObstacle = (id: string, distance: number) => {
      const position = origin.clone().add(new FlightVector(0, 0, -distance));
      obstacles.splice(obstacleSlot, 1, {
        id,
        kind: 'asteroid',
        radius: 25,
        position,
        previous: position.clone(),
        velocity: new FlightVector(),
        inverseMass: 0,
        layer: 2,
        mask: 5,
      });
    };
    const approach = (elapsed: number) => {
      session.controller.relocate(origin, new Quaternion(), 450);
      session.advance(elapsed);
    };
    useFlightStore.getState().setFlightActive(true);
    setObstacle('brace-test', 160);
    approach(0.1);
    expect(useFlightStore.getState().collisionWarning).toMatchObject({
      name: 'Asteroid',
      critical: true,
    });
    expect(session.collisionForecast?.warning).toBe(useFlightStore.getState().collisionWarning);
    expect(useFlightStore.getState().collisionAdvisory).toBeNull();

    setObstacle('different-asteroid', 680);
    approach(0.05);
    const warning = useFlightStore.getState().collisionWarning;
    expect(warning?.seconds).toBeLessThan(3);
    expect(warning?.critical).toBeUndefined();
    expect(session.collisionForecast?.hazard?.id).toBe('different-asteroid');
    expect(session.collisionManeuver).toBeNull();
    expect(useFlightStore.getState().collisionAdvisory).toBeNull();
    session.advance(0.05);
    expect(useFlightStore.getState().collisionAdvisory?.maneuver).toBeDefined();
    expect(useFlightStore.getState().collisionAdvisory?.maneuver).not.toBeNull();
    session.exploration.openMap('galaxy');
    setObstacle('new-threat', 160);
    approach(0.1);
    expect(useFlightStore.getState().collisionWarning?.critical).toBe(true);
  });

  it('keeps sideways trajectory gates in view when the projected endpoint is off-screen', () => {
    const camera = new PerspectiveCamera(60, 16 / 9, 0.1);
    const projection = new CollisionProjection();
    const viewport = { width: 896, height: 504 };
    camera.updateMatrixWorld();
    projection.begin(camera, new Vector3(), viewport);

    expect(projection.trajectory(new Vector3(0, 0, -14), new Vector3(190, 0, -42), 4)).toBe(true);
    expect(projection.end.x).toBeGreaterThan(viewport.width);
    expect(projection.gateCount).toBe(5);
    expect(projection.gateAngle).toBeCloseTo(90);
    for (const { point } of projection.gates) {
      expect(projection.onScreen(point, 40)).toBe(true);
    }
  });

  it('clips an off-screen maneuver limit to the windshield and keeps the held path distinct', () => {
    const camera = new PerspectiveCamera(78, 896 / 560, 0.1);
    const projection = new CollisionProjection();
    const viewport = { width: 896, height: 560 };
    const start = new FlightVector();
    camera.position.fromArray(GAME_CONFIG.camera.cockpitOffset);
    camera.updateMatrixWorld();
    projection.begin(camera, new Vector3(), viewport, {
      renderPosition: new Vector3(),
      orientation: new Quaternion(),
    });
    const heldPoint = new FlightVector(36, 0, -180);
    const held = {
      points: [
        { position: start, seconds: 0 },
        { position: new FlightVector(6, 0, -50), seconds: 0.5 },
        { position: heldPoint, seconds: 2 },
      ],
      comparisonPoint: heldPoint,
      clearance: 18,
      obstruction: null,
      peakCourseRate: 6,
    };
    const outside = new FlightVector(400, 0, -180);
    const best = { ...held, comparisonPoint: outside, clearance: 50 };
    projection.maneuver(
      {
        held,
        best,
        comparisonSeconds: 2,
        courseRate: 4,
        availableCourseRate: 20,
        brake: false,
        critical: false,
      },
      start,
      new FlightVector(0, 0, -100),
    );

    const gates = projection.maneuverGates.filter(({ visible }) => visible);
    expect(gates.length).toBeGreaterThan(0);
    expect(gates.every(({ point }) => projection.onScreen(point, 24))).toBe(true);
    expect(projection.maneuverRange.visible).toBe(true);
    expect(projection.onScreen(projection.maneuverRange.to, 23)).toBe(true);
    expect(projection.maneuverRange.to.x).toBeGreaterThan(projection.maneuverRange.from.x);
  });

  it('keeps cockpit collision cues inside the canopy as the lens widens', () => {
    const viewport = { width: 896, height: 560 };
    const camera = new PerspectiveCamera(78, viewport.width / viewport.height, 0.1);
    const projection = new CollisionProjection();
    const cockpit = { renderPosition: new Vector3(), orientation: new Quaternion() };
    const centre = new Vector2(viewport.width / 2, viewport.height / 2);
    const sideWindow = new Vector2(32, centre.y);
    const nearRib = new Vector2(240, centre.y);
    const dashboard = new Vector2(centre.x, viewport.height - 25);
    camera.position.fromArray(GAME_CONFIG.camera.cockpitOffset);
    camera.updateMatrixWorld();

    projection.begin(camera, new Vector3(), viewport, cockpit);
    expect(projection.onScreen(centre, 24)).toBe(true);
    expect(projection.onScreen(sideWindow, 24)).toBe(false);
    expect(projection.onScreen(dashboard, 24)).toBe(false);
    expect(projection.onScreen(nearRib, 12)).toBe(true);

    expect(projection.trajectory(new Vector3(), new Vector3(700, 0, -400), 4, 'cockpit')).toBe(
      true,
    );
    expect(projection.gateCount).toBe(0);

    camera.fov = 90;
    camera.updateProjectionMatrix();
    projection.begin(camera, new Vector3(), viewport, cockpit);
    expect(projection.onScreen(nearRib, 12)).toBe(false);
    projection.begin(camera, new Vector3(), viewport);
    expect(projection.onScreen(sideWindow, 24)).toBe(true);
  });

  it('switches between chase and cockpit without changing the simulation pose', () => {
    const session = new FlightSession();
    const rig = new FlightCamera();
    const camera = new PerspectiveCamera();
    rig.update(camera, session, 'chase', 1 / 60, false);
    expect(
      camera.position
        .clone()
        .sub(session.renderPosition)
        .distanceTo(new Vector3(...GAME_CONFIG.camera.chaseOffset)),
    ).toBeLessThan(1e-10);
    rig.update(camera, session, 'cockpit', 1 / 60, false);
    const cockpitOffset = camera.position.clone().sub(session.renderPosition);
    expect(cockpitOffset.distanceTo(new Vector3(...GAME_CONFIG.camera.cockpitOffset))).toBeLessThan(
      1e-10,
    );
    const pose = new Vector3();
    session.controller.copyTransform(pose, new Quaternion());
    expect(pose.equals(session.position)).toBe(true);
    expect(session.orientation.equals(new Quaternion())).toBe(true);
  });

  it('frames the rear view above the rolled ship and tilts down toward it', () => {
    const session = new FlightSession();
    const camera = new PerspectiveCamera();
    const rig = new FlightCamera();
    const rotation = new Quaternion()
      .setFromAxisAngle(new Vector3(0, 1, 0), 0.8)
      .multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.6));
    session.orientation.copy(rotation);
    const aft = new Vector3(0, 0, 1).applyQuaternion(rotation);
    const up = new Vector3(0, 1, 0).applyQuaternion(rotation);
    rig.update(camera, session, 'cockpit', 1 / 60, true);
    rig.update(camera, session, 'rear', 1 / 60, true);
    const direction = camera.getWorldDirection(new Vector3());
    const pitch = GAME_CONFIG.camera.rearPitchDown;
    expect(direction.dot(aft)).toBeCloseTo(Math.cos(pitch), 10);
    expect(direction.dot(up)).toBeCloseTo(-Math.sin(pitch), 10);
    const right = new Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
    expect(right.distanceTo(new Vector3().crossVectors(aft, up))).toBeLessThan(1e-10);
    const offset = camera.position.clone().sub(session.renderPosition);
    expect(offset.dot(up)).toBeCloseTo(GAME_CONFIG.camera.rearHeight);
    expect(offset.dot(aft)).toBeLessThan(0);
    expect(session.orientation.equals(rotation)).toBe(true);
    rig.update(camera, session, 'chase', 1 / 60, true);
    expect(camera.getWorldDirection(new Vector3()).dot(aft)).toBeCloseTo(-1);
  });

  it.each(['chase', 'rear'] as const)(
    'keeps the %s follow offset when a desktop window is resized',
    (mode) => {
      const session = new FlightSession();
      const pose = session.position.clone();
      const camera = new PerspectiveCamera(62, 16 / 9);
      const rig = new FlightCamera();
      rig.update(camera, session, mode, 1 / 60, true);
      const position = camera.position.clone();
      camera.aspect = 800 / 1000;
      camera.updateProjectionMatrix();
      rig.update(camera, session, mode, 1 / 60, true);
      expect(camera.position.distanceTo(position)).toBeLessThan(1e-10);
      expect(session.position.equals(pose)).toBe(true);
    },
  );

  it('rebases the chase camera without changing its logical position or introducing a follow jump', () => {
    const session = new FlightSession();
    const camera = new PerspectiveCamera();
    const rig = new FlightCamera();
    rig.update(camera, session, 'chase', 1 / 60, false);
    const logicalCamera = camera.position.clone().add(session.origin.position);
    session.origin.position.x += 1024;
    session.origin.toRender(session.position, session.renderPosition);
    rig.update(camera, session, 'chase', 1 / 60, false);
    expect(
      camera.position.clone().add(session.origin.position).distanceTo(logicalCamera),
    ).toBeLessThan(1e-8);
  });

  it.each([30, 60, 120])('holds chase framing at high speed across origin cells at %s Hz', (hz) => {
    const session = new FlightSession();
    const camera = new PerspectiveCamera();
    const rig = new FlightCamera();
    rig.update(camera, session, 'chase', 1 / hz, true);
    const offset = camera.position.clone().sub(session.renderPosition);
    for (let frame = 0; frame < hz * 3; frame++) {
      session.position.add(new Vector3(18000 / hz, 12000 / hz, -24000 / hz));
      session.origin.update(session.position);
      session.origin.toRender(session.position, session.renderPosition);
      const position = session.position.clone();
      rig.update(camera, session, 'chase', 1 / hz, true);
      expect(camera.position.clone().sub(session.renderPosition).distanceTo(offset)).toBeLessThan(
        1e-7,
      );
      expect(session.position.equals(position)).toBe(true);
    }
  });

  it('uses a stable field of view for reduced motion', () => {
    const session = new FlightSession();
    const camera = new PerspectiveCamera();
    const rig = new FlightCamera();
    for (let tick = 0; tick < 1000; tick += 1)
      session.controller.step({ ...createFlightInput(), throttle: 1 }, 1 / 120);
    rig.update(camera, session, 'chase', 1 / 60, true);
    expect(camera.fov).toBe(GAME_CONFIG.camera.chaseFov);
    rig.update(camera, session, 'cockpit', 1 / 60, false);
    expect(camera.fov).toBeGreaterThan(GAME_CONFIG.camera.cockpitFov);
  });

  it.each(['chase', 'cockpit'] as const)(
    'peaks the %s lens during the launch strike and settles before the cloud wipe',
    (mode) => {
      const session = new FlightSession();
      const jump = session.exploration.jump;
      jump.phase = 'ACCELERATING';
      for (const fps of [30, 60, 120]) {
        const camera = new PerspectiveCamera();
        const rig = new FlightCamera();
        let widest = 0;
        let peakTime = 0;
        const baseline =
          mode === 'chase' ? GAME_CONFIG.camera.chaseFov : GAME_CONFIG.camera.cockpitFov;
        for (let frame = 0; frame <= 3 * fps; frame++) {
          jump.elapsed = frame / fps;
          rig.update(camera, session, mode, 1 / fps, false);
          if (camera.fov > widest) {
            widest = camera.fov;
            peakTime = jump.elapsed;
          }
          if (jump.coverage > 0) expect(camera.fov).toBeCloseTo(baseline + 3, 1);
        }
        expect(widest - baseline).toBeGreaterThan(8);
        expect(peakTime).toBeGreaterThanOrEqual(1.95);
        expect(peakTime).toBeLessThanOrEqual(2.2);
      }
    },
  );

  it('gives the cockpit a bounded impulse without accumulation, then settles or suppresses it', () => {
    const session = new FlightSession();
    const camera = new PerspectiveCamera();
    const rig = new FlightCamera();
    const jump = session.exploration.jump;
    jump.phase = 'ACCELERATING';
    jump.elapsed = HYPERSPACE_TIMING.ACCELERATING * HYPERSPACE_ENTRY.impactStart + 0.06;
    const baseline = session.renderPosition
      .clone()
      .add(new Vector3(...GAME_CONFIG.camera.cockpitOffset));
    rig.update(camera, session, 'cockpit', 1 / 120, false);
    const offset = camera.position.clone().sub(baseline);
    expect(offset.length()).toBeGreaterThan(0.01);
    expect(offset.length()).toBeLessThan(0.2);
    for (let frame = 0; frame < 30; frame++) rig.update(camera, session, 'cockpit', 0, false);
    expect(camera.position.clone().sub(baseline).distanceTo(offset)).toBeLessThan(1e-8);
    rig.update(camera, session, 'cockpit', 1 / 120, true);
    expect(camera.position.distanceTo(baseline)).toBeLessThan(1e-8);
    jump.phase = 'HYPERSPACE';
    jump.distance = 100;
    const journey = session.journey;
    journey.begin(session.position, session.orientation, new Vector3(0, 0, -1));
    const position = new Vector3();
    let peak = 0;
    for (let frame = 0; frame < 1200; frame++) {
      jump.elapsed = 1 + frame / 120;
      jump.flightElapsed = jump.journeyElapsed;
      journey.sample(jump, position, session.orientation);
      rig.update(camera, session, 'cockpit', 1 / 120, false);
      const seat = new Vector3(...GAME_CONFIG.camera.cockpitOffset)
        .applyQuaternion(camera.quaternion)
        .add(session.renderPosition)
        .add(journey.shipOffset);
      const distance = camera.position.distanceTo(seat);
      expect(distance).toBeLessThan(0.07);
      peak = Math.max(peak, distance);
      const held = camera.position.clone();
      rig.update(camera, session, 'cockpit', 0, false);
      expect(camera.position.distanceTo(held)).toBeLessThan(1e-8);
      rig.update(camera, session, 'cockpit', 1 / 120, true);
      expect(camera.position.distanceTo(baseline)).toBeLessThan(1e-8);
    }
    expect(peak).toBeGreaterThan(0.04);
    session.exploration.dispose();
  });

  it('tracks across the ship in cruise, holds on pause and releases before arrival', () => {
    const session = new FlightSession();
    const jump = session.exploration.jump;
    jump.phase = 'HYPERSPACE';
    const camera = new PerspectiveCamera(62, 16 / 9);
    const rig = new FlightCamera();
    const sample = (p: number, reduced = false) => {
      jump.elapsed = p * jump.duration('HYPERSPACE');
      rig.update(camera, session, 'chase', 1 / 60, reduced);
      return camera.position.clone().sub(session.renderPosition);
    };
    const normal = sample(0);
    const arc = sample(0.45);
    expect(Math.abs(arc.x)).toBeGreaterThan(5);
    expect(arc.length()).toBeGreaterThan(normal.length());
    expect(arc.length()).toBeLessThan(80);
    expect(Math.abs(session.renderPosition.clone().project(camera).x)).toBeLessThan(0.45);
    session.exploration.suspend();
    expect(sample(0.45).distanceTo(arc)).toBeLessThan(1e-8);
    session.exploration.resumeJourney();
    expect(sample(0.45, true).distanceTo(normal)).toBeLessThan(1e-8);
    expect(sample(1).distanceTo(normal)).toBeLessThan(1e-8);
    session.exploration.dispose();
  });

  it('keeps cinematic camera lag bounded while the departure crosses render-origin cells', () => {
    const session = new FlightSession();
    const camera = new PerspectiveCamera();
    const rig = new FlightCamera();
    session.exploration.jump.phase = 'ACCELERATING';
    rig.update(camera, session, 'chase', 1 / 60, false);
    for (let frame = 0; frame < 20; frame += 1) {
      session.position.z -= 100000;
      session.origin.update(session.position);
      session.origin.toRender(session.position, session.renderPosition);
      rig.update(camera, session, 'chase', 1 / 60, false);
      expect(camera.position.distanceTo(session.renderPosition)).toBeLessThan(20);
    }
  });

  it.each(['chase', 'cockpit', 'rear'] as const)(
    'keeps the %s star projection coherent before rendering across rapid origin shifts',
    (mode) => {
      const session = new FlightSession();
      const camera = new PerspectiveCamera(62, 16 / 9);
      const rig = new FlightCamera();
      const direction = new Vector3(0.3, 0.14, -1).normalize();
      session.orientation.setFromUnitVectors(new Vector3(0, 0, -1), direction);
      const viewDirection = direction.clone().multiplyScalar(mode === 'rear' ? -1 : 1);
      session.exploration.jump.phase = 'ACCELERATING';
      rig.update(camera, session, mode, 1 / 60, false);
      camera.updateMatrixWorld();
      const axis = new Vector3();
      const baseline = session.renderPosition
        .clone()
        .addScaledVector(viewDirection, GAME_CONFIG.environment.starRadius)
        .project(camera);
      for (let frame = 0; frame < 20; frame += 1) {
        session.position.addScaledVector(direction, 100000);
        session.origin.update(session.position);
        session.origin.toRender(session.position, session.renderPosition);
        rig.update(camera, session, mode, 1 / 60, false);
        // Star uniforms are sampled before Three updates matrices for the actual draw.
        axis
          .copy(session.renderPosition)
          .addScaledVector(viewDirection, GAME_CONFIG.environment.starRadius);
        const beforeDraw = axis.clone().project(camera);
        camera.updateMatrixWorld();
        const atDraw = axis.clone().project(camera);
        expect(beforeDraw.distanceTo(atDraw)).toBeLessThan(1e-10);
        expect(beforeDraw.distanceTo(baseline)).toBeLessThan(1e-8);
      }
    },
  );

  it.each(['chase', 'cockpit', 'rear'] as const)(
    'preserves the %s camera offset and FOV across the masked system handoff',
    async (mode) => {
      const session = new FlightSession();
      const camera = new PerspectiveCamera();
      const rig = new FlightCamera();
      session.exploration.selectDestination('vesper');
      session.exploration.beginJump();
      await vi.waitFor(() => expect(session.exploration.jump.prepared).toBe(true));
      const revision = session.resetVersion;
      let committed = false;
      let resumed = false;
      for (let frame = 0; frame < 4000; frame += 1) {
        const previous = session.exploration.jump.phase;
        const offset = camera.position.clone().sub(session.renderPosition);
        const fov = camera.fov;
        session.advance(1 / 120);
        rig.update(camera, session, mode, 1 / 120, false);
        if (previous === 'HYPERSPACE' && session.exploration.jump.phase === 'EXITING') {
          expect(session.resetVersion).toBe(revision);
          expect(
            camera.position.clone().sub(session.renderPosition).distanceTo(offset),
          ).toBeLessThan(0.01);
          expect(Math.abs(camera.fov - fov)).toBeLessThan(0.2);
          committed = true;
        }
        if (session.exploration.jump.phase === 'EXITING')
          session.exploration.markArrivalReady(session.exploration.world.definition.id);
        if (previous === 'EXITING' && session.exploration.jump.phase === 'COOLDOWN') {
          expect(Math.abs(camera.fov - fov)).toBeLessThan(0.2);
          resumed = true;
          break;
        }
      }
      expect(committed).toBe(true);
      expect(resumed).toBe(true);
      session.exploration.dispose();
    },
  );
});
