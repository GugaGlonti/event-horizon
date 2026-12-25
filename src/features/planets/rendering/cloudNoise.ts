import { createContext, useEffect, useMemo } from 'react';
import { Data3DTexture, LinearFilter, RedFormat, RepeatWrapping } from 'three';
import { seededRandom } from '@/engine/planetary/seededRandom';
import { reserveVisualBytes } from './visualBudget';

const SIDE = 64;
export const CloudNoise = createContext<Data3DTexture | null>(null);

// The cloud volume and both ground-shadow paths share the same periodic lattice.
// One R8 trilinear fetch replaces eight scalar corner hashes per octave.
export function createCloudNoise() {
  const values = new Uint8Array(SIDE ** 3);
  const random = seededRandom(37489);
  for (let i = 0; i < values.length; i++) values[i] = Math.floor(random() * 256);
  const texture = new Data3DTexture(values, SIDE, SIDE, SIDE);
  texture.format = RedFormat;
  texture.minFilter = texture.magFilter = LinearFilter;
  texture.wrapR = texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

export function useSystemCloudNoise(enabled: boolean) {
  const texture = useMemo(() => (enabled ? createCloudNoise() : null), [enabled]);
  useEffect(() => {
    if (!texture) return;
    const release = reserveVisualBytes(SIDE ** 3);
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
