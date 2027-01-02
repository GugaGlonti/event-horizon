import { describe, expect, it } from 'vitest';
import { ProximityWarnings } from '@/features/flight/proximity';

const flight = {
  bodyId: 'rime',
  phase: 'flying',
  landingAvailable: true,
  altitude: 550,
  verticalSpeed: -4,
  groundSpeed: 3,
  bank: 0,
  brakeNow: false,
  descentLimit: 20,
} as const;
const field = { phase: 'none', portId: null, surfacePad: null } as const;
const terrain = { kind: 'terrain', id: 'rime', name: 'Rime terrain' } as const;
const warning = {
  name: terrain.name,
  seconds: 6,
  recovery: { brakeIn: 4, stopDistance: 200, distance: 300 },
};

function approach() {
  const calls = new ProximityWarnings();
  const read = () => calls.current(null, null, false);
  function descend(altitude: number, verticalSpeed = -4, groundSpeed = 3) {
    calls.sample({ ...flight, altitude, verticalSpeed, groundSpeed }, field);
    return read();
  }
  return { calls, read, descend };
}

describe('flight computer proximity guidance', () => {
  it('uses descending AGL, ignores flybys and rearms only recovered heights', () => {
    const { descend } = approach();
    expect(descend(550)).toBeNull();
    for (const height of [500, 200, 100, 50, 20, 10]) {
      expect(descend(height)).toBe(`height${height}`);
      expect(descend(height + 1, 1)).toBeNull();
      expect(descend(height - 1)).toBeNull();
    }
    expect(descend(55, 6)).toBeNull();
    expect(descend(49)).toBe('height50');
    expect(descend(530, 10)).toBeNull();
    expect(descend(499)).toBe('height500');
    expect(descend(199, 0)).toBeNull();
    expect(descend(99, -4, 110)).toBeNull();
  });

  it('keeps only the lowest crossing, without inventing calls on arrival or reconnect', () => {
    const { calls, descend } = approach();
    expect(descend(201)).toBeNull();
    expect(descend(48)).toBe('height50');
    calls.reset();
    expect(descend(18)).toBeNull();
    expect(descend(10)).toBe('height10');
    calls.sample({ ...flight, phase: 'landed' }, field);
    expect(calls.current(null, null, false)).toBeNull();
  });

  it('tracks assigned height through capture and never compares a pad height to AGL', () => {
    const { calls, descend, read } = approach();
    descend(111);
    const pad = (height: number, phase: 'aligning' | 'final') => {
      calls.sample(
        { ...flight, altitude: height + 12 },
        {
          phase,
          portId: 'pad-1',
          surfacePad: { height },
        },
      );
      return read();
    };
    expect(pad(60, 'aligning')).toBeNull();
    expect(pad(49, 'aligning')).toBe('height50');
    expect(pad(19, 'final')).toBe('height20');
    expect(pad(9, 'final')).toBe('height10');
    expect(descend(9)).toBeNull();
  });

  it('escalates on the shared brake margin and withdraws a climb immediately if unsupported', () => {
    const { calls, descend, read } = approach();
    descend(520);
    descend(499);
    expect(calls.current(warning, terrain, true)).toBe('terrain');
    const tight = { ...warning, recovery: { ...warning.recovery, brakeIn: 2 } };
    expect(calls.current(tight, terrain, true)).toBe('pullUp');
    expect(calls.current(tight, terrain, false)).toBe('terrain');
    const urgent = { ...warning, seconds: 2 };
    expect(calls.current(urgent, terrain, false)).toBe('collision');
    expect(calls.current(urgent, terrain, true)).toBe('pullUp');
    expect(calls.current({ ...urgent, critical: true }, terrain, true)).toBe('collision');
    expect(read()).toBeNull();
  });

  it('gives collisions precedence over sink and bank and keeps hysteresis on recovery', () => {
    const { calls, read } = approach();
    const low = { ...flight, altitude: 120, bank: -46 };
    calls.sample(low, field);
    expect(read()).toBe('bankAngle');
    calls.sample({ ...low, bank: -38, verticalSpeed: -32, brakeNow: true }, field);
    expect(read()).toBe('sinkRate');
    expect(calls.current(warning, { ...terrain, kind: 'station' }, false)).toBeNull();
    expect(calls.current(warning, terrain, false)).toBe('terrain');
    calls.sample({ ...low, bank: -38, verticalSpeed: -21 }, field);
    expect(read()).toBe('sinkRate');
    calls.sample({ ...low, bank: -38 }, field);
    expect(read()).toBe('bankAngle');
    calls.sample({ ...low, bank: -33 }, field);
    expect(read()).toBeNull();
  });
});
