import { describe, expect, it } from 'vitest';
import { weaponReadout } from '@/features/combat/weaponReadout';
import { targetScreen, weaponLine } from '@/features/flight/cockpit/computer';
import { driveIndication, throttleLabel } from '@/features/flight/flightInstruments';
import { type TargetReadout, useCombatStore } from '@/stores/combatStore';
import { useFlightStore } from '@/stores/flightStore';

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

  it('keeps target closing speed distinct from the pilot speed and handles missing turn advice', () => {
    const target: TargetReadout = {
      id: 'enemy',
      name: 'Corsair',
      state: 'attack',
      distance: 340,
      closingSpeed: -34.8,
      shields: 0.3,
      hull: 1,
      ownSpeed: 790,
      turnBand: { low: 110, high: 143 },
    };
    const screen = targetScreen(target, 'W3', 2);
    expect(screen.lines[0]).toEqual(['340 m', 'Opening 35 m/s']);
    expect(screen.lines[2]).toEqual(['Tight turn', '110–143 m/s']);
    expect(
      targetScreen({ ...target, closingSpeed: 0.2, turnBand: null }, 'W3', 1).lines,
    ).toMatchObject([
      ['340 m', 'Steady 0 m/s'],
      ['SH 30%', 'Hull 100%'],
      ['Tight turn', '—'],
      ['1 hostile', 'W3'],
    ]);
  });

  it('tracks the active weapon, never borrowing ammunition from another slot', () => {
    const combat = {
      ...useCombatStore.getState().readout,
      systems: {
        heat: 33,
        missiles: 2,
        flak: 14,
        primary: 'P12',
        heatLimited: false,
        ammunitionEmpty: false,
        power: 'balanced' as const,
        condition: 100,
      },
    };
    const charging = { ...combat, weapon: 3 as const, weaponsEnabled: true, weaponCharge: 0.62 };
    expect(weaponReadout(charging).status).toBe('Charging');
    expect(weaponReadout(charging, true).status).toBe('Standby');
    expect(weaponLine({ ...combat, weapon: 2 }, 'Ready')).toBe('W2 2 left');
    expect(weaponLine({ ...combat, weapon: 4 }, 'Ready')).toBe('W4 14 left');
    expect(weaponLine({ ...combat, weapon: 3, weaponCharge: 0.62 }, 'Ready')).toBe('W3 Charge 62%');
    expect(weaponLine({ ...combat, weapon: 1 }, 'Cooling')).toBe('W1 Cooling');
  });

  it('drops the manual page on camera change without touching the flight snapshot', () => {
    const previous = useFlightStore.getState();
    try {
      useFlightStore.setState({ cameraMode: 'cockpit', instrumentPage: 'Weapons' });
      previous.toggleCamera();
      expect(useFlightStore.getState().instrumentPage).toBeNull();
      expect(useFlightStore.getState().telemetry).toBe(previous.telemetry);
    } finally {
      useFlightStore.setState(previous);
    }
  });
});
