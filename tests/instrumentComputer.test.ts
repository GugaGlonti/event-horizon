import { describe, expect, it } from 'vitest';
import { driveIndication, throttleLabel } from '@/features/flight/flightInstruments';

describe('Slipstream cockpit readouts', () => {
  it('shows commanded braking while still gaining speed and clears fast when settled', () => {
    expect(driveIndication('accelerating', true, 'brake', true)).toEqual({
      accelerating: false,
      changing: true,
      faster: true,
      label: 'Auto Brake',
    });
    expect(driveIndication('steady', true, null, true).faster).toBe(false);
    expect(driveIndication('decelerating', true, null, false).label).toBe('Brake');
    expect(driveIndication('accelerating', false, 'accelerate', true).label).toBe('Standby');
  });

  it('retains the direction and low-speed precision on both instruments', () => {
    expect(throttleLabel(-0.02, 0.0004)).toBe('REV <0.1%');
    expect(throttleLabel(0, 0)).toBe('THR 0%');
    expect(throttleLabel(1, 0.055)).toBe('THR 5.5%');
    expect(throttleLabel(20, 1)).toBe('THR 100%');
  });
});
