import { Vector3 } from '@/engine/math/linear';
import { settlementPorts } from '@/engine/planetary/cities';
import { generateCityLayout } from '@/engine/planetary/cityLayout';
import { foundationSupport, roadSupport } from '@/engine/planetary/citySupports';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { waterLevel } from '@/engine/planetary/inlandWater';
import { naturalTerrainHeight, terrainHeight } from '@/engine/planetary/terrain';
import { havenBands } from '@/engine/planetary/urbanWater';
import type { CelestialDefinition } from '@/engine/world/worldTypes';

// Probe the production field directly. Neither the coarse survey grid nor the
// visible mesh resolves the narrowest ferry cuts.
export function formationProfiles(body: CelestialDefinition, city: SettlementDefinition) {
  const design = city.survey?.design;
  if (!design) return;
  const r = body.radius + city.elevation,
    pad = city.radius * 0.64;
  const rotation = tangentFrame(surfaceDirection(city.latitude, city.longitude));
  const p = new Vector3();
  function sample(x: number, z: number) {
    p.set(x, r, z);
    const cos = r / p.length();
    p.normalize().applyQuaternion(rotation);
    const natural = (body.radius + naturalTerrainHeight(body, p)) * cos - r;
    const ground = (body.radius + terrainHeight(body, p)) * cos - r;
    const water = (body.radius + waterLevel(body, p)) * cos - r;
    return { natural, ground, water: water > ground ? water : null };
  }
  const plan = generateCityLayout(city);
  let grade = 0,
    shaft = 0,
    gap = 0;
  let span = plan.roads[0];
  for (const [i, road] of plan.roads.entries()) {
    const support = roadSupport(city, road, i);
    if (support.clear > gap) {
      gap = support.clear;
      span = road;
    }
    for (const pier of support.piers) shaft = Math.max(shaft, pier.top - pier.bottom);
    grade = Math.max(grade, Math.abs(road.grade ?? 0));
  }
  for (const f of plan.foundations ?? [])
    for (const pier of foundationSupport(city, f).piers)
      shaft = Math.max(shaft, pier.top - pier.bottom);
  const line = (
    name: string,
    length: number,
    point: (t: number) => readonly [number, number, number | null],
  ) => {
    const values = Array.from({ length: 201 }, (_, i) => {
      const [x, z, deck] = point(i / 200);
      return { ...sample(x, z), deck };
    });
    const ys = values.flatMap(({ natural, ground, water, deck }) => [
      natural,
      ground,
      water ?? ground,
      deck ?? ground,
    ]);
    return {
      name,
      length,
      values,
      min: Math.floor(Math.min(...ys)) - 1,
      max: Math.ceil(Math.max(...ys)) + 1,
    };
  };
  const sections = [
    line('Apron · north to south', 860, (t) => [0, pad - 440 + t * 860, null]),
    line('Port · west to east', 1200, (t) => [1200 * t - 600, pad - 35, null]),
  ];
  if (span) {
    const {
      center: [x, y, z],
      size: [length, h],
      orientation: [, s, , c],
      grade = 0,
    } = span;
    sections.push(
      line('Road · highest midpoint', length + 100, (t) => {
        const u = (length + 100) * (t - 0.5);
        return [
          x + u * (1 - 2 * s * s),
          z - u * 2 * s * c,
          Math.abs(u) <= length / 2 ? y + h / 2 + grade * u : null,
        ];
      }),
    );
  }
  if (design.projects.some((work) => work.treatment === 'channel')) {
    const band = havenBands.at(-1) ?? [];
    sections.push(
      line('Outlet · east to ocean', 1300, (t) => {
        const x = 1300 * t;
        let z = 252;
        for (const [i, b] of band.entries()) {
          const a = band[i - 1];
          if (!a || x < a[0] || x > b[0]) continue;
          const u = (x - a[0]) / (b[0] - a[0]);
          z = ((a[1] + a[2]) * (1 - u) + (b[1] + b[2]) * u) / 2;
          break;
        }
        return [x, pad + z, null];
      }),
    );
  }
  const pads = settlementPorts(city).map(
    ({ position: [x, y, z] }) => Math.hypot(x, r + y, z) - body.radius,
  );
  return {
    design,
    pads,
    sea: body.ocean?.level,
    centre: sample(0, pad - 35),
    grade,
    shaft,
    sections,
  };
}
