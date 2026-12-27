import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from '@/engine/math/linear';
import { generateCityLayout } from '@/engine/planetary/cityLayout';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import { gradeAt } from '@/engine/planetary/earthworks';
import { planElevation } from '@/engine/planetary/elevationPlan';
import { waterLevel } from '@/engine/planetary/inlandWater';
import { naturalTerrainHeight, terrainHeight } from '@/engine/planetary/terrain';
import { havenBands } from '@/engine/planetary/urbanWater';
import { SYSTEMS } from '@/engine/world/systems';
import { formationProfiles } from '@/features/structures/formationProfiles';

const sites = SYSTEMS.flatMap((system) =>
  system.bodies.flatMap((body) =>
    (body.settlements ?? []).flatMap((city) => (city.survey ? [{ city, body, system }] : [])),
  ),
);
describe.each(sites)('$city.name surveyed formation', ({ city, body, system }) => {
  const up = surfaceDirection(city.latitude, city.longitude);
  const frame = tangentFrame(up);
  const r = body.radius + city.elevation;
  const dir = new Vector3();
  const at = (x: number, z: number) => {
    dir.set(x, r, z).normalize().applyQuaternion(frame);
    const cos = dir.dot(up);
    const h = terrainHeight(body, dir),
      w = waterLevel(body, dir);
    return {
      ground: (body.radius + h) * cos - r,
      water: (body.radius + w) * cos - r,
      depth: w - h,
    };
  };
  const layout = generateCityLayout(city);
  it('chooses the lowest feasible cost, independently of prior engineering and serialization', () => {
    const plan = planElevation(
      { ...body, settlements: [] },
      { ...city, elevation: city.elevation + 241 },
      naturalTerrainHeight,
    );
    expect(plan).toEqual(city.survey?.design);
    expect(JSON.parse(JSON.stringify(plan))).toEqual(plan);
    const valid = plan.candidates.filter((c) => !c.rejection).sort((a, b) => a.score - b.score);
    expect(valid[0]?.elevation).toBe(city.elevation);
    expect(valid.length).toBeGreaterThan(1);
    expect(valid.every((c) => c.clearance >= 10 && c.peak <= 90)).toBe(true);
    expect(at(0, city.radius * 0.64 - 35).ground).toBeCloseTo(-0.12, 4);
    expect(gradeAt(city, city.radius * 1.6, 0, 500)).toBeUndefined();
  });
  it('keeps touchdown and both shoulders of every 380 m glide above the rebuilt surface', () => {
    const station = system.stations?.find((s) => s.id === `${city.id}-spaceport`);
    if (!station) throw Error('Missing port');
    expect(station.surfaceAnchor?.elevation).toBe(city.elevation);
    expect(station.boxes.length).toBeLessThanOrEqual(512);
    const profiles = formationProfiles(body, city);
    expect(profiles?.pads).toHaveLength(station.ports.length);
    for (const [i, p] of station.ports.entries()) {
      const [x, y, z] = p.position;
      expect(profiles?.pads[i]).toBeCloseTo(Math.hypot(x, r + y, z) - body.radius, 6);
      let min = Infinity;
      for (let j = 0; j <= 380; j++)
        for (const side of [-12, 0, 12]) {
          const t = j / 380;
          const h = at(x + side + (p.approach[0] - x) * t, z + (p.approach[2] - z) * t);
          min = Math.min(min, y + (p.approach[1] - y) * t - Math.max(h.ground, h.water));
        }
      expect(min, p.id).toBeGreaterThan(7.9);
    }
  });
  it('checks both kerbs, junctions and centreline and retains only low crossings', () => {
    let gap = 0,
      burial = 0,
      step = 0;
    for (const road of layout.roads) {
      const {
        center: [x, y, z],
        size: [length, h, w],
        grade = 0,
        orientation: [, s, , c],
      } = road;
      const dx = 1 - 2 * s * s,
        dz = -2 * s * c;
      for (const side of [-w / 2, 0, w / 2]) {
        for (let j = 0; j <= Math.ceil(length); j++) {
          const d = length * (j / Math.ceil(length) - 0.5);
          const u = x + d * dx - side * dz,
            v = z + d * dz + side * dx;
          const { ground, water } = at(u, v);
          const clearance = y + h / 2 + grade * d - Math.max(ground, water);
          gap = Math.max(gap, clearance);
          burial = Math.max(burial, -clearance);
          step = Math.max(step, Math.abs(ground - at(u + 0.001 * dx, v + 0.001 * dz).ground));
        }
      }
    }
    expect(burial).toBeLessThan(0.05);
    expect(gap).toBeLessThan(city.id === 'rime-regional-0' ? 34 : 7);
    expect(step).toBeLessThan(0.1);
  });
  it('retains a dry foundation under rotated buildings', () => {
    let exposure = 0,
      burial = 0,
      water = -Infinity;
    for (const b of layout.buildings) {
      const [x, y, z] = b.center,
        [w, h, d] = b.size;
      const q = new Quaternion().fromArray(b.orientation ?? [0, 0, 0, 1]);
      for (const a of [-0.5, -0.25, 0, 0.25, 0.5])
        for (const v of [-0.5, -0.25, 0, 0.25, 0.5]) {
          const corner = new Vector3(a * w, 0, v * d).applyQuaternion(q);
          const land = at(x + corner.x, z + corner.z);
          exposure = Math.max(exposure, y - h / 2 - land.ground);
          burial = Math.max(burial, land.ground - y + h / 2);
          water = Math.max(water, land.depth);
        }
    }
    expect(exposure).toBeLessThan(2);
    expect(burial).toBeLessThan(0.001);
    expect(water).toBeLessThan(0);
  });
  it('keeps inland streets out of deep two-sided cuttings', () => {
    // A low longitudinal grade says nothing about the height of the banks.
    // Compare both sides at the same chainage so a contour road can turn.
    for (const [i, road] of layout.roads.entries()) {
      const {
        center: [x, y, z],
        size: [length, , width],
        orientation: [, s, , c],
        grade = 0,
      } = road;
      const dx = 1 - 2 * s * s,
        dz = -2 * s * c;
      const count = Math.ceil(length / 4);
      let highest = 0,
        paired = 0;
      for (let j = 0; j <= count; j++) {
        const along = length * (j / count - 0.5);
        const level = y - 0.18 + grade * along;
        let left = 0,
          right = 0;
        for (let offset = 0; offset < 36; offset += 2) {
          const across = width / 2 + offset;
          const u = x + dx * along,
            v = z + dz * along;
          left = Math.max(left, at(u - dz * across, v + dx * across).ground - level);
          right = Math.max(right, at(u + dz * across, v - dx * across).ground - level);
        }
        highest = Math.max(highest, left, right);
        paired = Math.max(paired, Math.min(left, right));
      }
      expect(highest, `bank on road ${i}`).toBeLessThan(15);
      expect(paired, `cutting on road ${i}`).toBeLessThan(city.id === 'rime-regional-0' ? 4 : 8);
    }
  });
  if (city.id === 'pelagos-regional-2') {
    it('provides a continuous 30 m clear channel through the outlet to natural ocean', () => {
      const band = havenBands.at(-1);
      if (!band) throw Error('Missing harbour');
      let previous = 0,
        minDepth = Infinity,
        change = 0;
      for (let x = 0; x <= 1420; x++) {
        let z = city.radius * 0.64 + 252;
        for (const [i, b] of band.entries()) {
          const a = band[i - 1];
          if (!a || x < a[0] || x > b[0]) continue;
          const t = (x - a[0]) / (b[0] - a[0]);
          z = city.radius * 0.64 + ((a[1] + a[2]) * (1 - t) + (b[1] + b[2]) * t) / 2;
          break;
        }
        for (const offset of [-15, 15, 0]) {
          minDepth = Math.min(minDepth, at(x, z + offset).depth);
        }
        const level = waterLevel(body, dir);
        if (x > 0) change = Math.max(change, Math.abs(level - previous));
        previous = level;
      }
      expect(previous).toBe(body.ocean?.level);
      expect(naturalTerrainHeight(body, dir)).toBeLessThan(previous - 3);
      expect(terrainHeight(body, dir)).toBe(naturalTerrainHeight(body, dir));
      expect(minDepth).toBeGreaterThan(2.99);
      expect(change).toBeLessThan(0.01);
    });
  }
});

it('opens Haven to the east and keeps the old rim out of the arrivals district', () => {
  const site = sites.find(({ city }) => city.id === 'pelagos-regional-2');
  if (!site) throw Error('Missing Haven');
  const { body, city } = site;
  const up = surfaceDirection(city.latitude, city.longitude);
  const frame = tangentFrame(up);
  const r = body.radius + city.elevation;
  const ray = new Vector3();
  // Check ground between the roads as well as directly under them. Individual
  // level cuts used to leave a 50 m wall behind the conservatory.
  let highest = -Infinity;
  for (let x = -260; x <= 240; x += 4)
    for (let z = 420; z <= 810; z += 4) {
      ray.set(x, r, z).normalize().applyQuaternion(frame);
      highest = Math.max(highest, (body.radius + terrainHeight(body, ray)) * ray.dot(up) - r);
    }
  expect(highest).toBeLessThan(12);
  // A boat-width centreline alone would also pass in a narrow trench.
  // Keep the entire 300 m wide reach open across the outer sound.
  let depth = Infinity;
  for (let x = 410; x <= 1020; x += 5)
    for (let south = 90; south <= 390; south += 5) {
      ray
        .set(x, r, city.radius * 0.64 + south)
        .normalize()
        .applyQuaternion(frame);
      depth = Math.min(depth, waterLevel(body, ray) - terrainHeight(body, ray));
    }
  expect(depth).toBeGreaterThan(2.99);
});
