import type { Position3 } from '@/engine/world/worldTypes';
import type { SettlementDefinition } from './environmentTypes';

// Dimensions are in city tangent metres. The car always faces north (-Z).
export const transitSize = {
  width: 4.8,
  depth: 10,
  door: 3.2,
  shutterRise: 2.8,
  railHeight: 10.4,
  height: 3.2,
  platformWidth: 8,
  platformDepth: 24,
  rampLength: 36,
  rampWidth: 6,
  pavement: 0.4,
  benchDepth: 0.65,
  benchLength: 7,
} as const;

const routes = {
  'pelagos-capital-0': {
    site: 'helios',
    name: 'Helios Skyrail',
    x: -248,
    y: transitSize.railHeight,
    ramp: true,
    travel: 24,
  },
  'pelagos-regional-2': {
    site: 'haven',
    name: 'Haven Ferry',
    x: -165,
    y: 0.4,
    ramp: false,
    travel: 36,
  },
  'rime-regional-0': { site: 'rime', name: 'Rime Tram', x: -214, y: 0.4, ramp: false, travel: 30 },
} as const;

export function transitLine(city: SettlementDefinition) {
  if (!Object.hasOwn(routes, city.id)) return;
  const route = routes[city.id as keyof typeof routes];
  const pad = 0.64 * city.radius;
  const dwell = 10;
  return { ...route, a: pad + 96, b: pad - 318, dwell, period: 2 * (dwell + route.travel) };
}
export type TransitLine = NonNullable<ReturnType<typeof transitLine>>;
export interface TransitPose {
  x: number;
  y: number;
  z: number;
  open: number;
  stop: 0 | 1 | null;
  seconds: number;
}

// Analytical trapezoidal speed profile. The car stays still for both full
// gate strokes. Negative scene times and skipped cycles sample identically.
export function transitPose(
  line: TransitLine,
  time: number,
  out: TransitPose = { x: 0, y: 0, z: 0, open: 0, stop: null, seconds: 0 },
) {
  const cycle = time - Math.floor(time / line.period) * line.period;
  const back = cycle >= line.period / 2;
  const phase = cycle - (back ? line.period / 2 : 0);
  const t = phase - line.dwell;
  const remaining = line.travel - t;
  const ease = 3;
  const distance =
    t <= 0
      ? 0
      : t < ease
        ? (t * t) / (2 * ease)
        : remaining < ease
          ? line.travel - ease - (remaining * remaining) / (2 * ease)
          : t - ease / 2;
  const u = distance / (line.travel - ease);
  out.x = line.x;
  out.y = line.y;
  out.z = back ? line.b + (line.a - line.b) * u : line.a + (line.b - line.a) * u;
  out.stop = t <= 0 ? (back ? 1 : 0) : null;
  out.seconds = t < 0 ? -t : remaining;
  out.open = Math.max(0, Math.min(1, phase, -t));
  return out;
}

interface TransitSolid {
  id: string;
  center: Position3;
  size: Position3;
  yaw: number;
}

export function transitSolids(city: SettlementDefinition): TransitSolid[] {
  const line = transitLine(city);
  if (!line) return [];
  const { x, y, a, b, ramp } = line;
  const result: TransitSolid[] = [];
  const solid = (id: string, center: Position3, size: Position3) =>
    result.push({ id: `${city.id}/transit/${id}`, center, size, yaw: 0 });
  solid('guideway', [x, y + 1.1, (a + b) / 2], [4.8, 4.2, a - b + 14]);
  for (const [i, z] of [a, b].entries()) {
    solid(`stop-${i}`, [x + 6.4, (y + 4) * 0.5, z], [8, y + 4, 24]);
    if (ramp) solid(`ramp-${i}`, [x + 28.4, 5.6, z], [36, 11.2, 6]);
  }
  return result;
}
