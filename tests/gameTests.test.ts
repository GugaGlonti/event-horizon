import { describe, expect, it } from 'vitest';
import { fleetGroups, portFits, SHIP_MODELS } from '@/engine/fleet/definitions';
import { characterStarts } from '@/engine/realms/characterLab';
import { landingSites } from '@/engine/realms/landingLab';
import { courses } from '@/features/assets/crewMetadata';
import { gameTests } from '@/features/assets/gameTests';
import { buildCatalogue, catalogueMetadata } from '@/features/assets/searchCatalogue';
import { actorKey, scenarioKey } from '@/features/assets/usage';
import { crew, lineups } from '@/features/characters/characterLineups';
import { kitKey, padKey, siteKey } from '@/features/structures/structureUsage';

const records = buildCatalogue(catalogueMetadata()).records;
function tests(key: string) {
  const item = records.get(key);
  if (!item) throw Error(key);
  return gameTests(item);
}

describe('Playable Asset Library destinations', () => {
  it('uses the walking owner’s actual roster in both directions', () => {
    for (const actor of Object.values(lineups).flatMap((f) => f.pages.flat())) {
      const options = tests(actorKey(actor.id)).flatMap((t) =>
        t.kind === 'characters' ? [t.options] : [],
      );
      expect(options).toEqual(
        crew.includes(actor)
          ? courses.map((c) => ({ actor: actor.id, course: c.id, mode: 'Profile' }))
          : [],
      );
    }
    for (const c of courses)
      expect(
        tests(scenarioKey(c.id)).map((t) => t.kind === 'characters' && t.options.actor),
      ).toEqual(crew.map((m) => m.id));
    expect(tests('clip/crew-pip/Happy')).toEqual([]);
  });
  it('offers every authored ship and field setup only on the matching hull', () => {
    const starts = characterStarts.map((s) => s.id);
    for (const id of fleetGroups.flatMap((g) => g.models)) {
      const options = tests(`model/${SHIP_MODELS[id].asset}`);
      expect(options.flatMap((t) => (t.kind === 'visit' ? [t.id] : []))).toEqual(
        id === 'peregrine' ? starts : [],
      );
      for (const test of options)
        if (test.kind === 'architecture') expect(test.options.hull).toBe(id);
    }
    for (const start of characterStarts)
      expect(tests(scenarioKey(start.id))).toEqual([
        {
          kind: 'visit',
          id: start.id,
          name: start.name,
          subject: 'Flight pilot · fixed P-8 Peregrine',
        },
      ]);
  });
  it('checks private spot clearance and preserves both the host and the port', () => {
    const site = landingSites.find((s) => s.id === 'orbital');
    const port = site?.station.ports[0];
    if (!site || !port) throw Error('Missing inspection studio');
    const testsHere = tests(padKey(site.id, port.id));
    for (const id of fleetGroups.flatMap((group) => group.models)) {
      const runs = testsHere.flatMap((t) =>
        t.kind === 'architecture' && t.options.hull === id ? [t.options] : [],
      );
      expect(runs.map((r) => r.mode)).toEqual(
        portFits(id, port.clearance) ? ['Approach', 'Boarding'] : [],
      );
      for (const r of runs)
        expect(r).toMatchObject({ asset: site.id, port: port.id, category: 'Landing Spots' });
    }
  });
  it('distinguishes local walkthroughs from private flight', () => {
    expect(tests(kitKey('02', 1))).toMatchObject([
      { kind: 'architecture', options: { asset: '02', variant: 1, mode: 'Walkthrough' } },
    ]);
    expect(tests(siteKey('orbital'))).toMatchObject([
      { kind: 'architecture', options: { asset: 'orbital', mode: 'Flight' } },
    ]);
  });
});
