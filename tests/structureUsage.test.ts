import { Matrix4 } from 'three';
import { describe, expect, it } from 'vitest';
import { generateCityLayout } from '@/engine/planetary/cityLayout';
import { blankStation, landingSites } from '@/engine/realms/landingLab';
import { sites } from '@/engine/realms/structureSites';
import { portVariant } from '@/engine/stations/portModules';
import { berthMarkings } from '@/features/stations/berthMarkings';
import { guidanceParts } from '@/features/stations/landingPaint';
import { counts } from '@/features/stations/mantaElevators';
import { groundInventory, installedSource } from '@/features/structures/architectureInventory';
import {
  type Source,
  type SourceRange,
  Survey,
  shares,
} from '@/features/structures/architectureMetrics';
import { assemblies } from '@/features/structures/assemblies';
import { variantParts } from '@/features/structures/portVariants';
import { kits } from '@/features/structures/registry';
import {
  assemblyKey,
  buildUsage,
  kitKey,
  padKey,
  siteKey,
  sourceKey,
} from '@/features/structures/structureUsage';

const empty = () => new Map<string, Source[]>(sites.map((s) => [s.id, []]));

describe('Structure usage', () => {
  it('keeps all variants and part cards addressable without promoting demos to Main', () => {
    const index = buildUsage(empty());
    for (const kit of kits) {
      expect(index.get(kit.id)?.direct).toBe(0);
      for (const [i] of kit.variants.entries()) {
        expect(index.get(kitKey(kit.id, i))?.direct).toBe(0);
        for (const name of variantParts(kit, kit.plan(i)))
          expect(index.get(kitKey(kit.id, i, name))?.kit).toEqual({
            id: kit.id,
            variant: i,
            part: name,
          });
      }
    }
    for (const a of assemblies) expect(index.get(assemblyKey(a.id))?.direct).toBe(0);
    expect(index.get('20/1')?.references.map((r) => r.section)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(index.get('20/0')?.references.every((r) => r.assembly !== 'wheel')).toBe(true);
    const tour = assemblies.find((a) => a.id === 'route')?.build();
    const frames = tour?.sections[0]?.plan.pieces.filter((p) => p.model === 'Frame');
    expect(index.get('01/0/Frame')?.references.find((r) => r.assembly === 'route')).toEqual({
      assembly: 'route',
      section: 0,
      count: frames?.length,
    });
    expect(() => buildUsage(new Map())).toThrow('Missing inventory');
  });
  it('counts source IDs once within each site, with additive areas and separate assembly reuse', () => {
    const surveys = empty();
    const frame = installedSource('passengerParts/Frame#1', 'port');
    const span = installedSource('portFrames/Pelagos gallery#1', 'port');
    surveys.set('helios', [frame, frame, span]);
    surveys.set('haven', [frame]);
    const index = buildUsage(surveys);
    expect(index.get('01')).toMatchObject({ direct: 3, locations: 2 });
    expect(index.get(sourceKey(frame))?.direct).toBe(2);
    expect(index.get(sourceKey(span))?.direct).toBe(1);
    expect(index.get(assemblyKey('terminal'))?.direct).toBe(2);
    expect(index.get(siteKey('helios', 'port'))?.direct).toBe(2);
    expect(index.get(siteKey('helios'))?.direct).toBe(2);
    expect(index.get(siteKey('helios', 'roads'))?.direct).toBe(0);
  });
  it('counts independent guidance by berth, excluding the empty studio and split stripes', () => {
    const surveys = empty();
    const kit = kits.find((k) => k.id === '08');
    const variant = kit?.variants.indexOf(portVariant);
    for (const site of sites) {
      const guides = berthMarkings(site.station);
      if (!guides) continue;
      try {
        const ranges: SourceRange[] = guides.geometry.userData.sources;
        surveys.set(
          site.id,
          ranges.map((r) => installedSource(r.id, 'all')),
        );
      } finally {
        guides.geometry.dispose();
      }
    }
    const index = buildUsage(surveys);
    expect(index.has(padKey(blankStation.id))).toBe(false);
    for (const site of landingSites.filter((s) => s.station !== blankStation)) {
      for (const port of site.station.ports) {
        const guide = site.station.guidance?.find((g) => g.portId === port.id);
        const expected = Object.entries(guidanceParts)
          .filter(([key]) => guide?.[key as keyof typeof guidanceParts])
          .map(([, label]) => label);
        expect(
          index
            .get(padKey(site.id, port.id))
            ?.placements.map((p) => p.label)
            .sort(),
        ).toEqual(expected.sort());
      }
    }
    expect(
      index
        .get(kitKey('08', variant, 'Approach lights'))
        ?.placements.every((p) => p.site === 'eclipse'),
    ).toBe(true);
    expect(index.get(kitKey('08', variant, 'Pad number'))?.direct).toBeGreaterThan(0);
    expect(index.get(assemblyKey('boarding'))?.direct).toBe(index.get('08')?.direct);
  });
  it('does not infer Kit 18 panels from the presence of Rime foundations', () => {
    const rime = sites.find((s) => s.id === 'rime');
    const city = rime?.system.bodies
      .flatMap((b) => b.settlements ?? [])
      .find((c) => `${c.id}-spaceport` === rime.station.id);
    if (!city) throw Error('Missing Rime');
    const survey = new Survey(true);
    groundInventory(survey, new Matrix4(), city, generateCityLayout(city));
    const surveys = empty();
    surveys.set('rime', survey.result());
    const index = buildUsage(surveys);
    expect(index.get(siteKey('rime', 'foundations'))?.direct).toBeGreaterThan(0);
    expect(index.get('18')?.direct).toBe(0);
    expect(index.get('19')?.direct).toBeGreaterThan(0);
  });
  it('retains the multiplicity of a moving batch without multiplying its material ranges', () => {
    const survey = new Survey(true);
    const car = installedSource('mantaElevators/Panoramic cabin', 'promenade');
    survey.record(car);
    survey.record(car);
    const surveys = empty();
    surveys.set('orbital', survey.result());
    expect(shares(survey.result(), 'instances').total).toBe(counts.car);
    expect(shares(survey.result(), 'coverage').missing).toBe(1);
    const usage = buildUsage(surveys).get(sourceKey(car));
    expect(usage).toMatchObject({ direct: counts.car, locations: 1 });
    expect(usage?.placements).toHaveLength(1);
  });
});
