import { PerspectiveCamera, Vector3 as ViewPoint, Quaternion as ViewRotation } from 'three';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CombatEvent } from '@/engine/combat/combatTypes';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { arrivalTarget } from '@/engine/navigation/contacts';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import type { NetworkInput, WorldSnapshot } from '@/engine/network/protocol';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import { surfaceHeight } from '@/engine/planetary/terrain';
import { FLIGHT_CONFIG, FUEL_CONFIG, SUBLIGHT_CONFIG } from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { heliosStation } from '@/engine/stations/helios';
import { portPose } from '@/engine/stations/stationGeometry';
import { CombatSession } from '@/features/combat/CombatSession';
import { FlightCamera } from '@/features/flight/camera/FlightCamera';
import { FlightSession } from '@/features/flight/FlightSession';
import { MultiplayerSession } from '@/features/multiplayer/MultiplayerSession';
import { useCombatStore } from '@/stores/combatStore';
import { useExplorationStore } from '@/stores/explorationStore';
import { useFlightStore } from '@/stores/flightStore';

const transport = vi.hoisted(() => ({
  receivers: [] as ((state: WorldSnapshot, first: boolean) => void)[],
  sent: [] as NetworkInput[],
}));
vi.mock('@/features/multiplayer/NetworkSession', () => ({
  NetworkSession: class {
    latest: WorldSnapshot | null = null;
    active = true;
    connected = true;
    constructor(receive: (state: WorldSnapshot, first: boolean) => void) {
      transport.receivers.push(receive);
    }
    connect() {
      return Promise.resolve();
    }
    send(input: NetworkInput) {
      transport.sent.push(input);
    }
    ping() {}
    ready() {}
    cancelTravel() {}
    travel() {
      return Promise.resolve({ destination: 'vesper', ticket: 'ticket', expiresIn: 30 });
    }
    transfer() {
      return Promise.resolve();
    }
    disconnect() {}
  },
}));
function setup() {
  const controller = new FlightController(FLIGHT_CONFIG),
    input = createFlightInput();
  const combat = new CombatSession(controller, input);
  const session = new MultiplayerSession(
    controller,
    combat,
    () => false,
    () => {},
  );
  const world = new MultiplayerWorld('solara');
  world.addPlayer('own', 'Own');
  world.addPlayer('other', 'Other');
  const receive = (first = false) => {
    const frame = world.snapshot('own', 6000, true);
    session.network.latest = frame;
    transport.receivers[0]?.(frame, first);
    return frame;
  };
  receive(true);
  return { session, world, combat, input, receive };
}
beforeEach(() => {
  transport.receivers.length = 0;
  transport.sent.length = 0;
});
describe('multiplayer browser adapter without WebGL', () => {
  it('follows authoritative pad motion through approach and departure without a flight offset', () => {
    const { session, world, input, receive } = setup();
    const pilot = world.pilots.get('own');
    const stations = world.simulation.stations;
    const station = world.system.definition.stations?.[0];
    const port = station?.ports[0];
    if (!pilot || !stations || !station || !port) throw Error('Missing approach');
    const pose = portPose(world.system, station, port);
    pilot.ship.controller.relocate(pose.approach, pose.orientation);
    pilot.ship.sync();
    receive(true);
    expect(stations.request(pilot.id, station.id, port.id)).toBeNull();
    const { prediction } = session;
    let peakOffset = 0;
    const advance = () => {
      session.advance(1 / world.tickRate, () => input, false, false);
      for (const command of transport.sent.splice(0))
        expect(pilot.inputs.accept(command)).toBe(true);
      world.step();
      if (world.tick % 3 === 1) return;
      receive();
      peakOffset = Math.max(peakOffset, prediction.visualOffset.length());
    };
    for (let i = 0; i < 900 && pilot.ship.controller.surface.phase !== 'landed'; i++) advance();
    expect(pilot.ship.controller.surface.phase).toBe('landed');
    const landing = prediction.corrections;
    expect(stations.takeoff(pilot.id)).toBeNull();
    expect(prediction.controller.flightLocked).toBe(true);
    for (let i = 0; i < 180 && prediction.controller.flightLocked; i++) advance();
    expect(pilot.ship.controller.flightLocked).toBe(false);
    expect(prediction.controller.flightLocked).toBe(false);
    // At zero interpolation time the previous pose must also be on the free-flight timeline.
    const shown = new ViewPoint();
    session.present(shown, new ViewRotation());
    expect(shown.toArray()).toEqual(prediction.controller.snapshot().position);
    expect({ landing, departure: prediction.corrections - landing, peakOffset }).toEqual({
      landing: 0,
      departure: 0,
      peakOffset: 0,
    });
  });

  it('renders local and remote berths together between snapshots without moving authority', () => {
    const session = new FlightSession();
    const server = new MultiplayerWorld('solara');
    session.multiplayer.enabled = true;
    for (const [index, id] of ['own', 'other'].entries()) {
      server.addPlayer(id, id);
      expect(
        server.simulation.stations?.restorePadLanding(id, heliosStation, `pad-${index + 1}`),
      ).toBe(true);
    }
    const snapshot = server.snapshot('own', 6000);
    session.multiplayer.network.latest = snapshot;
    transport.receivers[0]?.(snapshot, true);
    const sim = session.combat.simulation;
    const other = sim.ships.get('other');
    const station = sim.stations?.facility(heliosStation);
    if (!station || !other) throw new Error('Missing remote berth');
    const point = new ViewPoint(),
      rotation = new ViewRotation();
    for (let frame = 0; frame < 5; frame++) {
      const t = session.renderWorld.time;
      session.advance(1 / 90);
      expect(session.renderWorld.time).toBeGreaterThan(t);
      expect(session.exploration.world.time).toBe(snapshot.time);
      session.presentShip(other, point, rotation);
      for (const [i, port] of station.ports.slice(0, 2).entries()) {
        const shown = portPose(session.renderWorld, station, port);
        expect((i ? point : session.position).distanceTo(shown.position)).toBeLessThan(1e-6);
        expect(shown.orientation.angleTo(i ? rotation : session.orientation)).toBeLessThan(1e-6);
      }
    }
    expect(server.system.time).toBe(snapshot.time);
  });

  it('keeps the launch vertical in the moving pad frame between server updates', () => {
    const session = new FlightSession();
    session.multiplayer.enabled = true;
    const server = new MultiplayerWorld('solara');
    server.addPlayer('own', 'Pilot');
    const stations = server.simulation.stations;
    expect(stations?.restorePadLanding('own', heliosStation, 'pad-1')).toBe(true);
    expect(stations?.takeoff('own')).toBeNull();
    for (let tick = 0; tick < 30; tick++) server.step();
    const snapshot = server.snapshot('own', 6000);
    session.multiplayer.network.latest = snapshot;
    transport.receivers[0]?.(snapshot, true);
    const station = stations?.facility(heliosStation);
    const port = station?.ports.find((p) => p.id === 'pad-1');
    if (!station || !port) throw new Error('Missing launch pad');
    let height = 0;
    for (let frame = 0; frame < 5; frame++) {
      session.advance(1 / 90);
      const shown = portPose(session.renderWorld, station, port);
      const offset = session.position.clone().sub(shown.position);
      offset.applyQuaternion(new ViewRotation().copy(shown.orientation).invert());
      expect(Math.hypot(offset.x, offset.z)).toBeLessThan(0.001);
      expect(offset.y).toBeGreaterThan(height);
      height = offset.y;
    }
  });

  it.each([0, 16])(
    'carries both launch trajectories and the chase camera through release after %i missed frames',
    (missed) => {
      const session = new FlightSession();
      session.multiplayer.enabled = true;
      const server = new MultiplayerWorld('solara');
      const stations = server.simulation.stations;
      for (const [i, id] of ['own', 'wing'].entries()) {
        server.addPlayer(id, id);
        expect(stations?.restorePadLanding(id, heliosStation, `pad-${i + 1}`)).toBe(true);
        expect(stations?.takeoff(id)).toBeNull();
      }
      for (let tick = 0; tick < 106; tick++) server.step();
      const rig = new FlightCamera();
      const camera = new PerspectiveCamera(60, 16 / 9, 0.1);
      const peer = new ViewPoint();
      const rotation = new ViewRotation();
      const eye = new ViewPoint();
      const poses = [session.position, peer, eye];
      const prior = poses.map(() => new ViewPoint());
      let released = false;
      let now = 0;
      const timer = vi.spyOn(performance, 'now').mockImplementation(() => now);
      try {
        for (let frame = 0; frame < 72; frame++) {
          now += 1000 / 60;
          if (frame % 2 === 0) server.step();
          if (frame === 0 || (frame % 2 === 0 && frame > missed)) {
            const snapshot = server.snapshot('own', 6000);
            session.multiplayer.network.latest = snapshot;
            transport.receivers[0]?.(snapshot, frame === 0);
          }
          session.advance(1 / 60);
          const wing = session.combat.simulation.ships.get('wing');
          if (!wing) throw new Error('Missing wing');
          session.presentShip(wing, peer, rotation);
          rig.update(camera, session, 'chase', 1 / 60, false);
          eye.copy(camera.position).add(session.origin.position);
          const flying = session.controller.surface.phase === 'flying';
          if (frame === 0) expect(flying).toBe(false);
          for (const [i, pose] of poses.entries()) {
            const last = prior[i];
            if (!last) throw new Error('Missing prior position');
            if (frame > 0 && !released) {
              const pilot = server.pilots.get(i === 1 ? 'wing' : 'own');
              if (!pilot) throw new Error('Missing launch pilot');
              const expected = new ViewPoint().copy(pilot.ship.velocity).multiplyScalar(1 / 60);
              expect(pose.clone().sub(last).distanceTo(expected)).toBeLessThan(0.06);
            }
            if (frame > 0) expect(pose.distanceTo(last)).toBeLessThan(1.2);
            last.copy(pose);
          }
          released ||= flying;
        }
        expect(released).toBe(true);
      } finally {
        timer.mockRestore();
      }
    },
  );

  it('measures burn from server fuel and time across snapshots, refueling and joins', () => {
    const { session, world, receive } = setup();
    const pilot = world.pilots.get('own');
    if (!pilot) throw new Error('Missing local pilot');
    expect(session.fuelBurnRate).toBeNull();
    pilot.ship.controller.relocate(
      new Vector3(0, 1_500_000, 0),
      new Quaternion(),
      SUBLIGHT_CONFIG.boostMaxSpeed,
      'travel',
    );
    pilot.inputs.clear('travel', false);
    pilot.ship.sync();
    for (let tick = 0; tick < 3; tick++) world.step();
    receive();
    expect(session.fuelBurnRate).toBeCloseTo(FUEL_CONFIG.maxBoostBurn, 8);
    pilot.ship.controller.refuel();
    world.step();
    receive();
    expect(session.fuelBurnRate).toBe(0);
    world.step();
    receive(true);
    expect(session.fuelBurnRate).toBeNull();
  });

  it('advances the sight from the confirmed pose to the predicted tick without moving the remote hull', () => {
    const { session, world, combat, input, receive } = setup();
    const rival = world.pilots.get('other')?.ship;
    const remote = combat.simulation.ships.get('other');
    if (!rival || !remote) throw Error('Missing pilot');
    rival.controller.relocate(new Vector3(100, 0, -500), new Quaternion(), 150, 'travel');
    rival.sync();
    const clock = vi.spyOn(performance, 'now').mockReturnValue(1000);
    try {
      world.step();
      receive();
      session.advance(0.1, () => input, false, false);
      const hull = remote.position.clone();
      const aim = new Vector3();
      expect(session.aimPosition(remote, aim)).toBe(true);
      expect(aim.z).toBeCloseTo(rival.position.z + rival.velocity.z * 0.1);
      expect(remote.position).toEqual(hull);
      session.advance(0.1, () => input, false, false);
      expect(session.aimPosition(remote, aim)).toBe(true);
      expect(aim.z).toBeCloseTo(rival.position.z + rival.velocity.z * 0.15);
      clock.mockReturnValue(1250);
      expect(session.aimPosition(remote, aim)).toBe(false);
    } finally {
      clock.mockRestore();
    }
  });

  it('keeps a newly requested weapon when an older authoritative snapshot arrives', () => {
    const { session, combat, input, receive } = setup();
    receive();
    combat.selectWeapon(3);
    receive();
    session.advance(1 / 30, () => input, true, false);
    expect(transport.sent.at(-1)?.weapon).toBe(3);
    expect(combat.simulation.player.weapon).toBe(3);
  });
  it('samples a throttle shortcut once, when an active command is sent', () => {
    const { session, input } = setup();
    const sampleFlight = vi.fn(() => input);
    sampleFlight.mockReturnValueOnce({ ...input, throttleAdjust: 0, throttlePreset: 'max' });
    session.advance(1 / 60, sampleFlight, false, false);
    expect(sampleFlight).not.toHaveBeenCalled();
    session.advance(1 / 10, sampleFlight, false, false);
    expect(transport.sent.map((input) => input.flight.throttlePreset)).toEqual(['max', null, null]);
  });
  it('keeps confirmed shots across consecutive snapshots after their flashes expire', () => {
    const { world, combat, session } = setup();
    const snapshot = world.snapshot('own', 6000);
    const shot: CombatEvent = {
      id: 100,
      kind: 'fired',
      weapon: 1,
      time: 0.05,
      shipId: 'own',
      position: [0, 0, 0],
    };
    const secondShot: CombatEvent = { ...shot, id: 101, weapon: 4, time: 0.15 };
    const deliver = (tick: number, events: CombatEvent[]) => {
      const state = { ...snapshot, tick, time: tick / snapshot.tickRate, events, effects: [] };
      session.network.latest = state;
      transport.receivers[0]?.(state, false);
    };
    deliver(4, [shot]);
    deliver(8, [shot, secondShot]);
    deliver(9, []);
    expect(combat.simulation.effects).toEqual([]);
    expect(combat.simulation.events.filter((event) => event.kind === 'fired')).toEqual([
      shot,
      secondShot,
    ]);
  });
  it('renders the practice archetype with correct defenses and clears destroyed player targets', () => {
    const { combat, world, receive } = setup();
    world.encounter.begin(true);
    world.step();
    receive();
    const drone = [...combat.simulation.ships.values()].find((ship) => ship.stationary);
    if (!drone) throw new Error('drone');
    combat.simulation.targetId = drone.id;
    combat.publish();
    expect(useCombatStore.getState().readout.target?.shields).toBe(1);
    expect(useCombatStore.getState().readout.target?.hull).toBe(1);
    expect(useCombatStore.getState().readout.target?.state).toBe('practice');
    combat.simulation.targetId = 'other';
    const other = world.pilots.get('other');
    if (other) other.ship.health.hull = 0;
    receive();
    expect(combat.simulation.targetId).toBeNull();
  });
  it('predicts only flight, publishes at 10 Hz, and immediately sends neutral input on pause', () => {
    const { session, combat, input, receive } = setup();
    session.enabled = true;
    const step = vi.spyOn(combat.simulation, 'step'),
      publish = vi.spyOn(combat, 'publish');
    for (let frame = 0; frame < 60; frame++) {
      session.advance(1 / 60, () => input, true, false);
      if (frame % 3 === 0) receive();
    }
    expect(step).not.toHaveBeenCalled();
    expect(publish.mock.calls.length).toBeGreaterThanOrEqual(9);
    expect(publish.mock.calls.length).toBeLessThanOrEqual(10);
    session.pause();
    expect(transport.sent.at(-1)).toMatchObject({
      fire: false,
      paused: true,
      flightMode: 'travel',
      flight: { throttleAdjust: 0 },
    });
  });

  it('keeps the authoritative autopilot revision across maps and revokes it on pause', () => {
    useFlightStore.setState(useFlightStore.getInitialState(), true);
    useExplorationStore.setState(useExplorationStore.getInitialState(), true);
    const target = new EventTarget();
    vi.stubGlobal('window', target);
    vi.stubGlobal(
      'document',
      Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true }),
    );
    const session = new FlightSession();
    const detach = session.attach({ focus: vi.fn() } as unknown as HTMLElement);
    try {
      const world = new MultiplayerWorld('solara');
      const pilot = world.addPlayer('own', 'Own');
      session.multiplayer.enabled = true;
      const receive = (first = false) => {
        const snapshot = world.snapshot('own', 6000);
        session.multiplayer.network.latest = snapshot;
        transport.receivers[0]?.(snapshot, first);
        return snapshot.autopilot;
      };
      const tick = () => {
        session.advance(1 / world.tickRate);
        for (const command of transport.sent.splice(0))
          expect(pilot.inputs.accept(command)).toBe(true);
        world.step();
        return receive();
      };
      receive(true);
      session.markReady();
      session.exploration.selectTarget('pelagos');
      session.contextAction();
      const route = tick();
      expect(route?.phase).toBe('flying');
      session.exploration.openMap();
      target.dispatchEvent(Object.assign(new Event('keydown'), { code: 'ArrowUp' }));
      expect(tick()?.revision).toBe(route?.revision);
      session.exploration.openMap('galaxy');
      expect(tick()?.revision).toBe(route?.revision);
      session.exploration.closeMap();
      expect(tick()?.revision).toBe(route?.revision);
      useFlightStore.setState({ pauseWhenUnfocused: true });
      target.dispatchEvent(new Event('blur'));
      expect(tick()?.revision).toBe(route?.revision);
      target.dispatchEvent(new Event('focus'));
      expect(tick()?.revision).toBe(route?.revision);
      target.dispatchEvent(Object.assign(new Event('keydown'), { code: 'Escape' }));
      expect(tick()).toBeUndefined();
    } finally {
      detach();
      vi.unstubAllGlobals();
    }
  });

  it.each(['resume', 'steer', 'manual jump', 'new guest'])(
    'handles a drop spanning hyperspace exit and Sublight handoff (%s)',
    async (scenario) => {
      vi.useFakeTimers();
      useFlightStore.setState(useFlightStore.getInitialState(), true);
      useExplorationStore.setState(useExplorationStore.getInitialState(), true);
      useExplorationStore.setState({ soundEnabled: false });
      const target = new EventTarget();
      vi.stubGlobal('window', target);
      vi.stubGlobal(
        'document',
        Object.assign(new EventTarget(), { hidden: false, hasFocus: () => true }),
      );
      const session = new FlightSession();
      const detach = session.attach({ focus: vi.fn() } as unknown as HTMLElement);
      try {
        const network = session.multiplayer.network;
        const ready = vi.spyOn(network, 'ready');
        const receive = (world: MultiplayerWorld, id = 'own') => {
          const snapshot = world.snapshot(id, 6000);
          network.latest = snapshot;
          transport.receivers[0]?.(snapshot, true);
        };
        const source = new MultiplayerWorld('solara');
        source.addPlayer('own', 'Pilot');
        const destination = new MultiplayerWorld('vesper');
        const id = 'rime-regional-0';
        const pilot = destination.addPlayer('own', 'Pilot', undefined, 'solara', undefined, id);
        pilot.ship.transferring = true;
        vi.spyOn(network, 'transfer').mockImplementation(async () => receive(destination));
        session.connectMultiplayer('Pilot');
        receive(source);
        session.markReady();
        const { exploration } = session;
        exploration.selectDestination('vesper');
        exploration.prepareDeparture(
          'vesper',
          arrivalTarget(destination.system.definition, id)?.contact,
        );
        expect(exploration.beginJump(scenario === 'manual jump' ? 'manual' : 'autopilot')).toBe(
          true,
        );
        for (let frame = 0; frame < 400 && exploration.jump.phase !== 'EXITING'; frame++) {
          await vi.advanceTimersByTimeAsync(100);
          session.advance(0.1);
        }
        expect(exploration.jump.phase).toBe('EXITING');
        network.latest = null;
        exploration.markArrivalReady('vesper');
        for (let frame = 0; frame < 100 && exploration.jump.busy; frame++) session.advance(0.1);
        expect(exploration.jump.phase).toBe('COOLDOWN');
        expect(ready).not.toHaveBeenCalled();
        expect(session.autopilotActive).toBe(false);
        if (scenario === 'steer')
          target.dispatchEvent(Object.assign(new Event('keydown'), { code: 'ArrowUp' }));
        if (scenario === 'new guest') {
          destination.addPlayer('other', 'Replacement');
          receive(destination, 'other');
          expect(exploration.navigationLock).toBeNull();
          expect(ready).not.toHaveBeenCalled();
        } else {
          receive(destination);
          expect(exploration.navigationLock).toBe(id);
          expect(ready).toHaveBeenCalledTimes(1);
        }
        expect(session.autopilotContactId).toBe(scenario === 'resume' ? id : null);
      } finally {
        detach();
        vi.useRealTimers();
        vi.unstubAllGlobals();
      }
    },
  );

  it('matches Main water guidance at the same solo and network tick with the HUD hidden', () => {
    const server = new MultiplayerWorld('solara');
    const pilot = server.addPlayer('own', 'Own');
    const own = pilot.ship;
    const body = server.system.definition.bodies.find((candidate) => candidate.id === 'pelagos');
    const center = server.system.positions.get('pelagos');
    if (!body || !center || !server.simulation.environment) throw Error('Missing Pelagos');
    const up = surfaceDirection(0.0259, 2.2764);
    const start = center.clone().addScaledVector(up, body.radius + surfaceHeight(body, up) + 60);
    const sample = server.simulation.environment.sample(start, new SurfaceSample());
    const motion = sample.velocity.clone().addScaledVector(up, -14);
    const place = (ship: typeof own) => {
      ship.controller.relocate(start, tangentFrame(up));
      ship.controller.resolveMotion(start, motion);
      ship.sync();
    };
    place(own);
    const main = () => {
      useFlightStore.setState(useFlightStore.getInitialState(), true);
      useExplorationStore.setState(useExplorationStore.getInitialState(), true);
      const session = new FlightSession();
      useFlightStore.getState().setFlightActive(true);
      return session;
    };
    const solo = main();
    place(solo.combat.simulation.player);
    solo.advance(0.1);
    const offline = useFlightStore.getState();
    expect(offline.collisionWarning?.name).toBe('Pelagos water');

    const online = main();
    online.multiplayer.enabled = true;
    const snapshot = server.snapshot('own', 6000);
    online.multiplayer.network.latest = snapshot;
    transport.receivers.at(-1)?.(snapshot, true);
    useFlightStore.setState({ cameraMode: 'cinematic' });
    online.advance(0.1);
    const predicted = useFlightStore.getState();
    // Predict from the initial snapshot, then run precisely those inputs on authority.
    expect(transport.sent).toHaveLength(3);
    for (const command of transport.sent) {
      expect(pilot.inputs.accept(command)).toBe(true);
      server.step();
    }
    expect(server.time).toBeCloseTo(solo.exploration.world.time, 6);
    for (const session of [solo, online]) {
      expect(session.combat.simulation.player.position.distanceTo(own.position)).toBeLessThan(0.01);
    }
    expect(predicted.collisionWarning?.name).toBe(offline.collisionWarning?.name);
    expect(predicted.collisionWarning?.seconds).toBeCloseTo(
      offline.collisionWarning?.seconds ?? -1,
      2,
    );
    expect(predicted.collisionAdvisory?.maneuver?.action).toBe(
      offline.collisionAdvisory?.maneuver?.action,
    );
    expect(predicted.terrainProfile?.impact?.water).toBe(true);
    useFlightStore.getState().setFlightActive(false);
  });

  it('warns about inbound remote pilots only while they are present in the latest snapshot', () => {
    useFlightStore.setState(useFlightStore.getInitialState(), true);
    useExplorationStore.setState(useExplorationStore.getInitialState(), true);
    const session = new FlightSession();
    const world = new MultiplayerWorld('solara');
    const own = world.addPlayer('own', 'Own').ship;
    const other = world.addPlayer('other', 'Inbound pilot').ship;
    const position = new Vector3(12_000_000, 10_000_000, 12_000_000);
    own.controller.relocate(position, new Quaternion());
    other.controller.relocate(position.clone().add(new Vector3(0, 0, 500)), new Quaternion(), 100);
    own.sync();
    other.sync();
    session.multiplayer.enabled = true;
    const receive = (first: boolean) => {
      const snapshot = world.snapshot('own', 6000);
      session.multiplayer.network.latest = snapshot;
      transport.receivers[0]?.(snapshot, first);
    };
    receive(true);
    useFlightStore.getState().setFlightActive(true);
    session.advance(0.1);
    expect(useFlightStore.getState().collisionWarning).toEqual({
      name: 'Inbound pilot',
      seconds: 4.9,
    });

    other.controller.relocate(position.clone().add(new Vector3(52, 0, 500)), new Quaternion(), 100);
    other.sync();
    receive(false);
    session.advance(0.1);
    expect(useFlightStore.getState().collisionWarning).toBeNull();
    expect(session.collisionForecast?.traffic).toMatchObject([
      { id: 'other', name: 'Inbound pilot', clearance: 42, seconds: 5 },
    ]);

    other.controller.relocate(position.clone().add(new Vector3(0, 0, 7000)), new Quaternion());
    other.sync();
    receive(false);
    session.advance(0.1);
    expect(useFlightStore.getState().collisionWarning).toBeNull();
    expect(session.collisionForecast).toBeNull();
    useFlightStore.getState().setFlightActive(false);
  });

  it('lets the local wreck finish on the presentation clock after its snapshot effect expires', () => {
    vi.stubGlobal('document', { hidden: false });
    try {
      const session = new FlightSession();
      const world = new MultiplayerWorld('solara');
      const pilot = world.addPlayer('own', 'Own');
      const receive = (first = false) => {
        const snapshot = world.snapshot('own', 6000);
        session.multiplayer.network.latest = snapshot;
        transport.receivers[0]?.(snapshot, first);
      };
      session.multiplayer.enabled = true;
      receive(true);
      pilot.ship.health.invulnerability = 0;
      world.simulation.damage(pilot.ship, 500);
      receive();
      session.advance(0.1);
      const wreck = session.destruction;
      if (!wreck) throw new Error('Expected local wreck');
      expect(wreck.age).toBe(0);
      expect(useCombatStore.getState().respawnReady).toBe(false);
      expect(transport.sent.at(-1)).toMatchObject({ fire: false, paused: true });

      world.simulation.advanceVisuals(3);
      receive();
      expect(session.combat.simulation.effects).toHaveLength(0);
      session.advance(0.1);
      expect(session.destruction).toBe(wreck);
      expect(wreck.age).toBeCloseTo(0.1);
      for (let frame = 0; frame < 23; frame++) session.advance(0.1);
      expect(useCombatStore.getState().respawnReady).toBe(true);

      world.respawn('own');
      receive();
      session.advance(0.1);
      expect(session.destruction).toBeNull();
      expect(useCombatStore.getState().respawnReady).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

it('keeps paused multiplayer charts on authoritative celestial time at 10 Hz', () => {
  const session = new FlightSession();
  const world = new MultiplayerWorld('solara');
  world.addPlayer('own', 'Own');
  session.multiplayer.enabled = true;
  const snapshot = world.snapshot('own', 6000);
  snapshot.time = 60;
  session.multiplayer.network.latest = snapshot;
  useFlightStore.setState({ phase: 'paused' });
  const before = useExplorationStore.getState().chart;
  const sync = vi.spyOn(session.exploration, 'syncPose');
  for (let frame = 0; frame < 10; frame++) session.advance(0.1);
  expect(sync).toHaveBeenCalledTimes(10);
  const moon = session.exploration.world.definition.bodies.find((body) => body.orbit);
  if (!moon) throw new Error('moon');
  const position = useExplorationStore
    .getState()
    .chart.bodies.find((body) => body.id === moon.id)?.position;
  expect(position).toEqual(session.exploration.world.positions.get(moon.id)?.toArray());
  expect(position).not.toEqual(before.bodies.find((body) => body.id === moon.id)?.position);
});
