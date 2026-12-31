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
  FLIGHT_STEP_CONFIG,
  FUEL_CONFIG,
  MAX_SUBLIGHT_THROTTLE,
  SUBLIGHT_CONFIG,
} from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput } from '@/engine/simulation/flightTypes';

const idle = { flight: createFlightInput(), fire: false };

describe('Pilot throttle and AI steering', () => {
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

  it.each([2500, 5000, 52500, 100000])(
    'holds %s m/s regardless of retired boost controls',
    (speed) => {
      const ship = new FlightController(PLAYER_SHIP.flight);
      ship.relocate(new Vector3(), new Quaternion(), speed, 'travel');
      const input = {
        ...idle.flight,
        throttleAdjust: 0,
        boost: true,
        throttlePreset: 'max' as const,
      };
      for (let i = 0; i < 240; i++) ship.step(input, FLIGHT_STEP_CONFIG.fixedStep);
      expect(ship.speed).toBeCloseTo(speed);
      expect(ship.throttleSetting * ship.throttleSpeed).toBeCloseTo(speed);
      expect(ship.isBoosting).toBe(false);
    },
  );

  it.each([
    [2_000, 0.00001],
    [2_500, 0.0000125],
    [3_000, 0.000015],
    [5_000, 0.000025],
    [10_000, 0.000030131579],
    [52_500, 0.0002809375],
    [100_000, 0.001],
  ])('burns the expected fuel rate at %s m/s of steady Sublight speed', (speed, burn) => {
    const ship = new FlightController(PLAYER_SHIP.flight);
    ship.relocate(new Vector3(), new Quaternion(), speed, 'travel');
    const input = { ...idle.flight, throttleAdjust: 0 };
    for (let tick = 0; tick < 120; tick++) ship.step(input, 1 / 120);
    expect(ship.speed).toBeCloseTo(speed);
    expect(ship.getTelemetry().fuel).toBeCloseTo(1 - burn, 8);
  });

  it.each([
    [new Vector3(0, 0, -1500), 0.000039625],
    [new Vector3(1500, 0, 0), 0.000025],
    [new Vector3(0, 0, 1500), 0.000025],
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

  it.each([1000, 2000, 3000, 5000, 10000, 50000, 100000])(
    'steers the nose and velocity within the fitted turn rate at %s m/s',
    (speed) => {
      const ship = new FlightController(PLAYER_SHIP.flight);
      ship.relocate(new Vector3(), new Quaternion(), speed, 'travel');
      const rate = ship.steeringRate;
      const input = { ...idle.flight, yaw: 1, throttleAdjust: 0 };
      for (let tick = 0; tick < 120; tick++) ship.step(input, 1 / 120);
      const heading = (ship.getTelemetry().heading * Math.PI) / 180;
      const velocity = ship.copyVelocity(new Vector3());
      expect(heading).toBeGreaterThan(rate * 0.7);
      expect(heading).toBeLessThan(rate * 1.1);
      expect(Math.atan2(velocity.x, -velocity.z)).toBeGreaterThan(rate * 0.3);
    },
  );

  it.each([5000, 50000, 100000])('recovers from a missed pass at %s m/s', (speed) => {
    const ship = new FlightController(PLAYER_SHIP.flight);
    ship.relocate(new Vector3(), new Quaternion(), speed, 'travel');
    const input = { ...idle.flight, yaw: 1, throttleAdjust: 0 };
    const velocity = new Vector3();
    const dt = FLIGHT_STEP_CONFIG.fixedStep;
    for (let tick = 0; tick < 25 / dt; tick++) {
      if (ship.getTelemetry().heading >= 180 - ship.steeringRate * 8) input.yaw = 0;
      ship.step(input, dt);
    }
    expect(ship.copyVelocity(velocity).angleTo(new Vector3(0, 0, 1))).toBeLessThan(Math.PI / 36);
    expect(ship.speed).toBeGreaterThan(speed * 0.9);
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

  it.each([1, 2, 3, 4] as const)(
    'keeps slot %s and shield regeneration available at cruise',
    (weapon) => {
      const world = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
      world.player.controller.relocate(new Vector3(), new Quaternion(), 5000, 'travel');
      world.player.health.shields = 50;
      world.player.health.sinceDamage = 100;
      for (let i = 0; i < 120; i++) world.step({ ...idle, fire: true, weapon }, 1 / 120);
      expect(world.events.some((event) => event.kind === 'fired')).toBe(true);
      expect(world.player.health.shields).toBeCloseTo(60);
      world.damage(world.player, 10);
      expect(world.player.health.hull).toBe(100);
      expect(world.player.health.shields).toBeCloseTo(50);
      expect(world.player.shieldHit).toBe(true);
    },
  );

  it.each([
    [2, 13],
    [3, 8],
    [4, 24],
  ] as const)(
    'fires slot %s on its cooldown and charge timing with an empty fuel tank',
    (weapon, expectedShots) => {
      const world = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
      const { controller } = world.player;
      controller.restore({ ...controller.snapshot(), fuel: 0 });
      for (let i = 0; i < 12 * 120; i++) world.step({ ...idle, fire: true, weapon }, 1 / 120);
      expect(world.events.filter((event) => event.kind === 'fired')).toHaveLength(expectedShots);
    },
  );

  it('regenerates shields after the damage delay while firing with an empty fuel tank', () => {
    const world = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
    const { controller, health } = world.player;
    controller.restore({ ...controller.snapshot(), fuel: 0 });
    world.damage(world.player, 60);
    expect(health.shields).toBe(40);
    const firing = { ...idle, fire: true, weapon: 4 as const };
    for (let i = 0; i < 4 * 120; i++) world.step(firing, 1 / 120);
    expect(health.shields).toBeCloseTo(40);
    for (let i = 0; i < 120; i++) world.step(firing, 1 / 120);
    expect(health.shields).toBeCloseTo(50);
    world.damage(world.player, 10);
    expect(health.hull).toBe(100);
    expect(health.shields).toBeCloseTo(40);
  });

  it('ignores legacy mode changes and restores selected speed and fuel during reconciliation', () => {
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
    expect(local.flightMode).toBe('travel');
    expect(local.snapshot().assistance).toBe(true);
  });

  it('validates legacy labels and retains pilot controls through neutral timeouts', () => {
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
