import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { options } from '@/engine/characters/appearance';
import { suitIds } from '@/engine/characters/surfacePilot';
import { characterStarts } from '@/engine/realms/characterLab';
import { landingSites } from '@/engine/realms/landingLab';
import { areasFor } from '@/engine/realms/structureAreas';
import { sites } from '@/engine/realms/structureSites';
import { movingCourse, sealedChamber, walkingCourse } from '@/engine/realms/walkingCourse';
import { productionAsset, productionAssets } from '@/features/assets/assetCatalogue';
import { inspectionKey, structureOptions, structureOwner } from '@/features/assets/assetLinks';
import {
  buildCatalogue,
  catalogueFilters,
  catalogueMetadata,
  catalogueOrders,
  installationKey,
  searchCatalogue,
} from '@/features/assets/searchCatalogue';
import {
  type AssetIdentity,
  type AssetTarget,
  actorKey,
  clipKey,
  matches,
  modelKey,
  registerAsset,
  type Usage,
} from '@/features/assets/usage';
import { lineups } from '@/features/characters/characterLineups';
import { isActor } from '@/features/characters/motionStudy';
import { assemblies } from '@/features/structures/assemblies';
import { variantParts } from '@/features/structures/portVariants';
import { kits } from '@/features/structures/registry';
import { siteHighlight, structureResults } from '@/features/structures/structureResults';
import { kitKey, padKey, siteKey } from '@/features/structures/structureUsage';

const metadata = catalogueMetadata();
const pending = buildCatalogue(metadata).records;
// Exercise the join with the frozen survey, independently of live worker ordering.
const baseline: { usage: Record<string, Usage> } = JSON.parse(
  gunzipSync(readFileSync('docs/verification/milestone-16/inventory.json.gz')).toString(),
);
const survey = new Map(Object.entries(baseline.usage));
const { records, installations } = buildCatalogue(metadata, survey);
const keys = (rows: AssetIdentity[]) => rows.map((r) => r.key);

function valid(target: AssetTarget) {
  switch (target.type) {
    case 'stage': {
      const actor = lineups[target.family].pages.flat().find((a) => a.id === target.actor);
      return (
        !!actor &&
        (!target.clip || actor.animations.some((c) => c.name === target.clip)) &&
        (!target.course ||
          (target.course === 'motion-review' && isActor(target.actor)) ||
          [walkingCourse, movingCourse, sealedChamber].some((c) => c.id === target.course)) &&
        (!target.fitting ||
          options[target.fitting.field].some((v) => v === target.fitting?.value)) &&
        (!target.suit || suitIds.includes(target.suit))
      );
    }
    case 'production': {
      const model = productionAsset(target.id);
      return !target.clip || model.animations.some((c) => c.name === target.clip);
    }
    case 'kit': {
      const kit = kits.find((k) => k.id === target.id);
      return (
        !!kit?.variants[target.variant] &&
        (!target.part || variantParts(kit, kit.plan(target.variant)).includes(target.part))
      );
    }
    case 'assembly':
      return !!assemblies.find((a) => a.id === target.id)?.build().sections[target.section];
    case 'visit':
      return characterStarts.some((s) => s.id === target.id);
    case 'pad':
      return (
        landingSites.includes(target.site) &&
        target.site.station.ports.some((p) => p.id === target.port)
      );
    case 'site': {
      return sites.includes(target.site) && survey.has(siteKey(target.site.id, target.scope));
    }
  }
}

describe('Search Assets', () => {
  it('resolves each baseline identity and every inspection target against its owner', () => {
    expect(survey.size).toBe(2949);
    for (const [key, row] of survey) {
      const item = records.get(key);
      if (!item) throw Error(key);
      expect(item.usage, key).toBe(row);
      expect([item.kind, item.label], key).toEqual([row.kind, row.label]);
      if (row.kind !== 'Sources' && row.kind !== 'Areas') expect(pending.has(key), key).toBe(true);
      if (item.parent) expect(records.get(item.parent)?.related.has(key), key).toBe(true);
      for (const related of item.related)
        expect(records.get(related)?.related.has(key), key).toBe(true);
      for (const target of item.targets) expect(valid(target), key).toBe(true);
    }
    for (const model of productionAssets) {
      const owner = modelKey(model);
      expect(pending.get(owner)?.production?.id).toBe(model.id);
      for (const { name } of model.animations) {
        const item = pending.get(clipKey(model.id, name));
        expect(item?.parent).toBe(owner);
        expect(item?.production?.clip).toBe(name);
      }
    }
  });

  it('merges actor and production actions once and rejects a second owner', () => {
    const pip = actorKey('crew-pip');
    for (const key of [pip, clipKey('crew-pip', 'Walk')])
      expect(pending.get(key)?.targets.map((t) => t.type)).toEqual(['production', 'stage']);
    const index = new Map<string, AssetIdentity>();
    const add = registerAsset(index, (item) => item);
    const actor = {
      key: pip,
      label: 'Pip',
      kind: 'Characters',
      stage: { type: 'stage', actor: 'crew-pip', family: 'dogs' },
    } as const;
    add(actor);
    expect(() => add(actor)).toThrow(/Duplicate/);
    expect(() =>
      add({
        key: pip,
        label: 'Other',
        kind: 'Characters',
        production: { type: 'production', id: 'crew-pilot' },
      }),
    ).toThrow(/Duplicate/);
  });

  it('projects inspector rows without rebuilding or dropping any authored choices', () => {
    for (const source of [pending, records]) {
      const result = structureResults(source);
      expect(result.kits.map((k) => k.id)).toEqual(kits.map((k) => k.id));
      expect(result.assemblies.map((a) => a.id)).toEqual(assemblies.map((a) => a.id));
      expect(result.sites.map((s) => s.site)).toEqual(sites);
      expect(result.hosts.map((s) => s.site)).toEqual(landingSites);
      for (const filter of ['Interiors', 'Furniture & Props'] as const) {
        expect(result[filter].map((r) => r.usage)).toEqual(
          keys([...source.values()].filter((r) => matches(r, filter))),
        );
        for (const entry of result[filter]) {
          expect(entry.usage).toBe(kitKey(entry.kit, entry.variant, entry.part));
          expect(entry.aliases).toBe(source.get(entry.usage)?.aliases);
        }
      }
      for (const { site, spots, usage } of result.hosts) {
        const studio = site.id === 'landing-studio';
        expect(usage).toBe(studio ? undefined : padKey(site.id));
        expect(spots.map((p) => p.port)).toEqual(site.station.ports);
        for (const spot of spots)
          expect(spot.usage).toBe(studio ? undefined : padKey(site.id, spot.id));
      }
    }
  });

  it('opens every surveyed area in its own tree and keeps part, section and berth owners', () => {
    for (const site of sites) {
      for (const area of areasFor(site)) {
        const key = siteKey(site.id, area.id);
        const target = records.get(key)?.targets[0];
        if (target?.type !== 'site') throw Error(key);
        expect(structureOwner(target)).toBe(key);
        expect(
          inspectionKey({ tab: 'architecture', options: structureOptions(target) }, metadata),
        ).toBe(key);
      }
    }
    const kit = { type: 'kit', id: '08', variant: 2, part: 'Approach lights' } as const;
    const saved = {
      tab: 'architecture',
      options: { ...structureOptions(kit), style: 'Port Helios', mode: 'Assembled' },
    } as const;
    expect(structureOptions(kit, saved)).toEqual(saved.options);
    expect(structureOptions({ ...kit, part: 'Landing marks' }, saved).style).toBeUndefined();
    expect(structureOptions({ ...kit, walk: true }, saved).mode).toBe('Walkthrough');
    expect(structureOptions({ type: 'assembly', id: 'route', section: 4 }).section).toBe(4);
    const site = landingSites.find((s) => s.id === 'orbital');
    if (!site) throw Error('Missing Manta');
    const pad = { type: 'pad', site, port: 'hangar-5' } as const;
    const local = {
      tab: 'architecture',
      options: { ...structureOptions(pad), hull: 'osprey', mode: 'Boarding', bookmark: 2 },
    } as const;
    expect(structureOptions(pad, local)).toMatchObject({
      hull: 'osprey',
      mode: 'Inspect',
      bookmark: 2,
    });
    expect(structureOptions({ ...pad, port: 'hangar-1' }, local).hull).toBeUndefined();
  });

  it('resolves every lab example, assembly section, member, role and physical highlight', () => {
    const catalogue = { records, installations };
    const sections = new Map(assemblies.map((a) => [a.id, a.build().sections]));
    for (const [key, row] of survey) {
      for (const example of row.examples ?? []) {
        expect(valid(example.target), `${key} / ${example.name}`).toBe(true);
      }
      for (const ref of row.references) {
        expect(sections.get(ref.assembly)?.[ref.section], key).toBeDefined();
        expect(records.get(key)?.related.has(`assembly/${ref.assembly}`), key).toBe(true);
      }
      for (const role of row.scenario?.roles ?? []) {
        expect(records.get(role.key)?.stage?.actor, key).toBeDefined();
        expect(records.get(key)?.related.has(role.key), key).toBe(true);
      }
      for (const member of row.members ?? []) {
        const child = records.get(member);
        expect(child?.stage, key).toBeDefined();
        if (child?.kind === 'Rigs') expect(child.stage?.rig, key).toBe(true);
      }
      if (row.stage) continue;
      for (const site of new Set(row.placements.map((p) => p.site))) {
        expect(siteHighlight(catalogue, site, key)?.ids, key).toEqual(
          row.placements.filter((p) => p.site === site).map((p) => p.id),
        );
      }
    }
  });

  it('keeps installed IDs scoped by site with one source each', () => {
    expect(installations.size).toBe(7328);
    for (const site of sites) {
      const places = survey.get(siteKey(site.id))?.placements ?? [];
      for (const p of places) {
        const found = installations.get(installationKey(p));
        if (!found || found.location.site !== site.id || !records.has(found.source))
          throw Error(installationKey(p));
      }
    }
    const key = kitKey('08', 2, 'Approach lights');
    const catalogue = { records, installations };
    const uses = records.get(key)?.usage?.placements.filter((p) => p.site === 'eclipse') ?? [];
    const first = uses[0];
    if (!first) throw Error('Missing installed guidance');
    expect(siteHighlight(catalogue, first.site, key)?.ids).toEqual(uses.map((p) => p.id));
    expect(siteHighlight(catalogue, first.site, installationKey(first))?.ids).toEqual([first.id]);
    expect(siteHighlight(catalogue, 'helios', installationKey(first))).toBeUndefined();
    expect(siteHighlight(catalogue, first.site, 'obsolete')).toBeUndefined();
    expect(records.get(key)?.parent).toBe('08/2');
    expect(keys(searchCatalogue(records, 'Parts', 'kit 08 approach lights eclipse').rows)).toEqual([
      key,
    ]);
  });

  it('searches metadata before counts arrive, with no lab starts in model totals', () => {
    expect([...pending.values()].every((item) => !item.usage)).toBe(true);
    expect(searchCatalogue(pending, 'All assets', '', 'Least used', true).rows).toHaveLength(0);
    expect(keys(searchCatalogue(pending, 'Characters', 'dogs fleet commander').rows)).toEqual([
      'actor/crew-voss',
    ]);
    expect(keys(searchCatalogue(pending, 'Kits', 'kit 8').rows)).toEqual(['08']);
    expect(keys(searchCatalogue(pending, 'Spacecraft', 'foundry-tern').rows)).toEqual([
      'model/foundry-tern',
    ]);
    expect(searchCatalogue(pending, 'Production models', '3D Models').rows).toHaveLength(
      productionAssets.length,
    );
    expect(searchCatalogue(pending, 'Walking Scenarios', '').rows).toHaveLength(
      characterStarts.length + 3,
    );
    expect(searchCatalogue(pending, 'Production models', 'scenario/').rows).toHaveLength(0);
    expect(searchCatalogue(pending, 'Animations', '').rows).toHaveLength(
      productionAssets.flatMap((m) => m.animations).length,
    );
  });

  it('returns unique rows for overlapping filters and stable ties in every order', () => {
    for (const filter of catalogueFilters) {
      const ids = keys(searchCatalogue(records, filter, '').rows);
      expect(new Set(ids).size, filter).toBe(ids.length);
    }
    const reversed = new Map([...records].reverse());
    for (const order of catalogueOrders)
      expect(keys(searchCatalogue(records, 'All assets', '', order).rows)).toEqual(
        keys(searchCatalogue(reversed, 'All assets', '', order).rows),
      );
  });
});
