import { describe, expect, it } from 'vitest';
import { CombatSimulation } from '@/engine/combat/CombatSimulation';
import { AI_CONFIG, PLAYER_SHIP } from '@/engine/combat/config';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { neutralInput } from '@/engine/network/InputQueue';
import { MultiplayerWorld } from '@/engine/network/MultiplayerWorld';
import { Prediction, predict } from '@/engine/network/Prediction';
import { actionSchema, inputSchema, snapshotSchema } from '@/engine/network/protocol';
import {
  FLIGHT_CONFIG,
  FLIGHT_MODE_CONFIG,
  FUEL_CONFIG,
  MAX_SUBLIGHT_THROTTLE,
  SUBLIGHT_CONFIG,
} from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput } from '@/engine/simulation/flightTypes';

const idle = { flight: createFlightInput(), fire: false };
function reserve(controller: FlightController, charge: number) {
  controller.restore({ ...controller.snapshot(), energy: charge, energyDelay: 100 });
}

describe('Travel and Combat flight', () => {
  it.each(['travel', 'combat'] as const)('keeps %s angular damping stabilized', (mode) => {
    const controller = new FlightController(FLIGHT_CONFIG);
    controller.setAssistance(false);
    controller.setFlightMode(mode);
    controller.step({ ...createFlightInput(), roll: 1 }, 0.1);
    const initial = Math.abs(controller.snapshot().angularVelocity[2]);
    for (let i = 0; i < 120; i++) controller.step(createFlightInput(), 1 / 120);
    expect(controller.snapshot().assistance).toBe(true);
    expect(Math.abs(controller.snapshot().angularVelocity[2])).toBeLessThan(initial * 0.01);
  });

  it('adjusts and holds the selected Sublight throttle', () => {
    const ship = new FlightController(PLAYER_SHIP.flight);
    ship.setFlightMode('travel');
    const step = (adjust: number, ticks: number) => {
      for (let i = 0; i < ticks; i++)
        ship.step({ ...idle.flight, throttleAdjust: adjust }, 1 / 120);
    };
    step(1, 120);
    expect(ship.throttleSetting).toBeCloseTo(0.35);
    step(0, 840);
    expect(ship.speed).toBeCloseTo(SUBLIGHT_CONFIG.maxSpeed * 0.35);
    step(-1, 60);
    expect(ship.throttleSetting).toBeCloseTo(0.175);
    step(0, 840);
    expect(ship.speed).toBeCloseTo(SUBLIGHT_CONFIG.maxSpeed * 0.175);
    step(1, 1440);
    expect(ship.speed).toBeCloseTo(2_000);
    expect(ship.getTelemetry()).toMatchObject({ boosting: false, sublightLimit: 2_000 });
    step(-1, 1440);
    expect(ship.speed).toBeCloseTo(0);
  });

  it('sets intermediate and full Sublight boost with Shift and lowers the setting with S', () => {
    const ship = new FlightController(PLAYER_SHIP.flight);
    const point = new Vector3();
    const orientation = new Quaternion();
    const cruise = SUBLIGHT_CONFIG.maxSpeed;
    const holdBoost = { ...idle.flight, throttleAdjust: 0, boost: true };
    const dt = 1 / 120;
    ship.relocate(point, orientation, cruise * 0.9, 'travel');
    ship.step(holdBoost, dt);
    expect(ship.speed).toBeCloseTo(cruise * 0.9);
    expect(ship.getTelemetry()).toMatchObject({
      boosting: false,
      boostReady: false,
      sublightLimit: cruise,
    });

    ship.relocate(point, orientation, cruise);
    for (let tick = 0; tick < 60; tick++) ship.step(holdBoost, dt);
    const intermediate = ship.throttleSetting;
    expect(intermediate).toBeGreaterThan(1);
    expect(intermediate).toBeLessThan(MAX_SUBLIGHT_THROTTLE);
    const release = { ...holdBoost, boost: false };
    for (let tick = 0; tick < 480; tick++) ship.step(release, dt);
    expect(ship.speed).toBeCloseTo(intermediate * cruise);
    expect(ship.throttleSetting).toBe(intermediate);
    expect(ship.isBoosting).toBe(true);

    for (let tick = 0; tick < 180; tick++) ship.step(holdBoost, dt);
    expect(ship.getTelemetry()).toMatchObject({
      boosting: true,
      selectedThrottle: MAX_SUBLIGHT_THROTTLE,
      sublightLimit: 3_000,
    });

    for (let tick = 0; tick < 600; tick++) ship.step({ ...release, throttleAdjust: 1 }, dt);
    expect(ship.speed).toBeCloseTo(3_000);
    expect(ship.throttleSetting).toBe(MAX_SUBLIGHT_THROTTLE);
    for (let tick = 0; tick < 180; tick++) ship.step({ ...holdBoost, throttleAdjust: -1 }, dt);
    expect(ship.isBoosting).toBe(false);
    expect(ship.throttleSetting).toBeLessThan(1);
    expect(ship.getTelemetry().sublightLimit).toBe(cruise);
  });

  it('eases through a lower Sublight boost setting without dropping speed abruptly', () => {
    const ship = new FlightController(PLAYER_SHIP.flight);
    const boostSpeed = SUBLIGHT_CONFIG.boostMaxSpeed;
    ship.relocate(new Vector3(), new Quaternion(), boostSpeed, 'travel');
    const dt = 1 / 120;
    const lower = { ...idle.flight, throttleAdjust: -1 };
    for (let tick = 0; tick < 12; tick++) ship.step(lower, dt);
    const earlyLoss = boostSpeed - ship.speed;
    expect(earlyLoss).toBeGreaterThan(0);
    expect(earlyLoss).toBeLessThan(4);
    for (let tick = 0; tick < 108; tick++) ship.step(lower, dt);
    expect(boostSpeed - ship.speed).toBeGreaterThan(50);
    expect(boostSpeed - ship.speed).toBeLessThan(150);
    expect(ship.getTelemetry().fuel).toBe(1);
    const hold = { ...idle.flight, throttleAdjust: 0 };
    for (let tick = 0; tick < 720; tick++) ship.step(hold, dt);
    expect(ship.speed).toBeCloseTo(ship.throttleSetting * SUBLIGHT_CONFIG.maxSpeed);
    expect(ship.isBoosting).toBe(true);
    expect(ship.getTelemetry().fuel).toBeLessThan(1);
  });

  it.each([
    [2_000, 0.0025],
    [2_250, 0.02078125],
    [2_500, 0.043125],
    [3_000, 0.1],
  ])('burns the expected fuel rate at %s m/s of steady Sublight speed', (speed, burn) => {
    const ship = new FlightController(PLAYER_SHIP.flight);
    ship.relocate(new Vector3(), new Quaternion(), speed, 'travel');
    const input = { ...idle.flight, throttleAdjust: 0 };
    for (let tick = 0; tick < 120; tick++) ship.step(input, 1 / 120);
    expect(ship.speed).toBeCloseTo(speed);
    expect(ship.getTelemetry().fuel).toBeCloseTo(1 - burn, 8);
  });

  it.each([
    [new Vector3(0, 0, -1500), 0.05125],
    [new Vector3(1500, 0, 0), 0.0025],
    [new Vector3(0, 0, 1500), 0.0025],
  ])('uses the forward component of %j while accelerating to full boost', (velocity, burn) => {
    const ship = new FlightController(PLAYER_SHIP.flight);
    const position = new Vector3();
    ship.relocate(position, new Quaternion(), SUBLIGHT_CONFIG.boostMaxSpeed, 'travel');
    ship.resolveMotion(position, velocity);
    const dt = 1 / 120;
    ship.step({ ...idle.flight, throttleAdjust: 0 }, dt);
    expect(ship.throttleSetting).toBe(MAX_SUBLIGHT_THROTTLE);
    expect(ship.getTelemetry().fuel).toBeCloseTo(1 - burn * dt, 10);
  });

  it('drops Sublight boost when the tank can no longer pay for it', () => {
    const ship = new FlightController(PLAYER_SHIP.flight);
    const boostSpeed = SUBLIGHT_CONFIG.boostMaxSpeed;
    ship.relocate(new Vector3(), new Quaternion(), boostSpeed, 'travel');
    const dt = 1 / 120;
    ship.restore({ ...ship.snapshot(), fuel: 0.5 * FUEL_CONFIG.maxBoostBurn * dt, boosting: true });
    const input = { ...idle.flight, boost: true, throttleAdjust: 0 };
    ship.step(input, dt);
    expect(ship.getTelemetry().fuel).toBe(0);
    expect(ship.getTelemetry()).toMatchObject({
      boosting: false,
      boostReady: false,
      sublightLimit: 0,
    });
    expect(ship.speed).toBeGreaterThan(boostSpeed - 0.1);
    ship.step(input, dt);
    expect(ship.speed).toBeLessThan(boostSpeed);
  });

  it('matches speed on entry to Sublight and releases propulsion on entry to idle Combat', () => {
    const ship = new FlightController(PLAYER_SHIP.flight);
    const input = { ...idle.flight, throttleAdjust: 0 };
    const position = new Vector3(),
      orientation = new Quaternion();
    ship.relocate(position, orientation, 125);
    ship.setFlightMode('travel');
    for (let tick = 0; tick < 240; tick++) ship.step(input, 1 / 120);
    expect(ship.speed).toBeCloseTo(125);
    ship.setFlightMode('combat');
    expect(ship.speed).toBeCloseTo(125);
    expect(ship.throttleSetting).toBe(0);
    for (let tick = 0; tick < 120; tick++) ship.step(input, 1 / 120);
    expect(ship.speed).toBeGreaterThan(125 - FLIGHT_CONFIG.deceleration);
    expect(ship.speed).toBeLessThan(110);
    ship.setFlightMode('travel');
    expect(ship.throttleSetting).toBeCloseTo(ship.speed / SUBLIGHT_CONFIG.maxSpeed);
  });

  it('accelerates on held W, coasts to zero on release, and brakes before sustained S reverses', () => {
    const ship = new FlightController(PLAYER_SHIP.flight);
    const velocity = new Vector3();
    const step = (adjust: number, ticks: number, boost = false) => {
      for (let i = 0; i < ticks; i++)
        ship.step({ ...idle.flight, throttleAdjust: adjust, boost }, 1 / 120);
    };
    step(1, 120);
    expect(ship.speed).toBeGreaterThan(30);
    expect(ship.speed).toBeLessThan(FLIGHT_CONFIG.acceleration);
    const acceleratingSpeed = ship.speed;
    expect(ship.throttleSetting).toBe(0);
    step(0, 120, true);
    expect(ship.speed).toBeLessThan(acceleratingSpeed - 10);
    expect(ship.speed).toBeGreaterThan(0);
    step(0, 720);
    expect(ship.speed).toBe(0);
    step(1, 240);
    const fuelBeforeBraking = ship.getTelemetry().fuel;
    step(-1, 60, true);
    expect(ship.copyVelocity(velocity).z).toBeLessThan(-20);
    expect(ship.isBoosting).toBe(false);
    expect(ship.getTelemetry().fuel).toBe(fuelBeforeBraking);
    step(-1, 480, true);
    expect(ship.copyVelocity(velocity).z).toBeCloseTo(FLIGHT_CONFIG.reverseMaxSpeed);
    expect(ship.getTelemetry().fuel).toBeLessThan(fuelBeforeBraking);
    step(0, 720);
    expect(ship.speed).toBe(0);
  });

  it('turns the nose and flight path faster in Combat than in Sublight', () => {
    const combat = new FlightController(PLAYER_SHIP.flight);
    const travel = new FlightController(PLAYER_SHIP.flight);
    for (const controller of [combat, travel]) {
      controller.relocate(new Vector3(), new Quaternion(), FLIGHT_CONFIG.maxSpeed);
    }
    travel.setFlightMode('travel');
    for (let i = 0; i < 120 * 1.7 && combat.getTelemetry().heading < 180; i++) {
      combat.step({ ...idle.flight, throttleAdjust: 1, yaw: 1 }, 1 / 120);
      travel.step({ ...idle.flight, yaw: 1 }, 1 / 120);
    }
    expect(combat.getTelemetry().heading).toBeGreaterThanOrEqual(180);
    expect(combat.copyVelocity(new Vector3()).z).toBeGreaterThan(130);
    expect(travel.getTelemetry().heading).toBeLessThan(110);
  });

  it.each([
    [SUBLIGHT_CONFIG.maxSpeed, 7.5],
    [SUBLIGHT_CONFIG.boostMaxSpeed, 5],
  ])('steers the nose and course promptly in Sublight at %s m/s', (speed, minCourseChange) => {
    const ship = new FlightController(PLAYER_SHIP.flight);
    ship.relocate(new Vector3(), new Quaternion(), speed, 'travel');
    const input = { ...idle.flight, yaw: 1, throttleAdjust: 0 };
    for (let tick = 0; tick < 120; tick++) ship.step(input, 1 / 120);
    const heading = ship.getTelemetry().heading;
    const velocity = ship.copyVelocity(new Vector3());
    const course = (Math.atan2(velocity.x, -velocity.z) * 180) / Math.PI;
    expect(heading).toBeGreaterThan(52);
    expect(heading).toBeLessThan(60);
    expect(course).toBeGreaterThan(minCourseChange);
  });

  it('carries Sublight steering through the brake into Combat', () => {
    const ship = new FlightController(PLAYER_SHIP.flight);
    ship.relocate(new Vector3(), new Quaternion(), SUBLIGHT_CONFIG.maxSpeed, 'travel');
    const input = { ...idle.flight, yaw: 1, throttleAdjust: 0 };
    for (let tick = 0; tick < 60; tick++) ship.step(input, 1 / 120);
    const sublight = new FlightController(PLAYER_SHIP.flight);
    sublight.restore(ship.snapshot());
    ship.setFlightMode('combat');
    for (let tick = 0; tick < 30; tick++) {
      ship.step(input, 1 / 120);
      sublight.step(input, 1 / 120);
    }
    expect(ship.brakingForCombat).toBe(true);
    expect(ship.snapshot().angularVelocity[1]).toBeCloseTo(sublight.snapshot().angularVelocity[1]);
  });

  it('builds Combat strafe gradually and reverses cleanly', () => {
    const combat = new FlightController(PLAYER_SHIP.flight);
    const right = { ...idle.flight, strafe: 1 };
    const left = { ...idle.flight, strafe: -1 };
    for (let i = 0; i < 60; i++) combat.step(right, 1 / 120);
    const velocity = new Vector3();
    expect(combat.copyVelocity(velocity).x).toBeGreaterThan(60);
    expect(combat.copyVelocity(velocity).x).toBeLessThan(110);
    for (let i = 0; i < 180; i++) combat.step(right, 1 / 120);
    expect(combat.copyVelocity(velocity).x).toBeCloseTo(120);
    for (let i = 0; i < 300; i++) combat.step(left, 1 / 120);
    expect(combat.copyVelocity(velocity).x).toBeCloseTo(-120);
  });

  it('brakes continuously into Combat and holds weapons until combat speed is safe', () => {
    const controller = new FlightController(FLIGHT_CONFIG);
    controller.setFlightMode('travel');
    const cruise = SUBLIGHT_CONFIG.maxSpeed;
    controller.resolveMotion(new Vector3(), new Vector3(0, 0, -cruise));
    controller.setFlightMode('combat');
    expect(controller.weaponsEnabled).toBe(false);
    expect(controller.shieldsEnabled).toBe(false);
    expect(controller.getTelemetry().combatActive).toBe(false);
    controller.step({ ...createFlightInput(), throttle: 1, boost: true }, 1 / 120);
    expect(controller.speed).toBeGreaterThanOrEqual(
      cruise - FLIGHT_MODE_CONFIG.combatBraking / 120,
    );
    expect(controller.speed).toBeLessThan(cruise);
    for (let i = 0; i < 1200; i++)
      controller.step({ ...createFlightInput(), throttle: 1 }, 1 / 120);
    expect(controller.speed).toBeLessThanOrEqual(FLIGHT_CONFIG.boostMaxSpeed);
    expect(controller.weaponsEnabled).toBe(true);
    expect(controller.getTelemetry().combatActive).toBe(true);
    controller.setFlightMode('travel');
    expect(controller.getTelemetry().combatActive).toBe(false);
  });

  it.each([1, 2, 3, 4] as const)(
    'powers down slot %s and shields in Travel without erasing shield charge',
    (weapon) => {
      const world = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
      world.player.controller.setFlightMode('travel');
      reserve(world.player.controller, 0.4);
      world.player.health.shields = 50;
      world.player.health.sinceDamage = 100;
      for (let i = 0; i < 120; i++) world.step({ ...idle, fire: true, weapon }, 1 / 120);
      expect(world.events.filter((event) => event.kind === 'fired')).toHaveLength(0);
      expect(world.player.railgunCharge).toBe(0);
      expect(world.player.controller.energyReserve).toBe(0.4);
      expect(world.player.health.shields).toBe(50);
      world.damage(world.player, 10);
      expect(world.player.health.hull).toBe(90);
      expect(world.player.health.shields).toBe(50);
      expect(world.player.shieldHit).toBe(false);
      world.player.controller.setFlightMode('combat');
      world.damage(world.player, 10);
      expect(world.player.health.hull).toBe(90);
      expect(world.player.health.shields).toBe(40);
    },
  );

  it.each([1, 2, 3, 4] as const)(
    'charges shared energy for a slot %s shot, plus shield upkeep',
    (weapon) => {
      const world = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
      reserve(world.player.controller, 1);
      const ticks = weapon === 3 ? 96 : 1;
      for (let i = 0; i < ticks; i++) world.step({ ...idle, fire: true, weapon }, 1 / 120);
      expect(world.events.filter((event) => event.kind === 'fired')).toHaveLength(1);
      expect(world.player.controller.energyReserve).toBeCloseTo(
        1 - FLIGHT_MODE_CONFIG.weaponCost[weapon] - (FLIGHT_MODE_CONFIG.shieldUpkeep * ticks) / 120,
        5,
      );
    },
  );

  it('limits shield regeneration to available energy and exposes an unshielded hull at zero', () => {
    const world = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
    reserve(world.player.controller, 0.003);
    world.player.health.shields = 50;
    world.player.health.sinceDamage = 100;
    world.step(idle, 0.1);
    expect(world.player.health.shields).toBeCloseTo(50.25);
    expect(world.player.controller.energyReserve).toBeCloseTo(0);
    world.damage(world.player, 10);
    expect(world.player.health.hull).toBe(90);
    expect(world.player.health.shields).toBeCloseTo(50.25);
    expect(world.player.controller.consumeEnergy(-1)).toBe(false);
    expect(world.player.controller.consumeEnergy(Infinity)).toBe(false);
  });

  it('uses fuel for boost and energy for weapons, then recharges energy only', () => {
    const world = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
    reserve(world.player.controller, 0.5);
    world.step({ flight: { ...idle.flight, throttle: 1, boost: true }, fire: true }, 0.1);
    expect(world.player.controller.energyReserve).toBeCloseTo(0.5 - 0.04 - 0.002);
    const fuel = world.player.controller.getTelemetry().fuel;
    expect(fuel).toBeCloseTo(1 - FUEL_CONFIG.combatBurn * 0.1, 8);
    for (let i = 0; i < 120; i++) world.step(idle, 1 / 120);
    const before = world.player.controller.energyReserve;
    for (let i = 0; i < 240; i++) world.step(idle, 1 / 120);
    expect(world.player.controller.energyReserve).toBeGreaterThan(before);
    expect(world.player.controller.getTelemetry().fuel).toBe(fuel);
  });

  it('restores mode and energy before replaying only flight, across delayed mode changes', () => {
    const authority = new FlightController(PLAYER_SHIP.flight),
      local = new FlightController(PLAYER_SHIP.flight);
    const prediction = new Prediction(local);
    const states: { state: ReturnType<FlightController['snapshot']>; ack: number }[] = [];
    for (let seq = 1; seq <= 180; seq++) {
      const command = {
        ...neutralInput(seq),
        paused: false,
        fire: true,
        flightMode: seq < 90 ? ('travel' as const) : ('combat' as const),
        flight: {
          ...idle.flight,
          throttleAdjust: seq < 120 ? 1 : 0,
          boost: true,
          strafe: seq > 135 ? -1 : 0,
          yaw: 0.6,
        },
      };
      predict(authority, command, 30);
      prediction.apply(command);
      states.push({ state: authority.snapshot(), ack: seq });
      if (states.length > 4) {
        const previous = states.shift();
        if (previous) prediction.reconcile(previous.state, previous.ack);
      }
    }
    prediction.reconcile(authority.snapshot(), 180);
    expect(local.snapshot()).toEqual(authority.snapshot());
    expect(local.flightMode).toBe('combat');
    expect(local.snapshot().assistance).toBe(true);
  });

  it('validates only two mode intentions and retains mode through neutral timeouts', () => {
    expect(inputSchema.safeParse({ ...neutralInput(1), flightMode: 'approach' }).success).toBe(
      false,
    );
    expect(inputSchema.safeParse({ ...neutralInput(1), assistance: false }).success).toBe(false);
    expect(actionSchema.safeParse({ kind: 'transit', enabled: true }).success).toBe(false);
    const world = new MultiplayerWorld('solara');
    const pilot = world.addPlayer('pilot', 'Pilot');
    pilot.inputs.accept({ ...neutralInput(1), flightMode: 'travel', paused: false, fire: true });
    world.step();
    for (let i = 0; i < 30; i++) world.step();
    expect(pilot.ship.controller.flightMode).toBe('travel');
    expect(pilot.ship.controller.snapshot().assistance).toBe(true);
    expect(pilot.ship.command.fire).toBe(false);
    expect(snapshotSchema.safeParse(world.snapshot('pilot', 6000)).success).toBe(true);
  });
});
