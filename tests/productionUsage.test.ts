import { describe, expect, it } from 'vitest';
import { sites } from '@/engine/realms/structureSites';
import { productionAssets } from '@/features/assets/assetCatalogue';
import { ranking } from '@/features/assets/assetStatistics';
import { addCrewUsage } from '@/features/assets/crewUsage';
import { addProductionUsage } from '@/features/assets/productionUsage';
import {
  actorKey,
  clipKey,
  inspection,
  modelKey,
  type UsageIndex,
  uses,
} from '@/features/assets/usage';
import type { Source } from '@/features/structures/architectureMetrics';
import { buildUsage } from '@/features/structures/structureUsage';

const index: UsageIndex = new Map();
addCrewUsage(index);
const pip = index.get(actorKey('crew-pip'));
const happy = index.get(clipKey('crew-pip', 'Happy'));
addProductionUsage(index);
function model(id: string) {
  const row = index.get(`model/${id}`);
  if (!row) throw Error(`Missing model ${id}`);
  return row;
}

describe('Production usage', () => {
  it('separates playable and capital hulls without counting extra model assignments', () => {
    const singles = ranking(index, 'Single-seat', 'Name', '');
    expect(singles).toHaveLength(12);
    expect(singles.every(({ row }) => uses(row) === 1)).toBe(true);
    expect(ranking(index, 'Multi-seat', 'Name', '').map(({ row }) => row.production?.id)).toEqual([
      'foundry-tern',
    ]);
    const capitals = ranking(index, 'Capital', 'Name', '');
    expect(capitals.map(({ row }) => row.production?.id).sort()).toEqual([
      'cinder-halberd',
      'meridian-daybreak',
    ]);
  });

  it('shares each model and clip across inspectors, including the character stage', () => {
    const models = ranking(index, 'Production models', 'Name', '');
    expect(models).toHaveLength(productionAssets.length);
    for (const entry of productionAssets) {
      expect(index.get(modelKey(entry))?.production).toEqual({ type: 'production', id: entry.id });
      for (const clip of entry.animations) {
        expect(index.get(clipKey(entry.id, clip.name))?.production).toEqual({
          type: 'production',
          id: entry.id,
          clip: clip.name,
        });
      }
    }
    expect(index.get(actorKey('crew-pip'))).toBe(pip);
    expect(index.get(clipKey('crew-pip', 'Happy'))).toBe(happy);
    expect(happy?.stage).toMatchObject({ actor: 'crew-pip', clip: 'Happy' });
    expect(index.has('model/crew-pip')).toBe(false);
  });

  it('counts configured bindings, keeping lab examples out of Main rankings', () => {
    const hull = model('meridian-peregrine');
    expect(uses(hull)).toBe(1);
    expect(hull.indirect).toBe(2);
    expect(hull.locations).toBe(0);
    expect(inspection(hull)).toEqual(hull.production);
    expect(index.get(clipKey('meridian-peregrine', 'LandingGear'))?.assignments).toEqual(
      hull.assignments,
    );
    expect(uses(model('meridian-daybreak'))).toBe(1);
    expect(uses(model('cinder-h24-cannon'))).toBe(1);
    expect(model('ridge-fir').assignments).toEqual([
      'Terrain · meadow · conifer',
      'Terrain · orchard · conifer',
      'Terrain · coast · conifer',
    ]);
    expect(ranking(index, 'Equipment', 'Never used', '').map((m) => m.row.key)).toEqual([
      'model/foundry-drive',
    ]);
  });

  it('uses the specific GLB identity and counts a repeated source ID once per site', () => {
    const surveys = new Map<string, Source[]>(sites.map((s) => [s.id, []]));
    const source: Source = {
      id: 'helios-observatory',
      area: 'port',
      origin: 'Shared Assets',
      family: 'Solar observatory',
      file: 'landmarks',
      modelId: 'helios-observatory',
      placement: 'Procedural',
    };
    surveys.set('helios', [source, source]);
    surveys.set('haven', [{ ...source, id: 'beacon', modelId: 'meridian-beacon' }]);
    const inventory = buildUsage(surveys);
    addCrewUsage(inventory);
    addProductionUsage(inventory);
    expect(inventory.get('model/helios-observatory')).toMatchObject({
      direct: 1,
      locations: 1,
      placements: [{ site: 'helios', id: source.id }],
    });
    expect(inventory.get('model/meridian-beacon')?.placements).toMatchObject([
      { site: 'haven', id: 'beacon' },
    ]);
  });
});
