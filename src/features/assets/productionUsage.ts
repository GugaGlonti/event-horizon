import type { AssetEntry } from '@/engine/assets/assetManifest';
import { capitalTypes } from '@/engine/combat/capital';
import { EQUIPMENT, SHIP_MODELS, type ShipClass } from '@/engine/fleet/definitions';
import { vehicles } from '@/engine/fleet/story/chapterOne/bindings';
import { sceneryModels } from '@/features/planets/rendering/sceneryCatalogue';
import { productionAsset, productionAssets } from './assetCatalogue';
import {
  clipKey,
  modelKey,
  productionCategories,
  type RegisterAsset,
  registerUsage,
  tallyUsage,
  type UsageIndex,
} from './usage';

const ships = new Map<string, { class: ShipClass; role: string }>(
  [...Object.values(SHIP_MODELS), ...Object.values(capitalTypes)].map((ship) => [ship.asset, ship]),
);

// Preserve the manifest's rendering categories and the existing inspector selection IDs.
export function modelGroup(asset: AssetEntry) {
  const ship = ships.get(asset.id);
  const category = ship?.class === 'Multi-seat' ? 'multi-seat' : asset.category;
  const label = ship?.class ?? productionCategories[category];
  return { category, label, detail: ship ? `${label} · ${ship.role}` : label };
}

// One record per manifest entry. Character models and clips already have a stage inspector.
export function productionMetadata(add: RegisterAsset) {
  for (const entry of productionAssets) {
    const { id, name } = entry;
    add({
      key: modelKey(entry),
      kind: modelGroup(entry).label,
      label: name,
      production: { type: 'production', id },
    });
    for (const clip of entry.animations)
      add({
        key: clipKey(id, clip.name),
        kind: 'Model clips',
        label: `${name} / ${clip.name}`,
        production: { type: 'production', id, clip: clip.name },
      });
  }
}

export function addProductionUsage(index: UsageIndex) {
  productionMetadata(registerUsage(index));
  function model(id: string) {
    const row = index.get(modelKey(productionAsset(id)));
    if (!row) throw Error(`Missing production model ${id}`);
    return row;
  }
  // These are definition bindings, independent of flight traffic and streamed instances.
  for (const hull of Object.values(SHIP_MODELS)) {
    const label = `Fleet · ${hull.name} · ${hull.class} · ${hull.role}`;
    model(hull.asset).assignments?.push(label);
    index.get(clipKey(hull.asset, 'LandingGear'))?.assignments?.push(label);
    index.get(clipKey(hull.asset, 'BoardingRamp'))?.assignments?.push(label);
  }
  for (const spec of Object.values(capitalTypes))
    model(spec.asset).assignments?.push(`${spec.class} · ${spec.name} · ${spec.role}`);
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
  for (const row of index.values()) if (row.production && !row.stage) tallyUsage(row);
}
