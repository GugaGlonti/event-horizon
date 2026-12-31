import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { CombatSimulation } from '@/engine/combat/CombatSimulation';
import { combatGuidance } from '@/engine/combat/combatGuidance';
import { CombatShip } from '@/engine/combat/combatTypes';
import { AI_CONFIG, ENEMY_SHIP } from '@/engine/combat/config';
import { ShipAi } from '@/engine/combat/ShipAi';
import { WeaponSight } from '@/engine/combat/targeting';
import { SHIP_MODELS, type ShipModelId, SLOT_IDS } from '@/engine/fleet/definitions';
import { createFleet } from '@/engine/fleet/fleetOperations';
import type { ShipFit } from '@/engine/fleet/fleetTypes';
import { deriveShip, factoryFit, fitStats } from '@/engine/fleet/shipFit';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { lateralSpeedLimit } from '@/engine/navigation/autopilotSpeed';
import { neutralInput } from '@/engine/network/InputQueue';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { Prediction } from '@/engine/network/Prediction';
import {
  factoryPayload,
  flightRangeShip,
  resolveRealm,
  withTrialShip,
} from '@/engine/realms/realmWorlds';
import { FLIGHT_STEP_CONFIG } from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput } from '@/engine/simulation/flightTypes';

const dt = FLIGHT_STEP_CONFIG.fixedStep;
const idle = createFlightInput();
const starter = factoryFit('peregrine');

function launch(fit: ShipFit, speed: number) {
  expect(fitStats(fit).error).toBeNull();
  const hull = deriveShip(fit);
  const ship = new FlightController(hull.flight, hull.planetary);
  ship.relocate(new Vector3(), new Quaternion(), speed, 'travel');
  return ship;
}

function halfTurn(ship: FlightController, throttleAdjust = 0) {
  const turn = { ...idle, yaw: 1, throttleAdjust };
  const pos = new Vector3(),
    rotation = new Quaternion(),
    nose = new Vector3();
  let minimum = ship.throttleSetting;
  for (let tick = 1; tick <= 6 / dt; tick++) {
    ship.step(turn, dt);
    minimum = Math.min(minimum, ship.throttleSetting);
    ship.copyTransform(pos, rotation);
    nose.set(0, 0, -1).applyQuaternion(rotation);
    if (nose.x < 0) {
      return {
        minimum,
        seconds: tick * dt,
        offset: pos.length(),
        slip: ship.copyVelocity(new Vector3()).angleTo(nose),
      };
    }
  }
  throw Error('Failed to turn around');
}

const tuned = {
  ...starter,
  equipment: starter.equipment.map((id) => (id === 'vector-jets' ? 'oversteer-jets' : id)),
};
const fits: ShipFit[] = [tuned, starter, { ...starter, cargo: 2 }, factoryFit('mule')];

describe('Fitted dogfighting', () => {
  it('can slide aft in a powered reversal without selecting or holding reverse on any hull', () => {
    for (const id of Object.keys(SHIP_MODELS) as ShipModelId[]) {
      const ship = launch(factoryFit(id), 600);
      const turn = halfTurn(ship, 1);
      expect(turn.slip).toBeGreaterThan(Math.PI / 2);
      expect(turn.minimum).toBeGreaterThanOrEqual(0);
      expect(ship.throttleSetting).toBe(0);
      for (let tick = 0; tick < 10 / dt; tick++) ship.step(idle, dt);
      expect(ship.speed).toBe(0);
    }
  });

  it('lets W progressively reduce a deliberately selected reverse speed', () => {
    const ship = launch(starter, 0);
    const reverse = { ...idle, throttleAdjust: -1, reverse: true };
    for (let i = 0; i < 120; i++) ship.step(reverse, dt);
    const prior = ship.throttleSetting;
    for (let i = 0; i < 12; i++) ship.step({ ...idle, throttleAdjust: 1 }, dt);
    expect(ship.throttleSetting).toBeGreaterThan(prior);
    expect(ship.throttleSetting).toBeLessThan(0);
  });

  it('tracks a close turn and preserves inertia on a fast pass', () => {
    const close = halfTurn(launch(starter, 150));
    expect(close.slip).toBeLessThan(Math.PI / 8);
    expect(close.offset).toBeLessThan(200);
    expect(halfTurn(launch(starter, 1000)).slip).toBeGreaterThan(Math.PI / 2);
  });

  it('uses the installed jets and loaded mass for turning, side thrust and guidance', () => {
    const measures = fits.map((fit) => {
      const ship = launch(fit, 0);
      const strafe = { ...idle, strafe: 1 };
      for (let i = 0; i < 60; i++) ship.step(strafe, dt);
      return {
        side: ship.speed,
        corner: lateralSpeedLimit(80, ship),
        ...halfTurn(launch(fit, 150)),
      };
    });
    for (const [i, slower] of measures.entries()) {
      const faster = measures[i - 1];
      if (!faster) continue;
      expect(faster.side).toBeGreaterThan(slower.side);
      expect(faster.corner).toBeGreaterThan(slower.corner);
      expect(faster.seconds).toBeLessThan(slower.seconds);
      expect(faster.offset).toBeLessThan(slower.offset);
    }
  });

  it.each(['swift', 'mule'] as const)(
    'matches Main authority during a predicted %s break turn',
    (id) => {
      const world = new MultiplayerWorld('solara');
      const pilot = world.addPlayer(
        'pilot',
        'Pilot',
        undefined,
        undefined,
        createFleet(randomUUID, id),
      );
      const ship = pilot.ship;
      const origin = new Vector3(12_000_000, 10_000_000, 12_000_000);
      ship.controller.relocate(origin, new Quaternion(), 180, 'travel');
      ship.sync();
      const local = launch(factoryFit(id), 0);
      local.restore(ship.controller.snapshot());
      const prediction = new Prediction(local, world.tickRate);
      for (let seq = 1; seq <= 100; seq++) {
        const input = {
          ...neutralInput(seq),
          paused: false,
          flight: {
            ...idle,
            throttleAdjust: seq < 55 ? 1 : 0,
            yaw: seq < 75 ? 1 : 0,
            strafe: seq >= 45 ? 1 : 0,
          },
        };
        expect(pilot.inputs.accept(input)).toBe(true);
        prediction.apply(input);
        world.step();
        expect(local.speed).toBeCloseTo(ship.controller.speed, 4);
        expect(local.throttleSetting).toBeCloseTo(ship.controller.throttleSetting, 5);
        expect(local.throttleSetting).toBeGreaterThanOrEqual(0);
      }
      const predicted = local.snapshot();
      const actual = ship.controller.snapshot();
      for (const field of ['orientation', 'velocity', 'position'] as const) {
        expect(predicted[field]).toEqual(actual[field].map((value) => expect.closeTo(value, 6)));
      }
    },
  );
});

describe('Combat speed guidance', () => {
  const target = new CombatShip('other', 'hostile', ENEMY_SHIP);
  it('keeps the top of each fitted band flyable through a full yaw reversal', () => {
    for (const id of Object.keys(SHIP_MODELS) as ShipModelId[]) {
      const fit = factoryFit(id);
      const pilot = new CombatShip('pilot', 'player', deriveShip(fit), launch(fit, 0));
      const band = combatGuidance(pilot, target).turnBand;
      if (!band) throw Error(id);
      expect(band.low).toBeGreaterThan(0);
      expect(band.high).toBeGreaterThan(band.low);
      const ship = launch(fit, band.high);
      const turn = halfTurn(ship);
      expect(turn.offset, id).toBeLessThan(220);
      expect(turn.slip, id).toBeLessThan(Math.PI / 6);
      expect(ship.speed, id).toBeGreaterThan(band.high * 0.95);
    }
  });

  it('tracks refits while locked and stays independent of speed and throttle', () => {
    const pilot = new CombatShip('pilot', 'player', deriveShip(starter), launch(starter, 150));
    const read = () => combatGuidance(pilot, target).turnBand;
    const initial = read();
    if (!initial) throw Error('Missing turn guidance');
    pilot.controller.relocate(new Vector3(), new Quaternion(), 5000, 'travel');
    pilot.sync();
    expect(read()).toEqual(initial);
    pilot.configure(deriveShip({ ...starter, cargo: 2 }));
    expect(read()?.high).toBeLessThan(initial.high);
    pilot.configure(deriveShip(tuned));
    expect(read()?.low).toBeGreaterThan(initial.low);
    expect(read()?.high).toBeGreaterThan(initial.high);
    pilot.configure({ ...pilot.config, flight: { ...pilot.config.flight, travelMaxSpeed: 70 } });
    expect(read()).toEqual({ low: 70, high: 70 });
    pilot.controller.flightLocked = true;
    expect(read()).toBeNull();
    pilot.controller.flightLocked = false;
    pilot.controller.setFuel(0);
    expect(read()).toBeNull();
  });
});

describe('Fighter decisions', () => {
  const ai = new ShipAi();
  function pair(fit: ShipFit = starter) {
    const pilot = new CombatShip('pilot', 'hostile', deriveShip(fit), launch(fit, 0));
    const target = new CombatShip('target', 'player', ENEMY_SHIP);
    function react() {
      pilot.aiReaction = 0;
      ai.step(pilot, target, [], AI_CONFIG, dt);
      return pilot.guidanceVelocity.length();
    }
    return { pilot, target, react };
  }

  it('leads a crossing intercept at the speed of its current fit and cargo', () => {
    const { pilot, target, react } = pair();
    target.position.set(0, 0, -1400);
    target.velocity.set(60, 0, 0);
    let previous = Infinity;
    for (const fit of fits) {
      pilot.configure(deriveShip(fit));
      const speed = react();
      expect(pilot.aiState).toBe('pursue');
      expect(pilot.guidanceVelocity.x).toBeGreaterThan(0);
      expect(speed).toBeLessThan(previous);
      previous = speed;
    }
    const hull = deriveShip(starter);
    pilot.configure({ ...hull, flight: { ...hull.flight, travelMaxSpeed: 70 } });
    expect(react()).toBeCloseTo(70);
    pilot.configure({ ...hull, sensorRange: 800 });
    react();
    expect(pilot.aiState).toBe('patrol');
  });

  it('breaks earlier in a hauler but lets a fast crossing pass clear', () => {
    for (const fit of [tuned, factoryFit('mule')]) {
      const { pilot, target, react } = pair(fit);
      target.position.set(0, 0, -350);
      target.velocity.set(0, 0, 300);
      react();
      expect(pilot.aiState).toBe(fit === tuned ? 'attack' : 'evade');
      target.velocity.x = 250;
      pilot.aiElapsed = AI_CONFIG.evadeDuration;
      react();
      expect(pilot.aiState).toBe('attack');
    }
  });

  it('withholds fire beyond fitted reach, without an intercept or after target loss', () => {
    const { pilot, target, react } = pair();
    target.position.set(0, 0, -500);
    const hull = pilot.config;
    pilot.configure({ ...hull, laser: { ...hull.laser, range: 300 } });
    react();
    expect(pilot.command.fire).toBe(false);
    pilot.configure(hull);
    target.velocity.z = -hull.laser.speed * 2;
    react();
    expect(pilot.command.fire).toBe(false);
    target.velocity.z = 0;
    react();
    expect(pilot.command.fire).toBe(true);
    target.transferring = true;
    ai.step(pilot, target, [], AI_CONFIG, dt);
    expect(pilot.command.fire).toBe(false);
  });

  it('flies fitted intercepts in authoritative Main', () => {
    function pursuit(id: ShipModelId) {
      const world = new MultiplayerWorld('solara');
      const { ship } = world.addPlayer('pilot', 'Pilot');
      const origin = new Vector3(12_000_000, 10_000_000, 12_000_000);
      ship.controller.relocate(origin, new Quaternion(), 0, 'travel');
      ship.sync();
      const fighter = world.simulation.spawn(
        deriveShip(factoryFit(id)),
        origin.clone().add(new Vector3(0, 0, -1300)),
        new Quaternion(0, 1, 0, 0),
      );
      if (!fighter) throw Error('Missing fighter');
      for (let i = 0; i < world.tickRate; i++) world.step();
      expect(fighter.aiState).toBe('pursue');
      expect(fighter.targetId).toBe(ship.id);
      expect(fighter.velocity.z).toBeGreaterThan(0);
      return fighter.guidanceVelocity.z;
    }
    expect(pursuit('swift')).toBeGreaterThan(pursuit('mule'));
  });
});

describe('Fitted combat review', () => {
  it('solves crossing lead using both velocities and the selected gun', () => {
    const target = new CombatShip('target', 'hostile', ENEMY_SHIP);
    const pilot = new CombatShip('pilot', 'player', deriveShip(starter));
    const sight = new WeaponSight();
    target.position.set(0, 0, -500);
    pilot.velocity.set(60, 0, 0);
    target.velocity.set(160, 0, 0);
    expect(sight.solve(pilot, target)).toBe(true);
    const x = sight.point.x;
    expect(x).toBeCloseTo((500 * 100) / Math.sqrt(pilot.config.laser.speed ** 2 - 100 ** 2));
    expect(sight.aligned(pilot, target)).toBe(false);
    pilot.configure(deriveShip(factoryFit('harrow')));
    expect(sight.solve(pilot, target)).toBe(true);
    expect(sight.point.x).toBeLessThan(x);
    target.velocity.copy(pilot.velocity);
    expect(sight.aligned(pilot, target)).toBe(true);
    expect(sight.point).toEqual(target.position);
    pilot.weapon = 4;
    expect(sight.solve(pilot, target)).toBe(false);
    pilot.weapon = 3;
    expect(sight.solve(pilot, target)).toBe(true);
    target.position.z = -pilot.config.railgun.range - 1;
    expect(sight.solve(pilot, target)).toBe(false);
    pilot.weapon = 2;
    expect(sight.solve(pilot, target)).toBe(false);
  });

  it('keeps both Arena loads within fitted mass and storage limits', () => {
    const duel = resolveRealm('combat-arena', true)?.scenarios.find((s) => s.id === 'duel');
    for (const id of Object.keys(SHIP_MODELS) as ShipModelId[]) {
      const cargo = factoryPayload(id);
      const loaded = flightRangeShip(id, cargo);
      expect(loaded.mass).toBeCloseTo(flightRangeShip(id).mass + cargo);
      expect(fitStats({ ...factoryFit(id), cargo }).error).toBeNull();
      expect(fitStats({ ...factoryFit(id), cargo: cargo + 1 }).error).toBeTruthy();
    }
    expect(withTrialShip(duel, 'swift:loaded', 'combat-arena', 'mule:loaded')).toMatchObject({
      trialShip: 'swift',
      trialCargo: 1,
      opponentShip: 'mule',
      opponentCargo: 10,
    });
    expect(() => withTrialShip(duel, 'mule:loaded', 'flight-range')).toThrow();
    expect(() => withTrialShip(duel, 'swift', 'combat-arena', 'mule:overweight')).toThrow();
  });

  it('trades repeater burst damage for range and sustained fire on the same hull', () => {
    const repeater = factoryFit('harrow');
    const pulse: ShipFit = {
      ...repeater,
      equipment: repeater.equipment.map((id) => (id === 'repeater' ? 'pulse-cannon' : id)),
    };
    function testBurst(fit: ShipFit) {
      expect(fitStats(fit).error).toBeNull();
      const sim = new CombatSimulation(deriveShip(fit), AI_CONFIG);
      sim.player.controller.setFlightMode('travel');
      let burst = 0,
        sustained = 0;
      const shot = { flight: idle, fire: true };
      for (let tick = 0; tick < 10 / dt; tick++) {
        sim.step(shot, dt);
        for (const e of sim.events)
          if (e.kind === 'fired') {
            if (tick < 0.7 / dt) burst += sim.player.config.laser.damage;
            sustained += sim.player.config.laser.damage;
          }
        sim.events.length = 0;
      }
      return { burst, sustained, range: sim.player.config.laser.range };
    }
    const fast = testBurst(repeater),
      regular = testBurst(pulse);
    expect(fast.burst).toBeGreaterThan(regular.burst);
    expect(fast.sustained).toBeLessThan(regular.sustained);
    expect(fast.range).toBeLessThan(regular.range);
    expect(testBurst({ ...repeater, power: 'weapons' }).sustained).toBeGreaterThan(fast.sustained);
    expect(testBurst({ ...repeater, condition: [100, 100, 50] }).burst).toBeLessThan(fast.burst);
  });
});

describe('Fitted survivability', () => {
  function exposure(fit: ShipFit, burst = 24) {
    expect(fitStats(fit).error).toBeNull();
    const sim = new CombatSimulation(deriveShip(starter), AI_CONFIG);
    const target = sim.spawn(deriveShip(fit), new Vector3(0, 0, -450), new Quaternion(), true);
    if (!target) throw Error('Expected a fitted defender');
    sim.targetId = target.id;
    const firing = { flight: idle, fire: true };
    const cease = { flight: idle, fire: false };
    for (let tick = 0; tick < 24 / dt && !target.health.destroyed; tick++) {
      sim.step(tick * dt < burst ? firing : cease, dt);
      if (sim.time >= burst + 6) break;
    }
    return { time: sim.time, health: target.health };
  }

  it('lets every factory ship turn around under sustained fire before a lethal hit', () => {
    for (const id of Object.keys(SHIP_MODELS) as ShipModelId[]) {
      const fit = factoryFit(id);
      const turn = halfTurn(launch(fit, 150));
      const { time, health } = exposure(fit);
      expect(health.destroyed, id).toBe(true);
      // Allow a second to react after the first bolt crosses 450 m.
      expect(time, id).toBeGreaterThan(0.45 + 1 + turn.seconds);
      expect(time, id).toBeGreaterThan(3.5);
    }
  });

  it('trades screen capacity for recovery and counts armor separately from payload', () => {
    const standard = factoryFit('mule');
    const armored = factoryFit('mule');
    armored.equipment[SLOT_IDS.indexOf('armor')] = 'ceramic-armor';
    const reinforced = factoryFit('mule');
    reinforced.equipment[SLOT_IDS.indexOf('shield')] = 'bastion-screen';
    const fast = factoryFit('mule');
    fast.equipment[SLOT_IDS.indexOf('shield')] = 'renew-screen';
    const baseTime = exposure(standard).time;
    expect(exposure({ ...standard, cargo: factoryPayload('mule') }).time).toBe(baseTime);
    const armoredTime = exposure(armored).time;
    expect(armoredTime).toBeGreaterThan(baseTime);
    expect(exposure(reinforced).time).toBeGreaterThan(armoredTime);
    expect(exposure(fast).time).toBeLessThan(baseTime);

    // Strip every screen, then allow six seconds from trigger release for the last
    // bolt to land and regeneration to start. Hull damage persists after the break.
    function recover(fit: ShipFit) {
      const { health } = exposure(fit, 4);
      expect(health.hull).toBeGreaterThan(0);
      expect(health.hull).toBeLessThan(health.config.hull);
      expect(health.shields).toBeGreaterThan(0);
      return health.shields;
    }
    const restored = recover(standard);
    expect(recover(fast)).toBeGreaterThan(restored);
    expect(recover(reinforced)).toBeLessThan(restored);
    expect(recover({ ...standard, power: 'defense' })).toBeGreaterThan(restored);
    expect(recover({ ...standard, condition: [100, 50, 100] })).toBeLessThan(restored);
  });
});
