import { describe, expect, it } from 'vitest';
import { Vector3 } from '@/engine/math/linear';
import { cityParkCover, cityParks } from '@/engine/planetary/cityParks';
import {
  bakeCoastalDepth,
  COASTAL_DEPTH_SIZE,
  COASTAL_DEPTH_SPAN,
  coastalDepthFrame,
  containsCoast,
} from '@/engine/planetary/coastalDepth';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { basinFloor, inlandLakes, waterLevel } from '@/engine/planetary/inlandWater';
import { planetaryRivers, riverAt } from '@/engine/planetary/rivers';
import { buildSceneryCell } from '@/engine/planetary/scenery';
import { sceneryCellAt } from '@/engine/planetary/sceneryCells';
import { describeSurface } from '@/engine/planetary/surfaceDescription';
import { surfaceHeight, terrainHeight } from '@/engine/planetary/terrain';
import { SYSTEMS } from '@/engine/world/systems';
import { riverRibbons } from '@/features/planets/rendering/riverMaterial';

const pelagos = SYSTEMS.flatMap(({ bodies }) => bodies).find(({ id }) => id === 'pelagos');
if (!pelagos) throw new Error('Pelagos fixture missing.');

describe('shared watershed', () => {
  it('bakes signed coastal depths from shared heights in independent worker strips', () => {
    const tile = sceneryCellAt(pelagos.radius, surfaceDirection(-0.02, 2.243), true);
    expect(containsCoast(pelagos, tile)).toBe(true);
    const ocean = pelagos.ocean;
    if (!ocean) throw new Error('Missing coastal datum.');
    const row = 56;
    const image = bakeCoastalDepth(pelagos, tile, row, 2);
    expect(image.subarray(COASTAL_DEPTH_SIZE * 2)).toEqual(
      bakeCoastalDepth(structuredClone(pelagos), tile, row + 1, 1),
    );
    const { center, east, north } = coastalDepthFrame(pelagos.radius, tile);
    const factor = COASTAL_DEPTH_SPAN / pelagos.radius;
    const col = 68;
    const sample = center
      .addScaledVector(east, ((col + 0.5) / COASTAL_DEPTH_SIZE - 0.5) * factor)
      .addScaledVector(north, ((row + 0.5) / COASTAL_DEPTH_SIZE - 0.5) * factor)
      .normalize();
    const encoded = (image[col * 2] ?? 0) * 256 + (image[col * 2 + 1] ?? 0);
    expect(
      Math.abs((encoded - 32768) / 8 - (ocean.level - terrainHeight(pelagos, sample))),
    ).toBeLessThan(0.063);
  });
  it('connects the lake outlet to the ocean on a descending grade across renderer and authority', () => {
    const river = planetaryRivers(pelagos)[0];
    const ribbon = riverRibbons(pelagos)[0];
    const twin = structuredClone(pelagos);
    if (!river || !ribbon) throw new Error('Silver Run fixture missing.');
    expect(river.knots.length).toBeGreaterThan(50);
    expect(river.knots.at(-1)?.level).toBeLessThan(pelagos.ocean?.level ?? 0);
    for (const [i, knot] of river.knots.entries()) {
      if (i < 4 || i > river.knots.length - 4) continue;
      const { direction, level, halfWidth } = knot;
      expect(level).toBeLessThanOrEqual(river.knots[i - 1]?.level ?? 0);
      expect(riverAt(twin, direction)).toEqual(riverAt(pelagos, direction));
      expect(terrainHeight(pelagos, direction)).toBeLessThan(level);
      const water = waterLevel(pelagos, direction);
      expect(surfaceHeight(pelagos, direction)).toBeCloseTo(water, 5);
      const item = new Vector3().fromArray(ribbon.position.subarray(i * 9 + 3, i * 9 + 6));
      expect((item.length() - 1) * pelagos.radius).toBeCloseTo(level + 0.16, 1);
      const bank = new Vector3().fromArray(ribbon.bank.subarray(i * 9 + 3, i * 9 + 6));
      expect(bank.dot(direction)).toBeCloseTo(0, 4);
      expect(bank.length()).toBeCloseTo(halfWidth, 4);
      const right = new Vector3()
        .fromArray(ribbon.position.subarray(i * 9 + 6, i * 9 + 9))
        .normalize();
      const projected = direction
        .clone()
        .addScaledVector(bank, 1 / pelagos.radius)
        .normalize();
      expect(projected.distanceTo(right) * pelagos.radius).toBeLessThan(0.02);
      const other = new Vector3()
        .set((halfWidth * 6) / pelagos.radius, 0, 0)
        .applyQuaternion(tangentFrame(direction))
        .add(direction)
        .normalize();
      expect(waterLevel(pelagos, other)).toBe(pelagos.ocean?.level);
    }
    expect(describeSurface(pelagos, river.knots[40]?.direction ?? new Vector3()).biome).toBe(
      'river',
    );
  });

  it('grades both banks into a dry woodland terrace and protects the lake above the lip', () => {
    const center = surfaceDirection(0.0105, 2.2393);
    const river = riverAt(pelagos, center);
    if (!river) throw new Error('Missing Alder Bend channel');
    const lake = inlandLakes(pelagos)[0];
    if (!lake) throw new Error('Missing Silverglass Tarn');
    const noRiver = { ...pelagos, rivers: [] };
    expect(terrainHeight(pelagos, lake.direction)).toBeCloseTo(
      terrainHeight(noRiver, lake.direction),
      5,
    );
    for (const side of [-1, 1]) {
      const point = (metres: number) =>
        surfaceDirection(0.0105, 2.2393 + (metres * side) / pelagos.radius);
      const near = point(100);
      expect(terrainHeight(pelagos, near)).toBeGreaterThan(river.level);
      expect(terrainHeight(pelagos, near) - river.level).toBeLessThan(12);
      expect(terrainHeight(pelagos, point(200))).toBeGreaterThan(terrainHeight(pelagos, near));
      expect(describeSurface(pelagos, point(200)).forest).toBeGreaterThan(0.1);
      expect(waterLevel(pelagos, near)).toBe(pelagos.ocean?.level);
    }
  });

  it('places bounded deterministic bank cover above the liquid surface only', () => {
    const cell = sceneryCellAt(
      pelagos.radius,
      surfaceDirection(0.0105, 2.2393 + 63 / pelagos.radius),
    );
    const plants = buildSceneryCell(pelagos, cell).filter((item) => item.id.includes('/bank-'));
    expect(plants.length).toBeGreaterThan(5);
    expect(plants.length).toBeLessThanOrEqual(80);
    expect(
      buildSceneryCell(structuredClone(pelagos), cell).filter((item) => item.id.includes('/bank-')),
    ).toEqual(plants);
    expect(
      buildSceneryCell(pelagos, cell, [], true).some((item) => item.id.includes('/bank-')),
    ).toBe(false);
    for (const plant of plants) {
      const root = new Vector3().fromArray(plant.position);
      const up = root.clone().normalize();
      const sample = riverAt(pelagos, up);
      if (!sample) throw new Error('Missing local river');
      expect(sample.distance).toBeGreaterThan(sample.halfWidth);
      expect(root.length() - pelagos.radius).toBeGreaterThan(waterLevel(pelagos, up));
    }
  });

  it('samples a scalloped, elongated lake shore and leaves the survey pad dry', () => {
    const lake = inlandLakes(pelagos)[0];
    const survey = pelagos.landingZones?.[0];
    if (!lake || !survey) throw new Error('Inland water fixture missing.');
    const { radius, level, depth } = lake.point.lake;
    expect(basinFloor(depth, 0, 0, lake.shorePhase)).toBe(-depth);
    const shoreline = new Vector3()
      .copy(lake.direction)
      .addScaledVector(lake.longAxis, (radius * 0.7) / pelagos.radius)
      .normalize();
    const crossShore = new Vector3()
      .copy(lake.direction)
      .addScaledVector(
        lake.shortAxis,
        (radius * 0.7) / pelagos.radius / lake.shortAxis.lengthSq() / (lake.point.lake.aspect ?? 1),
      )
      .normalize();
    expect(
      Math.abs(terrainHeight(pelagos, crossShore) - terrainHeight(pelagos, shoreline)),
    ).toBeGreaterThan(12);
    expect(waterLevel(pelagos, lake.direction)).toBe(level);
    const foundation = surfaceDirection(survey.latitude, survey.longitude);
    expect(waterLevel(pelagos, foundation)).toBeLessThan(survey.elevation);
    expect(terrainHeight(pelagos, foundation)).toBeCloseTo(survey.elevation, 6);
  });

  it('uses the same layout to admit bounded green pockets away from the Port Helios apron', () => {
    const city = pelagos.settlements?.find(({ id }) => id === 'pelagos-capital-0');
    if (!city) throw new Error('Capital fixture missing.');
    const parks = cityParks(city);
    expect(parks.length).toBeGreaterThan(4);
    expect(parks.length).toBeLessThanOrEqual(24);
    expect(cityParks(structuredClone(city))).toEqual(parks);
    const park = parks[0];
    if (!park) throw new Error('Park fixture missing.');
    const center = surfaceDirection(city.latitude, city.longitude);
    const frame = tangentFrame(center);
    const up = new Vector3(park.x, 0, park.z)
      .applyQuaternion(frame)
      .addScaledVector(center, pelagos.radius + city.elevation)
      .normalize();
    expect(cityParkCover(pelagos, up)).toBeGreaterThan(0.9);
    const apron = new Vector3(0, 0, city.radius * 0.64)
      .applyQuaternion(frame)
      .addScaledVector(center, pelagos.radius + city.elevation)
      .normalize();
    expect(cityParkCover(pelagos, apron)).toBe(0);
  });
});
