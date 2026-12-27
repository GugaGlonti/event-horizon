import type { SettlementDefinition } from './environmentTypes';

// The original survey windows provide alignment checks for the ferry, bridges and basins.
// Coordinates are city eastings and southings relative to the port latitude, in metres.
export const havenChannels = [
  [-184, -162.6, -350, 194],
  [-204, -184, 119, 163],
  [-162.6, 173, 125, 270],
  [173, 213, 74, 270],
  [-740, -310, 170, 290],
  [-310, -184, 170, 194],
  [-820, -90, -811, -789],
  [90, 820, -811, -789],
] as const;

type Section = readonly [x: number, north: number, south: number];
type Bank = readonly [x: number, z: number, endX: number, endZ: number];

function canal(sign: number) {
  // Constrict to the surveyed opening under each 30 m pedestrian arch.
  const stations: Section[] = [
    [90, -802, -798],
    [95, -806, -793],
    [111, -809, -791],
    [132, -813, -790],
    [156, -810, -788],
    [180, -811, -789],
    [200, -811, -789],
    [218, -813, -788],
    [239, -811, -786],
    [264, -814, -789],
    [293, -812, -793],
    [310, -808, -788],
    [331, -809, -787],
    [359, -812, -790],
    [377, -813, -788],
    [395, -812, -785],
    [417, -811, -789],
    [437, -811, -789],
    [457, -814, -788],
    [487, -811, -787],
    [521, -809, -789],
    [538, -811, -793],
    [560, -815, -791],
    [589, -813, -787],
    [603, -808, -785],
    [642, -810, -788],
    [661, -812, -791],
    [685, -813, -790],
    [700, -811, -789],
    [720, -811, -789],
    [748, -808, -787],
    [772, -811, -786],
    [800, -809, -789],
    [815, -805, -794],
    [820, -802, -798],
  ];
  return sign === 1
    ? stations
    : stations.reverse().map(([x, n, s]): Section => [-x, -1600 - s, -1600 - n]);
}

/** Each adjacent pair describes a single trapezoid. Join only at exact endpoints. */
export const havenBands: readonly (readonly Section[])[] = [
  canal(-1),
  canal(1),
  // West reef lagoon. Keep the aquaculture pens and garden islands surrounded by water.
  [
    [-740, 202, 220],
    [-735, 191, 244],
    [-724, 182, 268],
    [-706, 177, 280],
    [-687, 168, 288],
    [-669, 169, 283],
    [-648, 180, 274],
    [-632, 195, 268],
    [-609, 189, 281],
    [-591, 179, 292],
    [-565, 181, 289],
    [-548, 172, 297],
    [-521, 165, 288],
    [-501, 166, 295],
    [-476, 182, 286],
    [-456, 187, 276],
    [-439, 191, 281],
    [-417, 177, 288],
    [-403, 174, 278],
    [-380, 169, 261],
    [-354, 176, 253],
    [-336, 173, 248],
    [-318, 180, 236],
    [-304, 179, 217],
    [-281, 172, 209],
    [-257, 176, 201],
    [-230, 172, 205],
    [-211, 174, 222],
    [-184, 170, 231],
  ],
  // The straight edges are engineered quay cuts. Do not bend the commuter ferry's guideway.
  [
    [-204, 119, 163],
    [-184, 119, 163],
  ],
  [
    [-184, -350, 231],
    [-162.6, -350, 241],
  ],
  // The harbour opening clears the public bridge, ramp, both pads and the east headland.
  [
    [-162.6, 125, 241],
    [-141, 128, 267],
    [-127, 132, 273],
    [-104, 143, 302],
    [-84, 142, 324],
    [-60, 130, 337],
    [-34, 125, 341],
    [-14, 133, 335],
    [11, 137, 321],
    [43, 132, 316],
    [63, 126, 330],
    [82, 132, 353],
    [110, 136, 365],
    [130, 129, 368],
    [146, 119, 380],
    [164, 103, 398],
    [173, 86, 403],
    [185, 77, 407],
    [198, 74, 411],
    // The lee side of the peninsula opens into the eastern sound. Keep the
    // northern bank clear of the last row of homes and the foot of the cape.
    [225, 85, 413],
    [280, 67, 408],
    [350, 28, 381],
    [410, 10, 391],
    [483, -47, 430],
    [555, -58, 463],
    [632, -24, 471],
    [704, 6, 453],
    [772, 55, 439],
    [841, 77, 443],
    [904, 62, 461],
    [961, 40, 448],
    [1021, 13, 420],
    [1090, 10, 363],
    [1150, 35, 336],
    [1215, 144, 312],
    [1262, 210, 294],
  ],
];

export const havenShoulder = 46;

// The protected taxi basin is held at -1 m. Beyond the last headland
// the outlet falls to the actual spherical ocean, with horizontal tangents
// in the blending weight at both ends. Coordinates are city-local.
export interface SeaDatum {
  radius: number;
  sea: number | null;
}
export function havenSurface(datum: SeaDatum | undefined, x: number, z: number) {
  // The disconnected civic canal on the origin meridian remains level.
  if (!datum || datum.sea === null || x <= 198 || z < 40) return -1;
  const t = Math.min(1, (x - 198) / 990);
  const sea =
    ((datum.radius + datum.sea) * datum.radius) / Math.hypot(datum.radius, x, z) - datum.radius;
  return -1 + (sea + 1) * t * t * (3 - 2 * t);
}

function wet(x: number, z: number) {
  for (const band of havenBands) {
    let a = 0,
      b = band.length - 1;
    const start = band[a],
      end = band[b];
    if (!start || !end || x < start[0] || x > end[0]) continue;
    while (b - a > 1) {
      const mid = (a + b) >> 1;
      if (x < (band[mid]?.[0] ?? 0)) b = mid;
      else a = mid;
    }
    const l = band[a],
      r = band[b];
    if (!l || !r) continue;
    const t = (x - l[0]) / (r[0] - l[0]);
    if (z >= l[1] + (r[1] - l[1]) * t && z <= l[2] + (r[2] - l[2]) * t) return true;
  }
  return false;
}
export function urbanWater(city: SettlementDefinition, x: number, z: number) {
  return city.id === 'pelagos-regional-2' && wet(x, z - city.radius * 0.64);
}

function perimeter() {
  const edges: Bank[] = [];
  const ends = new Map<number, number[]>();
  for (const band of havenBands) {
    for (let i = 0; i < band.length; i++) {
      const section = band[i],
        next = band[i + 1];
      if (!section) continue;
      const [x, n, s] = section;
      if (next) {
        edges.push([x, n, next[0], next[1]], [next[0], next[2], x, s]);
      }
      if (!i || !next) {
        const e = ends.get(x) ?? [];
        e.push(n, s);
        ends.set(x, e);
      }
    }
  }
  // Opposing end caps cancel over the shared water. At the ferry junction there are
  // two open passages at one easting, separated by the 7 m street abutment.
  for (const [x, limits] of ends) {
    limits.sort((a, b) => a - b);
    for (let i = 1; i < limits.length; i += 2) {
      const a = limits[i - 1],
        b = limits[i];
      if (a === undefined || b === undefined || b <= a) continue;
      edges.push(wet(x + 0.001, (a + b) * 0.5) ? [x, b, x, a] : [x, a, x, b]);
    }
  }
  return edges;
}
/** Oriented bank segments with the water on the (-dz,dx) side. */
export const havenBanks: readonly Bank[] = perimeter();

interface Node {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  first?: Node;
  second?: Node;
  banks: Bank[];
}
function tree(banks: Bank[]): Node {
  const node: Node = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity, banks };
  for (const [x, z, u, v] of banks) {
    node.x0 = Math.min(node.x0, x, u);
    node.x1 = Math.max(node.x1, x, u);
    node.z0 = Math.min(node.z0, z, v);
    node.z1 = Math.max(node.z1, z, v);
  }
  if (banks.length > 5) {
    const axis = node.x1 - node.x0 > node.z1 - node.z0 ? 0 : 1;
    banks.sort((a, b) => a[axis] - b[axis]);
    const split = banks.length >> 1;
    node.first = tree(banks.slice(0, split));
    node.second = tree(banks.slice(split));
    node.banks = [];
  }
  return node;
}
const index = tree([...havenBanks]);
function bound(n: Node, x: number, z: number) {
  const u = Math.max(n.x0 - x, 0, x - n.x1),
    v = Math.max(n.z0 - z, 0, z - n.z1);
  return u * u + v * v;
}
function nearest(n: Node, x: number, z: number, best: number): number {
  if (n.first && n.second) {
    const a = bound(n.first, x, z),
      b = bound(n.second, x, z);
    if (Math.min(a, b) < best) best = nearest(a < b ? n.first : n.second, x, z, best);
    return Math.max(a, b) < best ? nearest(a < b ? n.second : n.first, x, z, best) : best;
  }
  for (const edge of n.banks) {
    const u = edge[2] - edge[0],
      v = edge[3] - edge[1],
      a = x - edge[0],
      b = z - edge[1];
    const t = Math.max(0, Math.min(1, (a * u + b * v) / (u * u + v * v)));
    const dx = a - t * u,
      dz = b - t * v;
    best = Math.min(best, dx * dx + dz * dz);
  }
  return best;
}
/** Signed metres in the city tangent frame. Non-positive in water, Infinity off Haven. */
export function havenBankDistance(city: SettlementDefinition, x: number, z: number) {
  if (city.id !== 'pelagos-regional-2') return Infinity;
  const dz = z - city.radius * 0.64;
  const d = Math.sqrt(nearest(index, x, dz, Infinity));
  return wet(x, dz) ? -d : d;
}

// Tie adjacent cuts together before applying individual slabs and road
// shoulders. The catch slope runs inland from the ferry, the low promenade
// and the seaward quay. Below the slope the original relief survives.
function havenBackshore(x: number, z: number, pad: number, bank: number) {
  const approach = Math.hypot(
    Math.max(0, Math.abs(x - 17) - 252),
    Math.max(0, Math.abs(z - pad * 0.5) - pad * 0.5),
  );
  const quay = Math.hypot(
    Math.max(0, Math.abs(x + 235) - 485),
    Math.max(0, Math.abs(z - pad - 64) - 72),
  );
  // A low saddle between the civic canal and the port, with higher
  // shoulders at the sides. The central crossing keeps a sightline to sea.
  const saddle = 0.028 * Math.min(bank, 265) * (1 + 0.5 * Math.sin(x / 56 + z / 115));
  const canal = Math.hypot(Math.max(0, Math.abs(x) - 850), Math.max(0, Math.abs(z) - 17));
  const d = Math.min(quay, approach + saddle * 1.65, bank, canal * 1.6);
  return 1.4 + d * (0.23 + 0.028 * Math.sin(x / 85 + z / 93)) + 0.00094 * d * d;
}

export function havenGrade(
  city: SettlementDefinition,
  x: number,
  z: number,
  natural: number,
  bank = havenBankDistance(city, x, z),
) {
  if (bank <= 0) return natural;
  return Math.min(natural, havenBackshore(x, z, city.radius * 0.64, bank));
}
