import { beforeEach, describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { cornerSpeed, routeSeconds } from '@/engine/navigation/autopilotSpeed';
import { FLIGHT_CONFIG, MAX_SUBLIGHT_THROTTLE } from '@/engine/simulation/config';
import { FlightController } from '@/engine/simulation/FlightController';
import { createFlightInput } from '@/engine/simulation/flightTypes';
import {
  cockpitBrakePlot,
  flightPathScale,
  formatRouteTime,
  fuelRangeAtSetting,
  getFuelRange,
  getSpeedTrend,
  remainingRouteDistance,
  throttleFraction,
} from '@/features/flight/flightInstruments';
import { flightProfile } from '@/features/flight/flightProfile';
import { useFlightStore } from '@/stores/flightStore';

describe('Slipstream instruments', () => {
  it('yields the orbital display to a clear berth and restores the common ruler on impact', () => {
    const point = { distance: 240, clearance: 18319, water: false };
    const scan = {
      bodyId: 'pelagos',
      speed: 20,
      coverage: 'full',
      returns: [point],
      closest: point,
      stopDistance: 50,
      braking: false,
      impact: null,
    } as const;
    for (const recessed of [false, true]) {
      const view = { orbital: true, expanded: false, recessed };
      expect(flightProfile(scan, null, null, view)).toBeNull();
      expect(flightProfile(scan, null, null, { ...view, orbital: false })?.plot).toBe(true);
      expect(flightProfile(scan, null, null, { ...view, expanded: true })?.plot).toBe(true);
      const profile = flightProfile(
        { ...scan, impact: { distance: 40, water: false } },
        null,
        null,
        view,
      );
      expect(profile?.axis.margin).toBe(-10);
      expect(profile?.danger).toBe(true);
      expect(profile?.axis.impact).toBe(profile?.axis.x(40));
    }
  });

  it('only brings the cockpit plot up on a closing path near the brake point or during braking', () => {
    const cue = { path: 'approach', brakeIn: 20, braking: false } as const;
    expect(cockpitBrakePlot(cue)).toBe(true);
    expect(cockpitBrakePlot({ ...cue, brakeIn: 20.1 })).toBe(false);
    expect(cockpitBrakePlot({ ...cue, brakeIn: null })).toBe(false);
    expect(cockpitBrakePlot({ ...cue, brakeIn: 0 })).toBe(true);
    expect(cockpitBrakePlot({ ...cue, brakeIn: 30, braking: true })).toBe(true);
    for (const path of ['receding', 'flyby', 'stationary'] as const) {
      expect(cockpitBrakePlot({ ...cue, path, braking: true })).toBe(false);
    }
  });

  it('distinguishes selected speed from saturated engine power in either direction', () => {
    expect(throttleFraction(1, 100000, 50)).toBeCloseTo(0.05);
    expect(throttleFraction(MAX_SUBLIGHT_THROTTLE, 120000, 50)).toBe(1);
    expect(throttleFraction(-25 / 5000, 100000, 50)).toBeCloseTo(0.5);
    expect(throttleFraction(0, 0, 0)).toBe(0);
  });

  it('keeps the stop and first impact next to the ship on a 124 m terrain scan', () => {
    const plot = flightPathScale(124, 0, 2);
    expect(plot.impact).toBe(plot.x(0));
    expect(plot.stop).toBe(plot.x(2));
    expect(plot.margin).toBe(-2);
    expect(plot.brakePoint).toBeNull();
    expect(plot.scanEnd).toBe(plot.x(124));
    expect(plot.x(2) - plot.x(0)).toBeCloseTo(((plot.scanEnd - plot.x(0)) * 2) / 124);
  });

  it('projects clearance, impact, brake onset and stopping distance onto the same ruler', () => {
    const plot = flightPathScale(2000, 1500, 300);
    expect(plot.impact).toBe(plot.x(1500));
    expect(plot.brakePoint).toBe(plot.x(1200));
    expect(plot.stop).toBe(plot.x(300));
    expect(plot.margin).toBe(1200);
    expect(plot.x(1500) - plot.x(1200)).toBeCloseTo(plot.x(300) - plot.x(0));
  });

  it('includes overshoot without stretching measured terrain over unknown ground', () => {
    const plot = flightPathScale(6000, 9000, 12000);
    expect(plot.range).toBe(12000);
    expect(plot.scanEnd).toBeLessThan(plot.impact ?? 0);
    expect(plot.impact).toBeLessThan(plot.stop ?? 0);
    expect(plot.stop).toBe(plot.x(12000));
    expect(plot.margin).toBe(-3000);
    expect(plot.brakePoint).toBeNull();
    const orbital = flightPathScale(0, 800000, 600000);
    expect(orbital.brakePoint).toBe(orbital.x(200000));
    expect(orbital.stop).toBe(orbital.x(600000));
    expect(orbital.impact).toBe(orbital.x(800000));
  });

  it('keeps missing returns distinct from zero range and unavailable thrust', () => {
    expect(flightPathScale(0, null, null)).toMatchObject({
      impact: null,
      stop: null,
      margin: null,
      brakePoint: null,
    });
    expect(Number.isFinite(flightPathScale(0, 0, 0).x(0))).toBe(true);
    expect(flightPathScale(500, 25, null).stop).toBeNull();
    expect(flightPathScale(500, null, 20).impact).toBeNull();
  });
});

describe('autopilot arrival estimate', () => {
  it('prices acceleration, turns and braking into the remaining flight time', () => {
    const ship = new FlightController(FLIGHT_CONFIG);
    const start = new Vector3();
    const direct = [new Vector3(0, 0, -20000)];
    const bent = [new Vector3(0, 0, -10000), new Vector3(10000, 0, -10000)];
    const eta = routeSeconds(start, direct, ship, 2000, false, 0);
    expect(eta).toBeGreaterThan(10);
    expect(routeSeconds(start, bent, ship, 2000, false, 0)).toBeGreaterThan(eta ?? 0);
    expect(cornerSpeed(0, 2000, ship)).toBeLessThan(cornerSpeed(0.9, 2000, ship));
    expect(routeSeconds(start, direct, ship, 0, false, 0)).toBeNull();
    expect(routeSeconds(start, [], ship, 100, false, 0)).toBeNull();
  });
  it('integrates the drive curve on full-speed departures and arrivals', () => {
    const ship = new FlightController(FLIGHT_CONFIG);
    const start = new Vector3();
    const path = [new Vector3(0, 0, -2_000_000)];
    const outbound = routeSeconds(start, path, ship, ship.travelMaxSpeed, true, 0);
    expect(outbound).toBeCloseTo(57.28, 1);
    const arrival = routeSeconds(start, path, ship, ship.travelMaxSpeed, false, 0);
    expect(arrival).toBeGreaterThan(60);
    expect(arrival).toBeLessThan(95);
  });

  it('rounds up short legs, handles hours and withholds an unavailable estimate', () => {
    expect(formatRouteTime(0.1)).toBe('00:01');
    expect(formatRouteTime(7000)).toBe('1:56:40');
    expect(formatRouteTime(null)).toBeNull();
  });
});

describe('fuel instruments', () => {
  it('projects steady consumption at the selected power, including intermediate boost', () => {
    const range = (setting: number) => fuelRangeAtSetting(0.3, setting, FLIGHT_CONFIG);
    expect(range(0)).toBeNull();
    expect(range(0.5)).toBeCloseTo(60_000_000);
    expect(range(1)).toBeCloseTo(60_000_000);
    expect(range(10.5)).toBeCloseTo((0.3 * 52_500) / 0.0002809375);
    expect(range(MAX_SUBLIGHT_THROTTLE)).toBeCloseTo(30_000_000);
    expect(fuelRangeAtSetting(0, 0, FLIGHT_CONFIG)).toBe(0);
  });

  it('counts each leg from the ship to the approach point, including detours', () => {
    expect(
      remainingRouteDistance(
        [1, 2, 3],
        [
          [4, 6, 3],
          [4, 6, -7],
        ],
      ),
    ).toBe(15);
  });

  it('estimates metres remaining from the tank fraction, speed and measured burn', () => {
    expect(getFuelRange(3000, 0.54, 0.001)).toBeCloseTo(1620000);
    expect(getFuelRange(3000, 0.27, 0.001)).toBeCloseTo(810000);
    expect(getFuelRange(0, 0.54, 0.001)).toBe(0);
    expect(getFuelRange(3000, 0, 0)).toBe(0);
    expect(getFuelRange(3000, 0.54, 0)).toBeNull();
    expect(getFuelRange(3000, 0.54, null)).toBeNull();
  });

  it('reports the real fuel burn during boost and zero during braking', () => {
    const ship = new FlightController(FLIGHT_CONFIG);
    ship.relocate(new Vector3(), new Quaternion(), FLIGHT_CONFIG.boostMaxSpeed);
    ship.step({ ...createFlightInput(), throttle: 1, boost: true }, 1 / 120);
    const boost = ship.getTelemetry();
    expect(boost.fuelBurnRate).toBeCloseTo((1 - boost.fuel) * 120, 10);
    expect(boost.fuelBurnRate).toBeCloseTo(0.0000995, 10);
    ship.step({ ...createFlightInput(), brake: true }, 1 / 120);
    expect(ship.getTelemetry().fuelBurnRate).toBe(0);
    expect(ship.getTelemetry().fuel).toBe(boost.fuel);
  });
});

describe('flight speed indicators', () => {
  beforeEach(() => {
    useFlightStore.setState(useFlightStore.getInitialState(), true);
  });

  it('uses speed change instead of held throttle, and settles at cruise or a stop', () => {
    expect(getSpeedTrend(20, 24.5, 0.1)).toBe('accelerating');
    expect(getSpeedTrend(180, 170.5, 0.1)).toBe('decelerating');
    expect(getSpeedTrend(180, 180, 0.1)).toBe('steady');
    expect(getSpeedTrend(0, 0, 0.1)).toBe('steady');
  });

  it('ignores small speed noise relative to the elapsed publication time', () => {
    expect(getSpeedTrend(60, 60.04, 0.1)).toBe('steady');
    expect(getSpeedTrend(60, 59.96, 0.1)).toBe('steady');
    expect(getSpeedTrend(60, 60.08, 0.2)).toBe('steady');
    expect(getSpeedTrend(60, 60.08, 0.1)).toBe('accelerating');
  });

  it.each([
    [0, 10, 0],
    [0, 10, -1],
    [0, 10, Number.NaN],
    [0, 10, Number.POSITIVE_INFINITY],
    [Number.NaN, 10, 0.1],
    [0, Number.POSITIVE_INFINITY, 0.1],
    [-1, 10, 0.1],
    [0, -1, 0.1],
  ])('keeps invalid samples on standby (%s, %s, %s)', (previous, speed, seconds) => {
    expect(getSpeedTrend(previous, speed, seconds)).toBe('steady');
  });

  it('shows deceleration into a stop, then acceleration and steady speed in reverse', () => {
    const controller = new FlightController(FLIGHT_CONFIG);
    const store = useFlightStore.getState();
    store.setFlightActive(true);
    for (let tick = 0; tick < 720; tick++)
      controller.step({ ...createFlightInput(), throttle: 1 }, 1 / 120);
    store.publishTelemetry(controller.getTelemetry());
    expect(useFlightStore.getState().speedTrend).toBe('steady');
    const reverse = { ...createFlightInput(), brake: true, reverse: true };
    for (let tick = 0; tick < 12; tick++) controller.step(reverse, 1 / 120);
    store.publishTelemetry(controller.getTelemetry(), 0.1);
    expect(useFlightStore.getState().speedTrend).toBe('decelerating');
    const velocity = new Vector3();
    for (let tick = 0; tick < 600 && controller.copyVelocity(velocity).z < 1; tick++)
      controller.step(reverse, 1 / 120);
    expect(controller.copyVelocity(velocity).z).toBeGreaterThanOrEqual(1);
    expect(controller.speed).toBeLessThan(10);
    store.publishTelemetry(controller.getTelemetry());
    for (let tick = 0; tick < 12; tick++) controller.step(reverse, 1 / 120);
    store.publishTelemetry(controller.getTelemetry(), 0.1);
    expect(useFlightStore.getState().speedTrend).toBe('accelerating');
    for (let tick = 0; tick < 360; tick++) controller.step(reverse, 1 / 120);
    store.publishTelemetry(controller.getTelemetry());
    for (let tick = 0; tick < 12; tick++) controller.step(reverse, 1 / 120);
    store.publishTelemetry(controller.getTelemetry(), 0.1);
    expect(useFlightStore.getState().speedTrend).toBe('steady');
  });

  it('clears activity on pause/resume and discontinuous arrival or reset snapshots', () => {
    const store = useFlightStore.getState();
    const telemetry = store.telemetry;
    store.setFlightActive(true);
    store.publishTelemetry({ ...telemetry, speed: 45 }, 0.1);
    expect(useFlightStore.getState().speedTrend).toBe('accelerating');
    store.setFlightActive(false);
    expect(useFlightStore.getState().speedTrend).toBe('steady');
    // Multiplayer still publishes while menus release controls.
    store.publishTelemetry({ ...telemetry, speed: 80 }, 0.1);
    expect(useFlightStore.getState().speedTrend).toBe('steady');
    store.setFlightActive(true);
    expect(useFlightStore.getState().speedTrend).toBe('steady');
    store.publishTelemetry({ ...telemetry, speed: 75 }, 0.1);
    expect(useFlightStore.getState().speedTrend).toBe('decelerating');
    store.publishTelemetry({ ...telemetry, speed: 0 });
    expect(useFlightStore.getState().speedTrend).toBe('steady');
  });
});
