/** Shared spherical-domain value noise. Integer hashing is identical in browser workers and Node. */
export const smooth = (t: number) => t * t * (3 - 2 * t);
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export function range(a: number, b: number, v: number) {
  return smooth(clamp01((v - a) / (b - a)));
}
function hash(x: number, y: number, z: number, seed: number) {
  let value = Math.imul(x ^ seed, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1442695041);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
}
export function surfaceNoise(x: number, y: number, z: number, seed: number) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z);
  const tx = smooth(x - ix),
    ty = smooth(y - iy),
    tz = smooth(z - iz);
  const x00 = hash(ix, iy, iz, seed) * (1 - tx) + hash(ix + 1, iy, iz, seed) * tx;
  const x10 = hash(ix, iy + 1, iz, seed) * (1 - tx) + hash(ix + 1, iy + 1, iz, seed) * tx;
  const x01 = hash(ix, iy, iz + 1, seed) * (1 - tx) + hash(ix + 1, iy, iz + 1, seed) * tx;
  const x11 = hash(ix, iy + 1, iz + 1, seed) * (1 - tx) + hash(ix + 1, iy + 1, iz + 1, seed) * tx;
  return (x00 * (1 - ty) + x10 * ty) * (1 - tz) + (x01 * (1 - ty) + x11 * ty) * tz;
}
export const SURFACE_GENERATION_REVISION = 11;
