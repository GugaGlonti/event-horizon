import { Vector3 } from 'three';
import type { AssetEntry } from '@/engine/assets/assetManifest';
import type { SpacecraftModel } from './useSpacecraftModels';

export function authoredSpacecraft(legacy: SpacecraftModel, asset: AssetEntry): SpacecraftModel {
  return {
    ...legacy,
    engines: asset.attachments
      .filter((point) => point.kind === 'engine')
      .map(({ translation: [x, y, z], radius }) => ({ x, y, z, radius: radius ?? 0.3 })),
    lighting: {
      color: legacy.lighting.color,
      markers: asset.attachments
        .filter((point) => point.kind === 'light')
        .map(({ translation }) => ({
          position: new Vector3(...translation),
          normal: new Vector3(Math.sign(translation[0]), 0, 0),
        })),
    },
  };
}
