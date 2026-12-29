import { capitalTypes } from '@/engine/combat/capital';
import { EQUIPMENT, SHIP_MODELS } from '@/engine/fleet/definitions';
import { vehicles } from '@/engine/fleet/story/chapterOne/bindings';
import { sceneryModels } from '@/features/planets/rendering/sceneryCatalogue';
import { productionAsset, productionAssets } from './assetCatalogue';
import {
  clipKey,
  modelKey,
  type ProductionTarget,
  productionCategories,
  total,
  type Usage,
  type UsageIndex,
  type UsageKind,
} from './usage';

// One record per manifest entry. Character models and clips already have a stage inspector.
export function addProductionUsage(index: UsageIndex) {
  function register(key: string, kind: UsageKind, label: string, production: ProductionTarget) {
    const existing = index.get(key);
    if (existing) {
      existing.production = production;
      return existing;
    }
    const row: Usage = {
      key,
      kind,
      label,
      production,
      direct: 0,
      locations: 0,
      indirect: 0,
      placements: [],
      references: [],
      assignments: [],
      examples: [],
    };
    index.set(key, row);
    return row;
  }
  for (const entry of productionAssets) {
    const { id, category, name } = entry;
    register(modelKey(entry), productionCategories[category], name, { type: 'production', id });
    for (const clip of entry.animations)
      register(clipKey(id, clip.name), 'Model clips', `${name} / ${clip.name}`, {
        type: 'production',
        id,
        clip: clip.name,
      });
  }
  function model(id: string) {
    const row = index.get(modelKey(productionAsset(id)));
    if (!row) throw Error(`Missing production model ${id}`);
    return row;
  }
  // These are definition bindings, independent of flight traffic and streamed instances.
  for (const hull of Object.values(SHIP_MODELS)) {
    const label = `Fleet · ${hull.name} · ${hull.class}`;
    model(hull.asset).assignments?.push(label);
    index.get(clipKey(hull.asset, 'LandingGear'))?.assignments?.push(label);
  }
  for (const spec of Object.values(capitalTypes))
    model(spec.asset).assignments?.push(`Capital vessel · ${spec.name}`);
  for (const item of Object.values(EQUIPMENT))
    if ('asset' in item)
      model(item.asset).assignments?.push(`Equipment · ${item.name} · ${item.slot}`);
  for (const [art, slots] of Object.entries(sceneryModels))
    for (const [kind, id] of Object.entries(slots))
      if (id) model(id).assignments?.push(`Terrain · ${art} · ${kind}`);

  // Sources already de-duplicate repeated meshes and retain the selection IDs for highlighting.
  for (const row of index.values()) {
    if (row.kind !== 'Sources') continue;
    for (const place of row.placements)
      if (place.modelId) model(place.modelId).placements.push(place);
  }
  const example = {
    name: 'P-8 · character fit review',
    target: { type: 'stage', family: 'dogs', actor: 'crew-pilot', view: 'Cockpit' },
  } as const;
  const ship = model('meridian-peregrine');
  ship.examples?.push(example, {
    name: 'Passenger Gallery · landing pad',
    target: { type: 'kit', id: '01', variant: 0, walk: true },
  });
  index.get(clipKey('meridian-peregrine', 'LandingGear'))?.examples?.push(example);
  for (const id of Object.values(vehicles))
    model(id).examples?.push({
      name: `Chapter I · ${productionAsset(id).name}`,
      target: { type: 'production', id },
    });
  for (const row of index.values()) {
    if (!row.production || row.stage) continue;
    row.direct = total(row.placements);
    row.locations = new Set(row.placements.map((p) => p.site)).size;
    row.indirect = row.examples?.length ?? 0;
  }
}
