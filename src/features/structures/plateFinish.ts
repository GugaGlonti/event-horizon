import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';

// Deterministic tile shared by all finishes. One fetch supplies fine stipple,
// directional brush marks and the softer variation in the rolled plates.
export function plateFinish() {
  const size = 256;
  const bytes = new Uint8Array(size * size * 4);
  let seed = 34176;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed >>> 24;
  }
  for (let i = 0; i < bytes.length; i += 4) {
    bytes[i] = noise();
    bytes[i + 3] = 255;
  }
  function value(x: number, y: number) {
    return bytes[4 * ((x & 255) + size * (y & 255))] ?? 0;
  }
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let streak = 0,
        patch = 0;
      for (let i = -5; i <= 5; i++) {
        streak += value(x + i, y);
        patch += value(x + (i % 3), y + Math.floor(i / 3));
      }
      const offset = (y * size + x) * 4;
      bytes[offset + 1] = Math.min(255, Math.max(0, 128 + 2.6 * (streak / 11 - 128)));
      bytes[offset + 2] = Math.min(255, Math.max(0, 128 + 2.8 * (patch / 11 - 128)));
    }
  const map = new DataTexture(bytes, size, size);
  map.wrapS = map.wrapT = RepeatWrapping;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
