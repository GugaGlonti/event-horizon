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
  sublightBoostFraction,
  sublightTurnAcceleration,
} from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput } from '@/engine/simulation/flightTypes';

const idle = { flight: createFlightInput(), fire: false };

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
    step(0, 1080);
    expect(ship.speed).toBeCloseTo(SUBLIGHT_CONFIG.maxSpeed * 0.35);
    step(-1, 60);
    expect(ship.throttleSetting).toBeCloseTo(0.175);
    step(0, 1080);
    expect(ship.speed).toBeCloseTo(SUBLIGHT_CONFIG.maxSpeed * 0.175);
    step(1, 2400);
    expect(ship.speed).toBeCloseTo(5_000);
    expect(ship.getTelemetry()).toMatchObject({ boosting: false, sublightLimit: 5_000 });
    step(-1, 2640);
    expect(ship.speed).toBeCloseTo(0);
  });

  it.each([
    [2_500, 0.5, 0],
    [5_000, 1, 0],
    [52_500, 1, 0.5],
    [100_000, 1, 1],
  ])('divides the selected speed of %s m/s between throttle and boost', (speed, normal, boost) => {
    const ship = new FlightController(PLAYER_SHIP.flight);
    ship.relocate(new Vector3(), new Quaternion(), speed, 'travel');
    ship.step({ ...idle.flight, throttleAdjust: 0 }, FLIGHT_STEP_CONFIG.fixedStep);
    const { selectedThrottle, boosting } = ship.getTelemetry();
    expect(Math.min(1, selectedThrottle)).toBe(normal);
    expect(sublightBoostFraction(selectedThrottle)).toBe(boost);
    expect(boosting).toBe(boost > 0);
  });

  it('selects full boost in two seconds and sustains boost acceleration after release', () => {
    const ship = new FlightController(PLAYER_SHIP.flight);
    ship.relocate(new Vector3(), new Quaternion(), SUBLIGHT_CONFIG.maxSpeed, 'travel');
    const shift = { ...idle.flight, throttleAdjust: 0, boost: true };
    const dt = FLIGHT_STEP_CONFIG.fixedStep;
    for (let tick = 0; tick < 2 / dt - 1; tick++) ship.step(shift, dt);
    expect(ship.throttleSetting).toBeLessThan(MAX_SUBLIGHT_THROTTLE);
    ship.step(shift, dt);
    expect(ship.throttleSetting).toBe(MAX_SUBLIGHT_THROTTLE);
    const release = { ...shift, boost: false };
    for (let tick = 0; tick < 2 / dt; tick++) ship.step(release, dt);
    const before = ship.speed;
    for (let tick = 0; tick < 1 / dt; tick++) ship.step(release, dt);
    expect(ship.speed - before).toBeCloseTo(2_800, 1);
    expect(ship.throttleSetting).toBe(MAX_SUBLIGHT_THROTTLE);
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

    for (let tick = 0; tick < 12 / dt; tick++) ship.step(holdBoost, dt);
    expect(ship.getTelemetry()).toMatchObject({
      boosting: true,
      selectedThrottle: MAX_SUBLIGHT_THROTTLE,
      sublightLimit: 100_000,
    });

    const hold = { ...release, throttleAdjust: 1 };
    for (let tick = 0; tick < 27 / dt; tick++) ship.step(hold, dt);
    expect(ship.speed).toBeCloseTo(100_000);
    expect(ship.throttleSetting).toBe(MAX_SUBLIGHT_THROTTLE);
    const lower = { ...holdBoost, throttleAdjust: -1 };
    for (let tick = 0; tick < 15 / dt; tick++) ship.step(lower, dt);
    expect(ship.isBoosting).toBe(false);
    expect(ship.throttleSetting).toBeLessThan(1);
    expect(ship.getTelemetry().sublightLimit).toBe(cruise);
  });

  it.each([
    { speed: 5_000, seconds: 6 },
    { speed: 100_000, seconds: 12 },
  ])(
    'stops from $speed m/s within $seconds seconds on held S or a double tap',
    ({ speed, seconds }) => {
      for (const preset of [false, true]) {
        const ship = new FlightController(PLAYER_SHIP.flight);
        ship.relocate(new Vector3(), new Quaternion(), speed, 'travel');
        const forecast = ship.getTelemetry().brakingDistance;
        const input = createFlightInput();
        input.throttleAdjust = preset ? 0 : -1;
        input.throttlePreset = preset ? 'min' : null;
        for (let tick = 0; tick < seconds * 120; tick++) {
          ship.step(input, 1 / 120);
          input.throttlePreset = null;
        }
        expect(ship.speed).toBe(0);
        expect(ship.throttleSetting).toBe(0);
        expect(ship.getTelemetry().distance).toBeLessThan(forecast);
      }
    },
  );

  it('eases through a lower Sublight boost setting without dropping speed abruptly', () => {
    const ship = new FlightController(PLAYER_SHIP.flight);
    const boostSpeed = SUBLIGHT_CONFIG.boostMaxSpeed;
    ship.relocate(new Vector3(), new Quaternion(), boostSpeed, 'travel');
    const dt = 1 / 120;
    const lower = { ...idle.flight, throttleAdjust: -1 };
    for (let tick = 0; tick < 12; tick++) ship.step(lower, dt);
    const earlyLoss = boostSpeed - ship.speed;
    expect(earlyLoss).toBeGreaterThan(0);
    expect(earlyLoss).toBeLessThan(20);
    for (let tick = 12; tick < 3 / dt; tick++) ship.step(lower, dt);
    const before = ship.speed;
    for (let tick = 0; tick < 1 / dt; tick++) ship.step(lower, dt);
    expect(before - ship.speed).toBeCloseTo(14_000, 0);
    expect(ship.getTelemetry().fuel).toBe(1);
    const hold = { ...idle.flight, throttleAdjust: 0 };
    for (let tick = 0; tick < 20 / dt; tick++) ship.step(hold, dt);
    expect(ship.speed).toBeCloseTo(ship.throttleSetting * SUBLIGHT_CONFIG.maxSpeed);
    expect(ship.isBoosting).toBe(true);
    expect(ship.getTelemetry().fuel).toBeLessThan(1);
  });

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

  it('scales lateral acceleration across the boost range and caps it at full speed', () => {
    expect(sublightTurnAcceleration(0)).toBe(3_000);
    expect(sublightTurnAcceleration(5_000)).toBe(3_000);
    expect(sublightTurnAcceleration(52_500)).toBe(31_500);
    expect(sublightTurnAcceleration(100_000)).toBe(60_000);
    expect(sublightTurnAcceleration(105_000)).toBe(60_000);
  });

  it.each([
    [1_000, 33],
    [2_000, 33],
    [3_000, 30],
    [SUBLIGHT_CONFIG.maxSpeed, 22],
    [10_000, 22],
    [50_000, 22],
    [SUBLIGHT_CONFIG.boostMaxSpeed, 22],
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

  it.each([5_000, 50_000, 100_000])('recovers from a missed pass at %s m/s', (speed) => {
    const ship = new FlightController(PLAYER_SHIP.flight);
    ship.relocate(new Vector3(), new Quaternion(), speed, 'travel');
    const input = { ...idle.flight, yaw: 1, throttleAdjust: 0 };
    const dt = FLIGHT_STEP_CONFIG.fixedStep;
    const velocity = new Vector3();
    // Release just before 180° so the damped yaw settles on the return heading.
    for (let tick = 0; tick < 4 / dt; tick++) {
      if (ship.getTelemetry().heading >= 171) input.yaw = 0;
      ship.step(input, dt);
    }
    expect(ship.copyVelocity(velocity).z).toBeGreaterThan(0);
    for (let tick = 0; tick < 4 / dt; tick++) ship.step(input, dt);
    expect(ship.copyVelocity(velocity).angleTo(new Vector3(0, 0, 1))).toBeLessThan(Math.PI / 36);
    expect(ship.speed).toBeGreaterThan(speed * 0.9);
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

  it.each([
    { speed: SUBLIGHT_CONFIG.maxSpeed, fuel: 1 },
    { speed: SUBLIGHT_CONFIG.boostMaxSpeed, fuel: 1 },
    { speed: 800, fuel: 0 },
  ])('uses Sublight braking to enter Combat from $speed m/s with $fuel fuel', ({ speed, fuel }) => {
    const sublight = new FlightController(PLAYER_SHIP.flight);
    sublight.relocate(new Vector3(), new Quaternion(), speed, 'travel');
    const state = { ...sublight.snapshot(), fuel };
    sublight.restore(state);
    const combat = new FlightController(PLAYER_SHIP.flight);
    combat.restore(state);
    combat.setFlightMode('combat');
    expect(combat.speed).toBeCloseTo(speed);
    expect(combat.weaponsEnabled).toBe(false);
    expect(combat.shieldsEnabled).toBe(false);
    expect(combat.getTelemetry().combatActive).toBe(false);

    const dt = FLIGHT_STEP_CONFIG.fixedStep;
    const reduceThrottle = {
      ...idle.flight,
      throttle: PLAYER_SHIP.flight.maxSpeed / SUBLIGHT_CONFIG.maxSpeed,
    };
    const boost = { ...idle.flight, throttleAdjust: 1, boost: true };
    for (let tick = 0; tick < 80 / dt && combat.brakingForCombat; tick++) {
      const previousSpeed = combat.speed;
      sublight.step(reduceThrottle, dt);
      combat.step(boost, dt);
      expect(combat.speed).toBeLessThan(previousSpeed);
      expect(combat.speed).toBeCloseTo(sublight.speed, 8);
    }

    expect(combat.weaponsEnabled).toBe(true);
    expect(combat.shieldsEnabled).toBe(true);
    expect(combat.getTelemetry()).toMatchObject({ combatActive: true, boosting: false, fuel });
    combat.setFlightMode('travel');
    expect(combat.getTelemetry().combatActive).toBe(false);
  });

  it.each([1, 2, 3, 4] as const)(
    'powers down slot %s and shields in Travel without erasing shield charge',
    (weapon) => {
      const world = new CombatSimulation(PLAYER_SHIP, AI_CONFIG);
      world.player.controller.setFlightMode('travel');
      world.player.health.shields = 50;
      world.player.health.sinceDamage = 100;
      for (let i = 0; i < 120; i++) world.step({ ...idle, fire: true, weapon }, 1 / 120);
      expect(world.events.filter((event) => event.kind === 'fired')).toHaveLength(0);
      expect(world.player.railgunCharge).toBe(0);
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

  it.each([
    [2, 9],
    [3, 5],
    [4, 16],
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

  it('restores flight mode and fuel across delayed mode changes during reconciliation', () => {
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
