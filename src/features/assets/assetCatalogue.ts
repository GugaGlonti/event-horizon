import { type AssetEntry, assetManifest } from '@/engine/assets/assetManifest';
import manifest from './manifest.json';

export const productionAssets = assetManifest.parse(manifest).assets;

export function productionAsset(id: string): AssetEntry {
  const match = productionAssets.find((asset) => asset.id === id);
  if (!match) throw new Error(`Unknown production asset ${id}.`);
  return match;
}
