import type { CityLayout } from '@/engine/planetary/cityLayout';
import { hasMarina, MARINA, planRadius } from '@/engine/planetary/cityPlan';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { seededRandom } from '@/engine/planetary/seededRandom';
import { urbanWater } from './urbanWater';

export const GARDEN_STRIDE = 5;
// Avenue trees shared by street rendering and walking collision. Keep these out of the surveyed landing spine.
// Grouped crowns read as continuous landscaping before scenery cells stream.
export function gardenRows(
  city: SettlementDefinition,
  layout: Pick<CityLayout, 'blocks' | 'buildings'>,
) {
  const values: number[] = [];
  if (city.kind === 'outpost') return new Float32Array();
  const random = seededRandom(city.seed ^ 4091);
  function plant(a: number, r: number, size: number, tint: number) {
    const x = r * Math.cos(a),
      z = r * Math.sin(a);
    if (urbanWater(city, x, z) || (city.id === 'pelagos-regional-2' && Math.abs(z) < 32)) return;
    if (z > 0.29 * city.radius && Math.abs(x) < 308) return;
    if (
      layout.buildings.some(
        ({ center, size: [w, , d] }) =>
          (x - center[0]) ** 2 + (z - center[2]) ** 2 < (0.5 * Math.hypot(w, d) + size * 0.46) ** 2,
      )
    )
      return;
    if (values.length < GARDEN_STRIDE * 640) values.push(x, z, size, random() * 6.28, tint);
  }
  if (hasMarina(city) || city.id === 'pelagos-regional-2') {
    const haven = !hasMarina(city);
    const avenue = seededRandom(city.seed ^ 571);
    const row = (x: number, z: number, dx: number, dz: number, count: number) => {
      for (let i = 0; i < count; i++) {
        const a = x + i * dx + avenue() * 3,
          b = city.radius * 0.64 + z + i * dz + avenue() * 3;
        if (
          layout.buildings.some(
            ({ center, size }) =>
              Math.hypot(a - center[0], b - center[2]) < 0.52 * Math.hypot(size[0], size[2]) + 5,
          )
        )
          continue;
        if (!urbanWater(city, a, b))
          values.push(a, b, 10 + avenue() * 10, avenue() * 6.28, i % 4 === 0 ? 4 : i % 3);
      }
    };
    if (haven) {
      row(-194, -241, 0, 11, 30);
      row(-289, -225, 0, 10, 31);
      row(-129, -151, 12, 0, 23);
      row(152, -123, 0, 13, 14);
    } else {
      for (const side of [-1, 1]) {
        for (const lane of [68, 104, 144]) row(side * lane, -803, 0, 17, 36);
      }
    }
  }
  if (hasMarina(city)) {
    for (const edge of [MARINA.inner - 0.009, MARINA.outer + 0.009]) {
      const r = city.radius * edge;
      for (let i = 0; i < 70; i++) {
        const a = MARINA.start + ((i + 0.5) * (MARINA.end - MARINA.start)) / 70;
        plant(a, r, 16 + random() * 11, i % 18 < 5 ? 4 : Math.floor(random() * 4));
      }
    }
  }
  for (const block of layout.blocks) {
    const { garden, start, end, inner, outer, districtId } = block;
    if (districtId === 'industry' || districtId === 'spaceport') continue;
    const count = garden ? 22 : 4;
    for (let i = 0; i < count; i++) {
      const a = start + (0.09 + 0.82 * (garden ? random() : i / count)) * (end - start);
      const lo = planRadius(city, inner, a),
        hi = planRadius(city, outer, a);
      const r = garden ? lo + (0.11 + 0.78 * random()) * (hi - lo) : hi - 27;
      plant(a, r, (garden ? 20 : 14) + random() * 12, Math.floor(random() * 4));
    }
  }
  return new Float32Array(values);
}
