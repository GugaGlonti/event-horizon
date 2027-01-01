import { type AssetEntry, assetManifest } from '@/engine/assets/assetManifest';
import roster from '@/engine/fleet/roster.json';
import manifest from './manifest.json';

export const dogLineupIds = [
  ['crew-pip', 'crew-pilot', 'crew-socket'],
  ['crew-voss', 'crew-latch', 'crew-morrow', 'crew-kulula'],
  ['crew-shortstack', 'crew-snooze', 'crew-bulkhead'],
  ['crew-fetch', 'crew-patch', 'crew-ballast', 'crew-corkscrew'],
  ['crew-needle', 'crew-whiteout', 'crew-kite', 'crew-vector'],
] as const;
// Keep the authored portrait order, independent of the order of the GLB manifest.
export function characterIds(faction: string) {
  return Object.entries(roster)
    .filter(([, actor]) => actor.folder.startsWith(`${faction}/`))
    .map(([id]) => `crew-${id}`);
}

export const bearIds = characterIds('bears');

export const productionAssets = assetManifest.parse(manifest).assets;

export function productionAsset(id: string): AssetEntry {
  const match = productionAssets.find((asset) => asset.id === id);
  if (!match) throw new Error(`Unknown production asset ${id}.`);
  return match;
}
