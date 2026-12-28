import { describe, expect, it } from 'vitest';
import { siteScenario, sites } from '@/engine/realms/structureSites';
import {
  foundryHoist,
  orbitalBoard,
  orbitalGates,
  orbitalTraffic,
} from '@/engine/stations/orbitalTraffic';
import { SYSTEMS } from '@/engine/world/systems';
import { vesselParts } from '@/features/stations/civilianFleet';
import { boardStatus } from '@/features/stations/terminalOperations';

const places = new Set(
  SYSTEMS.flatMap((s) =>
    s.bodies.flatMap((b) => [b.name, ...(b.settlements ?? []).map((c) => c.name)]),
  ),
);
describe.each(sites.filter((s) => orbitalGates(s.station.id).length))('Operations at $id', (s) => {
  const station = s.station.id;
  it('uses catalogued calls and fits rendered vehicles in the authority envelopes', () => {
    const roster = orbitalGates(station)[0]?.services ?? [];
    expect(roster.length).toBeGreaterThan(0);
    for (const [type, , from, to] of roster) {
      expect(places.has(from)).toBe(true);
      expect(places.has(to)).toBe(true);
      for (const g of Object.values(vesselParts(type))) {
        g.computeBoundingBox();
        if (!g.boundingBox) throw Error('Missing bounds');
        for (const n of [...g.boundingBox.min.toArray(), ...g.boundingBox.max.toArray()]) {
          expect(Math.abs(n), type).toBeLessThanOrEqual(0.501);
        }
        g.dispose();
      }
    }
  });
  it('starts on the intended service and respects delays on the board', () => {
    const bookmarks = s.views.filter((v) => v.eventTime !== undefined);
    expect(bookmarks.length).toBeGreaterThanOrEqual(2);
    for (const view of bookmarks) {
      const t = siteScenario(s, view, 'Day').time;
      if (t === undefined) throw Error('Missing clock');
      const index =
        view.name === 'Upper platforms' ? 2 : Number(view.name.match(/^Gate 0(\d)/)?.[1] ?? 1) - 1;
      const v = orbitalTraffic(station, t).find((ship) => ship.gateIndex === index);
      if (!v) throw Error('Missing event');
      expect(v.type).toBe(
        s.id === 'eclipse'
          ? 'supply'
          : s.id === 'orbital'
            ? index % 2
              ? 'commuter'
              : 'liner'
            : 'freighter',
      );
      const delays = Array(index + 1).fill(0);
      delays[index] = 15;
      const held = orbitalBoard(station, t + 15, delays, 1 << index)[index];
      if (!held) throw Error('Missing board');
      expect(held.eta).toBeCloseTo(v.eta);
      expect(boardStatus(held)).toBe('HOLD');
      if (s.id === 'foundry') {
        const end = orbitalTraffic(station, t + 130)[0];
        if (!end) throw Error('Missing outbound freighter');
        expect(foundryHoist(v)?.loaded).toBe(0);
        expect(foundryHoist(end)?.loaded).toBe(8);
      } else {
        if (view.name.endsWith('outbound')) expect(v.phase).toBe('pivot');
        else if (view.name.endsWith('departure')) {
          expect(v.phase).toBe('undock');
          expect(view.followGate?.until).toBeGreaterThan(t);
        } else if (view.name.endsWith('boarding')) expect(v.bridge).toBe(1);
        else if (view.name.endsWith('pushback')) expect(v.departure).toBe(2);
        else if (view.name === 'Upper platforms') expect(v.phase).toBe('undock');
        else expect(v.eta).toBeGreaterThan(0);
        const row = orbitalBoard(station, t + v.eta + 9)[index];
        expect(row?.flight).toBe(v.flight);
        if (row) expect(boardStatus(row)).toBe('AT GATE');
      }
    }
  });
});
