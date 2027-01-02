import { describe, expect, it } from 'vitest';
import { surfaceDirection } from '@/engine/planetary/coordinates';
import { windAt } from '@/engine/planetary/wind';
import { SYSTEMS } from '@/engine/world/systems';
import { displayPriorities } from '@/features/flight/displayPriorities';
import { courseIndex, flightScale } from '@/features/flight/flightScales';
import { spaceDisplay } from '@/features/flight/instrumentModes';

describe('open flight scales', () => {
  it('scrolls the same tick down as the value climbs and keeps the readout clear', () => {
    const marks = flightScale(0);
    expect(marks[0]).toMatchObject({ y: 0, major: true, label: '' });
    expect(marks.find((mark) => mark.label === '1')?.y).toBeCloseTo(-25);
    expect(flightScale(0.1).find((mark) => mark.tick === 5)?.y).toBeCloseTo(-22.5);
    for (const value of [-1.4, 0, 0.3, 0.5, 1.7, 21, 102, 2333, 48291, 99999]) {
      const ticks = flightScale(value);
      expect(ticks.length).toBeLessThanOrEqual(21);
      expect(ticks.some((tick) => tick.label)).toBe(true);
      for (const tick of ticks) {
        expect(Math.abs(tick.y)).toBeLessThanOrEqual(51);
        if (!tick.label) continue;
        expect(Math.abs(tick.y)).toBeGreaterThanOrEqual(25);
        expect(tick.y < 0).toBe(Number(tick.label) > value);
      }
    }
    expect(flightScale(Infinity)).toEqual([]);
  });

  it('matches the reversed surface graduations and pins off-scale turns at the correct edge', () => {
    expect(courseIndex(359, 1)).toEqual({ turn: -2, percent: 46, outside: false });
    expect(courseIndex(1, 359)).toEqual({ turn: 2, percent: 54, outside: false });
    expect(courseIndex(0, 0)).toEqual({ turn: 0, percent: 50, outside: false });
    expect(courseIndex(15, 100)).toEqual({ turn: -85, percent: 4, outside: true });
    expect(courseIndex(150, 10)).toEqual({ turn: 140, percent: 96, outside: true });
  });

  it('keeps the selected route at rest but gives up the label during a clearance or danger', () => {
    const course = {
      id: 'helios',
      name: 'Port Helios',
      bearing: 10,
      distance: 2500,
      groundRange: 2300,
    };
    const display = { ...spaceDisplay, bodyId: 'pelagos', course };
    expect(displayPriorities(display, null, false, false).destination).toBe(course);
    expect(displayPriorities(display, null, true, false).destination).toBeNull();
    expect(displayPriorities(display, null, false, true).destination).toBeNull();
    const cleared = { phase: 'aligning', approach: { cleared: true } } as const;
    expect(displayPriorities({ ...display, approach: true }, cleared, false, false)).toMatchObject({
      destination: null,
      course,
    });
  });

  it('reports the gain in horizontal speed over prevailing wind after the cap', () => {
    const body = SYSTEMS.flatMap((s) => s.bodies).find((b) => b.id === 'rime');
    if (!body) throw Error('Missing Rime');
    const p = surfaceDirection(0.12, -0.5);
    let peak = 0;
    for (let time = 0; time < 60; time++) {
      const sample = windAt(body, time, p, 80, 1, 12, 16);
      peak = Math.max(peak, sample.gustExcess);
      expect(sample.gustExcess).toBeCloseTo(
        Math.max(0, Math.hypot(sample.windEast, sample.windNorth) - 20),
      );
    }
    expect(peak).toBeGreaterThan(5);
    expect(windAt(body, 0, p, 80, 1, 48, 36).gustExcess).toBe(0);
    expect(windAt(body, 0, p, 1e6, 1, 12, 16).gustExcess).toBe(0);
  });
});
