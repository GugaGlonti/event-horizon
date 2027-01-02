import { describe, expect, it } from 'vitest';
import { collisionCue } from '@/features/flight/collisionCue';
import { flightProfile } from '@/features/flight/flightProfile';
import { useFlightStore } from '@/stores/flightStore';

const hazard = {
  kind: 'terrain',
  surface: 'terrain',
  id: 'pelagos',
  name: 'Pelagos terrain',
} as const;
const scan = {
  bodyId: hazard.id,
  speed: 175,
  coverage: 'full',
  returns: [],
  closest: null,
  stopDistance: 300,
  braking: false,
  impact: { distance: 565, water: false },
} as const;
function encounter(action: 'climb' | 'brake' | null, brakeIn = 1.5) {
  return {
    ...useFlightStore.getInitialState(),
    collisionHazard: hazard,
    collisionWarning: {
      name: hazard.name,
      seconds: 565 / scan.speed,
      recovery: { distance: 565, stopDistance: scan.stopDistance, brakeIn },
    },
    terrainProfile: scan,
    collisionAdvisory: {
      closePass: null,
      maneuver: {
        action,
        turnRate: 0,
        availableTurnRate: 30,
        clearance: null,
        bestClearance: 100,
        crossing: null,
      },
    },
  };
}

describe('one warning above the sight', () => {
  it('uses the same surface range for a muted pull-up, the plot and its brake point', () => {
    const state = encounter('climb');
    const cue = collisionCue(state);
    expect(cue).toMatchObject({ title: 'Pull up', key: 'R', severity: 'caution', distance: 565 });
    for (const recessed of [false, true]) {
      const plot = flightProfile(scan, null, cue?.severity ?? null, {
        recessed,
        expanded: false,
        orbital: false,
      });
      expect(plot?.impact).toBe(cue?.distance);
      expect(plot?.axis.brakePoint).toBe(plot?.axis.x(265));
      expect(plot?.danger).toBe(false);
    }
    expect(collisionCue(encounter('climb', 2.5))?.title).toBe('Climb');
  });

  it('cannot turn a deadline alone into a tested escape or leave a stale key behind', () => {
    expect(collisionCue(encounter(null))?.key).toBeNull();
    expect(collisionCue(encounter('brake', 4))).toMatchObject({ title: 'Brake', key: 'S' });
    expect(collisionCue(encounter('brake'))).toMatchObject({ title: 'Brake now', key: 'S' });
    expect(
      collisionCue({ ...encounter('brake'), terrainProfile: { ...scan, braking: true } }),
    ).toMatchObject({ title: 'Braking', key: null });
    expect(collisionCue(encounter('brake', 0))).toMatchObject({
      title: 'Too late to stop',
      key: null,
    });
    expect(collisionCue(encounter('climb', -1))?.key).toBe('R');
    const state = encounter('climb');
    expect(
      collisionCue({
        ...state,
        collisionWarning: { ...state.collisionWarning, seconds: 1, critical: true },
      }),
    ).toMatchObject({ severity: 'critical', title: 'Brace for impact', key: null });
    expect(
      collisionCue({
        ...state,
        collisionWarning: null,
        collisionAdvisory: { closePass: hazard.name, maneuver: null },
      }),
    ).toMatchObject({ title: 'Close pass', key: null, seconds: null, distance: null });
    expect(collisionCue(useFlightStore.getInitialState())).toBeNull();
  });

  it('keeps distant braking separate from an actual impact and yields to traffic', () => {
    const planet = {
      bodyId: 'pelagos',
      name: 'Pelagos',
      path: 'approach',
      surfaceDistance: 800000,
      contactDistance: 800000,
      contactSeconds: 8,
      stopDistance: 600000,
      brakeIn: 2,
      braking: false,
    } as const;
    const state = { ...useFlightStore.getInitialState(), planetBraking: planet };
    expect(collisionCue({ ...state, planetBraking: { ...planet, brakeIn: 4 } })).toMatchObject({
      title: 'Prepare to brake',
      key: null,
      seconds: 4,
    });
    expect(collisionCue(state)).toMatchObject({ title: 'Brake now', key: 'S', seconds: 2 });
    const traffic = {
      ...useFlightStore.getInitialState(),
      collisionHazard: { kind: 'ship', id: 'courier', name: 'Courier' } as const,
      collisionWarning: { name: 'Courier', seconds: 1.9 },
    };
    expect(collisionCue(traffic)).toMatchObject({
      title: 'Collision',
      target: 'Courier',
      key: null,
      distance: null,
      severity: 'imminent',
    });
  });
});
