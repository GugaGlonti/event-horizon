import { useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import { type CompressedTexture, RepeatWrapping } from 'three';
import brush from '@/features/assets/terrainBrush.json';
import { decodeProductionTexture } from '@/features/assets/useProductionAsset';
import { reserveVisualBytes, visualMetrics } from './visualBudget';

export function useTerrainBrush() {
  return useSurfaceTexture(brush.file, true);
}

export function useSurfaceTexture(file: string | undefined, repeat = false) {
  const gl = useThree((state) => state.gl);
  const texture = useRef<CompressedTexture | null>(null);
  useEffect(() => {
    if (!file) return;
    const request = new AbortController();
    let release: (() => void) | null = null;
    async function load() {
      const response = await fetch(`${import.meta.env.BASE_URL}assets/${file}`, {
        signal: request.signal,
      });
      if (!response.ok) return;
      const pixels = await response.arrayBuffer();
      request.signal.throwIfAborted();
      const decoded = await decodeProductionTexture(gl, pixels);
      if (!request.signal.aborted) {
        const bytes = decoded.mipmaps.reduce((total, mip) => total + mip.data.byteLength, 0);
        release = reserveVisualBytes(bytes);
        if (release) {
          if (repeat) decoded.wrapS = decoded.wrapT = RepeatWrapping;
          decoded.needsUpdate = true;
          texture.current = decoded;
          if (repeat) {
            visualMetrics.terrainBrushBytes = bytes;
            visualMetrics.terrainBrushFormat = decoded.format;
          }
          return;
        }
      }
      decoded.dispose();
    }
    // The local brush remains available during transcoding or without a supported target format.
    load().catch(() => undefined);
    return () => {
      request.abort();
      texture.current?.dispose();
      texture.current = null;
      if (repeat) {
        visualMetrics.terrainBrushBytes = 0;
        visualMetrics.terrainBrushFormat = 0;
      }
      release?.();
    };
  }, [gl, file, repeat]);
  return texture;
}
