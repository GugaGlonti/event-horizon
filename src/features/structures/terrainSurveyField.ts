import { Vector3 } from '@/engine/math/linear';
import { surfaceDirection, tangentFrame } from '@/engine/planetary/coordinates';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { waterLevel } from '@/engine/planetary/inlandWater';
import { naturalTerrainHeight, terrainHeight } from '@/engine/planetary/terrain';
import { havenCity } from '@/engine/stations/haven';
import type { CelestialDefinition } from '@/engine/world/worldTypes';

// Grid samples span the shoulders as well as the buildings. In the tangent
// frame, the ground at a flat foundation is y=0, irrespective of planet radius.
export const divisions = 128;
export const threshold = 0.1;
export const stride = divisions + 1;
function field() {
  return {
    height: new Float32Array(stride * stride),
    water: new Float32Array(stride * stride),
    low: Infinity,
    high: -Infinity,
  };
}
export type Field = ReturnType<typeof field>;

export function sampleTerrain(body: CelestialDefinition, city: SettlementDefinition) {
  const quay = city.id === havenCity ? city.radius * 0.64 : undefined;
  const radius = city.radius * 1.35;
  const spacing = (2 * radius) / divisions;
  const up = surfaceDirection(city.latitude, city.longitude);
  const frame = tangentFrame(up);
  const direction = new Vector3();
  const base = body.radius + city.elevation;
  // Suppress only the artificially retained water when measuring pre-city
  // conditions. Oceans, lakes and rivers continue to use production queries.
  const unbuilt = { ...body, settlements: [] };
  const natural = field(),
    engineered = field();
  const delta = new Float32Array(stride * stride);
  let peak = 0,
    dryLand = 0,
    preserved = 0,
    cut = 0,
    fill = 0,
    cutVolume = 0,
    fillVolume = 0;
  for (let row = 0; row < stride; row++)
    for (let col = 0; col < stride; col++) {
      const i = row * stride + col;
      direction
        .set(col * spacing - radius, base, row * spacing - radius)
        .applyQuaternion(frame)
        .normalize();
      const cosine = up.dot(direction);
      const before = naturalTerrainHeight(body, direction);
      const after = terrainHeight(body, direction);
      const a = (body.radius + before) * cosine - base;
      const b = (body.radius + after) * cosine - base;
      natural.height[i] = a;
      engineered.height[i] = b;
      natural.low = Math.min(natural.low, a);
      natural.high = Math.max(natural.high, a);
      engineered.low = Math.min(engineered.low, b);
      engineered.high = Math.max(engineered.high, b);
      const naturalLevel = waterLevel(unbuilt, direction);
      natural.water[i] = (body.radius + naturalLevel) * cosine - base;
      // Haven's engineered water is drawn from its exact surveyed banks.
      engineered.water[i] =
        quay === undefined
          ? (body.radius + waterLevel(body, direction)) * cosine - base
          : (natural.water[i] ?? -Infinity);
      const dz = b - a;
      delta[i] = dz;
      peak = Math.max(peak, Math.abs(dz));
      // Trapezoidal quadrature in projected metres. Four adjacent cells
      // contribute to an interior sample, two along a side, one at a corner.
      const area =
        spacing *
        spacing *
        (col === 0 || col === divisions ? 0.5 : 1) *
        (row === 0 || row === divisions ? 0.5 : 1);
      if (before > naturalLevel) {
        dryLand += area;
        if (Math.abs(dz) <= threshold) preserved += area;
      }
      if (dz < -threshold) {
        cut += area;
        cutVolume -= area * dz;
      }
      if (dz > threshold) {
        fill += area;
        fillVolume += area * dz;
      }
    }
  return {
    natural,
    quay,
    datum: city.survey,
    engineered,
    delta,
    peak,
    spacing,
    radius,
    earthwork: {
      preserved,
      dryLand,
      extent: 2 * radius,
      cut,
      fill,
      cutVolume,
      fillVolume,
      graded: cut + fill,
      spacing,
      threshold,
    },
  };
}
export type SurveyGrid = ReturnType<typeof sampleTerrain>;
