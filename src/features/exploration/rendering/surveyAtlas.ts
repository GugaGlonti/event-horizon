import { useLayoutEffect, useRef } from 'react';
import { CubeTexture, type DataTexture } from 'three';
import { create } from 'zustand';
import type { CelestialDefinition } from '@/engine/world/worldTypes';
import { reserveVisualBytes } from '@/features/planets/rendering/visualBudget';

type SurfaceAtlas = CubeTexture<DataTexture>;
interface SurveyRequest {
  body: CelestialDefinition;
  publish: (coarse: SurfaceAtlas, fine: SurfaceAtlas | null) => void;
}

// The system scene owns the workers and baked faces. Only the open survey requests a copy.
export const useSurvey = create<SurveyRequest | null>(() => null);

export function useSurveyAtlas(body: CelestialDefinition, invalidate: () => void) {
  const atlas = useRef<CubeTexture | null>(null);
  useLayoutEffect(() => {
    let release: (() => void) | undefined;
    function dispose() {
      atlas.current?.dispose();
      atlas.current = null;
      release?.();
    }
    function publish(coarse: SurfaceAtlas, fine: SurfaceAtlas | null) {
      if (useSurvey.getState()?.publish !== publish) return;
      // The preview has its own WebGL context. Reuse CPU pixels and account for its mipmaps.
      for (const source of [fine, coarse]) {
        const size = source?.images[0]?.image.width;
        if (!source || !size) continue;
        if (atlas.current?.images === source.images) return;
        const reserved = reserveVisualBytes((size * size * 6 * 4 * 4) / 3);
        if (!reserved) continue;
        const texture = new CubeTexture(source.images);
        texture.minFilter = source.minFilter;
        texture.magFilter = source.magFilter;
        texture.generateMipmaps = true;
        texture.needsUpdate = true;
        dispose();
        atlas.current = texture;
        release = reserved;
        invalidate();
        return;
      }
    }
    useSurvey.setState({ body, publish }, true);
    return () => {
      if (useSurvey.getState()?.publish === publish) useSurvey.setState(null, true);
      dispose();
    };
  }, [body, invalidate]);
  return atlas;
}
