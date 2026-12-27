import { type CityBlock, planRadius } from '@/engine/planetary/cityPlan';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { havenCity } from '@/engine/stations/haven';

export const PAVING_STRIDE = 10;
export function approachPaving(city: SettlementDefinition) {
  if (city.id === havenCity)
    return { halfWidth: 133, halfLength: 216, height: 0.34, centerZ: city.radius * 0.64 };
  return city.kind === 'capital'
    ? { halfWidth: 183, halfLength: city.radius * 0.18, height: 0.34, centerZ: city.radius * 0.64 }
    : null;
}

const paving: Record<string, number[]> = {
  civic: [0.32, 0.39, 0.43],
  industry: [0.28, 0.19, 0.12],
  research: [0.18, 0.31, 0.32],
  spaceport: [0.136, 0.19, 0.24],
  habitat: [0.17, 0.23, 0.184],
};

// Curved trapezoidal lots. The shader receives distances along and across each
// plot in metres, so painted footpaths follow bends without a texture atlas.
export function cityPaving(city: SettlementDefinition, blocks: readonly CityBlock[]) {
  const segments = 6;
  const stride = PAVING_STRIDE;
  const apron = approachPaving(city);
  const vertices = new Float32Array(
    (blocks.length * (segments + 1) * 2 + (apron ? 4 : 0)) * stride,
  );
  const indices = new Uint16Array(blocks.length * segments * 6 + (apron ? 6 : 0));
  let cursor = 0,
    offset = 0;
  blocks.forEach(({ inner, outer, start, end, districtId, garden }, index) => {
    const tint = garden ? [0.046, 0.18, 0.081] : (paving[districtId] ?? [0.2, 0.2, 0.2]);
    const inset = city.kind === 'outpost' ? 3 : city.kind === 'capital' ? 10 : 6;
    const insetAngle = inset / (city.radius * (inner + outer) * 0.5);
    const arc = end - start - 2 * insetAngle;
    const exposure = 0.78 + 0.06 * (index % 5);
    for (let i = 0; i <= segments; i++) {
      const t = i / segments,
        angle = start + insetAngle + t * arc;
      const lo = planRadius(city, inner, angle) + inset,
        hi = planRadius(city, outer, angle) - inset;
      const base = cursor / stride;
      for (const radius of [lo, hi]) {
        vertices.set(
          [
            radius * Math.cos(angle),
            0.085,
            radius * Math.sin(angle),
            (t - 0.5) * arc * radius,
            radius - (hi + lo) / 2,
            arc * radius,
            hi - lo,
            ...tint.map((c) => c * exposure),
          ],
          cursor,
        );
        cursor += stride;
      }
      if (i < segments) {
        indices.set([base, base + 2, base + 1, base + 1, base + 2, base + 3], offset);
        offset += 6;
      }
    }
  });
  // One unbroken pad approach above the curved streets. A negative lot span
  // selects runway paint within the same draw. A negative length marks the two-pad layout.
  if (apron) {
    const base = cursor / stride;
    const { halfLength, halfWidth, height, centerZ } = apron;
    for (const z of [-halfLength, halfLength]) {
      for (const x of [-halfWidth, halfWidth]) {
        vertices.set(
          [
            x,
            height,
            centerZ + z,
            x,
            z,
            -2 * halfWidth,
            (city.id === havenCity ? -2 : 2) * halfLength,
            1,
            1,
            1,
          ],
          cursor,
        );
        cursor += stride;
      }
    }
    indices.set([base, base + 2, base + 1, base + 1, base + 2, base + 3], offset);
  }
  return { vertices, indices };
}
