import { Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { expect, it } from 'vitest';
import { coralGardens, pens } from '@/engine/planetary/havenStreet';
import {
  havenBankDistance,
  havenBanks,
  havenSurface,
  urbanWater,
} from '@/engine/planetary/urbanWater';
import { havenCity } from '@/engine/stations/haven';
import { SYSTEMS } from '@/engine/world/systems';
import { drawHavenWater } from '@/features/planets/rendering/havenWater';
import { UrbanKit } from '@/features/planets/rendering/urbanKit';

function port() {
  const city = SYSTEMS.flatMap((s) => s.bodies.flatMap((b) => b.settlements ?? [])).find(
    (c) => c.id === havenCity,
  );
  if (!city) throw Error('Missing Haven Quay');
  return city;
}

it('keeps the visible water and setback on opposite sides of every Haven retaining wall', () => {
  const city = port(),
    pad = city.radius * 0.64;
  const kit = new UrbanKit();
  drawHavenWater(kit, pad, false, city.survey);
  const geometries = kit.build(),
    material = new MeshBasicMaterial();
  try {
    const surface = geometries.find((g) => g.userData.urbanMaterial === 3);
    if (!surface) throw Error('Missing water surface');
    const water = new Mesh(surface, material);
    const ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
    for (const [x, z, u, v] of havenBanks) {
      const d = Math.hypot(u - x, v - z);
      for (const inset of [-0.04, 0.04]) {
        const a = (x + u) * 0.5 + ((z - v) * inset) / d,
          b = pad + (z + v) * 0.5 + ((u - x) * inset) / d;
        expect(urbanWater(city, a, b)).toBe(inset > 0);
        expect(havenBankDistance(city, a, b)).toBeCloseTo(-inset, 6);
        ray.ray.origin.set(a, 1, b);
        const hit = ray.intersectObject(water)[0];
        if (inset > 0) {
          if (!hit) throw Error('Missing water');
          expect(Math.abs(hit.point.y - havenSurface(city.survey, a, b))).toBeLessThan(0.035);
        } else expect(hit).toBeUndefined();
      }
    }
  } finally {
    for (const g of geometries) g.dispose();
    material.dispose();
  }
});

it('keeps passage seams open, including both branches of the quay', () => {
  const city = port(),
    pad = city.radius * 0.64;
  for (const [x, z] of [
    [-184, 142],
    [-184, 191],
    [-162.6, 198],
  ] as const) {
    expect(havenBankDistance(city, x, pad + z)).toBeLessThan(-18);
  }
  expect(havenBankDistance(city, -184, pad + 166)).toBeCloseTo(0);
  expect(havenBankDistance(city, -187, pad + 166)).toBeCloseTo(3);
  for (const [x, z, r = 15.5] of [...coralGardens, ...pens]) {
    expect(havenBankDistance(city, x, pad + z)).toBeLessThan(-r - 3);
  }
  expect(havenBankDistance({ ...city, id: 'elsewhere' }, -184, pad + 191)).toBe(Infinity);
});

it('matches exhaustive metre setbacks across and beyond the city', () => {
  const city = port(),
    pad = city.radius * 0.64;
  for (let i = 0; i < 257; i++) {
    const x = ((i * 436) % 2161) - 1080,
      z = ((i * 389) % 1597) - 1020;
    let distance = Infinity;
    for (const [a, b, u, v] of havenBanks) {
      const dx = u - a,
        dz = v - b;
      const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / (dx * dx + dz * dz)));
      distance = Math.min(distance, Math.hypot(x - a - dx * t, z - b - dz * t));
    }
    expect(havenBankDistance(city, x, pad + z)).toBeCloseTo(
      urbanWater(city, x, pad + z) ? -distance : distance,
      6,
    );
  }
});
