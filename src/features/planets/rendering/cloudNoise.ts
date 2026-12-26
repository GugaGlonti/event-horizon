import { createContext, useEffect, useMemo } from 'react';
import { Data3DTexture, LinearFilter, RepeatWrapping, RGFormat } from 'three';
import { seededRandom } from '@/engine/planetary/seededRandom';
import { reserveVisualBytes } from './visualBudget';

const SIDE = 64;
export const CloudNoise = createContext<Data3DTexture | null>(null);

// The cloud volume and both ground-shadow paths share the same periodic lattice.
// Preserve R for terrain. G stores a smooth periodic union of rounded lobes.
// Splat a bounded neighbourhood per feature instead of searching 27 cells per voxel.
let lattice: Uint8Array<ArrayBuffer> | undefined;
export function cloudLattice() {
  if (lattice) return lattice;
  const data = new Uint8Array(SIDE ** 3 * 2);
  const random = seededRandom(37489);
  for (let i = 0; i < data.length; i += 2) data[i] = Math.floor(random() * 256);
  for (let i = 0; i < 512; i++) {
    const x = ((i % 8) + random()) * 8,
      y = ((Math.floor(i / 8) % 8) + random()) * 8,
      z = (Math.floor(i / 64) + random()) * 8;
    const r = 6 + random() * 2;
    for (let k = Math.floor(z - r); k <= z + r; k++)
      for (let j = Math.floor(y - r); j <= y + r; j++)
        for (let u = Math.floor(x - r); u <= x + r; u++) {
          const d = (u - x) ** 2 + (j - y) ** 2 + (k - z) ** 2;
          if (d >= r * r) continue;
          const at = 2 * ((k & 63) * 4096 + (j & 63) * 64 + (u & 63)) + 1;
          data[at] = Math.max(data[at] ?? 0, Math.round(255 * (1 - Math.sqrt(d) / r)));
        }
  }
  lattice = data;
  return data;
}
export function createCloudNoise() {
  const values = cloudLattice();
  const texture = new Data3DTexture(values, SIDE, SIDE, SIDE);
  texture.format = RGFormat;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.wrapR = texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

export function useSystemCloudNoise(enabled: boolean) {
  const texture = useMemo(() => (enabled ? createCloudNoise() : null), [enabled]);
  useEffect(() => {
    if (!texture) return;
    const release = reserveVisualBytes(SIDE ** 3 * 2);
    return () => {
      texture.dispose();
      release?.();
    };
  }, [texture]);
  return texture;
}

export const cloudNoise = /* glsl */ `
  uniform highp sampler3D uCloudNoise;
  float cloudNoiseAt(vec3 p) {
    vec3 f=fract(p);
    vec3 samplePoint=floor(p)+f*f*(3.-2.*f)+.5;
    return textureLod(uCloudNoise,samplePoint*(1./${SIDE}.),0.).r;
  }
`;
