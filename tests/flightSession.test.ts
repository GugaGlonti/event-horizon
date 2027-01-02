import { PerspectiveCamera, Quaternion, Vector2, Vector3 } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PRACTICE_TARGET } from '@/engine/combat/config';
import { Vector3 as FlightVector } from '@/engine/math/linear';
import { HYPERSPACE_ENTRY, HYPERSPACE_TIMING } from '@/engine/navigation/HyperspaceController';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { ManeuverForecast } from '@/engine/simulation/ManeuverForecast';
import { heliosStation } from '@/engine/stations/helios';
import { portPose } from '@/engine/stations/stationGeometry';
import { CollisionProjection } from '@/features/flight/camera/CollisionProjection';
import { FlightCamera } from '@/features/flight/camera/FlightCamera';
import { computerScreen } from '@/features/flight/cockpit/computer';
import { collisionCue } from '@/features/flight/collisionCue';
import { GAME_CONFIG } from '@/features/flight/config';
import { FlightSession } from '@/features/flight/FlightSession';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';
import { placeSightFlight } from '../scripts/planetaryFixtures';

describe('flight presentation boundaries', () => {
  beforeEach(() => {
    useFlightStore.setState(useFlightStore.getInitialState(), true);
    useExplorationStore.setState(useExplorationStore.getInitialState(), true);
  });

  it('inspects one instrument without changing the route, flight controls or warning state', () => {
    const session = new FlightSession();
    session.selectInstrumentPage('Drive');
    expect(useFlightStore.getState().instrumentPage).toBeNull();
    useFlightStore.setState({
      rendererReady: true,
      phase: 'flying',
      destinationFuel: { range: 24000, warning: true },
    });
    const state = useFlightStore.getState();
    const navigation = useExplorationStore.getState();
    const combat = useCombatStore.getState().readout;
    session.selectInstrumentPage('Drive');
    expect(useFlightStore.getState()).toEqual({ ...state, instrumentPage: 'Drive' });
    const screen = computerScreen(
      'Drive',
      session,
      state,
      combat,
      navigation,
      null,
      null,
      undefined,
    );
    expect(screen.lines).toContainEqual(['Set range', '24.0 km']);
    expect(screen.lines).toContainEqual(['Acceleration', '—']);
    expect(screen.lines).toContainEqual(['Braking · inertial', '0 m']);
    session.selectInstrumentPage('Planet');
    expect(useFlightStore.getState().instrumentPage).toBe('Planet');
    expect(
      computerScreen('Planet', session, state, combat, navigation, null, null, undefined),
    ).toEqual({
      title: 'Planet',
      status: 'Out of range',
      lines: [],
    });
    session.selectInstrumentPage('Planet');
    expect(useFlightStore.getState()).toEqual(state);
    expect(useCombatStore.getState().readout).toBe(combat);
    expect(useExplorationStore.getState()).toBe(navigation);
    useFlightStore.setState({ pauseMenuOpen: true });
    session.selectInstrumentPage('Weapons');
    expect(useFlightStore.getState().instrumentPage).toBeNull();
  });

  it('keeps the Helios deck under a parked pilot across partial ticks, pauses and resets', () => {
    const session = new FlightSession();
    const sim = session.combat.simulation;
    const station = sim.stations?.facility(heliosStation);
    const port = station?.ports[1];
    if (!station || !port) throw new Error('Missing Helios berth');
    expect(sim.stations?.restorePadLanding('player', station.id, port.id)).toBe(true);
    useFlightStore.getState().setFlightActive(true);
    const authority = session.exploration.world;
    const view = session.renderWorld;
    expect(view).not.toBe(authority);
    for (const ms of [33, 2, 1, 7, 22, 101, 15, 3, 5, 1, 82]) {
      session.advance(ms / 1000);
      const current = portPose(authority, station, port);
      const shown = portPose(view, station, port);
      expect(sim.player.position.distanceTo(current.position)).toBeLessThan(1e-6);
      expect(session.position.distanceTo(shown.position)).toBeLessThan(1e-6);
      expect(shown.orientation.angleTo(session.orientation)).toBeLessThan(1e-6);
      expect(authority.time - view.time).toBeGreaterThanOrEqual(0);
      expect(authority.time - view.time).toBeLessThanOrEqual(GAME_CONFIG.fixedStep + 1e-10);
    }
    expect(view.time).toBeLessThan(authority.time);
    const held = view.time;
    useFlightStore.setState({ phase: 'paused' });
    session.advance(1);
    expect(view.time).toBe(held);
    session.reset();
    expect(session.renderWorld.time).toBe(session.exploration.world.time);
  });

  it('keeps the radar live during the Helios approach without a false impact on the assigned pad', () => {
    const session = new FlightSession();
    const { stations, player } = session.combat.simulation;
    const station = stations?.facility(heliosStation);
    const port = station?.ports[0];
    if (!stations || !station || !port) throw Error('Missing Helios pad');
    const pose = portPose(stations.world, station, port);
    session.controller.relocate(pose.approach, pose.orientation, 0, 'travel');
    session.controller.resolveMotion(pose.approach, pose.velocity);
    player.sync();
    useFlightStore.getState().setFlightActive(true);
    session.advance(0.1);
    expect(useFlightStore.getState().terrainProfile?.bodyId).toBe('pelagos');
    expect(stations.request(player.id, station.id, port.id)).toBeNull();
    let minimum = Infinity;
    for (let i = 0; i < 350 && stations.state(player.id).phase !== 'landed'; i++) {
      session.advance(0.1);
      expect(useFlightStore.getState().collisionWarning).toBeNull();
      const profile = useFlightStore.getState().terrainProfile;
      if (session.controller.surface.phase === 'flying') {
        expect(profile?.bodyId).toBe('pelagos');
        expect(profile?.impact).toBeNull();
      } else expect(profile).toBeNull();
      minimum = Math.min(minimum, session.stationReadout.surfacePad?.height ?? Infinity);
    }
    expect(stations.state(player.id).phase).toBe('landed');
    expect(minimum).toBeCloseTo(0, 1);
  });

  it.each([
    ['vesper', 'rime-regional-0-spaceport', 'Go around'],
    ['solara', 'solara-orbital', 'Withdraw'],
  ])(
    'keeps the warning and profile together through automatic recovery in %s',
    (system, id, leg) => {
      const session = new FlightSession(undefined, undefined, system, 985618);
      const simulation = session.combat.simulation;
      const { stations, player } = simulation;
      const station = stations?.facility(id);
      const port = station?.ports[0];
      if (!stations || !station || !port) throw Error('Missing approach');
      const pose = portPose(stations.world, station, port);
      session.controller.relocate(pose.approach, pose.orientation, 0, 'travel');
      session.controller.resolveMotion(pose.approach, pose.velocity);
      player.sync();
      session.exploration.selectTarget(id);
      useFlightStore.getState().setFlightActive(true);
      session.advance(0.1);
      expect(stations.request(player.id, id, port.id)).toBeNull();
      const blocker = simulation.spawn(
        PRACTICE_TARGET,
        pose.overhead.clone().lerp(pose.approach, 0.5),
        pose.orientation,
        true,
      );
      if (!blocker) throw Error('Missing lane obstruction');
      session.advance(0.1);
      expect(session.stationReadout.approach).toMatchObject({ leg, cleared: false });
      simulation.ships.delete(blocker.id);
      let retried = false;
      for (let i = 0; i < 600 && session.stationReadout.phase !== 'landed'; i++) {
        session.advance(0.1);
        const state = useFlightStore.getState();
        if (i === 10) state.toggleCamera();
        const cue = collisionCue(state);
        expect(state.terrainProfile?.impact?.distance).toBe(
          state.collisionWarning?.recovery?.distance,
        );
        if (session.stationReadout.approach?.cleared) {
          retried = true;
          expect(cue).toBeNull();
          expect(session.comms.impactCall).toBeNull();
        }
      }
      expect(retried).toBe(true);
      expect(session.stationReadout.phase).toBe('landed');
    },
  );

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

  it('keeps combat available at cruise and publishes the fitted braking distance', () => {
    const session = new FlightSession();
    const position = new FlightVector(12_000_000, 10_000_000, 12_000_000);
    session.controller.relocate(position, new Quaternion(), 600);
    useFlightStore.getState().setFlightActive(true);
    for (let frame = 0; frame < 60; frame++) session.advance(1 / 120);
    const { telemetry } = useFlightStore.getState();
    expect(telemetry.speed).toBeCloseTo(600);
    expect(telemetry.continuousDrive?.stopSeconds).toBeGreaterThan(0);
    expect(telemetry.brakingDistance).toBeGreaterThan(0);
    expect(session.controller.weaponsEnabled).toBe(true);
    expect(session.controller.shieldsEnabled).toBe(true);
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

  it('advances the impact mark with the 50 ms sweep while reusing the 100 ms terrain scan', () => {
    const session = new FlightSession(undefined, undefined, 'vesper', 242);
    placeSightFlight(session.combat.simulation, 'ridge');
    useFlightStore.getState().setFlightActive(true);
    session.advance(0.1);
    const first = useFlightStore.getState();
    expect(first.collisionHazard?.kind).toBe('terrain');
    expect(first.terrainProfile?.impact?.distance).toBeGreaterThan(0);
    session.advance(0.05);
    const next = useFlightStore.getState();
    expect(next.terrainProfile?.returns).toBe(first.terrainProfile?.returns);
    expect(next.collisionWarning?.recovery?.distance).not.toBe(
      first.terrainProfile?.impact?.distance,
    );
    expect(next.terrainProfile?.impact?.distance).toBe(next.collisionWarning?.recovery?.distance);
    expect(next.collisionWarning).toBe(session.collisionForecast?.warning);
  });

  it('warns before impact in Main while leaving speed and course under pilot control', () => {
    const session = new FlightSession();
    const world = session.exploration.world;
    const center = world.positions.get('pelagos');
    const body = world.definition.bodies.find((candidate) => candidate.id === 'pelagos');
    if (!center || !body) throw Error('Missing Main start planet');
    const origin = center.clone();
    origin.z += body.radius + 1_100_000;
    session.controller.relocate(origin, new Quaternion(), 100_000);
    useFlightStore.getState().setFlightActive(true);
    session.advance(0.1);
    const early = useFlightStore.getState();
    expect(early.planetBraking).toMatchObject({
      bodyId: 'pelagos',
      path: 'approach',
      braking: false,
    });
    expect(early.planetBraking?.brakeIn).toBeCloseTo(4.9, 1);
    expect(early.collisionWarning).toBeNull();

    // Coast past the last braking point. Guidance must not alter thrust or engage a route.
    for (let frame = 0; frame < 51; frame++) session.advance(0.1);
    const late = useFlightStore.getState();
    expect(late.planetBraking?.brakeIn).toBeLessThan(0);
    expect(late.collisionWarning?.bodyId).toBe('pelagos');
    expect(late.collisionWarning?.seconds).toBeCloseTo(5.8, 1);
    expect(session.autopilotActive).toBe(false);
    expect(session.controller.speed).toBeCloseTo(100_000);
    expect(session.combat.simulation.player.position.z).toBeCloseTo(origin.z - 520_000);
    session.exploration.selectTarget(null);
    session.advance(0.1);
    expect(useFlightStore.getState().planetBraking).toBeNull();
    expect(useFlightStore.getState().collisionWarning?.bodyId).toBe('pelagos');
    expect(session.collisionManeuver?.action).toBeNull();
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
        action: null,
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

  it.each([30, 45, 62, 92])('keeps the hull in frame at a %s degree chase FOV', (fov) => {
    const session = new FlightSession();
    const camera = new PerspectiveCamera();
    const rig = new FlightCamera();
    const projectedHeight = () => new Vector3().copy(session.renderPosition).project(camera).y;
    rig.update(camera, session, 'chase', 1 / 60, true);
    const baseline = projectedHeight();
    session.labFlightFov = fov;
    new FlightCamera().update(camera, session, 'chase', 1 / 60, true);
    expect(camera.fov).toBe(fov);
    expect(projectedHeight()).toBeLessThan(0);
    if (fov <= GAME_CONFIG.camera.chaseFov) expect(projectedHeight()).toBeCloseTo(baseline, 5);
    else expect(projectedHeight()).toBeGreaterThan(baseline);
  });

  it('orbits a moving ship at constant radius and eases back only after release', () => {
    const session = new FlightSession();
    const camera = new PerspectiveCamera();
    const rig = new FlightCamera();
    const update = (dt: number) => rig.update(camera, session, 'chase', dt, false);
    const offset = () => camera.position.clone().sub(session.renderPosition);
    update(0);
    const start = offset();
    const pose = session.orientation.clone();
    rig.orbit.begin();
    rig.orbit.drag(300, 90, GAME_CONFIG.camera.chaseOffset);
    update(3);
    const held = offset();
    expect(held.x).toBeLessThan(-5);
    expect(held.y).toBeGreaterThan(start.y);
    expect(held.length()).toBeCloseTo(start.length());
    expect(session.orientation.equals(pose)).toBe(true);
    expect(session.renderPosition.clone().project(camera).y).toBeCloseTo(0);

    rig.orbit.release();
    session.position.x += 2048;
    session.origin.update(session.position);
    session.origin.toRender(session.position, session.renderPosition);
    session.orientation.setFromAxisAngle(new Vector3(0, 0, 1), 0.6);
    const local = () => offset().applyQuaternion(session.orientation.clone().invert());
    update(1.9);
    expect(local().distanceTo(held)).toBeLessThan(1e-8);
    update(0.5);
    const halfway = local();
    expect(halfway.length()).toBeCloseTo(start.length());
    expect(halfway.distanceTo(start)).toBeLessThan(held.distanceTo(start));
    expect(halfway.distanceTo(start)).toBeGreaterThan(1);
    rig.orbit.begin();
    update(3);
    expect(local().distanceTo(halfway)).toBeLessThan(1e-8);
    rig.orbit.release();
    update(3);
    expect(local().distanceTo(start)).toBeLessThan(1e-8);
    expect(camera.quaternion.angleTo(session.orientation)).toBeCloseTo(0);
  });

  it('limits vertical orbit, respects reduced motion and clears drag on reset or jump', () => {
    const session = new FlightSession();
    const camera = new PerspectiveCamera();
    const rig = new FlightCamera();
    const update = (dt: number) => rig.update(camera, session, 'chase', dt, true);
    update(0);
    const start = camera.position.clone();
    const drag = () => {
      rig.orbit.begin();
      rig.orbit.drag(0, 5000, GAME_CONFIG.camera.chaseOffset);
      update(0);
    };
    drag();
    const high = camera.position.clone();
    expect(high.y).toBeGreaterThan(start.y);
    expect(high.z).toBeGreaterThan(session.renderPosition.z);
    rig.orbit.release();
    update(1.9);
    expect(camera.position.distanceTo(high)).toBeLessThan(1e-8);
    update(0.2);
    expect(camera.position.distanceTo(start)).toBeLessThan(1e-8);
    drag();
    session.reset();
    update(0);
    expect(camera.position.distanceTo(start)).toBeLessThan(1e-8);
    drag();
    session.exploration.jump.phase = 'ACCELERATING';
    update(0);
    expect(camera.position.distanceTo(start)).toBeLessThan(1e-8);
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

  it('keeps a rolling ship framed through all eight shots and loops after 72 seconds', () => {
    const session = new FlightSession();
    const rig = new FlightCamera();
    const camera = new PerspectiveCamera(62, 16 / 9);
    rig.update(camera, session, 'cinematic', 0, false);
    const opening = camera.position.clone().sub(session.renderPosition);
    const lenses = new Set<number>();
    for (let frame = 1; frame <= 72 * 60 + 1; frame++) {
      session.position.z -= 120;
      session.orientation.setFromAxisAngle(new Vector3(0, 0, 1), frame * 0.02);
      session.origin.update(session.position);
      session.origin.toRender(session.position, session.renderPosition);
      rig.update(camera, session, 'cinematic', 1 / 60, false);
      const projected = session.renderPosition.clone().project(camera);
      // Only the side pass carries the ship across the outer thirds.
      const side = frame >= 32 * 60 && frame <= 42 * 60;
      expect(Math.abs(projected.x)).toBeLessThan(side ? 0.6 : 0.35);
      expect(Math.abs(projected.y)).toBeLessThan(0.45);
      expect(projected.z).toBeLessThan(1);
      lenses.add(camera.fov);
    }
    expect(lenses.size).toBe(8);
    const offset = camera.position.clone().sub(session.renderPosition);
    expect(offset.distanceTo(opening.applyQuaternion(session.orientation))).toBeLessThan(0.05);
  });

  it('holds the flyby camera in logical space as the ship passes across an origin shift', () => {
    const session = new FlightSession();
    const rig = new FlightCamera();
    const camera = new PerspectiveCamera(62, 16 / 9);
    const velocity = session.combat.simulation.player.velocity.set(0, 0, -80);
    // Cross a cell boundary at the midpoint of the pass.
    session.position.z = session.origin.position.z + 512 + 55 * 80;
    const eye = new Vector3();
    const anchor = new Vector3();
    const cell = new Vector3();
    for (let frame = 0; frame < 59 * 16; frame++) {
      if (frame) session.position.z += velocity.z / 16;
      session.origin.update(session.position);
      session.origin.toRender(session.position, session.renderPosition);
      rig.update(camera, session, 'cinematic', 1 / 16, false);
      if (frame < 51 * 16) continue;
      session.origin.toLogical(camera.position, eye);
      if (frame === 51 * 16) {
        anchor.copy(eye);
        cell.copy(session.origin.position);
        expect(eye.z).toBeLessThan(session.position.z - 300);
      }
      expect(eye.distanceTo(anchor)).toBeLessThan(1e-6);
      if (frame === 55 * 16) expect(eye.distanceTo(session.position)).toBeLessThan(40);
    }
    expect(cell.equals(session.origin.position)).toBe(false);
    expect(eye.z).toBeGreaterThan(session.position.z + 300);
  });

  it('pulls wide against Pelagos, tracks across the frame and sweeps a level panorama', () => {
    const session = new FlightSession();
    const rig = new FlightCamera();
    const camera = new PerspectiveCamera(62, 4 / 3);
    const center = session.renderWorld.positions.get('pelagos');
    if (!center) throw new Error('Missing Pelagos');
    const radial = session.position.clone().sub(center).normalize();
    const eye = new Vector3();
    const start = new Vector3();
    for (let frame = 0; frame < 72 * 16; frame++) {
      const seconds = frame / 16;
      rig.update(camera, session, 'cinematic', 1 / 16, false);
      eye.subVectors(camera.position, session.renderPosition);
      const ship = session.renderPosition.clone().project(camera);
      if (seconds === 24) expect(eye.length()).toBeGreaterThan(160);
      if (seconds === 32) expect(ship.x).toBeLessThan(-0.25);
      if (seconds === 41) expect(ship.x).toBeGreaterThan(0.25);
      if (seconds === 59) start.copy(eye);
      if (seconds >= 59) {
        expect(eye.length()).toBeGreaterThan(70);
        expect(new Vector3(0, 1, 0).applyQuaternion(camera.quaternion).dot(radial)).toBeGreaterThan(
          0.7,
        );
      }
    }
    expect(eye.angleTo(start)).toBeGreaterThan(1);
  });

  it.each([0, 100_000])('keeps the flyby visible and bounded at %i m/s', (speed) => {
    const session = new FlightSession();
    const rig = new FlightCamera();
    const camera = new PerspectiveCamera(62, 4 / 3);
    const velocity = session.combat.simulation.player.velocity.set(0, 0, speed);
    for (let frame = 0; frame < 59 * 16; frame++) {
      session.position.z += velocity.z / 16;
      session.origin.update(session.position);
      session.origin.toRender(session.position, session.renderPosition);
      rig.update(camera, session, 'cinematic', 1 / 16, false);
      if (frame < 51 * 16) continue;
      const distance = camera.position.distanceTo(session.renderPosition);
      expect(distance).toBeLessThan(620);
      expect(distance).toBeGreaterThan(20);
      expect(session.renderPosition.clone().project(camera).x).toBeCloseTo(0);
    }
  });

  it('holds reduced-motion shots between cuts and restarts the sequence on reset', () => {
    const session = new FlightSession();
    const rig = new FlightCamera();
    const camera = new PerspectiveCamera();
    rig.update(camera, session, 'cinematic', 0, true);
    const opening = camera.position.clone();
    for (let i = 0; i < 75; i++) rig.update(camera, session, 'cinematic', 0.1, true);
    for (let i = 0; i < 60; i++) rig.update(camera, session, 'cinematic', 0, true);
    expect(camera.position.distanceTo(opening)).toBeLessThan(1e-8);
    for (let i = 0; i < 6; i++) rig.update(camera, session, 'cinematic', 0.1, true);
    // A visible star now replaces the nose shot on the first pass.
    const sun = session.renderWorld.positions.get('solara-star');
    if (!sun) throw new Error('Missing Solara');
    const bearing = new Vector3().copy(sun).sub(session.position).normalize();
    expect(camera.getWorldDirection(new Vector3()).dot(bearing)).toBeCloseTo(1);
    const previous = new Vector3();
    for (let i = 0; i < 630; i++) {
      previous.copy(camera.position);
      const lens = camera.fov;
      rig.update(camera, session, 'cinematic', 0.1, true);
      if (lens === camera.fov) expect(camera.position.distanceTo(previous)).toBeLessThan(1e-8);
    }
    session.reset();
    rig.update(camera, session, 'cinematic', 0.1, true);
    expect(camera.position.distanceTo(opening)).toBeLessThan(1e-8);
  });

  it('cuts to a clear reverse angle when an obstacle would crowd the hull', () => {
    const session = new FlightSession();
    const rig = new FlightCamera();
    const camera = new PerspectiveCamera();
    const readout = session.planetaryReadout;
    vi.spyOn(session, 'planetaryReadout', 'get').mockReturnValue({ ...readout, altitude: 10 });
    const environment = session.presentation.environment;
    const trace = vi.spyOn(environment, 'trace').mockReturnValueOnce(0.18).mockReturnValue(null);
    rig.update(camera, session, 'cinematic', 0, false);
    expect(trace).toHaveBeenCalledTimes(2);
    expect(camera.position.z).toBeLessThan(session.renderPosition.z - 10);
    expect(Math.abs(session.renderPosition.clone().project(camera).x)).toBeLessThan(0.3);
    rig.update(camera, session, 'cinematic', 1 / 60, false);
    expect(camera.position.z).toBeLessThan(session.renderPosition.z - 10);
    rig.update(camera, session, 'chase', 1 / 60, false);
    expect(camera.position.z).toBeGreaterThan(session.renderPosition.z);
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

  it('times cinematic cuts to ignition, the tunnel and the exit flash, even across a hold', () => {
    const session = new FlightSession();
    const camera = new PerspectiveCamera(62, 16 / 9);
    const rig = new FlightCamera();
    const jump = session.exploration.jump;
    const sample = (phase: Exclude<typeof jump.phase, 'IDLE'>, progress: number) => {
      jump.phase = phase;
      jump.elapsed = progress * jump.duration(phase);
      rig.update(camera, session, 'cinematic', 1 / 60, false);
      const hull = session.renderPosition.clone().add(session.journey.shipOffset);
      const screen = hull.clone().project(camera);
      expect(Math.abs(screen.x)).toBeLessThan(0.5);
      expect(Math.abs(screen.y)).toBeLessThan(0.5);
      expect(screen.z).toBeLessThan(1);
      return camera.position.clone().sub(hull);
    };
    const start = sample('ALIGNMENT', 0);
    const ignition = sample('ACCELERATING', HYPERSPACE_ENTRY.impactStart);
    expect(ignition.z).toBeGreaterThan(0);
    expect(ignition.length()).toBeLessThan(start.length() * 0.75);
    const side = sample('ACCELERATING', HYPERSPACE_ENTRY.surgeEnd);
    expect(Math.abs(side.x)).toBeGreaterThan(3 * Math.abs(side.z));
    jump.distance = 100;
    session.journey.shipOffset.set(3, -1, 0);
    expect(sample('HYPERSPACE', 0.5).z).toBeLessThan(0);
    session.journey.shipOffset.set(0, 0, 0);
    const held = sample('HYPERSPACE', 1);
    expect(sample('EXITING', 0).distanceTo(held)).toBeLessThan(1e-8);
    expect(sample('EXITING', 0.1).distanceTo(held)).toBeLessThan(1e-8);
    const reveal = sample('EXITING', 0.15);
    expect(reveal.z).toBeGreaterThan(0);
    const wide = sample('EXITING', 1);
    expect(wide.length()).toBeGreaterThan(reveal.length());
    expect(wide.length()).toBeLessThan(70);
    expect(sample('COOLDOWN', 0.5).distanceTo(wide)).toBeLessThan(1e-8);
    jump.cancel();
    rig.update(camera, session, 'cinematic', 1 / 60, false);
    expect(camera.position.distanceTo(session.renderPosition)).toBeLessThan(wide.length());
  });

  it('keeps reduced cinematic angles fixed and the ship inside the tunnel mask', () => {
    const session = new FlightSession();
    const camera = new PerspectiveCamera(62, 0.6);
    const rig = new FlightCamera();
    const jump = session.exploration.jump;
    for (const phase of ['ALIGNMENT', 'ACCELERATING', 'HYPERSPACE', 'EXITING'] as const) {
      jump.phase = phase;
      jump.elapsed = jump.duration(phase) * 0.72;
      rig.update(camera, session, 'cinematic', 0.1, true);
      const pose = camera.position.clone();
      const rotation = camera.quaternion.clone();
      jump.elapsed = jump.duration(phase) * 0.92;
      rig.update(camera, session, 'cinematic', 0.1, true);
      expect(camera.position.distanceTo(pose)).toBeLessThan(1e-8);
      expect(camera.position.distanceTo(session.renderPosition)).toBeLessThan(70);
      expect(camera.quaternion.equals(rotation)).toBe(true);
    }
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

  it.each(['chase', 'cockpit', 'rear', 'cinematic'] as const)(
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

  it.each(['chase', 'cockpit', 'rear', 'cinematic'] as const)(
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
          if (mode === 'cinematic') {
            const { world } = session.exploration;
            const center = world.positions.get(world.definition.defaultTargetId ?? '');
            if (!center) throw new Error('Missing destination planet');
            const planet = new Vector3().copy(center).sub(session.origin.position).project(camera);
            const ship = session.renderPosition.clone().project(camera);
            expect(Math.abs(planet.x)).toBeLessThan(1);
            expect(Math.abs(planet.y)).toBeLessThan(0.7);
            expect(planet.x * ship.x).toBeLessThan(0);
          }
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
