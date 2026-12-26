import { type AssetEntry, assetManifest } from '@/engine/assets/assetManifest';
import manifest from './manifest.json';

export const dogLineupIds = [
  ['crew-pip', 'crew-pilot', 'crew-socket'],
  ['crew-voss', 'crew-latch', 'crew-morrow'],
  ['crew-shortstack', 'crew-snooze', 'crew-bulkhead'],
  ['crew-fetch', 'crew-patch', 'crew-ballast', 'crew-corkscrew'],
  ['crew-needle', 'crew-whiteout', 'crew-kite', 'crew-vector'],
] as const;
export const bearIds = ['crew-hearth', 'crew-north', 'crew-gravel', 'crew-guile'] as const;

export const productionAssets = assetManifest.parse(manifest).assets;

export function productionAsset(id: string): AssetEntry {
  const match = productionAssets.find((asset) => asset.id === id);
  if (!match) throw new Error(`Unknown production asset ${id}.`);
  return match;
}
