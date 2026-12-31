import { describe, expect, it } from 'vitest';
import { PLAYER_SHIP } from '@/engine/combat/config';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { Autopilot } from '@/engine/navigation/Autopilot';
import { lateralSpeedLimit } from '@/engine/navigation/autopilotSpeed';
import { AUTOPILOT_MAX_POINTS, RouteTurn, roundedRoute } from '@/engine/navigation/autopilotTurns';
import { navigationContacts } from '@/engine/navigation/contacts';
import { plannedSpeed, plannedStop } from '@/engine/navigation/continuousProfile';
import { neutralInput } from '@/engine/network/InputQueue';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { inputSchema } from '@/engine/network/protocol';
import { bodyRotation, surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { PlanetaryEnvironment, SurfaceSample } from '@/engine/planetary/PlanetaryEnvironment';
import { SUBLIGHT_CONFIG } from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import { portPose } from '@/engine/stations/stationGeometry';
import { SystemRuntime } from '@/engine/world/SystemRuntime';
import { SYSTEMS } from '@/engine/world/systems';

function world() {
  const definition = SYSTEMS.find((system) => system.id === 'solara');
  if (!definition) throw new Error('Solara fixture missing');
  return new SystemRuntime(definition);
}

describe('Sublight autopilot', () => {
  function rightTurn(hazard = false) {
    const initial = world();
    const station = initial.definition.stations?.find((item) => item.id === 'solara-orbital');
    const port = station?.ports[0];
    if (!station || !port) throw new Error('Station fixture missing');
    const start = portPose(initial, station, port).approach.add(new Vector3(-30000, 0, 0));
    const rock = start.clone().add(new Vector3(0, 0, -800));
    const system = new SystemRuntime({
      ...initial.definition,
      fixedAsteroids: hazard ? [{ position: rock.toArray(), radius: 120 }] : [],
    });
    const ship = new FlightController(PLAYER_SHIP.flight);
    ship.relocate(start, new Quaternion(), hazard ? 900 : 0, 'travel');
    const request = { kind: 'contact', id: station.id, revision: 1 } as const;
    const nav = new Autopilot();
    const input = createFlightInput();
    const guide = () => nav.guide(request, system, SYSTEMS, ship, input, 5);
    return { nav, system, ship, input, guide };
  }

  it('gradually banks into a quarter turn, limits combined steering and unwinds on course', () => {
    const { system, ship, guide } = rightTurn();
    let peak = 0,
      bank = 0;
    const right = new Vector3();
    const position = new Vector3(),
      orientation = new Quaternion();
    for (let tick = 0; tick < 6 * 120; tick++) {
      system.update(tick / 120);
      const controls = guide();
      if (!controls) throw new Error('Missing turn guidance');
      if (tick === 0) {
        expect(controls.yaw).toBeGreaterThan(0);
        expect(controls.yaw).toBeLessThan(0.05);
        expect(Math.abs(controls.roll)).toBeLessThan(0.05);
      }
      peak = Math.max(peak, Math.hypot(controls.pitch, controls.yaw));
      ship.step(controls, 1 / 120);
      ship.copyTransform(position, orientation);
      right.set(1, 0, 0).applyQuaternion(orientation);
      bank = Math.max(bank, -right.y);
    }
    expect(peak).toBeGreaterThan(0.35);
    expect(peak).toBeLessThan(0.45);
    expect(bank).toBeGreaterThan(0.2);
    expect(bank).toBeLessThan(0.5);
    expect(Math.abs(right.y)).toBeLessThan(0.06);
    expect(new Vector3(0, 0, -1).applyQuaternion(orientation).x).toBeGreaterThan(0.99);
  });

  it('keeps full emergency authority and immediately releases to manual steering', () => {
    const { nav, guide, input } = rightTurn(true);
    const controls = guide();
    expect(nav.guidanceStage).toBe('Braking');
    expect(controls?.yaw).toBe(1);
    if (!controls?.guidedVelocity) throw new Error('Missing emergency guidance');
    expect(new Vector3().copy(controls.guidedVelocity).length()).toBe(0);
    input.yaw = -1;
    expect(guide()).toBeNull();
    expect(input.yaw).toBe(-1);
    expect(nav.readout).toBeNull();
  });

  it('looks into a bend before the velocity leaves its safe approach leg', () => {
    const turn = new RouteTurn(
      new Vector3(0, 0, 1000),
      new Vector3(),
      new Vector3(1000, 0, 0),
      200,
    );
    const position = new Vector3(0, 0, 250);
    const velocity = new Vector3(0, 0, -1);
    turn.steer(position, 100, velocity, new Vector3());
    expect(velocity.x).toBe(0);
    expect(turn.preview(position, 25, new Vector3()).x).toBeCloseTo(0);
    expect(turn.preview(position, 150, new Vector3()).x).toBeGreaterThan(0.2);
  });

  it('brakes and holds relative to a moving station', () => {
    const base = world().definition;
    const system = new SystemRuntime({
      ...base,
      stations:
        base.stations?.map((station) =>
          station.id === 'solara-orbital'
            ? {
                ...station,
                orbit: { radius: 3500, period: 250, phase: 0, inclination: 0.1 },
              }
            : station,
        ) ?? [],
    });
    const station = system.definition.stations?.find((item) => item.id === 'solara-orbital');
    if (!station?.ports[0]) throw new Error('Station fixture missing');
    const controller = new FlightController(PLAYER_SHIP.flight);
    const port = station.ports[0];
    const pose = portPose(system, station, port);
    const outward = pose.approach.clone().sub(pose.position).normalize();
    controller.relocate(pose.approach.clone().addScaledVector(outward, 2300), new Quaternion());
    controller.setFlightMode('travel');
    const navigator = new Autopilot();
    const input = {
      ...createFlightInput(),
      throttleAdjust: 0,
      throttlePreset: 'max' as 'max' | null,
    };
    const plan = { kind: 'contact', id: station.id, revision: 1 } as const;
    const position = new Vector3();
    for (let tick = 1; tick <= 4200; tick++) {
      system.update(tick / 120);
      const guidance = navigator.guide(plan, system, SYSTEMS, controller, input, 10);
      controller.step(guidance ?? input, 1 / 120);
      input.throttlePreset = null;
      if (navigator.readout?.phase !== 'flying') break;
    }
    const arrived = portPose(system, station, port);
    controller.copyTransform(position, new Quaternion());
    expect(navigator.readout).toMatchObject({ stage: 'Holding', reason: null });
    expect(position.distanceTo(arrived.approach)).toBeLessThan(10);
    expect(position.distanceTo(arrived.position)).toBeGreaterThan(300);
    expect(controller.throttleSetting).toBe(0);
    const velocity = new Vector3();
    controller.copyVelocity(velocity);
    expect(velocity.distanceTo(arrived.velocity)).toBeLessThan(3);
  });

  it('routes around a facility and cuts throttle when traffic obstructs the course', () => {
    const system = world();
    const station = system.definition.stations?.find((item) => item.id === 'solara-orbital');
    if (!station?.ports[0]) throw new Error('Station fixture missing');
    const port = portPose(system, station, station.ports[0]);
    const controller = new FlightController(PLAYER_SHIP.flight);
    const origin = port.position.clone().multiplyScalar(2).sub(port.approach);
    origin.addScaledVector(
      new Vector3().subVectors(port.position, port.approach).normalize(),
      2500,
    );
    controller.relocate(origin, new Quaternion());
    controller.setFlightMode('travel');
    const navigator = new Autopilot();
    const input = createFlightInput();
    const plan = { kind: 'contact', id: station.id, revision: 1 } as const;
    navigator.guide(plan, system, SYSTEMS, controller, input, 10);
    expect(navigator.readout?.phase).toBe('flying');
    expect(navigator.readout?.path.length).toBeGreaterThan(1);

    const velocity = new Vector3()
      .subVectors(port.position, origin)
      .normalize()
      .multiplyScalar(100);
    controller.resolveMotion(origin, velocity);
    system.update(0.25);
    const traffic = [
      {
        position: origin.clone().addScaledVector(velocity, 0.75),
        velocity: new Vector3(),
        radius: 8,
      },
    ];
    const guidance = navigator.guide(plan, system, SYSTEMS, controller, input, 10, traffic);
    expect(navigator.readout).toMatchObject({
      phase: 'blocked',
      reason: 'Traffic ahead / braking',
    });
    expect(guidance?.throttlePreset).toBe('min');
  });
  it.each([0.6, 1, 1.3])(
    'plans turns at the speed the fitted jets can sustain (scale %s)',
    (scale) => {
      const ship = new FlightController({ ...PLAYER_SHIP.flight, travelBrakingScale: scale });
      for (const speed of [40, 150, 300, 500, 5_000, 5_001, 50_000, 100_000]) {
        const radius = speed ** 2 / ship.turnAcceleration(speed);
        expect(lateralSpeedLimit(radius, ship)).toBeCloseTo(speed, 6);
      }
      expect(lateralSpeedLimit(10_000_000, ship)).toBe(SUBLIGHT_CONFIG.boostMaxSpeed);
    },
  );

  it.each([0.6, 1, 1.3])('bounds real stopping travel with fitted brake scale %s', (scale) => {
    for (const speed of [100, 1000, 2000, 3000, 5000, 5001, 10000, SUBLIGHT_CONFIG.boostMaxSpeed]) {
      const controller = new FlightController({ ...PLAYER_SHIP.flight, travelBrakingScale: scale });
      controller.relocate(new Vector3(), new Quaternion(), speed, 'travel');
      const limit = plannedStop(speed, scale);
      expect(plannedSpeed(limit, scale)).toBeCloseTo(speed);
      const input = { ...createFlightInput(), brake: true };
      for (let tick = 0; controller.speed > 0.1 && tick < 135 * 120; tick++)
        controller.step(input, 1 / 120);
      expect(controller.speed).toBeLessThanOrEqual(0.1);
      expect(new Vector3().fromArray(controller.snapshot().position).length()).toBeLessThan(limit);
    }
  });

  it.each([
    { speed: 5_000, range: 100_000, coast: 70_000, seconds: 55 },
    { speed: 100_000, range: 2_000_000, coast: 900_000, seconds: 65 },
  ])(
    'holds $speed m/s until the shorter braking approach and arrives safely',
    ({ speed, range, coast, seconds }) => {
      const system = world();
      const station = system.definition.stations?.find((s) => s.id === 'solara-orbital');
      if (!station?.ports[0]) throw new Error('Station fixture missing');
      const target = portPose(system, station, station.ports[0]).approach;
      const ship = new FlightController(PLAYER_SHIP.flight);
      ship.relocate(
        target.clone().add(new Vector3(0, 0, range)),
        new Quaternion(),
        speed,
        'travel',
      );
      const nav = new Autopilot();
      const plan = { kind: 'contact', id: station.id, revision: 1 } as const;
      const input = { ...createFlightInput(), throttleAdjust: 0 };
      for (let tick = 0; tick < seconds * 120; tick++) {
        system.update(tick / 120);
        const guidance = nav.guide(plan, system, SYSTEMS, ship, input, 5);
        if (tick === 0) expect(nav.readout?.brakeIn).toBeGreaterThan(coast);
        if (tick === (coast / speed) * 120) expect(ship.speed).toBeCloseTo(speed);
        ship.step(guidance ?? input, 1 / 120);
        if (nav.readout?.phase !== 'flying') break;
      }
      expect(nav.guidanceStage).toBe('Holding');
      expect(ship.speed).toBeLessThan(4);
      expect(new Vector3().fromArray(ship.snapshot().position).distanceTo(target)).toBeLessThan(5);
    },
  );

  it('detects a crossing hazard beyond the old three-second boost horizon and stops before it', () => {
    const system = world();
    const ship = new FlightController(PLAYER_SHIP.flight);
    const origin = new Vector3().fromArray(system.arrival().position);
    origin.z += 300_000;
    ship.relocate(origin, new Quaternion(), 60_000, 'travel');
    const gap = plannedStop(ship.speed, ship.brakingScale) - 10_000;
    const traffic = [
      {
        position: origin.clone().add(new Vector3(0, 0, -gap)),
        velocity: new Vector3(),
        radius: 6,
      },
    ];
    const navigator = new Autopilot();
    const input = { ...createFlightInput(), throttleAdjust: 0 };
    const guidance = navigator.guide(
      { kind: 'contact', id: 'solara-orbital', revision: 1 },
      system,
      SYSTEMS,
      ship,
      input,
      5,
      traffic,
    );
    expect(navigator.readout?.reason).toContain('Traffic');
    if (!guidance) throw new Error('Missing stop command');
    ship.step(guidance, 1 / 120);
    for (let i = 0; i < 3600; i++) ship.step(input, 1 / 120);
    expect(ship.speed).toBeLessThan(1);
    expect(new Vector3().fromArray(ship.snapshot().position).distanceTo(origin)).toBeLessThan(gap);
  });

  it.each([
    'solara-orbital',
    'pelagos-capital-0',
    'pelagos-silver-run',
    'cairn-outpost-0-spaceport',
  ])('flies a final approach and holds at %s', (id) => {
    const system = world();
    const ship = new FlightController(PLAYER_SHIP.flight);
    ship.environment = new PlanetaryEnvironment(system);
    const navigator = new Autopilot();
    const station = system.definition.stations?.find((s) => s.id === id);
    const port = station?.ports[0];
    const target =
      station && port ? portPose(system, station, port).approach : system.positions.get(id);
    const center = system.positions.get(station?.parentId ?? 'pelagos');
    if (!target || !center) throw new Error('Missing contact');
    const orbital = id === 'solara-orbital';
    const outward = orbital ? new Vector3(0, 0, 1) : target.clone().sub(center).normalize();
    const origin = target.clone().addScaledVector(outward, orbital ? 50000 : 5000);
    ship.relocate(
      origin,
      new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), outward),
      orbital ? 3000 : 0,
      'travel',
    );
    const plan = { kind: 'contact', id, revision: 1 } as const;
    const input = { ...createFlightInput(), throttleAdjust: 0 };
    const stages = new Set<string>();
    let impact = 0;
    for (let tick = 0; tick < 120 * 42; tick++) {
      system.update(tick / 120);
      const guide = navigator.guide(plan, system, SYSTEMS, ship, input, 5);
      ship.step(guide ?? input, 1 / 120);
      impact = Math.max(impact, ship.impactSpeed);
      const stage = navigator.readout?.stage;
      if (stage) stages.add(stage);
    }
    expect(impact).toBe(0);
    expect(stages.has('Braking')).toBe(true);
    expect(stages.has('Final approach')).toBe(true);
    expect(navigator.readout?.stage).toBe('Holding');
    const position = new Vector3().fromArray(ship.snapshot().position);
    if (orbital) expect(position.distanceTo(target)).toBeLessThan(5);
    else {
      const sample = new SurfaceSample();
      ship.environment.sample(position, sample);
      expect(sample.altitude).toBeGreaterThan(85);
      expect(sample.altitude).toBeLessThan(800);
      const up = new Vector3(0, 1, 0).applyQuaternion(
        new Quaternion().fromArray(ship.snapshot().orientation),
      );
      expect(up.dot(sample.up)).toBeGreaterThan(0.98);
    }
  });

  it.each(['pelagos', 'pelagos-capital-0-spaceport', 'solara-orbital'])(
    'gradually levels or matches the berth during the approach to %s',
    (id) => {
      const room = new MultiplayerWorld('solara');
      const pilot = room.addPlayer('pilot', 'Pilot');
      const system = room.system;
      const station = system.definition.stations?.find((s) => s.id === id);
      const port = station?.ports[0];
      const planet = system.definition.bodies.find((body) => body.id === 'pelagos');
      const center = system.positions.get('pelagos');
      if (!planet || !center) throw new Error('Missing planet');
      const pose = station && port && portPose(system, station, port);
      const outward = new Vector3(0, 0, 1);
      const target = pose?.approach ?? center.clone().addScaledVector(outward, planet.radius + 600);
      const orbital = id === 'solara-orbital';
      const origin = target
        .clone()
        .addScaledVector(
          station?.surfaceAnchor && pose ? pose.up : outward,
          orbital ? 7200 : 16_000,
        );
      // Start nose down over the planet or pad, or banked 135 degrees into the hangar.
      const localTarget = target
        .clone()
        .sub(center)
        .applyQuaternion(bodyRotation(planet, system.time).invert());
      const attitude = new Quaternion().setFromUnitVectors(
        new Vector3(0, 0, -1),
        target.clone().sub(origin).normalize(),
      );
      if (orbital) attitude.setFromAxisAngle(outward, Math.PI * 0.75);
      pilot.ship.controller.relocate(origin, attitude, 0, 'travel');
      pilot.ship.sync();
      const previous = attitude.clone();
      const samples: number[] = [];
      const ranges = orbital ? [6200, 2400, 500] : [14_500, 8000, 500];
      let peakTurn = 0;
      for (let seq = 1; seq <= room.tickRate * 45; seq++) {
        pilot.inputs.accept({
          ...neutralInput(seq),
          paused: false,
          autopilot: { kind: 'contact', id, revision: 1 },
        });
        room.step();
        const { position, orientation } = pilot.ship;
        peakTurn = Math.max(peakTurn, previous.angleTo(orientation) * room.tickRate);
        previous.copy(orientation);
        const current = station && port && portPose(system, station, port);
        const range = position.distanceTo(
          current?.approach ??
            localTarget.clone().applyQuaternion(bodyRotation(planet, system.time)).add(center),
        );
        if (range <= (ranges[samples.length] ?? -1)) {
          const error =
            current && (orbital || range < 7200)
              ? orientation.angleTo(current.orientation)
              : new Vector3(0, 1, 0)
                  .applyQuaternion(orientation)
                  .angleTo(position.clone().sub(center));
          samples.push(error);
          if (samples.length === ranges.length) break;
        }
      }
      expect(samples).toHaveLength(3);
      expect(samples[0]).toBeGreaterThan(1.5);
      // The bank should already be easing out 6.2 km from the hangar.
      if (orbital) expect(samples[0]).toBeLessThan(Math.PI * 0.75 - 0.01);
      expect(samples[1]).toBeLessThan((samples[0] ?? 0) - 0.1);
      expect(samples[1]).toBeGreaterThan(0.5);
      expect(samples[2]).toBeLessThan(0.55);
      expect(peakTurn).toBeLessThan(1);
    },
  );

  it('levels during a low detour toward a distant city without braking for the surface', () => {
    const room = new MultiplayerWorld('solara');
    const pilot = room.addPlayer('pilot', 'Pilot');
    const center = room.system.positions.get('pelagos');
    const planet = room.system.definition.bodies.find((body) => body.id === 'pelagos');
    const city = room.system.positions.get('pelagos-capital-0');
    if (!center || !planet || !city) throw new Error('Missing Pelagos fixture');
    const field = new PlanetaryEnvironment(room.system);
    const up = new Vector3(0, 0, 1);
    const start = center.clone().addScaledVector(up, planet.radius);
    const sample = field.sample(start, new SurfaceSample());
    start.addScaledVector(up, 2000 - sample.altitude);
    const bank = new Quaternion().setFromAxisAngle(up, Math.PI * 0.45);
    pilot.ship.controller.relocate(start, tangentFrame(up).multiply(bank), 0, 'travel');
    pilot.ship.sync();
    for (let seq = 1; seq <= room.tickRate * 2; seq++) {
      pilot.inputs.accept({
        ...neutralInput(seq),
        paused: false,
        autopilot: { kind: 'contact', id: 'pelagos-capital-0', revision: 1 },
      });
      room.step();
    }
    const { position, orientation, velocity } = pilot.ship;
    field.sample(position, sample);
    expect(position.distanceTo(city)).toBeGreaterThan(100000);
    expect(pilot.autopilot.readout?.path.length).toBeGreaterThan(1);
    expect(new Vector3(0, 1, 0).applyQuaternion(orientation).dot(sample.up)).toBeGreaterThan(0.8);
    expect(velocity.length()).toBeGreaterThan(65);
  });

  it('starts leveling at 16 km above the surface even when the approach target is closer', () => {
    const system = world();
    const planet = system.definition.bodies.find((body) => body.id === 'pelagos');
    const center = system.positions.get('pelagos');
    if (!planet || !center) throw new Error('Missing Pelagos fixture');
    const field = new PlanetaryEnvironment(system);
    const ship = new FlightController(PLAYER_SHIP.flight);
    ship.environment = field;
    const origin = center.clone().add(new Vector3(0, 0, planet.radius));
    origin.z -= field.sample(origin, new SurfaceSample()).altitude;
    const guide = (altitude: number) => {
      const start = origin.clone().add(new Vector3(0, 0, altitude));
      ship.relocate(start, new Quaternion(), 0, 'travel');
      const nav = new Autopilot();
      const input = nav.guide(
        { kind: 'contact', id: planet.id, revision: 1 },
        system,
        SYSTEMS,
        ship,
        createFlightInput(),
        5,
      );
      const goal = nav.readout?.path.at(-1);
      if (!input || !goal) throw new Error('Missing planetary approach');
      expect(start.distanceTo(new Vector3().fromArray(goal))).toBeLessThan(16_000);
      return input;
    };
    expect(guide(16_050).pitch).toBeCloseTo(0, 6);
    expect(guide(15_900).pitch).toBeGreaterThan(0);
    expect(guide(8000).pitch).toBeGreaterThan(0.1);
  });

  it('skips an occupied port and waits when a facility is full', () => {
    const system = world();
    const ship = new FlightController(PLAYER_SHIP.flight);
    ship.relocate(
      new Vector3().fromArray(system.arrival().position),
      new Quaternion(),
      0,
      'travel',
    );
    const navigator = new Autopilot();
    const occupied = new Map([['solara-orbital/hangar-1', 'guest']]);
    const guide = () =>
      navigator.guide(
        { kind: 'contact', id: 'solara-orbital', revision: 1 },
        system,
        SYSTEMS,
        ship,
        createFlightInput(),
        5,
        [],
        undefined,
        occupied,
      );
    guide();
    const station = system.definition.stations?.find((s) => s.id === 'solara-orbital');
    const chosen = station?.ports.find((port) => port.name === navigator.readout?.port);
    if (!station || !chosen) throw Error('Missing selected berth');
    expect(occupied.has(`${station.id}/${chosen.id}`)).toBe(false);
    for (const port of station.ports) occupied.set(`${station.id}/${port.id}`, port.id);
    system.update(0.3);
    guide();
    expect(navigator.readout?.reason).toContain('free berth');
  });

  it('sets reachable approach goals for catalogue contacts from nearby clear starts', () => {
    for (const definition of SYSTEMS) {
      const system = new SystemRuntime(definition);
      const environment = new PlanetaryEnvironment(system);
      for (const contact of navigationContacts(definition)) {
        const { id, parentId } = contact;
        const center = parentId && system.positions.get(parentId);
        const position = system.positions.get(id);
        if (!position) throw new Error(id);
        const start = position.clone();
        if (contact.surface && center)
          start.addScaledVector(position.clone().sub(center).normalize(), 4000);
        else start.z += contact.radius + 5000;
        const navigator = new Autopilot(),
          ship = new FlightController(PLAYER_SHIP.flight);
        ship.relocate(start, new Quaternion(), 0, 'travel');
        navigator.guide(
          { kind: 'contact', id, revision: 1 },
          system,
          SYSTEMS,
          ship,
          createFlightInput(),
          5,
        );
        const goal = navigator.readout?.path.at(-1);
        if (!goal) throw new Error(`${id} / ${navigator.readout?.reason}`);
        const dockable = ['station', 'capital', 'city', 'outpost'].includes(contact.kind);
        expect(Boolean(navigator.readout?.port), id).toBe(dockable);
        if (contact.surface) {
          const sample = new SurfaceSample();
          environment.sample(new Vector3().fromArray(goal), sample);
          expect(sample.altitude, id).toBeGreaterThan(50);
        }
      }
    }
  });

  it('rounds a tight corner within the available clearance and keeps the exit tangent', () => {
    const start = new Vector3(-1000, 0, 0);
    const gate = new Vector3();
    const goal = new Vector3(0, 0, 1000);
    // Both straight legs are clear. A wide curve across the inside would
    // enter the blocked quadrant, so the turn has to tighten.
    const clear = (a: Vector3, b: Vector3, padding: number) =>
      Math.max(Math.min(-a.x, a.z), Math.min(-b.x, b.z)) + padding < 75;
    const { points, turn } = roundedRoute(start, [gate], goal, clear, null);
    if (!turn) throw new Error('Expected a clear turn');
    expect(points.at(-1)).toEqual(goal);
    expect(points.length).toBeLessThanOrEqual(AUTOPILOT_MAX_POINTS);
    const directions = points.map((p, i) =>
      p
        .clone()
        .sub(points[i - 1] ?? start)
        .normalize(),
    );
    expect(directions[0]?.x).toBeCloseTo(1);
    expect(directions.at(-1)?.z).toBeCloseTo(1);
    for (const [i, point] of points.entries()) {
      expect(clear(points[i - 1] ?? start, point, 0)).toBe(true);
      expect(point.distanceTo(gate)).toBeGreaterThan(20);
      const before = directions[i - 1],
        after = directions[i];
      if (before && after) expect(before.angleTo(after)).toBeLessThan(0.15);
    }
    const halfway = points[Math.floor((points.length - 1) / 2)];
    if (!halfway) throw new Error('Missing turn midpoint');
    const remainder = roundedRoute(halfway, [gate], goal, clear, turn);
    expect(remainder.turn?.exit).toEqual(turn.exit);
    expect(remainder.points.every((p) => p.z > halfway.z)).toBe(true);
  });

  it('preserves the next bend and destination on routes with many obstructions', () => {
    const start = new Vector3();
    const gates = Array.from(
      { length: 10 },
      (_, i) => new Vector3((i + 1) * 1000, (i % 2) * 500, 0),
    );
    const goal = new Vector3(11_000, 0, 0);
    const { turn, points } = roundedRoute(start, gates, goal, () => true, null);
    expect(turn).not.toBeNull();
    expect(points.length).toBeLessThanOrEqual(AUTOPILOT_MAX_POINTS);
    expect(points.at(-1)).toEqual(goal);
    expect(points.filter((p) => p.x < 1300).length).toBeGreaterThan(3);
    expect(points.every((p, i) => p.x > (points[i - 1] ?? start).x)).toBe(true);
  });

  it('slows for a curved asteroid bypass and steers continuously through the shortcut', () => {
    const initial = world();
    const station = initial.definition.stations?.[0];
    const port = station?.ports[0];
    if (!station || !port) throw new Error('Station fixture missing');
    const target = portPose(initial, station, port).approach;
    const rock = target.clone().add(new Vector3(0, 0, 5000));
    const system = new SystemRuntime({
      ...initial.definition,
      fixedAsteroids: [{ position: rock.toArray(), radius: 240 }],
    });
    const ship = new FlightController(PLAYER_SHIP.flight);
    const origin = target.clone().add(new Vector3(0, 0, 10000));
    ship.relocate(origin, new Quaternion(), 0, 'travel');
    const request = { kind: 'contact', id: station.id, revision: 1 } as const;
    const input = { ...createFlightInput(), throttleAdjust: 0 };
    const nav = new Autopilot();
    let closest = Infinity,
      peak = 0,
      gateSpeed = Infinity;
    const previous = new Vector3();
    let largestChange = 0;
    let turningTicks = 0;
    const position = new Vector3(),
      orientation = new Quaternion();
    for (let i = 0; i < 120 * 40; i++) {
      system.update(i / 120);
      const controls = nav.guide(request, system, SYSTEMS, ship, input, 5);
      const path = nav.plannedPath;
      if (i === 0) {
        expect(path.length).toBeGreaterThan(5);
        expect(path.at(-1)).toEqual(target.toArray());
      }
      const demand = controls?.guidedVelocity;
      if (demand && Math.hypot(demand.x, demand.y, demand.z) > 100 && previous.length() > 100) {
        const change = previous.angleTo(demand);
        largestChange = Math.max(largestChange, change);
        if (change > 0.0001) turningTicks++;
      }
      if (demand) previous.copy(demand);
      ship.step(controls ?? input, 1 / 120);
      ship.copyTransform(position, orientation);
      closest = Math.min(closest, position.distanceTo(rock));
      if (path.length > 1) peak = Math.max(peak, ship.speed);
      else if (peak > 0 && gateSpeed === Infinity) gateSpeed = ship.speed;
    }
    expect(closest).toBeGreaterThan(245);
    expect(turningTicks).toBeGreaterThan(120);
    expect(largestChange).toBeLessThan(0.005);
    expect(gateSpeed).toBeLessThan(peak);
    expect(nav.readout?.stage).toBe('Holding');
  });

  it('lets adjacent pilots follow parallel routes without rejecting their spawn spacing', () => {
    const authority = new MultiplayerWorld('solara');
    const pilots = Array.from({ length: 8 }, (_, index) =>
      authority.addPlayer(`pilot-${index}`, 'Guest'),
    );
    for (let tick = 1; tick <= 24; tick++) {
      for (const pilot of pilots)
        pilot.inputs.accept({
          ...neutralInput(tick),
          paused: false,
          autopilot: { kind: 'contact', id: 'pelagos', revision: 1 },
        });
      authority.step();
    }
    for (const pilot of pilots) {
      expect(pilot.autopilot.readout?.phase).toBe('flying');
      expect(pilot.ship.controller.speed).toBeGreaterThan(0);
    }
  });

  it('brakes through a short input gap and resumes the same approach on fresh input', () => {
    const world = new MultiplayerWorld('vesper');
    const pilot = world.addPlayer(
      'pilot',
      'Guest',
      undefined,
      'solara',
      undefined,
      'rime-regional-0',
    );
    const command = {
      ...neutralInput(1),
      paused: false,
      autopilot: { kind: 'contact', id: 'rime-regional-0', revision: 1 },
    };
    expect(pilot.inputs.accept(command)).toBe(true);
    world.step();
    const speed = pilot.ship.controller.speed;
    for (let i = 0; i < 20; i++) world.step();
    expect(pilot.ship.controller.throttleSetting).toBe(0);
    expect(pilot.ship.controller.speed).toBeLessThan(speed);
    expect(world.snapshot(pilot.id, 6000).autopilot?.revision).toBe(1);
    expect(pilot.inputs.accept({ ...command, seq: 2 })).toBe(true);
    world.step();
    expect(pilot.autopilot.readout?.phase).toBe('flying');
    expect(pilot.autopilot.continuousCruise).toBeGreaterThan(0);
  });

  it.each(['pause', 'steer', 'disconnect', 'expiry'])(
    'revokes suspended guidance on %s even if the old revision arrives again',
    (reason) => {
      const world = new MultiplayerWorld('solara');
      const pilot = world.addPlayer('pilot', 'Guest');
      const command = {
        ...neutralInput(1),
        paused: false,
        autopilot: { kind: 'contact', id: 'pelagos', revision: 1 },
      };
      pilot.inputs.accept(command);
      for (let i = 0; i < 15; i++) world.step();
      expect(pilot.autopilot.readout?.revision).toBe(1);
      if (reason === 'pause') pilot.inputs.accept(neutralInput(2));
      if (reason === 'steer')
        pilot.inputs.accept({ ...command, seq: 2, flight: { ...command.flight, pitch: 1 } });
      if (reason === 'disconnect') pilot.connected = false;
      if (reason === 'expiry') for (let i = 0; i < 60; i++) world.step();
      world.step();
      pilot.connected = true;
      pilot.inputs.accept({ ...command, seq: 3 });
      world.step();
      expect(pilot.autopilot.readout).toBeNull();
    },
  );

  it('ignores queued cruise input after clearance and still cancels on fresh manual thrust', () => {
    const authority = new MultiplayerWorld('solara');
    const pilot = authority.addPlayer('pilot', 'Guest');
    const input = {
      ...neutralInput(1),
      flight: { ...createFlightInput(), throttleAdjust: 1 },
      paused: false,
    };
    const autopilot = { kind: 'contact', id: 'solara-orbital', revision: 1 };
    pilot.inputs.accept({ ...input, autopilot });
    authority.step();
    expect(pilot.autopilot.readout?.port).toBeTruthy();
    const stations = authority.simulation.stations;
    expect(stations?.request(pilot.id, autopilot.id)).toBeNull();
    pilot.inputs.accept({ ...input, seq: 2, autopilot });
    authority.step();
    expect(stations?.state(pilot.id).phase).toBe('approaching');
    pilot.inputs.accept({ ...input, seq: 3 });
    authority.step();
    expect(stations?.state(pilot.id).phase).toBe('none');
  });

  it.each(['solara', 'vesper'])(
    'routes from underneath the %s deck to a descending final approach',
    (id) => {
      const authority = new MultiplayerWorld(id);
      const pilot = authority.addPlayer('pilot', 'Pilot');
      const station = authority.system.definition.stations?.[0];
      const port = station?.ports[0];
      const operations = authority.simulation.stations;
      if (!station || !port || !operations) throw new Error('Station fixture missing');
      const pose = portPose(authority.system, station, port);
      pilot.ship.controller.relocate(
        pose.position.clone().addScaledVector(pose.up, id === 'solara' ? -160 : -60),
        pose.orientation,
        0,
        'travel',
      );
      pilot.ship.sync();
      let heightOverDeck = 0;
      for (let seq = 1; seq <= authority.tickRate * 45; seq++) {
        pilot.inputs.accept({
          ...neutralInput(seq),
          paused: false,
          autopilot: { kind: 'contact', id: station.id, revision: 1 },
        });
        authority.step();
        const state = operations.state(pilot.id);
        if (state.phase === 'aligning') {
          const assigned = station.ports.find((p) => p.id === state.portId);
          if (!assigned) throw Error('Missing assigned berth');
          const current = portPose(authority.system, station, assigned);
          const offset = pilot.ship.position.clone().sub(current.position);
          const height = offset.dot(current.up);
          expect(height).toBeGreaterThan(0);
          if (offset.addScaledVector(current.up, -height).length() < 30)
            heightOverDeck = Math.max(heightOverDeck, height);
        }
        if (state.phase === 'landed') break;
      }
      expect(heightOverDeck).toBeGreaterThan(25);
      expect(operations.state(pilot.id).phase).toBe('landed');
      expect(station.ports.some((p) => p.id === operations.state(pilot.id).portId)).toBe(true);
      expect(pilot.ship.health.hull).toBe(100);
    },
  );

  it.each([
    ['lyra', 0, 'Landed'],
    ['pelagos', 4, 'Landed'],
    ['pelagos', 0, 'Holding'], // Open ocean
    ['pelagos', 3, 'Holding'], // Steep hillside
  ] as const)('guides a body lock on %s at longitude %s to %s', (id, longitude, stage) => {
    const room = new MultiplayerWorld('solara');
    const pilot = room.addPlayer('pilot', 'Pilot');
    const body = room.system.definition.bodies.find((b) => b.id === id);
    const center = room.system.positions.get(id);
    const field = room.simulation.environment;
    if (!center || !body || !field) throw new Error('Missing world');
    const local = surfaceDirection(0, longitude);
    const up = local.clone().applyQuaternion(bodyRotation(body, room.system.time));
    const point = center.clone().addScaledVector(up, body.radius);
    const sample = field.sample(point, new SurfaceSample());
    expect(sample.zoneDistance).toBeGreaterThan(1000);
    point.addScaledVector(up, 2500 - sample.altitude);
    pilot.ship.controller.relocate(point, tangentFrame(up), 0, 'travel');
    pilot.ship.sync();
    for (let seq = 1; seq <= room.tickRate * 55; seq++) {
      pilot.inputs.accept({
        ...neutralInput(seq),
        paused: false,
        autopilot: { kind: 'contact', id, revision: 1 },
      });
      room.step();
    }
    const route = pilot.autopilot.readout;
    expect(route?.stage, JSON.stringify(route)).toBe(stage);
    field.sample(pilot.ship.position, sample);
    expect(sample.body?.id).toBe(id);
    expect(sample.local.distanceTo(local) * body.radius).toBeLessThan(10);
    if (stage === 'Landed') {
      expect(route?.phase).toBe('arrived');
      expect(pilot.ship.controller.surface.phase).toBe('landed');
      expect(sample.altitude).toBeCloseTo(pilot.ship.controller.landingClearanceMetres, 0);
    } else {
      expect(route?.reason).toBe('Unsafe landing surface');
      expect(pilot.ship.controller.surface.phase).toBe('flying');
      expect(sample.altitude).toBeGreaterThan(85);
      expect(sample.altitude).toBeLessThan(115);
    }
  });

  it('finishes a low hover without climbing or taking off again on a repeated body lock', () => {
    const room = new MultiplayerWorld('solara');
    const pilot = room.addPlayer('pilot', 'Pilot');
    const ship = pilot.ship.controller;
    const field = room.simulation.environment;
    const point = room.system.positions.get('pelagos-survey')?.clone();
    if (!field || !point) throw new Error('Missing survey site');
    const sample = field.sample(point, new SurfaceSample());
    point.addScaledVector(sample.up, 7 - sample.altitude);
    ship.relocate(point, tangentFrame(sample.up), 0, 'travel');
    ship.resolveMotion(point, sample.velocity);
    pilot.ship.sync();
    let lastSink = 0;
    for (let seq = 1; seq <= room.tickRate * 10; seq++) {
      if (ship.surface.phase === 'flying')
        lastSink = sample.velocity.clone().sub(pilot.ship.velocity).dot(sample.up);
      pilot.inputs.accept({
        ...neutralInput(seq),
        paused: false,
        autopilot: { kind: 'contact', id: 'pelagos', revision: seq > room.tickRate * 8 ? 2 : 1 },
      });
      room.step();
      field.sample(pilot.ship.position, sample);
      expect(sample.altitude).toBeLessThan(7.1);
    }
    expect(ship.surface.phase).toBe('landed');
    expect(lastSink).toBeGreaterThan(0);
    expect(lastSink).toBeLessThan(0.5);
    expect(pilot.autopilot.readout?.stage).toBe('Landed');
  });

  it('runs both legs of a surface round trip on the room authority without ship actions', () => {
    const authority = new MultiplayerWorld('solara');
    const pilot = authority.addPlayer('pilot', 'Pilot');
    const stations = authority.simulation.stations;
    expect(stations?.restorePadLanding(pilot.id, 'solara-orbital')).toBe(true);
    let seq = 0;
    for (const [revision, id] of [
      [1, 'pelagos-survey'],
      [2, 'solara-orbital'],
    ] as const) {
      for (let tick = 0; tick < authority.tickRate * 100; tick++) {
        pilot.inputs.accept({
          ...neutralInput(++seq),
          paused: false,
          autopilot: { kind: 'contact', id, revision },
        });
        authority.step();
        if (pilot.autopilot.readout?.phase !== 'flying') break;
      }
      expect(pilot.autopilot.readout).toMatchObject({
        stage: 'Landed',
        phase: 'arrived',
      });
      expect(pilot.ship.controller.surface.phase).toBe('landed');
      if (revision === 1) {
        expect(stations?.leases.has(pilot.id)).toBe(false);
        expect(stations?.service(pilot.id, 'repair')).toMatch(/reserved pad/);
      } else {
        expect(stations?.state(pilot.id)).toMatchObject({ phase: 'landed', stationId: id });
        expect(stations?.service(pilot.id, 'repair')).toBeNull();
      }
    }
  }, 30000);

  it('raises the cruise limit with W to follow a receding ship in multiplayer', () => {
    const authority = new MultiplayerWorld('solara');
    const pilot = authority.addPlayer('pilot', 'Pilot');
    const leader = authority.addPlayer('leader', 'Leader');
    const origin = new Vector3(0, 1_500_000, 0);
    pilot.ship.controller.relocate(origin, new Quaternion(), SUBLIGHT_CONFIG.maxSpeed, 'travel');
    pilot.ship.controller.setFuel(0.005);
    leader.ship.controller.relocate(
      origin.clone().add(new Vector3(0, 0, -800)),
      new Quaternion(),
      SUBLIGHT_CONFIG.maxSpeed + 2_000,
      'travel',
    );
    pilot.ship.sync();
    leader.ship.sync();
    const autopilot = { kind: 'ship', id: leader.id, revision: 1 } as const;
    const flight = { ...createFlightInput(), throttleAdjust: 0 };
    for (let seq = 1; seq <= 3; seq++) {
      pilot.inputs.accept({
        ...neutralInput(seq),
        flight: { ...flight, throttleAdjust: seq > 1 ? 1 : 0 },
        paused: false,
        autopilot,
      });
      leader.inputs.accept({ ...neutralInput(seq), flight, paused: false });
      authority.step();
      expect(pilot.autopilot.readout?.phase).toBe('flying');
      if (seq === 1) expect(pilot.ship.controller.isBoosting).toBe(false);
    }
    expect(pilot.ship.controller.isBoosting).toBe(false);
    expect(pilot.ship.controller.speed).toBeGreaterThan(SUBLIGHT_CONFIG.maxSpeed);
  });

  it('matches a ship within sensor range and stops following a lost contact', () => {
    const authority = new MultiplayerWorld('solara');
    const pilot = authority.addPlayer('pilot', 'Pilot');
    const leader = authority.addPlayer('leader', 'Leader');
    const origin = new Vector3(0, 1500000, 0);
    pilot.ship.controller.relocate(origin, new Quaternion(), 0, 'travel');
    leader.ship.controller.relocate(
      origin.clone().add(new Vector3(0, 0, -800)),
      new Quaternion(),
      60,
      'travel',
    );
    pilot.ship.sync();
    leader.ship.sync();
    const follow = { kind: 'ship', id: leader.id, revision: 1 };
    const input = { ...createFlightInput(), throttleAdjust: 0 };
    let seq = 0;
    for (; seq < authority.tickRate * 35; seq++) {
      pilot.inputs.accept({
        ...neutralInput(seq + 1),
        flight: input,
        paused: false,
        autopilot: follow,
      });
      leader.inputs.accept({ ...neutralInput(seq + 1), flight: input, paused: false });
      authority.step();
    }
    expect(pilot.ship.position.distanceTo(leader.ship.position)).toBeCloseTo(150, -1);
    expect(pilot.ship.velocity.distanceTo(leader.ship.velocity)).toBeLessThan(3);
    authority.removePlayer(leader.id);
    for (let i = 0; i < 10; i++) {
      pilot.inputs.accept({
        ...neutralInput(++seq),
        flight: input,
        paused: false,
        autopilot: follow,
      });
      authority.step();
    }
    expect(pilot.autopilot.readout?.phase).toBe('blocked');
  });

  it.each([
    { distance: 160_000, fuel: 0.003 },
    { distance: 4_000_000, fuel: 1 },
  ])('accepts W/S trim over $distance m with $fuel tank', ({ distance, fuel }) => {
    const system = world();
    const ship = new FlightController(PLAYER_SHIP.flight);
    const origin = new Vector3().fromArray(system.arrival().position);
    origin.z += distance;
    ship.relocate(origin, new Quaternion(), 0, 'travel');
    ship.setFuel(fuel);
    const navigator = new Autopilot();
    const input = { ...createFlightInput(), throttleAdjust: 0 };
    const plan = { kind: 'contact', id: 'solara-orbital', revision: 1 } as const;
    function fly(ticks: number) {
      for (let i = 0; i < ticks; i++) {
        system.update(system.time + 1 / 120);
        const controls = navigator.guide(plan, system, SYSTEMS, ship, input, 5);
        ship.step(controls ?? input, 1 / 120);
      }
    }
    fly(120);
    expect(navigator.continuousCruise).toBe(ship.travelMaxSpeed);
    const speed = ship.speed;
    input.throttleAdjust = 1;
    fly(240);
    input.throttleAdjust = 0;
    fly(1);
    expect(navigator.readout?.phase).toBe('flying');
    expect(ship.speed).toBeGreaterThan(speed);
    expect(ship.isBoosting).toBe(false);
    expect(ship.fuelFraction).toBeLessThan(fuel);
    const limit = navigator.continuousCruise;
    input.throttleAdjust = -1;
    fly(60);
    input.throttleAdjust = 0;
    fly(1);
    expect(navigator.continuousCruise).toBeLessThan(limit ?? 0);
    expect(navigator.continuousCruise).toBeGreaterThan(0);
  });

  it('launches after residual deck drift but respects a deliberate low approach speed', () => {
    for (const speed of [0.14, 8]) {
      const authority = new MultiplayerWorld('solara');
      const pilot = authority.addPlayer('pilot', 'Guest');
      const ship = pilot.ship;
      const controller = ship.controller;
      const velocity = new Vector3(0, 0, -speed).applyQuaternion(ship.orientation);
      controller.setFlightMode('combat');
      controller.resolveMotion(ship.position, velocity);
      controller.setFlightMode('travel');
      const setting = controller.throttleSetting;
      expect(setting).toBeGreaterThan(0);
      pilot.inputs.accept({
        ...neutralInput(1),
        paused: false,
        autopilot: { kind: 'contact', id: 'solara-orbital', revision: 1 },
      });
      authority.step();
      expect(pilot.autopilot.continuousCruise).toBeCloseTo(
        speed === 8 ? speed : controller.travelMaxSpeed,
        5,
      );
    }
  });

  it('starts cruise even when an older client sends the retired opt-out', () => {
    const authority = new MultiplayerWorld('solara');
    const pilot = authority.addPlayer('pilot', 'Guest');
    expect(pilot.ship.controller.throttleSetting).toBe(0);
    expect(
      pilot.inputs.accept({
        ...neutralInput(1),
        paused: false,
        autopilot: { kind: 'contact', id: 'pelagos', revision: 1, autoCruise: false },
      }),
    ).toBe(true);
    authority.step();
    expect(pilot.autopilot.continuousCruise).toBe(pilot.ship.controller.travelMaxSpeed);
  });

  it('never accepts a resolved velocity from a network pilot', () => {
    const input = neutralInput(1);
    expect(
      inputSchema.safeParse({
        ...input,
        flight: { ...input.flight, guidedVelocity: { x: 1, y: 2, z: 3 } },
      }).success,
    ).toBe(false);
  });
});
