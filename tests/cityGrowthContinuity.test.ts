import { describe, expect, it } from 'vitest';
import { type CityBuilding, generateCityLayout } from '@/engine/planetary/cityLayout';
import { initialCityState, readCityState } from '@/engine/planetary/cityState';
import { defaultGrowth } from '@/engine/planetary/urbanGrowth';
import { SYSTEMS } from '@/engine/world/systems';

const cities = SYSTEMS.flatMap((s) => s.bodies.flatMap((b) => b.settlements ?? [])).filter(
  (city) => city.survey,
);

function address({ id, use, template, blockId, districtId }: CityBuilding) {
  return [id, { use, template, blockId, districtId }] as const;
}

// Project each pair on both buildings' local axes. Centre-point traces miss
// clipped corners, notably on rotated waterfront lots alongside new streets.
function footprint({ id, center, size, orientation }: CityBuilding) {
  const yaw = orientation ? 2 * Math.atan2(orientation[1], orientation[3]) : 0;
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);
  return {
    id,
    center,
    axes: [
      [c, -s],
      [s, c],
    ] as const,
    radius(x: number, z: number) {
      return (Math.abs(x * c - z * s) * size[0] + Math.abs(x * s + z * c) * size[2]) / 2;
    },
  };
}

describe.each(cities)('$name growth', (city) => {
  it('retains the original damage keys and uses, including after staged construction', () => {
    const { survey: _survey, ...legacy } = city;
    const original = generateCityLayout(legacy);
    const current = generateCityLayout(city);
    const saved = {
      ...initialCityState(original),
      damage: Object.fromEntries(original.buildings.map((b) => [b.id, 5])),
    };
    expect(readCityState(current, saved)).toEqual(saved);
    expect(new Map(current.buildings.map(address))).toEqual(
      new Map(original.buildings.map(address)),
    );
    let earlier: CityBuilding[] = [];
    for (const stage of [1, 2, 3, 4] as const) {
      const { buildings } = generateCityLayout({ ...city, growth: { ...defaultGrowth, stage } });
      const byId = new Map(buildings.map((b) => [b.id, b]));
      expect(earlier.map((b) => byId.get(b.id))).toEqual(earlier);
      earlier = buildings;
    }
    expect(earlier).toEqual(current.buildings);
  });

  it.each(['local', 'grid', 'branching'] as const)(
    'keeps %s plots clear in each direction',
    (pattern) => {
      for (const direction of ['balanced', 'east', 'west', 'north', 'south'] as const) {
        const growth = { ...defaultGrowth, pattern, direction };
        const lots = generateCityLayout({ ...city, growth }).buildings.map(footprint);
        const conflicts: string[] = [];
        for (const [i, a] of lots.entries()) {
          for (const b of lots.slice(i + 1)) {
            const dx = a.center[0] - b.center[0];
            const dz = a.center[2] - b.center[2];
            if (
              [...a.axes, ...b.axes].every(
                ([x, z]) => Math.abs(dx * x + dz * z) < a.radius(x, z) + b.radius(x, z) - 1e-6,
              )
            )
              conflicts.push(`${a.id} / ${b.id}`);
          }
        }
        expect(conflicts, direction).toEqual([]);
      }
    },
  );
});
