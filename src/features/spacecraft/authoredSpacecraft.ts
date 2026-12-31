import type { AssetEntry } from '@/engine/assets/assetManifest';
import { aircraftMarkers } from './navigationLights';
import type { SpacecraftModel } from './useSpacecraftModels';

export function authoredSpacecraft(legacy: SpacecraftModel, asset: AssetEntry): SpacecraftModel {
  return {
    ...legacy,
    engines: asset.attachments
      .filter((point) => point.kind === 'engine')
      .map(({ translation: [x, y, z], radius }) => ({ x, y, z, radius: radius ?? 0.3 })),
    lighting: {
      color: legacy.lighting.color,
      markers: aircraftMarkers(asset),
    },
  };
}
