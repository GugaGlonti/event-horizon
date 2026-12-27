import { describe, expect, it } from 'vitest';
import { Vector3 } from '@/engine/math/linear';
import { GARDEN_STRIDE, gardenRows } from '@/engine/planetary/cityGardens';
import { type CityBuilding, generateCityLayout } from '@/engine/planetary/cityLayout';
import { cityPaving, PAVING_STRIDE } from '@/engine/planetary/cityPaving';
import type { Street } from '@/engine/planetary/cityPlan';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { gradeAt } from '@/engine/planetary/earthworks';
import { surveyHeight } from '@/engine/planetary/landSurvey';
import { terrainHeight } from '@/engine/planetary/terrain';
import { SYSTEMS } from '@/engine/world/systems';
import { cityFootprint } from '@/features/planets/rendering/CityFootprint';
import {
  cityLights,
  LIGHT_STRIDE,
  MAX_CITY_LIGHTS,
} from '@/features/planets/rendering/cityCircuits';
import {
  citySources,
  cityUniforms,
  populateGlow,
  updateGlow,
} from '@/features/planets/rendering/cityGlow';
import { cityInRange, occupiedDistricts } from '@/features/planets/rendering/districtResidency';

function required<T>(value: T | undefined): T {
  if (value === undefined) throw Error('Missing Port Helios');
  return value;
}
const system = required(SYSTEMS.find((s) => s.id === 'solara'));
const body = required(system.bodies.find((b) => b.id === 'pelagos'));
const port = required(body.settlements?.find((c) => c.name === 'Port Helios'));
// A measured 2% rising avenue, isolated from the landing approach.
const city = {
  ...port,
  survey: {
    version: 2 as const,
    design: required(port.survey).design,
    spacing: 100,
    radius: body.radius + port.elevation,
    sea: null,
    temperature: 283,
    moisture: 0.4,
    hazard: 0,
    development: 1,
    heights: Array.from({ length: 49 * 49 }, (_, index) => 120 + ((index % 49) - 24) * 20),
  },
};
const road: Street = {
  center: [600, 24.18, -600],
  grade: 0.02,
  district: 'research',
  orientation: [0, 0, 0, 1],
  size: [123, 0.24, 16],
};
const building: CityBuilding = {
  center: [615, 42, -676],
  size: [32, 30, 44],
  template: 'lowrise',
  use: 'housing',
  id: 'probe',
  blockId: 'rising',
  districtId: 'habitat',
  role: 'hull',
  variant: 0,
  landmark: false,
  orientation: [0, 0, 0, 1],
};
const layout = { buildings: [building], blocks: [], roads: [road] };

describe('surveyed city rendering', () => {
  it('shares measured tree roots and leaves the landing corridor and bridges open', () => {
    const avenue = {
      ...layout,
      roads: [road, { ...road, center: [0, 12.18, city.radius * 0.64] as const }],
    };
    const rows = gardenRows(city, avenue);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows).toEqual(gardenRows(structuredClone(city), avenue));
    for (let i = 0; i < rows.length; i += GARDEN_STRIDE) {
      const x = required(rows[i]),
        z = required(rows[i + 1]);
      expect(x).toBeGreaterThan(500);
      expect(Math.abs(z + 600)).toBeGreaterThan(road.size[2] / 2);
      const ground = surveyHeight(city, x, z);
      expect(rows[i + 5]).toBeCloseTo(gradeAt(city, x, z, ground) ?? ground, 3);
    }
    expect(gardenRows(city, { ...layout, roads: [{ ...road, bridge: true }] })).toHaveLength(0);
  });
  it('keeps roof and road lamps on their respective elevations', () => {
    const lamps = cityLights(city, layout);
    expect(lamps[1]).toBeCloseTo(58);
    expect(lamps.at(-2)).toBe(3);
    for (let i = lamps.length - 3 * LIGHT_STRIDE; i < lamps.length; i += LIGHT_STRIDE)
      expect(lamps[i + 1]).toBeCloseTo(29 + (required(lamps[i]) - 600) * 0.02, 4);
    const full = cityLights(city, {
      ...layout,
      roads: Array.from({ length: 2100 }, (_, i) => ({ ...road, center: [600, 24.18, -600 - i] })),
    });
    expect(full.length).toBeLessThanOrEqual(MAX_CITY_LIGHTS * LIGHT_STRIDE);
    expect(full.at(-3)).toBe(-2699);
  });
  it('projects only actual paving, sloped road edges and roof outlines', () => {
    const paving = cityPaving(city, []);
    const g = cityFootprint({ ...layout, paving, rows: new Float32Array() }, city);
    const positions = g.getAttribute('position'),
      base = paving.vertices.length / PAVING_STRIDE + 37 * 2;
    expect(g.getAttribute('aSite').getX(base - 1)).toBe(-1);
    expect(positions.count).toBe(base + 8);
    expect(g.getAttribute('aSite').getY(base)).toBe(3);
    expect(positions.getY(base + 1) - positions.getY(base)).toBeCloseTo(123 * 0.02, 4);
    expect(positions.getY(base + 4)).toBe(57);
    expect(g.index?.count).toBe(paving.indices.length + 12 + 36 * 6);
    g.dispose();
  });
  it('feeds directional light to matching terrain and sky uniforms, preserving dark gaps and outages', () => {
    const planet = { ...body, settlements: [city] };
    const sources = citySources({ ...system, bodies: [planet] });
    const source = required(sources.get(city));
    const sky = cityUniforms(planet, sources),
      terrain = cityUniforms(planet, sources);
    populateGlow(source, city, body.radius, layout);
    updateGlow(source, city, 1, 1);
    const lit = sky.uCityCells.value.filter((p) => p.w > 0);
    expect(lit.length).toBeGreaterThan(0);
    expect(lit.length).toBeLessThanOrEqual(2);
    expect(terrain.uCityCells.value).toContain(lit[0]);
    updateGlow(source, city, 1, 0);
    expect(sky.uCityCells.value.every((p) => p.w === 0)).toBe(true);
  });
  it('orders occupied blocks by distance to their three-dimensional fronts', () => {
    const buildings = [
      building,
      { ...building, blockId: 'high', center: [615, 330, -676] as const },
    ];
    expect(occupiedDistricts({ buildings }, { x: 615, y: 332, z: -676 })).toEqual([
      'high',
      'rising',
    ]);
  });
});

it('releases the hidden neighbouring port when the ocean occludes its skyline', () => {
  expect(cityInRange(city, body, 58733, body.radius + 550, true)).toBe(false);
  expect(cityInRange(city, body, 58733, body.radius + 13000, false)).toBe(true);
  expect(cityInRange(city, body, 116000, body.radius + 116000, true)).toBe(false);
});

it('plants surveyed avenues on the same curved surface as the pilot', () => {
  const world = new Vector3();
  for (const city of body.settlements ?? []) {
    if (!city.survey) continue;
    const frame = tangentFrame(surfaceDirection(city.latitude, city.longitude));
    const rows = gardenRows(city, generateCityLayout(city), body);
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThanOrEqual(640 * GARDEN_STRIDE);
    let error = 0;
    for (let i = 0; i < rows.length; i += GARDEN_STRIDE) {
      const x = required(rows[i]),
        z = required(rows[i + 1]),
        y = required(rows[i + 5]);
      world.set(x, body.radius + city.elevation + y, z).applyQuaternion(frame);
      const measured = world.length() - body.radius;
      error = Math.max(error, Math.abs(measured - terrainHeight(body, world.normalize())));
    }
    expect(error, city.name).toBeLessThan(0.01);
  }
});
