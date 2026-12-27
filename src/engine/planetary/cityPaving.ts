import { type CityBlock, planRadius } from '@/engine/planetary/cityPlan';
import type { SettlementDefinition } from '@/engine/planetary/environmentTypes';
import { havenCity } from '@/engine/stations/haven';
import { generateCityLayout } from './cityLayout';
import type { Foundation } from './urbanGrowth';

export const PAVING_STRIDE = 10;
export function approachPaving(city: SettlementDefinition, foundations?: readonly Foundation[]) {
  if (city.survey && (city.id === havenCity || city.kind === 'capital')) {
    const port = (foundations ?? generateCityLayout(city).foundations)?.find(
      (f) => f.kind === 'port',
    );
    if (!port) return null;
    // The upper slab ends at the edge of the continuous port foundation.
    return {
      halfWidth: Math.min(city.id === havenCity ? 133 : 183, port.width * 0.5),
      halfLength: port.depth * 0.5,
      height: port.center[1] + 0.34,
      centerZ: port.center[2],
    };
  }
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

type Point = [number, number];
type Polygon = Point[];

// Partition a convex polygon by the four edges of an earlier foundation.
// Keep the outside pieces, discard only the area inside all four edges.
function subtract(poly: Polygon, f: Foundation): Polygon[] {
  const [x, , z] = f.center,
    c = Math.cos(f.yaw),
    s = Math.sin(f.yaw);
  const result: Polygon[] = [];
  let rest = poly;
  for (const [a, b, half] of [
    [c, -s, f.width / 2],
    [-c, s, f.width / 2],
    [s, c, f.depth / 2],
    [-s, -c, f.depth / 2],
  ] as const) {
    const dist = ([u, v]: Point) => a * (u - x) + b * (v - z) - half;
    if (rest.every((p) => dist(p) >= -1e-6)) return [poly];
    const inside: Polygon = [],
      outside: Polygon = [];
    let prev = rest.at(-1);
    if (!prev) break;
    let d = dist(prev);
    for (const pt of rest) {
      const next = dist(pt);
      if ((d < 0 && next > 0) || (d > 0 && next < 0)) {
        const t = d / (d - next);
        const cut: Point = [prev[0] + t * (pt[0] - prev[0]), prev[1] + t * (pt[1] - prev[1])];
        outside.push(cut);
        inside.push(cut);
      }
      if (next <= 0) inside.push(pt);
      if (next >= 0) outside.push(pt);
      d = next;
      prev = pt;
    }
    if (outside.length >= 3) result.push(outside);
    rest = inside;
  }
  return result;
}

function topFaces(lots: readonly Foundation[]) {
  const seen: Foundation[] = [];
  let count = 0,
    triangles = 0;
  const surfaces = lots.map((f) => {
    const {
        center: [x, y, z],
        width: w,
        depth: d,
        yaw,
      } = f,
      c = Math.cos(yaw),
      s = Math.sin(yaw);
    const corner = (u: number, v: number): Point => [x + c * u + s * v, z - s * u + c * v];
    let parts: Polygon[] = [
      [corner(-w / 2, -d / 2), corner(-w / 2, d / 2), corner(w / 2, d / 2), corner(w / 2, -d / 2)],
    ];
    for (const other of seen) {
      if (y !== other.center[1]) continue;
      const limit = (w + d + other.width + other.depth) / 2;
      if (Math.abs(x - other.center[0]) > limit || Math.abs(z - other.center[2]) > limit) continue;
      parts = parts.flatMap((piece) => subtract(piece, other));
      if (!parts.length) break;
    }
    seen.push(f);
    for (const part of parts) {
      count += part.length;
      triangles += part.length - 2;
    }
    return { f, parts };
  });
  return { surfaces, count, triangles };
}

// The original district rings remain exclusive to unsurveyed settlements.
export function cityPaving(
  city: SettlementDefinition,
  blocks: readonly CityBlock[],
  foundations?: readonly Foundation[],
) {
  // Surveyed cities keep the irregular block IDs for state and streaming,
  // but the only paved surfaces are the actual oriented foundation tops.
  const lots = city.survey ? (foundations ?? generateCityLayout(city).foundations ?? []) : [];
  const { surfaces, count, triangles } = topFaces(lots);
  const rings = city.survey ? [] : blocks;
  const sources: { id: string; start: number }[] = [];

  const segments = 6;
  const stride = PAVING_STRIDE;
  const apron = approachPaving(city, lots);
  const vertices = new Float32Array(
    (rings.length * (segments + 1) * 2 + count + (apron ? 4 : 0)) * stride,
  );
  const indices = new Uint16Array(rings.length * segments * 6 + triangles * 3 + (apron ? 6 : 0));
  let cursor = 0,
    offset = 0;
  rings.forEach(({ id, inner, outer, start, end, districtId, garden }, index) => {
    sources.push({ id: `lot/${id}`, start: offset });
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
  for (const { f, parts } of surfaces) {
    if (!parts.length) continue;
    const {
        id,
        kind,
        center: [x, y, z],
        width: w,
        depth: d,
        yaw,
      } = f,
      c = Math.cos(yaw),
      s = Math.sin(yaw);
    sources.push({ id: `lot/${id}`, start: offset });
    const deck = kind === 'public' || kind === 'marine' || kind === 'port';
    const colour =
      kind === 'thermal'
        ? [0.39, 0.44, 0.5]
        : kind === 'marine'
          ? [0.52, 0.385, 0.25]
          : kind === 'port'
            ? [0.157, 0.19, 0.232]
            : city.id === havenCity
              ? [0.62, 0.522, 0.377]
              : city.kind === 'capital'
                ? [0.464, 0.408, 0.33]
                : [0.294, 0.346, 0.39];
    for (const part of parts) {
      const base = cursor / stride;
      for (const [px, pz] of part) {
        const dx = px - x,
          dz = pz - z;
        // A negative depth with positive width identifies load-bearing
        // decks that can extend across open water.
        vertices.set(
          [px, y, pz, c * dx - s * dz, s * dx + c * dz, w, deck ? -d : d, ...colour],
          cursor,
        );
        cursor += stride;
      }
      for (let i = 1; i + 1 < part.length; i++) {
        indices.set([base, base + i, base + i + 1], offset);
        offset += 3;
      }
    }
  }
  // One unbroken pad approach above the curved streets. A negative lot span
  // selects runway paint within the same draw. A negative length marks the two-pad layout.
  if (apron) {
    sources.push({ id: 'lot/apron', start: offset });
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
  return { vertices, indices, sources };
}
