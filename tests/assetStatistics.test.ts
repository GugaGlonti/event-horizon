import { describe, expect, it } from 'vitest';
import { options } from '@/engine/characters/appearance';
import { suitIds } from '@/engine/characters/surfacePilot';
import { characterStarts } from '@/engine/realms/characterLab';
import { productionAssets } from '@/features/assets/assetCatalogue';
import {
  coverage,
  metrics,
  opportunity,
  ranking,
  summarize,
} from '@/features/assets/assetStatistics';
import { addCrewUsage } from '@/features/assets/crewUsage';
import {
  actorKey,
  clipKey,
  fittingKey,
  inspection,
  rigKey,
  scenarioKey,
  suitKey,
  type Usage,
  type UsageIndex,
  uses,
} from '@/features/assets/usage';

const crew: UsageIndex = new Map();
addCrewUsage(crew);
function entry(key: string) {
  const row = crew.get(key);
  if (!row) throw Error(`Missing ${key}`);
  return row;
}
describe('Asset Library inventory', () => {
  it('exposes an inspectable model, rig and every individual clip for each finished actor', () => {
    for (const model of productionAssets.filter((a) => a.id.startsWith('crew-'))) {
      const actor = entry(actorKey(model.id));
      expect(inspection(actor)).toMatchObject({ actor: model.id });
      expect(entry(rigKey(model.id)).direct).toBe(actor.direct);
      expect(coverage(actor, crew).count).toBe(model.animations.length);
      for (const clip of model.animations) {
        const row = entry(clipKey(model.id, clip.name));
        expect(row.stage).toMatchObject({ actor: model.id, clip: clip.name });
      }
    }
  });
  it('separates shared physical roles from pilot configuration and lab examples', () => {
    const pip = entry(actorKey('crew-pip'));
    expect(pip.placements.map((p) => p.site)).toEqual(['helios']);
    expect(
      pip.examples?.some((e) => e.target.type === 'visit' && e.target.id === 'workshop-pair'),
    ).toBe(true);
    expect(entry(clipKey('crew-pip', 'Happy')).direct).toBe(1);
    const pilot = entry(actorKey('crew-pilot'));
    const cockpits = productionAssets
      .filter((asset) => asset.category === 'spacecraft')
      .map((asset) => `${asset.name} · cockpit forepaws`);
    expect(pilot.assignments).toContain('Player pilot · boarding and walking');
    expect(pilot.assignments).toEqual(expect.arrayContaining(cockpits));
    expect(entry(clipKey('crew-pilot', 'Controls')).assignments).toEqual(
      expect.arrayContaining(cockpits),
    );
    expect(new Set(pilot.placements.map((p) => p.site))).toEqual(new Set(['orbital']));
    expect(uses(pilot)).toBe(pilot.direct + 1 + cockpits.length);
    expect(entry(scenarioKey('flight-baseline')).indirect).toBe(0);
    expect(entry(scenarioKey('survey-course')).indirect).toBe(3);
    for (const start of characterStarts) {
      const r = entry(scenarioKey(start.id));
      expect(r.scenario?.target).toEqual({ type: 'visit', id: start.id });
      expect(r.direct).toBe(0);
      for (const role of r.scenario?.roles ?? []) expect(entry(role.key).kind).toBe('Characters');
    }
  });
  it('counts recommendation rules separately from workers and pilot presets', () => {
    for (const field of Object.keys(options) as (keyof typeof options)[])
      for (const value of options[field])
        expect(entry(fittingKey(field, value)).stage?.fitting).toEqual({ field, value });
    expect(entry(fittingKey('coat', 'Cinnamon')).locations).toBe(1);
    expect(entry(fittingKey('coat', 'Slate')).locations).toBe(0);
    expect(suitIds.reduce((sum, id) => sum + uses(entry(suitKey(id))), 0)).toBe(
      15 + suitIds.length,
    );
    expect(entry(suitKey('expedition')).stage?.suit).toBe('expedition');
  });
});

function asset(key: string, counts: number[], indirect = 0): Usage {
  const placements = counts.map((count, i) => ({ id: key, label: key, site: `site${i}`, count }));
  return {
    kind: 'Parts',
    key,
    label: key,
    placements,
    locations: counts.length,
    direct: counts.reduce((a, b) => a + b, 0),
    references: [],
    indirect,
  };
}
describe('comparison and reuse', () => {
  const rows = [
    asset('widespread', [3, 1, 1]),
    asset('concentrated', [13]),
    asset('single', [1]),
    asset('lab', [], 3),
    asset('unused', []),
  ];
  const index: UsageIndex = new Map(rows.map((r) => [r.key, r]));
  it('distinguishes placement counts, physical breadth and lab references', () => {
    expect(summarize(rows)).toEqual({
      used: 3,
      reused: 1,
      unused: 2,
      once: 1,
      utilization: '60%',
      reuse: '33%',
    });
    expect(summarize([]).reuse).toBe('—');
    expect(ranking(index, 'Parts', 'Most widespread', '')[0]?.row.key).toBe('widespread');
    expect(ranking(index, 'Parts', 'Most concentrated', '')[0]?.row.key).toBe('concentrated');
    expect(ranking(index, 'Parts', 'Most used', '')[0]?.row.key).toBe('concentrated');
    expect(ranking(index, 'Parts', 'Least used', '')[0]?.row.key).toBe('single');
    expect(ranking(index, 'Parts', 'Used only once', '')).toHaveLength(1);
    expect(ranking(index, 'Parts', 'Lab only', '').map((m) => m.row.key)).toEqual(['lab']);
    expect(ranking(index, 'Parts', 'Never used', '')).toHaveLength(2);
    expect(ranking(index, 'Parts', 'Never used', 'UNUSED')).toHaveLength(1);
    expect(ranking(index, 'Characters', 'Most used', '')).toHaveLength(0);
  });
  it('bases suggested reuse on actual locations and preserves a zero for unused assets', () => {
    expect(opportunity(metrics(asset('x', [10]), index), (s) => s)).toContain('site0');
    expect(opportunity(metrics(asset('x', [1, 2]), index), (s) => s)).toBe('');
    expect(opportunity(metrics(asset('x', []), index), (s) => s)).toContain('unused');
  });
});
