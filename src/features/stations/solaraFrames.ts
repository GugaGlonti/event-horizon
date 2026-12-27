import { junctionBay, passageHalf, spanBays } from '@/engine/stations/berthLinks';
import { solarWing, surveyHall } from '@/engine/stations/solara';
import { component, type Point, type PortBatch } from './terminalGeometry';

const chalk = '#eee7d7',
  bronze = '#a96539',
  silver = '#a7b3ba',
  iron = '#29323d',
  petrol = '#123742',
  gold = '#ffd07d',
  ice = '#87ffff';
const sides = [-1, 1];

// Kit 20. Both the station and laboratory bake this at full size. The entry
// sill faces +Z. End trims straddle, but do not change, the walking thresholds.
export function solaraSpan(
  m: PortBatch,
  light: PortBatch,
  glass: PortBatch,
  origin: Point = [0, 0, 0],
  key = 'sample',
) {
  if (import.meta.env.DEV) component(`portFrames/Solara span#${key}`, m, light, glass);
  const [x, y, z] = origin;
  const length = surveyHall.mouth - surveyHall.front;
  const start = z - length / 2,
    end = z + length / 2;
  const bays = spanBays,
    pitch = length / bays;
  const cut =
    key === 'sample'
      ? -1
      : junctionBay(
          key === '01'
            ? 'solara-orbital'
            : key === 'eclipse'
              ? 'nivalis-orbital'
              : 'kharon-orbital',
        );
  const crossing = start + (cut + 0.5) * pitch;
  const sidesOfDoor =
    cut < 0
      ? [[start, end] as const]
      : ([
          [start, crossing - passageHalf],
          [crossing + passageHalf, end],
        ] as const);
  m.box(iron, x, y - 2.36, z, 6.25, 4.52, length);
  m.box('#87969d', x, y - 0.1, z, 6, 0.2, length);
  m.box(petrol, x, y + 3.45, z, 6.3, 0.26, length);
  m.box(iron, x, y + 2.87, end, 3, 0.82, 0.32);
  m.box(iron, x, y + 3.58, start, 6, 1.1, 0.55);
  light.box(ice, x, y + 3, start, 5.7, 0.11, 0.63);

  for (const s of sides) {
    const edge = x + s * 2.85;
    for (const [a, b] of sidesOfDoor) {
      const z = (a + b) / 2,
        length = b - a;
      glass.box('#72bddd', edge, y + 1.9, z, 0.09, 3, length);
      m.box(chalk, edge, y + 0.29, z, 0.27, 0.58, length);
      light.box(gold, edge, y + 0.61, z, 0.32, 0.07, length);
    }
    m.box(petrol, x + 2.25 * s, y + 1.62, end, 1.52, 3.24, 0.18);
    m.box(chalk, x + 1.53 * s, y + 1.62, end, 0.18, 3.24, 0.28);
    light.box(ice, x + 1.43 * s, y + 1.62, end, 0.045, 3.24, 0.31);

    // Guide strips sit in dark channels framed by brass and a white core.
    m.box(iron, x + 1.26 * s, y + 0.003, z, 0.186, 0.01, length);
    m.box(bronze, x + 1.359 * s, y + 0.005, z, 0.028, 0.012, length);
    light.box('#4ddde9', x + 1.26 * s, y + 0.015, z, 0.085, 0.02, length);
    light.box('#ccffff', x + 1.26 * s, y + 0.026, z, 0.026, 0.008, length);
    for (const [a, b] of sidesOfDoor) {
      const z = (a + b) / 2,
        length = b - a;
      m.box(iron, x + 2.731 * s, y + 0.077, z, 0.101, 0.148, length);
      m.box(bronze, x + 2.744 * s, y + 0.528, z, 0.094, 0.084, length);
      m.box(petrol, x + 2.78 * s, y + 1.015, z, 0.072, 0.077, length);
      m.box(bronze, x + 2.78 * s, y + 1.063, z, 0.082, 0.026, length);
    }
    m.box(chalk, x + 2.773 * s, y + 3.175, z, 0.327, 0.324, length);
    m.box(iron, x + 2.629 * s, y + 3.099, z, 0.1, 0.132, length);
    light.box(gold, x + 2.573 * s, y + 3.108, z, 0.028, 0.047, length);

    // A diagonal web runs below each viewing bay. The lower chord and
    // external inspection lights remain visible from the hangar approach.
    m.box(silver, x + 3.109 * s, y - 0.366, z, 0.08, 0.297, length);
    m.box(petrol, x + 3.11 * s, y - 4.311, z, 0.08, 0.412, length);
    for (let i = 0; i < bays; i++) {
      const centre = start + (i + 0.5) * pitch;
      const half = (i % 2 === 0 ? 1 : -1) * (pitch / 2 - 0.078);
      const rib = x + 3.072 * s;
      m.beam(
        '#566c7b',
        [rib, y - 4.15, centre - half],
        [rib, y - 0.478, centre + half],
        0.154,
        0.114,
      );
      light.box(gold, rib, y - 0.68, centre, 0.144, 0.098, 1.48);
      if (i === cut) continue;
      m.box(petrol, x + 2.724 * s, y + 0.324, centre, 0.038, 0.268, pitch - 0.485);
      m.box('#526371', x + 2.708 * s, y + 0.324, centre, 0.022, 0.182, pitch - 0.59);
      light.box(gold, x + 2.692 * s, y + 0.32, centre, 0.018, 0.038, 0.75);
      // Narrow longitudinal deck inlays, flush with the support plane.
      m.box('#465661', x + 2.582 * s, y + 0.002, centre, 0.109, 0.008, pitch - 0.118);
      m.box(bronze, x + 2.48 * s, y + 0.002, centre, 0.037, 0.008, pitch - 0.292);
      for (const q of sides) {
        m.yawBox(
          '#e1dbb9',
          [x + s * 1.601, y + 0.004, centre + q * 0.118],
          0.202,
          0.009,
          0.071,
          s * 0.526,
        );
      }
    }
  }

  // Each pair of adjacent bays shares one pressure frame.
  for (let i = 0; i <= bays; i++) {
    const p = start + i * pitch;
    for (const s of sides) {
      const edge = x + 2.85 * s;
      m.box(iron, edge, y + 1.82, p, 0.21, 3.62, 0.25);
      m.box(chalk, edge - 0.092 * s, y + 1.82, p, 0.084, 2.52, 0.184);
      m.box(bronze, edge - 0.123 * s, y + 1.84, p, 0.044, 2.43, 0.052);
      m.beam(chalk, [edge - 0.054 * s, y + 2.645, p], [x + 2.142 * s, y + 3.309, p], 0.172, 0.209);
      m.beam(petrol, [edge - 0.105 * s, y + 2.564, p], [x + 2.119 * s, y + 3.229, p], 0.093, 0.218);
      m.box(iron, edge, y + 0.431, p, 0.347, 0.856, 0.354);
      m.box(bronze, edge, y + 0.741, p, 0.363, 0.069, 0.365);
      light.box(gold, edge - 0.179 * s, y + 0.289, p, 0.038, 0.086, 0.206);
    }
    m.box(chalk, x, y + 3.298, p, 4.65, 0.135, 0.238);
    m.box(iron, x, y + 3.214, p, 3.312, 0.073, 0.301);
    light.box('#ffe0a6', x, y + 3.173, p, 3, 0.06, 0.2);
  }
}

// Each solar bay is centred on its pitched surface with a two-metre margin.
// Both faces are opaque so the underside reads as a shadowed backing in flight.
export function placeSolaraArray(
  m: PortBatch,
  origin: Point,
  key: string,
  array: { pitch: number; span: number; depth: number } = solarWing,
) {
  if (import.meta.env.DEV) m.source(`portFrames/Solara array#${key}`);
  const [cx, cy, cz] = origin;
  const sin = Math.sin(array.pitch),
    cos = Math.cos(array.pitch);
  const at = (u: number, v: number, h = 0): Point => [cx + u, cy - v * sin + h, cz + v * cos];
  const halfWidth = array.span / 8 - 2,
    halfLength = array.depth / 4 - 2;
  const a = at(-halfWidth, -halfLength),
    b = at(-halfWidth, halfLength),
    c = at(halfWidth, halfLength),
    d = at(halfWidth, -halfLength);
  m.face('#203b64', a, b, c, d);
  m.face('#192635', a, d, c, b);
  for (let i = 0; i <= 6; i++) {
    const u = ((i - 3) * halfWidth) / 3;
    m.beam(
      i % 6 ? silver : '#de8939',
      at(u, -halfLength, 0.2),
      at(u, halfLength, 0.2),
      i % 6 ? 0.34 : 1.6,
    );
  }
  for (let i = 0; i <= 4; i++) {
    const v = ((i - 2) * halfLength) / 2;
    m.beam(
      i % 4 ? '#6385ac' : '#ece7db',
      at(-halfWidth, v, 0.2),
      at(halfWidth, v, 0.2),
      i % 4 ? 0.3 : 1.3,
    );
  }
}

export function solaraArray(m: PortBatch) {
  placeSolaraArray(m, [0, 0, 0], 'sample');
}
