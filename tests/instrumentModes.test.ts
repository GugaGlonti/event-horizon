import { describe, expect, it } from 'vitest';
import { Vector3 } from '@/engine/math/linear';
import { surfaceNavigation } from '@/engine/navigation/surfaceNavigation';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { weatherAt } from '@/engine/planetary/environment';
import { SYSTEMS } from '@/engine/world/systems';
import { displayPriorities } from '@/features/flight/displayPriorities';
import {
  instrumentDisplay,
  instrumentEmphasis,
  instrumentMode,
  spaceDisplay,
  surfaceTurn,
  syntheticVision,
  toggleVision,
} from '@/features/flight/instrumentModes';

const rime = SYSTEMS.flatMap((s) => s.bodies).find((b) => b.id === 'rime');
if (!rime) throw Error('Missing Rime');
const point = surfaceDirection(0.12, -0.5);
type Sample = Parameters<typeof instrumentDisplay>[1];
const daylight: Sample = {
  groundSpeed: 0,
  verticalSpeed: 0,
  phase: 'flying',
  bodyId: rime.id,
  altitude: 500,
  clearance: 498,
  solarElevation: 30,
  density: 1,
  landingAvailable: true,
  weather: { ...weatherAt(rime, 0, point), visibility: 100000 },
};
const free = { phase: 'none', surfacePad: null } as const;
const selected = (distance: number) => ({
  name: 'Survey',
  id: 'survey',
  bearing: 359,
  groundRange: distance,
  distance,
});
function sequence() {
  let display = spaceDisplay;
  return (sample: Partial<Sample>, distance?: number) => {
    display = instrumentDisplay(
      display,
      { ...daylight, ...sample },
      free,
      distance === undefined ? null : selected(distance),
      false,
    );
    return display;
  };
}

describe('shared flight display priorities', () => {
  const approach = {
    ...spaceDisplay,
    bodyId: rime.id,
    approach: true,
    course: selected(1200),
    manual: true,
    vision: false,
  };
  const cleared = { phase: 'aligning', approach: { cleared: true } } as const;

  it('restores the live course after a collision alert without changing pilot selections', () => {
    const pinned = Object.freeze(approach);
    const before = displayPriorities(pinned, cleared, false, false);
    expect(before.course).toBe(approach.course);
    const alert = displayPriorities(pinned, cleared, false, true);
    expect(alert).toMatchObject({ priority: 'danger', course: null, wind: true });
    const next = { ...pinned, course: selected(400) };
    expect(displayPriorities(next, cleared, false, false).course?.distance).toBe(400);
    expect(next.manual).toBe(true);
    expect(syntheticVision(next)).toBe(false);
  });

  it('keeps combat above a passing destination but yields to assigned guidance and final', () => {
    expect(displayPriorities(approach, null, true, false)).toMatchObject({
      priority: 'combat',
      targetScreen: true,
      course: null,
    });
    expect(displayPriorities(approach, cleared, true, false).priority).toBe('approach');
    const final = { ...cleared, phase: 'final' } as const;
    for (const display of [spaceDisplay, approach]) {
      expect(displayPriorities(display, final, true, false)).toMatchObject({
        priority: 'landing',
        targetScreen: false,
        course: null,
      });
      expect(displayPriorities(display, final, true, true).priority).toBe('danger');
    }
    expect(displayPriorities(spaceDisplay, null, true, true)).toMatchObject({
      targetScreen: false,
      weaponSight: false,
      routeMarkers: false,
    });
    expect(displayPriorities(spaceDisplay, null, true, false)).toMatchObject({
      targetScreen: true,
      weaponSight: true,
      routeMarkers: true,
    });
  });

  it('restores a withdrawal instead of a revoked final or a background lock', () => {
    const missed = { phase: 'none', approach: { cleared: false } } as const;
    const last = { ...approach, landing: true };
    expect(displayPriorities(last, missed, true, true).priority).toBe('danger');
    expect(displayPriorities(last, missed, true, false)).toMatchObject({
      priority: 'approach',
      course: null,
      targetScreen: false,
    });
  });

  it('keeps the weather available in poor visibility and a pinned cruise', () => {
    const day = instrumentDisplay(spaceDisplay, daylight, free, null, false);
    expect(displayPriorities(day, null, false, false)).toMatchObject({
      priority: 'cruise',
      wind: false,
    });
    for (const change of [{ lowVisibility: true }, { dark: true }, { manual: true }]) {
      expect(displayPriorities({ ...day, ...change }, null, false, false).wind).toBe(true);
    }
  });
});

describe('flight display transitions', () => {
  it('follows instrument conditions unless the pilot independently overrides the grid', () => {
    const day = instrumentDisplay(spaceDisplay, daylight, free, null, false);
    expect(syntheticVision(day)).toBe(false);
    expect(syntheticVision(toggleVision(day))).toBe(true);
    const pinned = { ...day, manual: true };
    expect(syntheticVision(pinned)).toBe(true);
    const hidden = toggleVision(pinned);
    expect(hidden.manual).toBe(true);
    expect(syntheticVision(hidden)).toBe(false);
    const night = { ...daylight, solarElevation: -12 };
    const dusk = instrumentDisplay(hidden, night, free, null, false);
    expect(syntheticVision(dusk)).toBe(false);
    expect(toggleVision(dusk).vision).toBeNull();
    const moon = instrumentDisplay(dusk, { ...night, bodyId: 'lyra' }, free, null, false);
    expect(moon.vision).toBeNull();
    expect(syntheticVision(moon)).toBe(true);
    expect(syntheticVision(spaceDisplay)).toBe(false);
  });
  it('steers toward the same side as the physical waypoint across north', () => {
    for (const heading of [0, 90, 359]) {
      const frame = tangentFrame(point, (heading * Math.PI) / 180);
      for (const side of [-1, 1]) {
        const target = point
          .clone()
          .multiplyScalar(rime.radius)
          .add(new Vector3(side * 10, 0, -50).applyQuaternion(frame));
        const { bearing } = surfaceNavigation(rime.radius, point, target);
        if (bearing === null) throw Error('Missing course');
        expect(surfaceTurn(heading, bearing)).toBe(side * 11);
      }
    }
  });
  it('holds through dusk, the edge of a snow front in both directions and dawn', () => {
    const step = sequence();
    const sky = (solarElevation: number, visibility: number) =>
      instrumentMode(
        step({ solarElevation, weather: { ...weatherAt(rime, 0, point), visibility } }),
      );
    expect(sky(-5, 1200)).toBe('Atmospheric');
    expect(sky(-6, 1200)).toBe('Instrument flight');
    expect(sky(-4, 1200)).toBe('Instrument flight');
    expect(sky(-2, 1200)).toBe('Atmospheric');
    expect(sky(30, 950)).toBe('Instrument flight');
    expect(sky(30, 1300)).toBe('Instrument flight');
    expect(sky(30, 1600)).toBe('Atmospheric');
    expect(sky(30, 1300)).toBe('Atmospheric');
    expect(sky(30, 250)).toBe('Instrument flight');
    expect(sky(-9, 100000)).toBe('Instrument flight');
    expect(sky(5, 100000)).toBe('Atmospheric');
  });
  it('enters and leaves automatic instrument flight with a moving Rime snow front', () => {
    const step = sequence();
    const modes = new Set<string>();
    let cleared = false;
    for (let time = 0; time < 6000; time += 5) {
      const weather = weatherAt(rime, time, point, 500);
      const display = step({ weather });
      if (weather.kind === 'blizzard') expect(instrumentMode(display)).toBe('Instrument flight');
      if (weather.visibility > 1500 && modes.has('blizzard') && !display.lowVisibility)
        cleared = true;
      modes.add(weather.kind);
      if (cleared) break;
    }
    expect(cleared).toBe(true);
  });
  it('uses the local altitude band on airless bodies and clears pins on leaving or changing worlds', () => {
    const local = { ...daylight, density: 0, weather: null };
    const sample = (altitude: number) => ({ ...local, altitude });
    expect(instrumentDisplay(spaceDisplay, sample(61000), free, null, false)).toBe(spaceDisplay);
    const pin = {
      ...instrumentDisplay(spaceDisplay, sample(59999), free, null, false),
      manual: true,
    };
    expect(instrumentMode(instrumentDisplay(pin, sample(61000), free, null, false))).toBe(
      'Instrument flight',
    );
    expect(instrumentDisplay(pin, sample(62000), free, null, false)).toBe(spaceDisplay);
    expect(instrumentDisplay(pin, { ...local, bodyId: 'lyra' }, free, null, false).manual).toBe(
      false,
    );
    expect(
      instrumentDisplay(pin, local, { phase: 'aligning', surfacePad: null }, null, false),
    ).toBe(spaceDisplay);
  });
  it('tracks a closing destination, holds through jitter and drops the course when opening or unlocked', () => {
    const step = sequence();
    expect(step({}, 500).approach).toBe(false);
    expect(step({}, 480).approach).toBe(true);
    expect(step({}, 481).approach).toBe(true);
    expect(step({}, 502).approach).toBe(false);
    expect(step({}, 501).approach).toBe(true);
    expect(step({}).course).toBeNull();
  });
  it('keeps poor visibility cues through approach and flare, then clears landing on a go-around', () => {
    const step = sequence();
    const snow = { weather: { ...weatherAt(rime, 0, point), visibility: 20 } };
    step(snow, 500);
    const approach = step(snow, 400);
    expect(instrumentMode(approach)).toBe('Approach');
    expect(instrumentEmphasis(approach)).toBe(true);
    expect(step({ ...snow, clearance: 90, verticalSpeed: -2, groundSpeed: 110 }, 390).landing).toBe(
      false,
    );
    const final = step({ ...snow, clearance: 99, verticalSpeed: -2 }, 200);
    expect(instrumentMode(final)).toBe('Landing');
    expect(instrumentEmphasis(final)).toBe(true);
    expect(step({ ...snow, clearance: 102, verticalSpeed: 0 }).landing).toBe(true);
    const climb = step({ ...snow, clearance: 104, verticalSpeed: 4 }, 210);
    expect(instrumentMode(climb)).toBe('Instrument flight');
    expect(step({ ...snow, clearance: 105, verticalSpeed: -1 }, 215).landing).toBe(false);
  });
  it('retains the pilot selection behind assigned pad guidance and releases it on departure', () => {
    const pad = {
      surfacePad: { height: 150, drift: 1, inbound: point, waypointDistance: 160 },
      phase: 'aligning',
    } as const;
    const pin = { ...spaceDisplay, bodyId: daylight.bodyId, manual: true };
    const approach = instrumentDisplay(pin, daylight, pad, selected(160), false);
    expect(instrumentMode(approach)).toBe('Approach');
    const final = instrumentDisplay(
      approach,
      daylight,
      { ...pad, phase: 'final' },
      selected(100),
      false,
    );
    expect(instrumentMode(final)).toBe('Landing');
    expect(final.manual).toBe(true);
    expect(
      instrumentDisplay(final, daylight, { ...pad, phase: 'taking-off' }, selected(100), false),
    ).toMatchObject({ landing: false, manual: false, course: null });
    expect(instrumentDisplay(approach, daylight, free, selected(100), true)).toMatchObject({
      approach: false,
      manual: false,
      course: null,
    });
  });
});
