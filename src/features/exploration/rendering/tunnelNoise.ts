import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three';
import { seededRandom } from '@/engine/planetary/seededRandom';

const side = 256;
let packed: Uint8Array<ArrayBuffer> | undefined;

// Bake once per page. Four independent periodic fields let the wall advect, shear and
// break into fine filaments without evaluating procedural noise for every ray every frame.
function bakeFlow() {
  const data = new Uint8Array(side * side * 4);
  const random = seededRandom(43179);
  const grid = new Float32Array(side * side);
  const field = new Float32Array(side * side);
  for (let channel = 0; channel < 4; channel++) {
    field.fill(0);
    let amplitude = 1;
    let weight = 0;
    for (let count = 4; count <= 128; count *= 2) {
      for (let i = 0; i < count * count; i++) grid[i] = random();
      const mask = count - 1;
      for (let y = 0; y < side; y++) {
        const v = (y * count) / side;
        const row = Math.floor(v);
        const a = row * count;
        const b = ((row + 1) & mask) * count;
        const fy = v - row;
        const sy = fy * fy * (3 - 2 * fy);
        for (let x = 0; x < side; x++) {
          const u = (x * count) / side;
          const i = Math.floor(u);
          const j = (i + 1) & mask;
          const fx = u - i;
          const sx = fx * fx * (3 - 2 * fx);
          const low = (grid[a + i] ?? 0) * (1 - sx) + (grid[a + j] ?? 0) * sx;
          const high = (grid[b + i] ?? 0) * (1 - sx) + (grid[b + j] ?? 0) * sx;
          const index = y * side + x;
          field[index] = (field[index] ?? 0) + amplitude * (low + (high - low) * sy);
        }
      }
      weight += amplitude;
      amplitude *= channel === 3 ? 0.79 : 0.55;
    }
    for (let i = 0; i < field.length; i++) {
      data[4 * i + channel] = Math.max(
        0,
        Math.min(255, 128 + 350 * ((field[i] ?? 0) / weight - 0.5)),
      );
    }
  }
  return data;
}

export function tunnelNoise() {
  packed ??= bakeFlow();
  const texture = new DataTexture(packed, side, side);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
